import type { Task } from '../upstream/hooks/band/board';

type Session = { start: number; calls: number; tokens: number; ms: number; model: string; nano: number | null };

function time(value: unknown): number {
  // Agent Host exports milliseconds. The extension host uses OpenTelemetry [seconds, nanoseconds].
  if (Array.isArray(value) && value.length === 2 && value.every(Number.isFinite)) {
    return value[0] * 1000 + value[1] / 1e6;
  }
  if (typeof value === 'string') return Date.parse(value);
  return typeof value === 'number' ? value : NaN;
}

function count(value: unknown) {
  if (typeof value === 'string' && /^\d+$/.test(value)) value = Number(value);
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function label(value: unknown) {
  return typeof value === 'string' && value.length <= 180 ? value.trim() : '';
}

// Match SSH and HTTPS checkouts without comparing credentials, branches or folder names.
export function repositoryKey(value: unknown) {
  if (typeof value !== 'string' || value.length > 2048) return '';
  try {
    const url = new URL(value.trim().replace(/^([^/@:]+@)?([\w.-]+):(?!\/)/, 'ssh://$2/'));
    if (!['ssh:', 'https:', 'http:', 'git:'].includes(url.protocol)) return '';
    const path = url.pathname.replace(/\/+$/, '').replace(/\.git$/, '');
    if (!path) return '';
    const host = url.host.toLowerCase();
    return host + (url.hostname.toLowerCase() === 'github.com' ? path.toLowerCase() : path);
  } catch {
    return '';
  }
}

// Undefined selects all projects. An empty key means no repository could be identified.
export function copilotUsage(text: string, repository?: string) {
  if (repository === '') return { tasks: [], skipped: 0 };
  const matches = new Map<string, boolean>();
  const chats: (Omit<Session, 'calls'> & {trace: string; key: string})[] = [];
  const spans = new Map<string, {parent: string; conversation: string}>();
  const fallback = new Map<string, string>();
  const seen = new Set<string>();
  const sessions = new Map<string, Session>();
  let skipped = 0;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let span: { attributes?: Record<string, unknown>; traceId?: unknown; spanId?: unknown;
      parentSpanId?: unknown; parentSpanContext?: {spanId?:unknown}; startTime?: unknown; endTime?: unknown };
    try { span = JSON.parse(line); } catch { skipped++; continue; }
    if (!span || typeof span !== 'object') continue;
    // Routing spans can carry a parent reference without any attributes.
    const a = span.attributes ?? {};
    const trace = label(span.traceId);
    if (repository && trace) {
      // Agent spans can arrive after their chats. Exclude traces with conflicting remotes.
      for (const remote of [a['github.copilot.git.repository'], a['copilot_chat.repo.remote_url']]) {
        if (remote) matches.set(trace, matches.get(trace) !== false && repositoryKey(remote) === repository);
      }
    }
    const conversation = label(a['gen_ai.conversation.id']) || label(a['github.copilot.session_id']);
    const id = label(span.spanId);
    const key = trace + ':' + id;
    const parent = label(span.parentSpanId) || label(span.parentSpanContext?.spanId);
    if (trace && id && (parent || conversation) && !spans.has(key)) {
      spans.set(key, {parent:parent ? trace + ':' + parent : '', conversation});
      if (conversation) {
        const prior = fallback.get(trace);
        fallback.set(trace, prior === undefined || prior === conversation ? conversation : '');
      }
    }
    if (a['gen_ai.operation.name'] !== 'chat') continue;
    const start = time(span.startTime);
    const end = time(span.endTime);
    const input = count(a['gen_ai.usage.input_tokens']);
    const output = count(a['gen_ai.usage.output_tokens']);
    if (!trace || !id || input === null || output === null || !Number.isSafeInteger(input + output) ||
        !(start >= 1577836800000 && start <= Date.now() + 86400000 && end >= start && end - start <= 86400000)) {
      skipped++;
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);
    const model = label(a['gen_ai.response.model']) || label(a['gen_ai.request.model']);
    chats.push({trace, key, start, ms:end - start, tokens:input + output,
      model:/^[\w. :/-]{1,80}$/.test(model) ? model : 'Copilot', nano:count(a['github.copilot.nano_aiu'])});
  }
  // Parents can finish after their children. Nested agents may share a trace.
  function nearestConversation(key: string) {
    const visited = new Set<string>();
    let conversation = '';
    while (key && !visited.has(key)) {
      const span = spans.get(key);
      if (!span) break;
      if (span.conversation || !span.parent) {
        conversation = span.conversation;
        break;
      }
      visited.add(key);
      key = span.parent;
    }
    // Resolve each shared chain once, including incomplete or cyclic chains.
    for (const id of visited) spans.set(id, {parent:'', conversation});
    return conversation;
  }
  for (const chat of chats) {
    const { trace, start, ms, tokens, model, nano } = chat;
    if (repository && !matches.get(trace)) continue;
    const conversation = nearestConversation(chat.key) || fallback.get(trace);
    const key = conversation ? 'conversation:' + conversation : 'trace:' + trace;
    let session = sessions.get(key);
    if (!session) {
      if (sessions.size >= 10000) throw new Error('Select a Copilot file with up to 10,000 sessions.');
      session = { start, ms:0, tokens:0, calls:0, nano:0, model };
      sessions.set(key, session);
    }
    session.start = Math.min(start, session.start);
    session.calls++;
    session.ms += ms;
    session.tokens += tokens;
    if (session.model !== model) session.model = 'Multiple models';
    session.nano = session.nano === null || nano === null ? null : session.nano + nano;
  }
  const tasks: Task[] = Array.from(sessions.values(), (s, i) => ({
    started:new Date(s.start).toISOString(), project:s.model, name:'Session ' + (i+1), model:'',
    turns:s.calls, agentMinutes:s.ms / 60000, tokens:s.tokens,
    cost:s.nano === null ? null : s.nano / 1e9, tests:'', reuse:null, level:'import',
  }));
  return { tasks, skipped };
}
