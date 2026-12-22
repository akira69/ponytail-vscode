import * as vscode from 'vscode';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { copilotUsage } from './copilot';
import { scanDebt } from './debt';
import { type Dashboard, type Report, reportHtml, titles } from './page';


async function readBoard(file: vscode.Uri, previous?: string) {
  const stat = await vscode.workspace.fs.stat(file);
  const version = [stat.mtime, stat.ctime, stat.size].join(':');
  if (version === previous) return;
  if (stat.size > 32 * 1024 * 1024) throw new Error('Rotate the Copilot JSONL file at 32 MiB, then select it again.');
  const usage = copilotUsage(Buffer.from(await vscode.workspace.fs.readFile(file)).toString('utf8'));
  const report: Dashboard['board'] = { kind: 'board', ...usage, now: Date.now() };
  return { version, report };
}

async function chooseFile() {
  const [file] = await vscode.window.showOpenDialog({
    title: 'Select the VS Code Copilot OpenTelemetry output file', canSelectMany: false,
    filters: { 'Copilot usage': ['jsonl'] },
  }) ?? [];
  return file;
}

async function save(root: string, report: Report | Dashboard) {
  const file = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.file(join(homedir(), `ponytail-${report.kind === 'board' ? 'sessions' : report.kind}.html`)), filters: { HTML: ['html'] },
    title: report.kind === 'dashboard' ? 'Export Gain, all Debt comments and all selected Copilot sessions' :
      report.kind === 'gain' ? 'Export Gain' : 'Export all entries, including filtered rows',
  });
  if (!file) return;
  if (!file.path.toLowerCase().endsWith('.html')) throw new Error('Use an .html filename.');
  await vscode.workspace.fs.writeFile(file, Buffer.from(reportHtml(root, report, false)));
  void vscode.window.showInformationMessage('Ponytail HTML report saved.');
}

export function registerReports(context: vscode.ExtensionContext) {
  let panel: vscode.WebviewPanel | undefined;
  let current: Report | undefined;
  let debt: Dashboard['debt'] | undefined;
  let board: Dashboard['board'] | undefined;
  let folder: vscode.WorkspaceFolder | undefined;
  let generation = 0;
  let stopWatching: (() => void) | undefined;

  function watchUsage(file: vscode.Uri, version: string) {
    stopWatching?.();
    let stopped = false, busy = false, warned = false;
    const update = async () => {
      if (busy || stopped) return;
      busy = true;
      try {
        const next = await readBoard(file, version);
        if (stopped) return;
        warned = false;
        if (!next) return;
        version = next.version;
        // Telemetry also appends tool and diagnostic records between model calls.
        if (board && board.skipped === next.report.skipped && isDeepStrictEqual(board.tasks, next.report.tasks)) return;
        board = next.report;
        if (current?.kind === 'board') {
          current = board;
          await panel?.webview.postMessage(board);
        }
      } catch (error) {
        if (!stopped && !warned) showError(new Error('Sessions still shows the last snapshot. ' + String(error)));
        warned = true;
      } finally {
        busy = false;
      }
    };
    // Keep the original URI, including the authority of a Remote SSH filesystem.
    const timer = setInterval(update, 3000);
    stopWatching = () => { stopped = true; clearInterval(timer); };
  }

  async function show(kind: Report['kind'], reuse = false) {
    const request = ++generation;
    let report: Report | undefined;
    let selected: { file: vscode.Uri; version: string } | undefined;
    const workspace = vscode.workspace.workspaceFolders?.[0];
    if (kind === 'debt') {
      if (!workspace || workspace.uri.scheme !== 'file') throw new Error('Open a filesystem folder to scan for debt.');
      const ledger = await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification, title: 'Ponytail · Scanning saved files', cancellable: true,
      }, async (_, token) => {
        const result = await scanDebt(workspace.uri.fsPath, () => token.isCancellationRequested || request !== generation);
        return token.isCancellationRequested ? undefined : result;
      });
      if (ledger) report = { kind, ledger, workspace: workspace.name };
    } else if (kind === 'board') {
      if (reuse && board) report = board;
      else {
        const file = await chooseFile();
        if (!file) return;
        const result = await readBoard(file);
        if (!result) return;
        report = result.report;
        selected = {file, version: result.version};
      }
    } else {
      report = { kind };
    }
    if (!report || request !== generation) return;
    const html = reportHtml(context.extensionPath, report, true,
      !!(debt || report.kind === 'debt') && !!(board || report.kind === 'board'));
    if (!panel) {
      panel = vscode.window.createWebviewPanel('ponytail.reports', 'Ponytail', vscode.ViewColumn.Active,
        { enableScripts: true, localResourceRoots: [] });
      panel.onDidDispose(() => {
        generation++;
        stopWatching?.();
        stopWatching = undefined;
        panel = undefined;
        current = undefined;
        folder = undefined;
        debt = undefined;
        board = undefined;
      });
      panel.webview.onDidReceiveMessage(message => handle(message).catch(showError));
    }
    current = report;
    if (report.kind === 'debt') debt = report;
    if (report.kind === 'board') board = report;
    if (selected) watchUsage(selected.file, selected.version);
    folder = workspace;
    panel.title = `Ponytail · ${titles[kind]}`;
    panel.webview.html = html;
    panel.reveal();
  }

  async function handle(message: unknown) {
    if (!current) return;
    if (message === 'ready' && current.kind === 'board') return panel?.webview.postMessage(current);
    if (message === 'export') return save(context.extensionPath, current);
    if (message === 'dashboard' && debt && board) return save(context.extensionPath, {kind:'dashboard', debt, board});
    if (message === 'choose') return show('board');
    if (message === 'gain' || message === 'debt' || message === 'board') return show(message, true);
    if (typeof message === 'number' && Number.isInteger(message) && current.kind === 'debt' && folder) {
      const marker = current.ledger.rows[message];
      if (!marker) return;
      const uri = vscode.Uri.joinPath(folder.uri, marker.file);
      await vscode.window.showTextDocument(uri, { viewColumn: vscode.ViewColumn.Beside,
        selection: new vscode.Range(marker.line - 1, 0, marker.line - 1, 0) });
    }
  }

  function showError(error: Error) {
    void vscode.window.showErrorMessage(`Ponytail · ${error.message}`);
  }

  context.subscriptions.push(
    ...(['gain', 'debt', 'board'] as const).map(kind =>
      vscode.commands.registerCommand('ponytail.' + kind, () => show(kind).catch(showError))),
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      generation++;
      if (debt || board) panel?.dispose();
    }),
    { dispose: () => { generation++; panel?.dispose(); } },
  );
}
