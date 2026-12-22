const fs = require('node:fs');

// Guidance only: any failure emits {} so delegation is never blocked.
try {
  const { getEffectiveMode } = require('../../shared/mode-state.cjs');
  const { getPonytailInstructions } = require('../../hooks/vscode-ponytail-instructions.js');
  const input = fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, '');
  const event = JSON.parse(input);
  if (!event || typeof event.cwd !== 'string' || !event.cwd.trim() ||
      typeof event.agentName !== 'string' || !event.agentName.trim()) {
    fs.writeSync(1, '{}');
  } else {
    const mode = getEffectiveMode(event.cwd);
    fs.writeSync(1, mode === 'off' ? '{}' : JSON.stringify({ additionalContext: getPonytailInstructions(mode) }));
  }
} catch (error) {
  fs.writeSync(2, `${error.message}\n`);
  fs.writeSync(1, '{}');
}
