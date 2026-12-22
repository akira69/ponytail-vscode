import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { boardHtml, type Task } from '../upstream/hooks/band/board';
import type { Ledger } from './debt';

export type Report = { kind: 'gain' } | { kind: 'debt'; workspace: string; ledger: Ledger } |
  { kind: 'board'; tasks: Task[]; now: number };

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

export function reportHtml(root: string, report: Report | Dashboard, embedded: boolean, canCombine = false) {
  const read = (file: string) => readFileSync(join(root, file), 'utf8');
  const combined = report.kind === 'dashboard';
  const sessions = combined ? report.board : report.kind === 'board' ? report : undefined;
  const board = sessions ? boardHtml(sessions.tasks, sessions.now) : boardHtml([], 0);
  const style = /<style>([\s\S]*?)<\/style>/.exec(board)?.[1];
  const brand = /<div class="brand">.*?<\/div>/.exec(board)?.[0];
  if (!style?.includes('.kpis{') || !brand || !board.includes('<aside class="side">' + brand) ||
      !board.includes('<main>') || !board.includes('<script>') || !board.includes('id="projects"')) {
    throw new Error('Ponytail Board markup changed. Review the dashboard adapter.');
  }
  if (report.kind === 'board' && !embedded) return board;

  const nonce = randomBytes(18).toString('base64');
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'">`;
  const logo = readFileSync(join(root, 'media/ponytail-integration.png')).toString('base64');
  const current = combined ? 'gain' : report.kind;
  const nav = (Object.keys(titles) as Report['kind'][]).map(kind => {
    if (!embedded && !combined && current !== kind) return '';
    const label = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[kind]}"/></svg>${titles[kind]}`;
    if (!embedded && !combined) return `<span class="nav-item on">${label}</span>`;
    return `<button data-view="${kind}" ${current === kind ? 'aria-current="page" class="nav-item on"' : 'class="nav-item"'}>${label}</button>`;
  }).join('');
  const sidebar = `<div class="brand"><img width="56" height="56" alt="" src="data:image/png;base64,${logo}">Ponytail</div>
    <div class="side-label pt-label">${embedded || combined ? 'Reports' : 'Offline report'}</div><nav aria-label="Reports" class="pt-nav">${nav}</nav>
    ${embedded ? `<div class="pt-actions">
      ${current === 'debt' ? '<button class="btn" id="refresh">Refresh</button>' : ''}
      ${current === 'board' ? '<button class="btn" id="choose">Change ledgers</button>' : ''}
      <button class="btn" id="export">Export HTML</button>
      ${canCombine ? '<button class="btn" id="dashboard">Export dashboard</button>' : ''}</div>` : ''}`;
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
      .replace('<body>', `<body class="pt ${combined ? 'combined' : 'editor'}">`)
      .replace(brand, () => sidebar).replace('<main>', () => content + '<main id="board">')
      .replace('</body>', () => script + '</body>');
  }
  return `<!doctype html><html lang="en" data-theme="${embedded ? 'dark' : 'system'}"><head><meta charset="utf-8">${csp}
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>Ponytail · ${titles[current]}</title>
    <style nonce="${nonce}">${style}</style>${css}</head><body class="pt"><div class="app"><aside class="side">${sidebar}
    ${embedded ? '' : '<button class="btn" id="appearance">Switch theme</button>'}</aside>${content}</div>${script}</body></html>`;
}
