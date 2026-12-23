import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { boardHtml, type Task } from '../upstream/hooks/band/board';
import type { Ledger } from './debt';

export type Report = { kind: 'gain' } | { kind: 'debt'; workspace: string; ledger: Ledger } |
  { kind: 'board'; tasks: Task[]; now: number; skipped: number; scope: 'all' | 'project' | 'unavailable' };

// Keep the numbers tied to the checked-in scoreboard. Stop on an upstream format change.
export function benchmark(source: string) {
  const study = /benchmark · (\d+) tasks × (\d+) runs · (.+)/.exec(source);
  const savings = Array.from(source.matchAll(/^\s*(Lines of code|Output tokens|Cost|Time)\s+\S+\s+(\d+)%\s+▼ (\d+)%/gm),
    ([, label, share, saved]) => ({ label, share: Number(share), saved: Number(saved) }));
  const quality = Array.from(source.matchAll(/^\s*(Hidden checks passed|Tests where the logic needs one)\s+(\d+)%\s+\(no-skill (\d+)%\)/gm),
    ([, label, withSkill, baseline]) => ({ label, withSkill: Number(withSkill), baseline: Number(baseline) }));
  if (!study || savings.map(m => m.label).join('|') !== 'Lines of code|Output tokens|Cost|Time' ||
    savings.some(m => m.share + m.saved !== 100) || quality.length !== 2 || quality[0].label === quality[1].label ||
    quality.some(m => m.baseline > 100 || m.withSkill > 100)) {
    throw new Error('The upstream Gain scoreboard format changed. Review the report adapter.');
  }
  return { study: study[0], savings, quality };
}

export type Dashboard = {
  kind: 'dashboard';
  debt: Extract<Report, { kind: 'debt' }>;
  board: Extract<Report, { kind: 'board' }>;
};

const icons = {
  gain: 'M3 17l6-6 4 4 8-9m-7 0h7v7',
  debt: 'M4 6h16M4 12h12M4 18h8',
  board: 'M4 4h6v9H4zM14 4h6v5h-6zM4 17h6v3H4zM14 13h6v7h-6z',
};
export const titles = { gain: 'Gain', debt: 'Debt', board: 'Sessions' };

function icon(path: string) {
  return `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>`;
}

function action(id: string, label: string, path: string) {
  return `<button class="nav-item" id="${id}">${icon(path)}${label}</button>`;
}

// Adapt only the pinned template. Insert the user data afterwards so labels cannot mutate it.
function copilotBoard(report: Dashboard['board'], embedded: boolean) {
  const source = boardHtml([], report.now);
  const emptyData = JSON.stringify({ now: report.now, tasks: [] });
  if (!source.includes("return n === null ? 'Unknown' : '$'") ||
      !source.includes('var names = Array.from') || !source.includes('  render()\n})()') ||
      !source.includes('id="board-data">' + emptyData) ||
      !source.includes('var tasks = D.tasks') || !source.includes('function days(n)') ||
      !source.includes('firstDow = new Date(now - 83 * DAY)') || !source.includes('</table></div>') ||
      !source.includes("byId('count').textContent = String(list.length)")) {
    throw new Error('The upstream session template changed. Review the Copilot adapter.');
  }
  const live = embedded ? `
    window.addEventListener('message', function (e) {
      if (e.data?.kind !== 'board' || e.data.now === now) return
      tasks = localTasks(e.data.tasks)
      now = e.data.now
      names = Array.from(new Set(tasks.map(function(t) { return t.project })))
      if (!names.includes(state.project)) state.project = ''
      render()
      sourceNote(e.data)
    })` : '';
  const note = `function localTasks(rows) {
    return rows.map(t => {
      const d = new Date(t.started)
      return {...t, started:dayKey(d) + 'T' + two(d.getHours()) + ':' + two(d.getMinutes())}
    })
  }
  function sourceNote(data) {
    document.querySelector('.foot-text').lastChild.textContent = dayKey(data.now)
    const scope = data.scope === 'unavailable' ? 'Current project · No Git remote found' :
      data.scope === 'project' ? 'Current project' : 'All projects'
    byId('pt-source').textContent = scope + ' · VS Code Copilot · ${embedded ? 'Auto-refresh' : 'Snapshot'} · ' +
      new Date(data.now).toLocaleString() + (data.skipped ? ' · Skipped records: ' + data.skipped : '') +
      (data.tasks.some(t => t.cost === null) ? ' · Credits unavailable for some or all sessions' : '')
  }
  let rowLimit = 100
  const more = byId('pt-more')
  more.onclick = () => { rowLimit += 100; table() }
  byId('q').addEventListener('input', () => { rowLimit = 100 }, true)
  sourceNote(D)
  ${live}
  render()`;
  return source
    .replace('var tasks = D.tasks', 'var tasks = localTasks(D.tasks)')
    .replace(/function days\(n\) \{[^\n]+/, `function days(n) {
      const d = new Date(now)
      d.setHours(12, 0, 0, 0)
      const keys = new Array(n)
      for (let i = n - 1; i >= 0; i--) {
        keys[i] = dayKey(d)
        d.setDate(d.getDate() - 1)
      }
      return keys
    }`)
    .replace("now - new Date(f.slice(0, 10) + 'T00:00').getTime()", "Date.parse(dayKey(now)) - Date.parse(f.slice(0, 10))")
    .replace('new Date(now - 83 * DAY).getDay()', 'new Date(keys[0]).getUTCDay()')
    .replace('(+t.started.slice(11, 13) || 12)', 'Number(t.started.slice(11, 13))')
    .replace(/function perDay\(list, keys, pick\) \{[^\n]+/, `function perDay(list, keys, pick) {
      const totals = new Map()
      for (const t of list) {
        const key = t.started.slice(0, 10)
        totals.set(key, (totals.get(key) || 0) + pick(t))
      }
      return keys.map(key => totals.get(key) || 0)
    }`)
    .replace('</table></div>', '</table></div><button id="pt-more" class="btn" hidden>Show more</button>')
    .replace("byId('count').textContent = String(list.length)", `byId('count').textContent = String(list.length)
    more.hidden = list.length <= rowLimit`)
    .replace('list.forEach(function (t) {\n      var tr', 'list.slice(0, rowLimit).forEach(function (t) {\n      var tr')
    .replace('ponytail board</title>', 'Ponytail · Sessions</title>')
    .replace('<p id="subtitle"></p>', '<p id="subtitle"></p><p id="pt-source" aria-live="polite"></p>')
    .replace(/<footer>.*?<\/footer>/, '<footer>VS Code Copilot · Tokens include input and output. Model time sums request durations. Credits include only sessions with complete usage data. No dollar amounts are estimated.</footer>')
    .replace('measured in Claude Code', 'VS Code Copilot')
    .replaceAll('Agent time', 'Model time').replaceAll('agent time', 'model time')
    .replaceAll('Known cost', 'Known AI credits').replaceAll('>Cost<', '>Credits<')
    .replace('Average per priced session', 'Average credits per known session')
    .replace('No known prices', 'No reported credits')
    .replace(/function money\(n\) \{[^\n]+/, "function money(n) { return n === null ? 'Unknown' : n.toLocaleString('en-US', { maximumFractionDigits: 6 }) }")
    .replace('>Projects<', '>Models<').replaceAll('All projects', 'All models')
    .replace("plural(projects.length, 'project')", "plural(projects.length, 'model')")
    .replace('Turns</th>', 'Calls</th>')
    .replace('No sessions yet. The band records a session after its first turn.',
      report.scope === 'unavailable' ? 'No Git remote identified for the open folder.' :
      report.scope === 'project' ? 'No completed calls matched this repository. Copilot may have omitted repository details.' :
      'Waiting for completed Copilot chat calls with token usage.')
    .replace('  render()\n})()', () => '  ' + note + '\n})()')
    .replace(emptyData, () => JSON.stringify(report).replace(/</g, '\\u003c'));
}

export function reportHtml(root: string, report: Report | Dashboard, embedded: boolean, canCombine = false, hasFolder = false) {
  const read = (file: string) => readFileSync(join(root, file), 'utf8');
  const combined = report.kind === 'dashboard';
  const sessions = combined ? report.board : report.kind === 'board' ? report : undefined;
  const board = sessions ? copilotBoard(sessions, embedded) : boardHtml([], 0);
  const style = /<style>([\s\S]*?)<\/style>/.exec(board)?.[1];
  const brand = /<div class="brand">.*?<\/div>/.exec(board)?.[0];
  if (!style?.includes('.kpis{') || !brand || !board.includes('<aside class="side">' + brand) ||
      !board.includes('<main>') || !board.includes('<script>') || !board.includes('id="projects"')) {
    throw new Error('Ponytail Board markup changed. Review the dashboard adapter.');
  }

  const nonce = randomBytes(18).toString('base64');
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'">`;
  const logo = readFileSync(join(root, 'media/ponytail-integration.png')).toString('base64');
  const current = combined ? 'gain' : report.kind;
  const nav = (Object.keys(titles) as Report['kind'][]).map(kind => {
    if (!embedded && !combined && current !== kind) return '';
    const label = icon(icons[kind]) + titles[kind];
    if (!embedded && !combined) return `<span class="nav-item on">${label}</span>`;
    return `<button data-view="${kind}" ${current === kind ? 'aria-current="page" class="nav-item on"' : 'class="nav-item"'}>${label}</button>`;
  }).join('');
  const sidebar = `<div class="brand"><img width="56" height="56" alt="" src="data:image/png;base64,${logo}">Ponytail</div>
    <div class="side-label pt-label">${embedded || combined ? 'Reports' : 'Offline report'}</div><nav aria-label="Reports" class="pt-nav">${nav}</nav>
    ${embedded ? `<div class="pt-actions">
      ${current === 'debt' ? action('refresh', 'Refresh', 'M20 4v6h-6M20 10a8 8 0 1 0-.7 6') : ''}
      ${sessions && hasFolder ? action('scope', sessions.scope === 'all' ? 'Current project' : 'All projects', 'M3 5h7l2 2h9v12H3z') : ''}
      ${current === 'board' ? action('choose', 'Change usage file', 'M3 18V5h6l2 2h9v4M3 19h15l4-8H7z') : ''}
      ${action('export', 'Export HTML', 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5')}
      ${canCombine ? action('dashboard', 'Export dashboard', 'M3 8l9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5') : ''}</div>` : ''}`;
  const css = `<style nonce="${nonce}">${read('media/reports.css')}</style>`;
  const script = `<script nonce="${nonce}">${read('media/reports.js')}</script>`;
  const gain = () => benchmark(read('vscode/skills/ponytail-gain/SKILL.md'));
  const data = combined ? { gain: gain(), debt: report.debt } : report.kind === 'gain' ? gain() : report;
  const content = report.kind === 'board' ? '' : `<main id="report" class="report"></main>
    <script type="application/json" id="report-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
  if (sessions) {
    // Keep the inline SVG share logo and activity icons compatible with the nonce-only styles.
    return board.replace('<head>', '<head>' + csp).replace('<style>', `<style nonce="${nonce}">`)
      .replace('<div class="crumb">Board /', '<div class="crumb">Sessions /')
      .replaceAll('style="fill-rule:nonzero;"', 'fill-rule="nonzero"')
      .replaceAll('style="fill:white;fill-rule:nonzero;"', 'fill="white" fill-rule="nonzero"')
      .replace('<i style="color:#5fe08a">', '<i class="pt-active">')
      .replace('<i style="color:#ffd166">', '<i class="pt-streak">')
      .replace('<script>', `<script nonce="${nonce}">`).replace('</head>', () => css + '</head>')
      .replace('<body>', `<body class="pt ${combined ? 'combined' : embedded ? 'editor' : 'snapshot'}">`)
      .replace(brand, () => sidebar).replace('<main>', () => content + '<main id="board">')
      .replace('</body>', () => script + '</body>');
  }
  return `<!doctype html><html lang="en" data-theme="${embedded ? 'dark' : 'system'}"><head><meta charset="utf-8">${csp}
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>Ponytail · ${titles[current]}</title>
    <style nonce="${nonce}">${style}</style>${css}</head><body class="pt"><div class="app"><aside class="side">${sidebar}
    ${embedded ? '' : '<button class="btn" id="appearance">Switch theme</button>'}</aside>${content}</div>${script}</body></html>`;
}
