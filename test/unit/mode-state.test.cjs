const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const crypto = require('node:crypto');
const { getEffectiveMode, readMode, writeMode } = require('../../shared/mode-state.cjs');

function setup(t, home, defaultMode) {
  const keys = ['CLAUDE_CONFIG_DIR', 'XDG_CONFIG_HOME', 'PONYTAIL_DEFAULT_MODE'];
  const previous = new Map(keys.map((key) => [key, process.env[key]]));
  process.env.CLAUDE_CONFIG_DIR = path.join(home, '.claude');
  process.env.XDG_CONFIG_HOME = path.join(home, 'config');
  if (defaultMode === undefined) delete process.env.PONYTAIL_DEFAULT_MODE;
  else process.env.PONYTAIL_DEFAULT_MODE = defaultMode;
  t.after(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(home, { recursive: true, force: true });
  });
  return { stateDir: process.env.CLAUDE_CONFIG_DIR, configDir: process.env.XDG_CONFIG_HOME };
}

test('writes the workspace hash and shared Ponytail state', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ponytail-home-'));
  const { stateDir } = setup(t, home);
  const workspace = path.join(home, 'repo');
  const hash = crypto.createHash('sha256').update(path.normalize(workspace)).digest('hex');
  writeMode('ultra', workspace);
  assert.equal(readMode(workspace), 'ultra');
  assert.equal(fs.readFileSync(path.join(stateDir, 'ponytail-modes', hash), 'utf8'), 'ultra');
  assert.equal(fs.readFileSync(path.join(stateDir, '.ponytail-active'), 'utf8'), 'ultra');
});

test('legacy trailing-separator flags still work until a canonical mode is saved', t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ponytail-home-'));
  const { stateDir } = setup(t, home);
  const root = path.join(home, 'repo');
  const hash = crypto.createHash('sha256').update(root + path.sep).digest('hex');
  fs.mkdirSync(path.join(stateDir, 'ponytail-modes'), { recursive:true });
  fs.writeFileSync(path.join(stateDir, 'ponytail-modes', hash), 'off');
  assert.equal(readMode(root), 'off');
  writeMode('ultra', root + path.sep);
  assert.equal(readMode(root), 'ultra');
  assert.equal(readMode(root + path.sep), 'ultra');
});

test('does not leak mode between workspace roots', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ponytail-home-'));
  setup(t, home);
  writeMode('lite', path.join(home, 'one'));
  writeMode('full', path.join(home, 'two'));
  assert.equal(readMode(path.join(home, 'one')), 'lite');
  assert.equal(readMode(path.join(home, 'two')), 'full');
});

test('reads shared state without a workspace root', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ponytail-home-'));
  setup(t, home);
  writeMode('off');
  assert.equal(readMode(), 'off');
});

test('ignores oversized flags and session-only modes', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ponytail-home-'));
  const { stateDir } = setup(t, home, 'lite');
  writeMode('full');
  for (const value of ['review', 'off'.padEnd(65)]) {
    fs.writeFileSync(path.join(stateDir, '.ponytail-active'), value);
    assert.equal(getEffectiveMode(), 'lite');
  }
});

test('a failed workspace save leaves the shared mode unchanged', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ponytail-home-'));
  const { stateDir } = setup(t, home);
  writeMode('off');
  fs.writeFileSync(path.join(stateDir, 'ponytail-modes'), 'occupied');
  assert.throws(() => writeMode('lite', path.join(home, 'repo')));
  assert.equal(readMode(), 'off');
});

test('readers with an open flag see the previous complete mode on replacement', { skip: process.platform === 'win32' }, (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ponytail-home-'));
  const { stateDir } = setup(t, home);
  writeMode('ultra');
  const reader = fs.openSync(path.join(stateDir, '.ponytail-active'), 'r');
  try {
    writeMode('off');
    assert.equal(fs.readFileSync(reader, 'utf8'), 'ultra');
    assert.equal(readMode(), 'off');
  } finally {
    fs.closeSync(reader);
  }
});

test('overwrites hidden Windows state files without removing their hidden attribute', { skip: process.platform !== 'win32' }, (t) => {
  const { execFileSync } = require('node:child_process');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ponytail-home-'));
  const { stateDir } = setup(t, home);
  const workspace = path.join(home, 'repo');
  const hash = crypto.createHash('sha256').update(path.normalize(workspace)).digest('hex');
  writeMode('ultra', workspace);
  const files = [path.join(stateDir, '.ponytail-active'), path.join(stateDir, 'ponytail-modes', hash)];
  for (const file of files) execFileSync('attrib.exe', ['+H', file]);
  t.after(() => {
    for (const file of files) if (fs.existsSync(file)) execFileSync('attrib.exe', ['-H', file]);
  });
  writeMode('off', workspace);
  assert.equal(readMode(), 'off');
  assert.equal(readMode(workspace), 'off');
  for (const file of files) assert.match(execFileSync('attrib.exe', [file], { encoding: 'utf8' }), /H/);
});

test('rejects invalid writes without changing existing workspace state', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ponytail-home-'));
  setup(t, home);
  const workspace = path.join(home, 'repo');
  writeMode('lite', workspace);
  assert.throws(() => writeMode('review', workspace), /Invalid Ponytail mode/);
  assert.equal(readMode(workspace), 'lite');
});

test('uses the environment default before a BOM-prefixed config', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ponytail-home-'));
  const { configDir } = setup(t, home, 'lite');
  fs.mkdirSync(path.join(configDir, 'ponytail'), { recursive: true });
  fs.writeFileSync(path.join(configDir, 'ponytail', 'config.json'), '\uFEFF{"defaultMode":"ultra"}');
  assert.equal(getEffectiveMode(path.join(home, 'repo')), 'lite');
  process.env.PONYTAIL_DEFAULT_MODE = 'invalid';
  assert.equal(getEffectiveMode(path.join(home, 'repo')), 'ultra');
});

test('ignores invalid persisted mode and falls back to the configured mode', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ponytail-home-'));
  const { stateDir, configDir } = setup(t, home, 'invalid');
  fs.mkdirSync(path.join(configDir, 'ponytail'), { recursive: true });
  fs.writeFileSync(path.join(configDir, 'ponytail', 'config.json'), '{"defaultMode":"ultra"}');
  writeMode('full', path.join(home, 'repo'));
  const hash = crypto.createHash('sha256').update(path.normalize(path.join(home, 'repo'))).digest('hex');
  fs.writeFileSync(path.join(stateDir, 'ponytail-modes', hash), 'not-a-mode');
  assert.equal(getEffectiveMode(path.join(home, 'repo')), 'ultra');
});
