import * as vscode from 'vscode';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { tasksFrom } from '../upstream/hooks/band/board';
import { scanDebt } from './debt';
import { type Dashboard, type Report, reportHtml, titles } from './page';

async function chooseBoard(): Promise<Report | undefined> {
  const files = await vscode.window.showOpenDialog({
    title: 'Select Ponytail Band CSV files from Claude Code', filters: { 'Ponytail ledgers': ['csv'] }, canSelectMany: true,
  });
  if (!files?.length) return;
  const tasks = [];
  let bytes = 0;
  for (const file of files) {
    bytes += (await vscode.workspace.fs.stat(file)).size;
    if (bytes > 8 * 1024 * 1024) throw new Error('Select up to 8 MiB of Band ledgers at a time.');
    const rows = tasksFrom(Buffer.from(await vscode.workspace.fs.readFile(file)).toString('utf8').replace(/^\uFEFF/, ''));
    if (!rows.length) throw new Error('A selected CSV has no valid Ponytail Band sessions.');
    if (tasks.length + rows.length > 10000) throw new Error('Select at most 10,000 sessions per Board.');
    tasks.push(...rows);
  }
  return { kind: 'board', tasks, now: Date.now() };
}

async function save(root: string, report: Report | Dashboard) {
  const file = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.file(join(homedir(), `ponytail-${report.kind === 'board' ? 'sessions' : report.kind}.html`)), filters: { HTML: ['html'] },
    title: report.kind === 'dashboard' ? 'Export Gain, all Debt comments and all selected Claude sessions' :
      report.kind === 'gain' ? 'Export Gain' : 'Export all report entries, including names and comments',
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

  async function show(kind: Report['kind'], reuse = false) {
    const request = ++generation;
    let report: Report | undefined;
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
      report = reuse && board ? board : await chooseBoard();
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
    folder = workspace;
    panel.title = `Ponytail · ${titles[kind]}`;
    panel.webview.html = html;
    panel.reveal();
  }

  async function handle(message: unknown) {
    if (!current) return;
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
