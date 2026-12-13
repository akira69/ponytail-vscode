const assert = require('node:assert/strict');
const { test } = require('node:test');
const manifest = require('../../package.json');

test('declares the Ponytail extension and test scripts', () => {
  assert.equal(manifest.name, 'ponytail-dietrichgebert-sync');
  assert.equal(manifest.displayName, 'Ponytail Copilot Sync');
  assert.equal(manifest.publisher, 'Finch13');
  assert.equal(manifest.engines.vscode, '^1.142.0');
  assert.equal(typeof manifest.scripts.compile, 'string');
  assert.equal(typeof manifest.scripts.test, 'string');
});

test('VS Code types are pinned to an API supported by the minimum editor', () => {
  const types = manifest.devDependencies['@types/vscode'];
  assert.match(types, /^\d+\.\d+\.\d+$/, 'Pin @types/vscode exactly to prevent npm from installing newer APIs');
  const [major, minor] = types.split('.').map(Number);
  const [engineMajor, engineMinor] = manifest.engines.vscode.slice(1).split('.').map(Number);
  assert.ok(major === engineMajor && minor <= engineMinor,
    `@types/vscode ${types} must be compatible with engines.vscode ${manifest.engines.vscode}`);
});
