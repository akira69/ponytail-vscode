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

export function reportHtml(root: string, report: Report, embedded: boolean) {
  const read = (file: string) => readFileSync(join(root, file), 'utf8');
  const nonce = randomBytes(18).toString('base64');
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'">`;
  const board = report.kind === 'board' ? boardHtml(report.tasks, report.now) : boardHtml([], 0);
  const style = /<style>([\s\S]*?)<\/style>/.exec(board)?.[1];
  if (!style?.includes('.kpis{') || !board.includes('<body>') || !board.includes('<script>')) {
    throw new Error('Ponytail Board markup changed. Review the dashboard adapter.');
  }
  // The Claude view keeps the original layout, script and session calculations intact.
  if (report.kind === 'board' && !embedded) return board;

  const logo = readFileSync(join(root, 'media/ponytail-integration.png')).toString('base64');
  const header = `<header class="pt-head"><div class="pt-brand"><img width="54" height="54" alt="" src="data:image/png;base64,${logo}">Ponytail</div>
    ${embedded ? `<nav class="seg" aria-label="Reports">${['Gain', 'Debt', 'Claude Board'].map((label, index) => {
      const kind = ['gain', 'debt', 'board'][index];
      return `<button data-view="${kind}" aria-pressed="${kind === report.kind}" class="${kind === report.kind ? 'on' : ''}">${label}</button>`;
    }).join('')}</nav>
    <div class="actions">${report.kind === 'debt' ? '<button class="btn" id="refresh">Refresh</button>' : ''}
    <button class="btn" id="export"><svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2v11m-5-5 5 5 5-5M3 13v4h14v-4"/></svg>Export HTML</button></div>` : '<button class="btn" id="appearance">Switch theme</button>'}</header>`;
  const css = `<style nonce="${nonce}">${read('media/reports.css')}</style>`;
  const script = `<script nonce="${nonce}">${read('media/reports.js')}</script>`;
  if (report.kind === 'board') {
    return board.replace('<head>', '<head>' + csp).replace('<style>', `<style nonce="${nonce}">`)
      .replace('<script>', `<script nonce="${nonce}">`).replace('</head>', () => css + '</head>').replace('<body>', () => '<body>' + header)
      .replace('</body>', () => script + '</body>');
  }
  const data = report.kind === 'gain' ? benchmark(read('vscode/skills/ponytail-gain/SKILL.md')) : report;
  const payload = JSON.stringify(data).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="en" data-theme="${embedded ? 'dark' : 'system'}"><head><meta charset="utf-8">${csp}
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>Ponytail · ${report.kind === 'gain' ? 'Gain' : 'Debt'}</title>
    <style nonce="${nonce}">${style}</style>${css}</head><body class="report">${header}<main id="report"></main>
    <script type="application/json" id="report-data">${payload}</script>${script}</body></html>`;
}
