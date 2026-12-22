const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '../..');

function bundled(entry) {
  const { outputFiles } = buildSync({ entryPoints: [entry], write: false, bundle: true, platform: 'node', format: 'cjs' });
  const result = { exports: {} };
  require('node:vm').runInThisContext('(function(module, require){' + outputFiles[0].text + '\n})')(result, require);
  return result.exports;
}
const { scanDebt } = bundled('src/debt.ts');
const { reportHtml, benchmark } = bundled('src/page.ts');
const { tasksFrom, boardHtml } = bundled('upstream/hooks/band/board.ts');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-reports-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('debt honors nested ignores, negation, comments, line numbers and binary exclusions', async t => {
  const dir = fixture(t);
  fs.mkdirSync(path.join(dir, 'files'));
  const note = '# shortcut: ignore me';
  for (const [file, content] of Object.entries({
    '.gitignore': '*.tmp\n',
    'files/.gitignore': '!keep.tmp\nignored.py',
    'files/ignored.py': note,
    'files/other.tmp': note,
    'binary.dat': '\0\n' + note,
    'files/keep.tmp': 'shortcut: plain text\r\n# shortcut: local only, switch at two nodes',
    'queue.js': 'go(); // ponytail: no retries\n/* shortcut: cache; evict after 5m */',
  })) fs.writeFileSync(path.join(dir, file), content);
  const result = await scanDebt(dir, () => false);
  assert.deepEqual(result.rows, [
    {file: 'files/keep.tmp', line: 2, limit: 'local only', trigger: 'switch at two nodes'},
    {file: 'queue.js', line: 1, limit: 'no retries', trigger: ''},
    {file: 'queue.js', line: 2, limit: 'cache', trigger: 'evict after 5m'},
  ]);
  assert.equal(result.scanned, 2);
  assert.equal((await scanDebt(dir, () => true)).scanned, 0);
});

test('debt bounds large scans and marks partial results', async t => {
  const dir = fixture(t);
  fs.writeFileSync(path.join(dir, 'huge'), Buffer.alloc(2 * 1024 * 1024 + 1));
  assert.equal((await scanDebt(dir, () => false)).skipped, 1);
  fs.writeFileSync(path.join(dir, 'markers'), '// shortcut: local only\n'.repeat(2001));
  const result = await scanDebt(dir, () => false);
  assert.equal(result.truncated, true);
  assert.equal(result.rows.length, 2000);
});

test('an unreadable subtree leaves accessible siblings in the ledger', async t => {
  const dir = fixture(t);
  fs.mkdirSync(path.join(dir, 'locked'));
  fs.writeFileSync(path.join(dir, 'other.js'), '// shortcut: single process');
  const promises = require('node:fs/promises');
  const readdir = promises.readdir;
  t.mock.method(promises, 'readdir', async (file, opts) => {
    if (path.basename(file) === 'locked') throw Object.assign(new Error('Denied'), { code: 'EACCES' });
    return readdir(file, opts);
  });
  const result = await scanDebt(dir, () => false);
  assert.equal(result.skipped, 1);
  assert.deepEqual(result.rows.map(row => row.file), ['other.js']);
});

test('Gain reads the pinned scoreboard and requires review if its format drifts', () => {
  const source = fs.readFileSync('vscode/skills/ponytail-gain/SKILL.md', 'utf8');
  assert.deepEqual(benchmark(source).savings.map(m => m.saved), [53, 45, 26, 41]);
  assert.throws(() => benchmark(source.replace('Output tokens', 'Units')), /scoreboard/);
  const html = reportHtml(root, {kind:'gain'}, true);
  assert.match(html, /data:image\/png;base64,/);
  assert.match(html, /Export HTML/);
  assert.match(html, /Content-Security-Policy/);
});

test('HTML export embeds only the selected dataset and safely represents comment text', () => {
  const text = '</script><b>literal</b>';
  const html = reportHtml(root, {kind:'debt', workspace:text, ledger:{rows:[{file:text,line:1,limit:text,trigger:''}]}}, false);
  assert.ok(!html.includes(text));
  assert.ok(!html.includes('Export HTML'));
  const data = JSON.parse(html.match(/id="report-data">(.+?)<\/script>/)[1]);
  assert.equal(data.ledger.rows[0].limit, text);
  assert.doesNotMatch(html, /<script[^>]+src=/);
});

test('Claude export is the unmodified pinned Board and VS Code adds report controls', () => {
  const tasks = tasksFrom('key,cost_usd,started,turns,agent_minutes,tokens_total,name,project\na,0.5,2026-10-02,2,10,40,"a, b",example');
  assert.equal(tasks[0].name, 'a, b');
  const data = {kind:'board', tasks, now:12345};
  assert.equal(reportHtml(root, data, false), boardHtml(tasks, data.now));
  const html = reportHtml(root, data, true);
  for (const value of ['id="board-data"', 'id="share"', 'id="stream"', 'data-view="debt"', '<script nonce=']) {
    assert.ok(html.includes(value), value);
  }
});

test('all editor reports share one sidebar and only offer a combined export when ready', () => {
  for (const report of [{kind:'gain'}, {kind:'debt',workspace:'test',ledger:{rows:[],scanned:0}}, {kind:'board',tasks:[],now:123}]) {
    const html = reportHtml(root, report, true);
    assert.equal(html.match(/<aside class="side">/g)?.length, 1);
    assert.equal(html.match(/data-view="/g)?.length, 3);
    assert.ok(html.includes('data-view="' + report.kind + '" aria-current="page"'));
    assert.ok(!html.includes('id="dashboard"'));
    assert.ok(reportHtml(root, report, true, true).includes('id="dashboard"'));
    assert.equal(html.includes('id="projects"'), report.kind === 'board');
  }
});

test('combined offline dashboard includes both selected datasets and no editor actions', () => {
  const debt = {kind:'debt',workspace:'demo',ledger:{rows:[],scanned:1}};
  const board = {kind:'board',now:123,tasks:[]};
  const html = reportHtml(root, {kind:'dashboard',debt,board}, false);
  assert.equal(html.match(/data-view="/g)?.length, 3);
  assert.match(html, /id="board-data"/);
  assert.match(html, /id="projects"/);
  assert.ok(html.includes("</svg>Sessions</button>"));
  assert.ok(html.includes('<div class="crumb">Sessions /'));
  assert.ok(!html.includes("Claude Board"));
  assert.match(html, /id="report-data"/);
  assert.match(html, /"workspace":"demo"/);
  assert.match(html, /"savings"/);
  assert.doesNotMatch(html, / style="/);
  assert.match(html, /fill="white" fill-rule="nonzero"/);
  assert.doesNotMatch(html, /id="(?:export|refresh|dashboard)"|<script[^>]+src=/);
  assert.doesNotMatch(reportHtml(root, debt, false), /id="board-data"|"savings"|data-view="/);
});
