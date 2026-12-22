const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { getClaudeDir, getConfigPath, getDefaultMode, normalizeMode, readModeFlag, writeModeFlag } = require('../hooks/ponytail-config.js');

function sharedPath() {
  return path.join(getClaudeDir(), '.ponytail-active');
}

function modePaths(workspaceRoot) {
  if (typeof workspaceRoot !== 'string' || !workspaceRoot.trim()) return [sharedPath()];
  const root = path.resolve(workspaceRoot);
  // Older clients hashed a trailing separator if the host supplied one.
  const roots = root.endsWith(path.sep) ? [root] : [root, root + path.sep];
  return roots.map(name => path.join(getClaudeDir(), 'ponytail-modes',
    crypto.createHash('sha256').update(name).digest('hex')));
}

// With a workspace root, only that workspace's file is read (no shared fallback), matching upstream.
function readMode(workspaceRoot) {
  for (const file of modePaths(workspaceRoot)) {
    const mode = normalizeMode(readModeFlag(file));
    if (mode) return mode;
  }
  return null;
}

function writeMode(mode, workspaceRoot) {
  const normalized = normalizeMode(mode);
  if (!normalized) throw new TypeError('Invalid Ponytail mode');
  for (const file of new Set([modePaths(workspaceRoot)[0], sharedPath()])) {
    // Existing Windows flags must retain their Hidden attribute.
    if (process.platform !== 'win32' || !fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
      writeModeFlag(file, normalized);
      continue;
    }
    const descriptor = fs.openSync(file, 'r+');
    try {
      fs.writeFileSync(descriptor, normalized, 'utf8');
      fs.ftruncateSync(descriptor, Buffer.byteLength(normalized));
    } finally {
      fs.closeSync(descriptor);
    }
  }
}

function getEffectiveMode(workspaceRoot) {
  return readMode(workspaceRoot) || getDefaultMode();
}

function watchMode(workspaceRoot, listener) {
  const files = [...modePaths(workspaceRoot), getConfigPath()];
  // Polling also observes files created after activation and survives atomic replacements.
  for (const file of files) fs.watchFile(file, { persistent: false, interval: 1000 }, listener);
  return { dispose() { for (const file of files) fs.unwatchFile(file, listener); } };
}

module.exports = { getEffectiveMode, readMode, writeMode, watchMode };
