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

function localDate(ms: number) {
  return new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

// Only retain the counters and model. Never pass raw spans, prompts, paths or IDs to a webview.
export function copilotUsage(text: string) {
  const chats: (Omit<Session, "calls"> & {trace: string; conversation: string})[] = [];
  const conversations = new Map<string, string>();
  const seen = new Set<string>();
  const sessions = new Map<string, Session>();
  let skipped = 0;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let span: { attributes?: Record<string, unknown>; traceId?: unknown; spanId?: unknown; startTime?: unknown; endTime?: unknown };
    try { span = JSON.parse(line); } catch { skipped++; continue; }
    const a = span?.attributes;
    if (!a || typeof a !== 'object') continue;
    const trace = label(span.traceId);
    const conversation = label(a['gen_ai.conversation.id']) || label(a['github.copilot.session_id']);
    if (trace && conversation && a['gen_ai.operation.name'] === 'invoke_agent') conversations.set(trace, conversation);
    if (a['gen_ai.operation.name'] !== 'chat') continue;
    const id = label(span.spanId);
    const start = time(span.startTime);
    const end = time(span.endTime);
    const input = count(a['gen_ai.usage.input_tokens']);
    const output = count(a['gen_ai.usage.output_tokens']);
    if (!trace || !id || input === null || output === null || !Number.isSafeInteger(input + output) ||
        !(start >= 1577836800000 && start <= Date.now() + 86400000 && end >= start && end - start <= 86400000)) {
      skipped++;
      continue;
    }
    const key = trace + ':' + id;
    if (seen.has(key)) continue;
    seen.add(key);
    const model = label(a['gen_ai.response.model']) || label(a['gen_ai.request.model']);
    chats.push({trace, conversation, start, ms:end - start, tokens:input + output,
      model:/^[\w. :/-]{1,80}$/.test(model) ? model : 'Copilot', nano:count(a['github.copilot.nano_aiu'])});
  }
  // A parent can finish after its children. Use it for correlation only, never add its totals again.
  for (const chat of chats) {
    const { trace, conversation, start, ms, tokens, model, nano } = chat;
    const key = conversation || conversations.get(trace) || trace;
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
    started:localDate(s.start), project:s.model, name:'Session ' + (i+1), model:'',
    turns:s.calls, agentMinutes:s.ms / 60000, tokens:s.tokens,
    cost:s.nano === null ? null : s.nano / 1e9, tests:'', reuse:null, level:'import',
  }));
  return { tasks, skipped };
}
