import * as esbuild from 'esbuild';

const isTestMode = process.argv.includes('--tests');

const baseConfig = {
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  bundle: true,
  external: ['vscode'],
};

if (isTestMode) {
  await esbuild.build({
    ...baseConfig,
    entryPoints: ['test/suite/index.ts', 'test/suite/*.test.ts'],
    external: ['vscode', 'mocha'],
    outdir: 'out/test/suite',
  });
} else {
  // Build extension
  await esbuild.build({
    ...baseConfig,
    entryPoints: ['src/extension.ts'],
    outfile: 'dist/extension.js',
  });
}
