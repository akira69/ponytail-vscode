const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const YAML = require('yaml');

const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('package manifest contributes the expected VS Code resources', () => {
  const manifest = JSON.parse(read('package.json'));

  assert.equal(manifest.main, './dist/extension.js');
  assert.equal(manifest.contributes.chatSkills.length, 7);
    assert.deepEqual(manifest.contributes.chatSkills.map(({ path }) => path).sort(), [
      './vscode/skills/ponytail-audit/SKILL.md',
      './vscode/skills/ponytail-debt/SKILL.md',
      './vscode/skills/ponytail-gain/SKILL.md',
      './vscode/skills/ponytail-help/SKILL.md',
      './vscode/skills/ponytail-review/SKILL.md',
      './vscode/skills/ponytail-task-to-pr/SKILL.md',
      './vscode/skills/ponytail/SKILL.md',
    ]);
    assert.equal(fs.existsSync(path.join(root, 'skills')), false, 'root skills would be auto-discovered by the Agent Plugin');
  assert.equal(manifest.contributes.chatInstructions.length, 3);
  assert.equal(manifest.contributes.chatAgents.length, 2);
  assert.deepEqual(manifest.contributes.chatAgents.map(({ path }) => path).sort(), [
    './vscode/agents/ponytail-researcher.agent.md',
    './vscode/agents/ponytail-reviewer.agent.md',
  ]);
  const pluginAgentDir = path.join(root, 'com.github.copilot/agents');
  assert.ok(!fs.existsSync(pluginAgentDir) || !fs.readdirSync(pluginAgentDir).some((file) => file.endsWith('.agent.md')));
  assert.deepEqual(manifest.contributes.commands.map(({ command }) => command), ['ponytail.setMode', 'ponytail.menu', 'ponytail.gain', 'ponytail.debt', 'ponytail.board']);
  assert.equal(manifest.contributes.icons['ponytail-face-light'].default.fontCharacter, '\\e002');
  const face = manifest.contributes.icons['ponytail-face'];
  assert.equal(face.default.fontCharacter, '\\e001');
  assert.equal(face.default.fontPath, './media/ponytail.woff');
  assert.equal(fs.readFileSync(path.join(root, face.default.fontPath)).toString('ascii', 0, 4), 'wOFF');
  for (const { path: file } of [
    ...manifest.contributes.chatSkills,
    ...manifest.contributes.chatInstructions,
    ...manifest.contributes.chatAgents,
  ]) {
    assert.ok(fs.existsSync(path.join(root, file)), `${file} must exist`);
  }
});

test('extension docs identify and mirror the pinned upstream project', () => {
  const manifest = JSON.parse(read('package.json'));
  const pin = JSON.parse(read('upstream.json'));
  const readme = read('README.md');

  assert.equal(manifest.repository.url, 'https://github.com/akira69/ponytail-vscode.git');
  assert.match(readme, /https:\/\/github\.com\/DietrichGebert\/ponytail/);
  assert.match(readme, /Do not add these two agents manually/);
  assert.match(readme, /Optional Agent Plugin.*adds only the subagent-start hook/s);
  assert.match(readme, /do not install a second copy from the Agent Plugin/);
  assert.match(readme, /update both the extension and Agent Plugin/);
  assert.match(readme, /upstream\.json/);
  assert.doesNotMatch(readme, /\]\(UPSTREAM-README\.md\)/);
  assert.match(readme, /UPSTREAM-README\.md/);
  assert.ok(pin.assets.some(({ source, destination }) => source === 'README.md' && destination === 'UPSTREAM-README.md'));
  assert.match(read('UPSTREAM-README.md'), /<h1 align="center">Ponytail<\/h1>/);
});

test('the GitHub workflow requires explicit invocation', () => {
  const skill = read('vscode/skills/ponytail-task-to-pr/SKILL.md');
  assert.equal(YAML.parse(skill.split('---')[1])['disable-model-invocation'], true);
});

test('packaged core skill disables automatic model invocation', () => {
  assert.match(read('vscode/skills/ponytail/SKILL.md'), /^disable-model-invocation:\s*true$/m);
});

test('each generated instruction explains the VS Code mode controls', () => {
  for (const mode of ['lite', 'full', 'ultra']) {
    const instruction = read(`generated/instructions/ponytail-${mode}.instructions.md`);
    assert.match(instruction, /Ponytail status-bar item or `Ponytail: Set Mode`/);
    assert.match(instruction, /Invoking `\/ponytail lite`, `\/ponytail full`, or `\/ponytail ultra` does not change extension state\./);
  }
});

test('VSIX ignore rules exclude development content but keep runtime and plugin files', () => {
  const ignored = new Set(read('.vscodeignore').split(/\r?\n/).map((line) => line.trim()).filter(Boolean));
  for (const file of [
    'upstream/**', 'scripts/**', '.superpowers/**', '.vscode/**', '.vscode-test/**',
    '.playwright-mcp/**',
    'out/**', 'test/**', 'src/**', 'node_modules/**', '.github/**',
    'docs/**', 'package-lock.json', 'tsconfig.json', 'esbuild.mjs', 'biome.json',
  ]) {
    assert.ok(ignored.has(file), `${file} must be excluded from the VSIX`);
  }
  for (const file of [
    'shared/**', 'hooks/**', 'vscode/skills/**', 'generated/**',
    'com.github.copilot/**', 'README.md', 'LICENSE',
  ]) {
    assert.ok(!ignored.has(file), `${file} must remain eligible for the VSIX`);
  }
  assert.ok(!ignored.has('dist/**'), 'dist/** must remain eligible for the VSIX');
});

test('VSCE selects runtime and plugin files but excludes development and raw upstream content', () => {
  const cliPath = path.join(root, 'node_modules', '@vscode', 'vsce', 'vsce');
  const result = spawnSync(process.execPath, [cliPath, 'ls'], { cwd: root, encoding: 'utf8' });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `vsce ls failed\n${result.stdout}\n${result.stderr}`);
  const listing = result.stdout;
  const files = new Set(listing.split(/\r?\n/).map((line) => line.trim()).filter(Boolean));

  assert.ok(![...files].some((file) => file.startsWith('.playwright-mcp/')), 'browser previews must not be packaged');
  assert.ok(![...files].some((file) => file.startsWith('skills/')), 'plugin-discoverable skills must not be packaged at the repository root');
  for (const file of [
    'LICENSE', 'README.md', 'shared/mode-state.cjs',
    'media/ponytail.woff', 'media/reports.css', 'media/reports.js', 'media/ponytail-integration.png',
    'hooks/ponytail-config.js', 'hooks/ponytail-instructions.js',
    'hooks/vscode-ponytail-instructions.js',
    'UPSTREAM-README.md', 'vscode/skills/ponytail-task-to-pr/SKILL.md',
    'vscode/skills/ponytail/SKILL.md', 'generated/instructions/ponytail-full.instructions.md',
    'com.github.copilot/hooks/subagent-start.cjs',
    'vscode/agents/ponytail-reviewer.agent.md',
  ]) {
    assert.ok(files.has(file), `${file} must be selected for the VSIX`);
  }
  for (const file of [
    'test/unit/package-contents.test.cjs', 'src/extension.ts',
    'scripts/prepare-skills.cjs', 'upstream/skills/ponytail/SKILL.md',
  ]) {
    assert.ok(!files.has(file), `${file} must not be selected for the VSIX`);
  }
});

test('.gitignore excludes generated superpowers state', () => {
  const ignored = read('.gitignore').split(/\r?\n/).map((line) => line.trim());
  assert.ok(ignored.includes('.superpowers/'));
});

test('plugin hook commands resolve to files in the plugin source', () => {
  const hooks = JSON.parse(read('com.github.copilot/hooks/hooks.json')).hooks;
  for (const entries of Object.values(hooks)) {
    for (const { command } of entries) {
      const match = /\$\{PLUGIN_ROOT\}\/([^"\s]+)/.exec(command);
      assert.ok(match, `${command} must use a plugin-root path`);
      assert.ok(fs.existsSync(path.join(root, match[1])), `${match[1]} must exist`);
    }
  }
});

test('upstream updater opens a review PR without publishing or merging', () => {
  const workflow = YAML.parse(read('.github/workflows/upstream-update.yml'));
  const steps = Object.values(workflow.jobs).flatMap(({ steps = [] }) => steps);
  const actions = steps.flatMap(({ uses, run }) => [uses, run].filter(Boolean)).join('\n');

  assert.doesNotMatch(actions, /^\s*uses:\s*[^\n]*(?:publish|merge)/im);
  assert.doesNotMatch(actions, /\b(?:npm|vsce)\s+publish\b|\bgh\s+pr\s+merge\b|\bgit\s+merge\b/i);
  assert.match(actions, /git apply[^\n]*--include=UPSTREAM-README\.md/);
});

test('Marketplace publishing requires a verified VSIX on a stable release or explicit manual request', () => {
  const workflow = YAML.parse(read('.github/workflows/publish.yml'));
  const signal = YAML.parse(read('.github/workflows/marketplace-release.yml'));
  assert.deepEqual(signal.on, { release: { types: ['published'] } });
  assert.deepEqual(signal.permissions, {});
  assert.match(signal.jobs.stable.if, /!github.event.release.prerelease/);
  assert.deepEqual(workflow.on.workflow_run, { workflows: [signal.name], types: ['completed'] });
  assert.deepEqual(Object.keys(workflow.on), ['workflow_run', 'workflow_dispatch']);
  const { publish } = workflow.on.workflow_dispatch.inputs;
  assert.equal(publish.type, 'boolean');
  assert.equal(publish.default, false);

  const { release } = workflow.jobs;
  assert.ok(release.if.includes("github.repository == 'akira69/ponytail-vscode' && github.ref == 'refs/heads/main'"));
  assert.ok(release.if.includes("github.event.workflow_run.conclusion == 'success'"));
  assert.ok(release.if.includes("github.event.workflow_run.event == 'release'"));
  const guard = release.steps.find(({ run }) => run?.includes('merge-base')).run;
  assert.ok(guard.includes('test "$RUN_SHA" = "$commit"'));
  assert.ok(guard.includes('.draft == false and .prerelease == false'));
  assert.equal(release.environment, 'marketplace');
  assert.deepEqual(release.permissions, { contents: 'read', 'id-token': 'write' });
  assert.match(release.env.VSIX_SHA256, /^[a-f0-9]{64}$/);
  const { steps } = release;
  for (const { uses } of steps.filter((step) => step.uses)) {
    assert.match(uses, /@[a-f0-9]{40}$/);
  }
  const verify = steps.findIndex(({ run }) => run?.includes('sha256sum --check'));
  const setup = steps.findIndex(({ run }) => run === 'npm rebuild @vscode/vsce-sign');
  assert.ok(setup >= 0 && setup < verify);
  assert.match(steps[verify].run, /vsce generate-manifest --packagePath release\.vsix/);
  const submissions = steps.filter(({ run }) => run?.includes('vsce publish'));
  assert.equal(submissions.length, 1);
  assert.ok(verify >= 0 && verify < steps.indexOf(submissions[0]));
  assert.equal(submissions[0].if, "github.event_name == 'workflow_run' || inputs.publish");
  assert.equal(submissions[0].run, 'node_modules/.bin/vsce publish --oidc --packagePath release.vsix');
});

test('extension CI waits for unit tests and packages the compiled output after extension tests', () => {
  const workflow = YAML.parse(read('.github/workflows/ci.yml'));
  const unitSteps = workflow.jobs['unit-tests'].steps.map(({ run }) => run).filter(Boolean);
  const job = workflow.jobs['extension-tests'];
  const steps = job.steps.map(({ run }) => run).filter(Boolean);
  const pluginCommands = unitSteps.filter((run) => run.includes('check:plugin'));
  const auditCommands = unitSteps.filter((run) => run.startsWith('npm audit '));
  const pluginCheckIndex = unitSteps.indexOf('npm run check:plugin');
  const unitTestIndex = unitSteps.indexOf('npm run test:unit');
  const extensionTestIndex = steps.indexOf('xvfb-run -a npm run test:extension');
  const packageIndex = steps.indexOf('npm exec -- vsce package');
  const packageCommands = steps.filter((run) => run.includes('vsce package'));

  assert.ok([].concat(job.needs || []).includes('unit-tests'));
  assert.deepEqual(pluginCommands, ['npm run check:plugin'], 'unit-tests must run the plugin check exactly once as a standalone command');
  assert.deepEqual(auditCommands, [
    'npm audit --omit=dev --audit-level=moderate',
    'npm audit --audit-level=high',
  ], 'CI must block production moderate advisories and high-severity advisories across all dependencies');
  assert.ok(pluginCheckIndex >= 0, 'unit-tests must run the plugin check');
  assert.ok(unitTestIndex > pluginCheckIndex, 'the plugin check must run before unit tests');
  assert.ok(!steps.some((run) => run.includes('check:plugin')), 'extension-tests must not repeat the plugin check');
  assert.ok(extensionTestIndex >= 0, 'extension-tests must run the extension tests');
  assert.deepEqual(packageCommands, ['npm exec -- vsce package'], 'extension-tests must run exactly one standalone VSIX packaging command');
  assert.ok(packageIndex > extensionTestIndex, 'packaging must happen after extension tests');
  assert.ok(!steps.some((run) => /\bnpm\s+run\s+package(?::[\w-]+)?(?:\s|$)/.test(run)), 'CI must not invoke a package script in extension-tests');
  assert.ok(!steps.some((run) => /\bnpm\s+run\s+compile(?::[\w-]+)?(?:\s|$)/.test(run)), 'CI must not add a separate compile step in extension-tests');
});
