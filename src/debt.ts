import type { Dirent } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import ignore from 'ignore';

export type Marker = { file: string; line: number; limit: string; trigger: string };
export type Ledger = { rows: Marker[]; scanned: number; skipped: number; truncated: boolean };

const maxBytes = 2 * 1024 * 1024;
const maxRows = 2000;

function markers(file: string, text: string, ledger: Ledger) {
  let line = 0;
  for (const source of text.split(/\r?\n/)) {
    line++;
    const match = /(?:^|\s|[;})])(?:#|\/\/|\/\*|<!--|--)\s*(?:shortcut|ponytail):\s*(.+)/i.exec(source);
    if (!match) continue;
    const note = match[1].replace(/\s*(?:\*\/|-->)\s*$/, '').trim();
    if (!note || /^keyboard shortcut\b/i.test(note)) continue;
    if (ledger.rows.length === maxRows) {
      ledger.truncated = true;
      return;
    }
    const short = note.length > 2048 ? note.slice(0, 2048) + '…' : note;
    const [, limit, trigger] = /^(.+?)[,;→]\s*(\S.*)$/.exec(short) ?? ['', short, ''];
    ledger.rows.push({ file, line, limit: limit.trim(), trigger });
  }
}

// Walk saved files without following links. A nested ignore file can unignore a parent pattern.
export async function scanDebt(root: string, cancelled: () => boolean): Promise<Ledger> {
  const ledger: Ledger = { rows: [], scanned: 0, skipped: 0, truncated: false };
  const ignorecase = await promisify(execFile)('git', ['config', '--bool', '--get', 'core.ignoreCase'],
    { cwd: root, windowsHide: true, timeout: 3000 })
    .then(({ stdout }) => stdout.trim() === 'true',
      () => process.platform === 'win32' || process.platform === 'darwin');
  const rules: Array<{ prefix: string; matcher: ReturnType<typeof ignore> }> = [];
  async function walk(prefix: string): Promise<void> {
    let entries: Dirent[];
    const depth = rules.length;
    try {
      entries = await fs.readdir(path.join(root, prefix), { withFileTypes: true });
      if (entries.some(entry => entry.name === '.gitignore' && entry.isFile())) {
        const file = path.join(root, prefix, '.gitignore');
        if ((await fs.stat(file)).size > maxBytes) throw new Error('Cannot scan with an oversized .gitignore');
        rules.push({ prefix, matcher: ignore({ignorecase}).add(await fs.readFile(file, 'utf8')) });
      }
    } catch (error) {
      // Never descend without the directory's ignore rules. A failed root is not an empty workspace.
      if (!prefix) throw error;
      ledger.skipped++;
      return;
    }
    for (const entry of entries) {
      if (cancelled() || ledger.truncated) break;
      if (['.git', 'node_modules', '.vscode-test', '.gitignore'].includes(entry.name)) continue;
      const name = prefix + entry.name + (entry.isDirectory() ? '/' : '');
      let ignored = false;
      for (const rule of rules) {
        const result = rule.matcher.test(name.slice(rule.prefix.length));
        if (result.ignored || result.unignored) ignored = result.ignored;
      }
      if (ignored) continue;
      if (entry.isDirectory()) {
        await walk(name);
      } else if (entry.isFile()) {
        const file = path.join(root, name);
        let data: Buffer;
        try {
          if ((await fs.stat(file)).size > maxBytes) {
            ledger.skipped++;
            continue;
          }
          data = await fs.readFile(file);
        } catch {
          ledger.skipped++;
          continue;
        }
        if (data.includes(0)) continue;
        markers(name, data.toString('utf8'), ledger);
        ledger.scanned++;
      }
    }
    rules.length = depth;
  }
  await walk('');
  ledger.rows.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  return ledger;
}
