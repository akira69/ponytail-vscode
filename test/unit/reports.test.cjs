const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const bundled = require('../bundled.cjs');
const root = path.resolve(__dirname, '../..');

const { scanDebt } = bundled('src/debt.ts');
const { reportHtml, benchmark } = bundled('src/page.ts');
const { copilotUsage, repositoryKey } = bundled('src/copilot.ts');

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

test('Debt follows Git case matching in either direction', async t => {
  const dir = fixture(t);
  const git = (...args) => require('node:child_process').execFileSync('git', ['-C',dir,...args]);
  git('init','-q');
  fs.mkdirSync(path.join(dir,'Build'));
  fs.writeFileSync(path.join(dir,'Build','main.py'), '# shortcut: locally');
  fs.writeFileSync(path.join(dir,'.gitignore'), 'build/\n');
  for (const ignoreCase of [false,true]) {
    git('config','core.ignoreCase',String(ignoreCase));
    const result = await scanDebt(dir, () => false);
    assert.equal(result.rows.length, ignoreCase ? 0 : 1);
  }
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


test('all editor reports share one sidebar and only offer a combined export when ready', () => {
  for (const report of [{kind:'gain'}, {kind:'debt',workspace:'test',ledger:{rows:[],scanned:0}}, {kind:'board',tasks:[],now:123}]) {
    const html = reportHtml(root, report, true);
    assert.equal(html.match(/<aside class="side">/g)?.length, 1);
    assert.equal(html.match(/data-view="/g)?.length, 3);
    assert.ok(html.includes('data-view="' + report.kind + '" aria-current="page"'));
    assert.match(html, /<button class="nav-item" id="export"><svg[^>]*aria-hidden="true".*<\/svg>Export HTML<\/button>/);
    assert.ok(!html.includes('id="dashboard"'));
    assert.match(reportHtml(root, report, true, true), /<button class="nav-item" id="dashboard">.*Export dashboard<\/button>/);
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

function call(id, attributes = {}) {
  return {
    traceId: 'trace', spanId: id, startTime: 1735776000000, endTime: 1735776001000,
    attributes: {'gen_ai.operation.name':'chat', 'gen_ai.usage.input_tokens':100,
      'gen_ai.usage.output_tokens':20, 'gen_ai.response.model':'gpt-5', ...attributes},
  };
}

test('Copilot counts unique chat calls, using parent spans only to group conversations', () => {
  const one = call('a', {'github.copilot.nano_aiu':1250000000, 'gen_ai.input.messages':'private input'});
  const two = {...call('b', {'gen_ai.conversation.id':'private id','github.copilot.nano_aiu': '250000000'}),
    traceId:'other', startTime:[1735776000,0], endTime:[1735776001,0]};
  const parent = call('c', {'gen_ai.operation.name':'invoke_agent','gen_ai.conversation.id':'private id'});
  const result = copilotUsage([one,one,two,parent].map(x=>JSON.stringify(x)).join('\n'));
  assert.equal(result.tasks.length,1);
  const [session] = result.tasks;
  assert.equal(session.tokens,240);
  assert.equal(session.cost,1.5);
  assert.equal(session.agentMinutes,2/60);
  assert.equal(session.turns,2);
  assert.doesNotMatch(JSON.stringify(result),/private|trace/);
});

test('nested conversations use the nearest parent regardless of completion order', () => {
  const invoke = (id,conversation) => call(id,{'gen_ai.operation.name':'invoke_agent','gen_ai.conversation.id':conversation});
  const records = [
    {...call('a',{'github.copilot.nano_aiu':1000000000}),parentSpanId:'root'},
    {...call('b'),parentSpanId:'tool'},
    {traceId:'trace',spanId:'tool',parentSpanContext:{spanId:'child'}},
    {...invoke('child','second'),parentSpanId:'root'},invoke('root','first'),
  ];
  for (const order of [records, records.toReversed()]) {
    const {tasks} = copilotUsage(order.map(x=>JSON.stringify(x)).join('\n'));
    assert.deepEqual(tasks.map(t=>[t.turns,t.tokens,t.cost]).sort((a,b)=>b[2]-a[2]), [[1,120,1],[1,120,null]]);
  }
});

test('incomplete or cyclic ancestry uses only an unambiguous trace fallback', () => {
  const records = [call('a',{'gen_ai.conversation.id':'one'}),{...call('b'),parentSpanId:'b'}];
  const parse = () => copilotUsage(records.map(x=>JSON.stringify(x)).join('\n')).tasks;
  assert.equal(parse()[0].turns,2);
  records.push(call('c',{'gen_ai.conversation.id':'two'}));
  assert.equal(parse().length,3);
});

test('Copilot handles incomplete appends, missing counters, unrelated events and missing credits', () => {
  const valid = call('a');
  const invalid = call('b', {'gen_ai.usage.output_tokens': -1});
  const result = copilotUsage([valid,invalid, null, {type:'metric'}, call('c', {'github.copilot.nano_aiu': 100})]
    .map(x=>JSON.stringify(x)).join('\n')+'\n{"unfinished"');
  assert.equal(result.tasks[0].tokens,240);
  assert.equal(result.tasks[0].cost,null);
  assert.equal(result.skipped,2);
  assert.equal(copilotUsage('').tasks.length,0);
});

test('Sessions uses the pinned renderer with Copilot labels and a static offline snapshot', () => {
  const usage = copilotUsage(JSON.stringify(call('a',{'gen_ai.input.messages':'private input'})));
  const data = {kind:'board', ...usage, now:new Date(2026, 11, 22, 12).getTime()};
  for (const embedded of [false,true]) {
    const html = reportHtml(root,data,embedded);
    for (const text of ['id="board-data"','id="share"','id="stream"','Known AI credits','VS Code Copilot','All models']) {
      assert.ok(html.includes(text),text);
    }
    assert.equal(html.includes('Change usage file'),embedded);
    assert.equal(html.includes('Auto-refresh'),embedded);
    assert.match(html, /Local board<br>2026-12-22/);
    assert.ok(!html.includes('private input') && !html.includes('Claude Code') && !html.includes('Known cost'));
    assert.match(html,/\bCredits<\/th>/);
  }
});

test('project scope counts only unambiguous repository matches, including late agent spans', () => {
  const key = repositoryKey('git@github.com:team/App.git');
  assert.equal(key, 'github.com/team/app');
  assert.equal(repositoryKey('https://github.com/Team/app/'), key);
  assert.equal(repositoryKey('ssh://git@github.com/team/App.git'), key);
  assert.equal(repositoryKey('git@GitHub.com:Team/App.git'), key);
  assert.equal(repositoryKey('ssh://git@EXAMPLE.org/Team/app.git'), 'example.org/Team/app');
  assert.notEqual(repositoryKey('https://github.com/elsewhere/app'), key);
  const rows = ['one','two','unknown','conflict','legacy'].map(traceId =>
    ({...call('chat', {'gen_ai.conversation.id':'shared'}), traceId}));
  const agent = (traceId, repo, field = 'github.copilot.git.repository') =>
    ({traceId, spanId:repo, attributes:{[field]:'https://github.com/'+repo}});
  rows.push(agent('one','team/app'),agent('two','elsewhere/app'),agent('conflict','team/app'),
    agent('conflict','elsewhere/app'),agent('legacy','team/app','copilot_chat.repo.remote_url'));
  for (const records of [rows, rows.toReversed()]) {
    const text = records.map(row=>JSON.stringify(row)).join('\n');
    assert.equal(copilotUsage(text,key).tasks[0].tokens,240);
    assert.equal(copilotUsage(text).tasks[0].tokens,600);
    assert.deepEqual(copilotUsage(text,'').tasks,[]);
    assert.doesNotMatch(JSON.stringify(copilotUsage(text,key)), /github|team|shared/);
  }
  for (const [current,legacy] of [['team/app','other/app'],['other/app','team/app'],['team/app','team/app']]) {
    const span = call('dual', {
      'github.copilot.git.repository':'https://github.com/'+current,
      'copilot_chat.repo.remote_url':'git@GitHub.com:'+legacy+'.git',
    });
    assert.equal(copilotUsage(JSON.stringify(span), key).tasks.length, current === legacy ? 1 : 0);
  }
});

test('Sessions detects user exporters, filters before export and keeps manual overrides', async t => {
  const project = fixture(t);
  const file = path.resolve('private.jsonl');
  const override = path.resolve('manual.jsonl');
  const settings = {enabled:true,exporterType:'file',outfile:file};
  const configs = {'chat.agentHost.otel':settings};
  const commands = new Map(), opened = [], reads = [], errors = [], updates = [];
  let receive, close, tick, exported, choices, pick = 0, version = 1;
  const panel = {
    webview:{onDidReceiveMessage(fn) { receive = fn; }, postMessage(data) { updates.push(data); }},
    onDidDispose(fn) { close = fn; }, reveal() {},
  };
  const remotes = [];
  let scanned = false, remote = 'git@github.com:team/app.git';
  const api = {
    state:'uninitialized',
    onDidChangeState(done) {
      queueMicrotask(()=>{ scanned=true; api.state='initialized'; done(); });
      return {dispose() {}};
    },
    getRepository:()=>scanned ? {
      state:{remotes},
      async status() { if (remote) remotes.push({name:'origin',fetchUrl:remote}); },
    } : null,
  };
  const git = {getAPI:()=>api};
  const vscode = {
    env:{}, Uri:{file:fsPath=>({fsPath})}, FileType:{File:1}, ExtensionKind:{Workspace:2},
    extensions:{getExtension:()=>({activate:async()=>git})},
    commands:{registerCommand(name,fn) {commands.set(name,fn);}},
    ViewColumn:{Active:1}, ProgressLocation:{Notification:1},
    window:{
      withProgress:(_,run)=>run({}, {isCancellationRequested:false}),
      createWebviewPanel:()=>panel, showErrorMessage:message=>errors.push(message), showInformationMessage() {},
      showOpenDialog:async options=>{ opened.push(options.title); return [{fsPath:override}]; },
      showQuickPick:async items=>{ choices=items; return items[pick]; },
      showSaveDialog:async()=>({path:'snapshot.html'}),
    },
    workspace:{
      workspaceFolders:[{uri:{scheme:'file',fsPath:project},name:'app'}], onDidChangeWorkspaceFolders() {},
      getConfiguration:section=>({inspect:key=>({globalValue:configs[section]?.[key],workspaceValue:settings[key]})}),
      fs:{
        async stat(uri) {
          if (uri.fsPath.endsWith('missing.jsonl')) throw Error('missing');
          return {type:1,size:330,mtime:version};
        },
        async readFile(uri) {
          reads.push(uri.fsPath);
          return Buffer.from([
            call('a',{'github.copilot.git.repository':'https://github.com/team/app','gen_ai.usage.input_tokens':version}),
            {...call('b',{'gen_ai.response.model':'other-project-model','github.copilot.git.repository':'https://github.com/team/other'}),traceId:'other'},
          ].map(row=>JSON.stringify(row)).join('\n'));
        },
        async writeFile(_, bytes) { exported = bytes.toString(); },
      },
    },
  };
  t.mock.method(global,'setInterval',fn=>{tick=fn;});
  const { registerReports } = bundled('src/reports.ts', name => name === 'vscode' ? vscode : require(name));
  registerReports({extensionPath:root,subscriptions:[],extension:{extensionKind:2}});
  const open = commands.get('ponytail.board');
  await open();
  assert.deepEqual(reads,[file]);
  assert.equal(opened.length,0);
  assert.match(panel.webview.html,/id="scope"[^>]*>.*All projects/);
  assert.doesNotMatch(panel.webview.html,/other-project-model|private\.jsonl|team\/app/);
  await receive('scope');
  assert.match(panel.webview.html,/other-project-model/);
  assert.match(panel.webview.html,/id="scope"[^>]*>.*Current project/);
  await receive('choose');
  await open();
  assert.equal(reads.at(-1),override);
  assert.match(panel.webview.html,/"scope":"all"/);
  assert.match(panel.webview.html,/other-project-model/);
  await receive('scope');
  await receive('gain');
  version++;
  await tick();
  await receive('board');
  await receive('export');
  assert.match(exported,/"tokens":22/);
  assert.doesNotMatch(exported,/other-project-model|id="scope"/);
  assert.equal(opened.length,1);
  await receive('debt');
  const saveDialog = vscode.window.showSaveDialog;
  vscode.window.showSaveDialog = () => {
    remotes[0].fetchUrl = 'git@github.com:team/other.git';
    return saveDialog();
  };
  exported = undefined;
  await receive('dashboard');
  assert.match(errors.shift(),/Git remote changed/);
  assert.equal(exported,undefined);
  vscode.window.showSaveDialog = saveDialog;
  await receive('board');
  await receive('export');
  assert.match(errors.shift(),/Git remote changed/);
  assert.equal(exported,undefined);
  await tick(); // The usage file did not change.
  assert.deepEqual(updates.at(-1).tasks.map(task=>task.project),['other-project-model']);
  await receive('export');
  assert.match(exported,/other-project-model/);
  assert.doesNotMatch(exported,/"tokens":22/);
  remotes[0].fetchUrl = remote;
  const read = vscode.workspace.fs.readFile;
  vscode.workspace.fs.readFile = async()=>{throw Error('offline');};
  await tick();
  assert.match(errors.shift(),/offline/);
  assert.deepEqual(updates.at(-1).tasks,[]);
  await receive('dashboard');
  assert.doesNotMatch(exported,/other-project-model/);
  vscode.workspace.fs.readFile = read;
  await tick();
  assert.equal(updates.at(-1).tasks[0].tokens,22);
  close();

  delete configs['chat.agentHost.otel'];
  await open();
  assert.equal(reads.at(-1),override,'workspace settings cannot select a file');
  close();
  configs['github.copilot.chat.otel'] = {...settings,outfile:path.resolve('missing.jsonl')};
  await open();
  assert.match(opened.at(-1),/Could not load/);
  close();
  configs['chat.agentHost.otel'] = settings;
  await open();
  assert.equal(choices.length,3);
  assert.equal(reads.at(-1),file);
  close();
  delete configs['chat.agentHost.otel'];
  configs['github.copilot.chat.otel'] = settings;
  vscode.env.remoteName = 'ssh-remote';
  pick = -1;
  const before = reads.length;
  await open();
  assert.equal(choices.length,2);
  assert.equal(reads.length,before,'remote selection was cancelled');
  pick = 0;
  remote = undefined;
  remotes.length = 0;
  await open();
  assert.match(panel.webview.html,/"scope":"unavailable"/);
  assert.doesNotMatch(panel.webview.html,/other-project-model/);
  version++;
  await tick();
  assert.equal(reads.length,before,'no file reads while Git has no remote');
  remotes.push({name:'origin',fetchUrl:'git@GitHub.com:Team/App.git'});
  await tick();
  assert.match(panel.webview.html,/"scope":"project"/);
  assert.match(panel.webview.html,/"tokens":23/);
  remotes.length = 0;
  await tick();
  assert.match(panel.webview.html,/"scope":"unavailable"/);
  await receive('scope');
  assert.match(panel.webview.html,/other-project-model/);
  assert.deepEqual(errors,[]);
  close();
});

test('Sessions polls the selected remote URI and ignores late replies after closing', async t => {
  const uri = {scheme:'vscode-remote',authority:'ssh-remote+devbox',path:'/workspace/test.jsonl'};
  const commands = new Map();
  const messages = [];
  let tick, close, receive, reads = 0, version = 1, finish;
  const panel = {
    webview: {
      onDidReceiveMessage(handler) { receive = handler; },
      async postMessage(data) { messages.push(data); },
    },
    onDidDispose(handler) { close = handler; },
    reveal() {},
  };
  const vscode = {
    commands:{ registerCommand(name,handler) { commands.set(name,handler); } },
    window:{ showOpenDialog:async () => [uri], createWebviewPanel:()=>panel, showErrorMessage:assert.fail },
    ViewColumn:{Active:1}, FileType:{File:1},
    workspace:{
      getConfiguration:()=>({inspect:()=>undefined}),
      onDidChangeWorkspaceFolders() {},
      fs:{
        async stat(file) { assert.equal(file,uri); return {type:1,size:512,mtime:version}; },
        async readFile(file) {
          assert.equal(file,uri);
          reads++;
          if (version === 3) await new Promise(resolve=>{finish=resolve;});
          return Buffer.from(JSON.stringify(call('a',{'gen_ai.usage.input_tokens':Math.floor(version) * 100})));
        },
      },
    },
  };
  const { registerReports } = bundled('src/reports.ts', name => name === 'vscode' ? vscode : require(name));
  const timer = {};
  t.mock.method(global,'setInterval',(callback,delay)=>{assert.equal(delay,3000);tick=callback;return timer;});
  const clear = t.mock.method(global,'clearInterval',handle=>assert.equal(handle,timer));
  registerReports({extensionPath:root,subscriptions:[]});
  await commands.get('ponytail.board')();
  await receive('ready');
  assert.equal(messages[0].tasks[0].tokens,120);
  await tick();
  assert.equal(reads,1);
  version++;
  await tick();
  assert.equal(messages[1].tasks[0].tokens,220);
  version = 2.5;
  await tick();
  assert.equal(messages.length,2);
  version = 3;
  const pending = tick();
  await new Promise(resolve=>setImmediate(resolve));
  close();
  finish();
  await pending;
  assert.equal(messages.length,2);
  assert.equal(clear.mock.callCount(),1);
});
