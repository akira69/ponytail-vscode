const { buildSync } = require('esbuild');

module.exports = function bundled(entry, load = require) {
  const { outputFiles } = buildSync({ entryPoints: [entry], external: ['vscode'], write: false, bundle: true, platform: 'node', format: 'cjs' });
  const result = { exports: {} };
  require('node:vm').runInThisContext('(function(module, require){' + outputFiles[0].text + '\n})')(result, load);
  return result.exports;
};
