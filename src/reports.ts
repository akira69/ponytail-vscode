import * as vscode from 'vscode';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { copilotUsage, repositoryKey } from './copilot';
import { scanDebt } from './debt';
import { type Dashboard, type Report, reportHtml, titles } from './page';


type GitExtension = {
  getAPI(version: 1): {
    state: 'uninitialized' | 'initialized';
    onDidChangeState: vscode.Event<string>;
    getRepository(uri: vscode.Uri): {
      state: { remotes: { name: string; fetchUrl?: string }[] };
      status(): Promise<void>;
    } | null;
  };
};

async function projectRepository(folder: vscode.WorkspaceFolder, initial = false) {
  try {
    const git = await vscode.extensions.getExtension<GitExtension>('vscode.git')?.activate();
    const api = git?.getAPI(1);
    if (!api) return '';
    // The Git extension can activate before its initial repository scan completes.
    if (initial && api.state === 'uninitialized') {
      await new Promise<void>(resolve => {
        const done = () => { clearTimeout(timer); listener.dispose(); resolve(); };
        const timer = setTimeout(done, 5000);
        const listener = api.onDidChangeState(done);
      });
    }
    const repo = api.getRepository(folder.uri);
    if (!repo) return '';
    if (initial && !repo.state.remotes.length) await repo.status();
    const remotes = repo.state.remotes;
    const remote = remotes.length === 1 ? remotes[0] : remotes.find(r => r.name === 'origin');
    return repositoryKey(remote?.fetchUrl);
  } catch {
    return '';
  }
}

function emptyBoard(file: vscode.Uri, repository: string) {
  const report: Dashboard['board'] = {
    kind: 'board', scope: repository ? 'project' : 'unavailable', tasks: [], skipped: 0, now: Date.now(),
  };
  return { file, repository, version: '', report };
}

async function readBoard(file: vscode.Uri, repository: string | undefined, previous?: string) {
  if (repository === '') return previous === '' ? undefined : emptyBoard(file, repository);
  const stat = await vscode.workspace.fs.stat(file);
  if (!(stat.type & vscode.FileType.File)) throw new Error('Select a regular JSONL file.');
  const version = [stat.mtime, stat.ctime, stat.size].join(':');
  if (version === previous) return;
  if (stat.size > 32 * 1024 * 1024) throw new Error('Rotate the Copilot JSONL file at 32 MiB, then select it again.');
  const usage = copilotUsage(Buffer.from(await vscode.workspace.fs.readFile(file)).toString('utf8'), repository);
  const scope = repository === undefined ? 'all' : 'project';
  const report: Dashboard['board'] = { kind: 'board', scope, ...usage, now: Date.now() };
  return { file, version, report, repository };
}

async function chooseFile(repository?: string, title = 'Select the VS Code Copilot OpenTelemetry output file') {
  const [file] = await vscode.window.showOpenDialog({
    title, canSelectMany: false,
    filters: { 'Copilot usage': ['jsonl'] },
  }) ?? [];
  return file && readBoard(file, repository);
}

async function sessionSource(context: vscode.ExtensionContext, repository?: string) {
  const sources: { label: string; detail: string }[] = [];
  for (const [label, section] of [
    ['Agent Host', 'chat.agentHost.otel'],
    ['Copilot Chat', 'github.copilot.chat.otel'],
  ]) {
    // A repository must never be able to nominate a file for automatic reading.
    const settings = vscode.workspace.getConfiguration(section);
    const user = (key: string) => settings.inspect(key)?.globalValue;
    const path = user('outfile');
    if (user('enabled') !== true || user('exporterType') !== 'file' ||
        typeof path !== 'string' || !isAbsolute(path) || !/\.jsonl$/i.test(path) ||
        /^[\\/]{2}/.test(path) || sources.some(item => item.detail === path)) continue;
    sources.push({ label, detail: path });
  }
  if (!sources.length) return chooseFile(repository);
  let path = sources[0].detail;
  if (sources.length > 1 || vscode.env.remoteName) {
    const remote = vscode.env.remoteName && context.extension.extensionKind === vscode.ExtensionKind.Workspace;
    const choice = await vscode.window.showQuickPick([...sources, { label: 'Choose another file…', detail: '' }], {
      placeHolder: remote ? 'Choose a Copilot usage file on the remote host' : 'Choose a local Copilot usage file',
    });
    if (!choice) return;
    if (!choice.detail) return chooseFile(repository);
    path = choice.detail;
  }
  const file = vscode.Uri.file(path);
  try {
    return await readBoard(file, repository);
  } catch {
    // Copilot may not have created its output yet, or it may need rotation.
    return chooseFile(repository, 'Could not load the configured Copilot file. Choose another JSONL file');
  }
}

async function save(root: string, report: Report | Dashboard, repository?: string) {
  const file = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.file(join(homedir(), `ponytail-${report.kind === 'board' ? 'sessions' : report.kind}.html`)), filters: { HTML: ['html'] },
    title: report.kind === 'dashboard' ? 'Export Gain, all Debt comments and all selected Copilot sessions' :
      report.kind === 'gain' ? 'Export Gain' : 'Export all entries, including filtered rows',
  });
  if (!file) return;
  if (!file.path.toLowerCase().endsWith('.html')) throw new Error('Use an .html filename.');
  if (repository !== undefined) {
    const folder = vscode.workspace.workspaceFolders?.[0];
    if (!folder || await projectRepository(folder) !== repository) {
      throw new Error('The Git remote changed. Review Sessions before exporting again.');
    }
  }
  await vscode.workspace.fs.writeFile(file, Buffer.from(reportHtml(root, report, false)));
  void vscode.window.showInformationMessage('Ponytail HTML report saved.');
}

export function registerReports(context: vscode.ExtensionContext) {
  let panel: vscode.WebviewPanel | undefined;
  let current: Report | undefined;
  let debt: Dashboard['debt'] | undefined;
  let session: Awaited<ReturnType<typeof readBoard>>;
  let folder: vscode.WorkspaceFolder | undefined;
  let generation = 0;
  let stopWatching: (() => void) | undefined;

  function watchUsage(file: vscode.Uri) {
    stopWatching?.();
    let stopped = false, busy = false, warned = false;
    const update = async () => {
      if (busy || stopped || !session) return;
      busy = true;
      let repository = session.repository;
      try {
        if (repository !== undefined && folder) repository = await projectRepository(folder);
        if (stopped || !session) return;
        const previous = session;
        const sameProject = previous.repository === repository;
        const next = await readBoard(file, repository, sameProject ? previous.version : undefined);
        if (stopped || !session) return;
        warned = false;
        if (!next) return;
        session = next;
        // Telemetry also appends tool and diagnostic records between model calls.
        if (sameProject && previous.report.skipped === next.report.skipped &&
            isDeepStrictEqual(previous.report.tasks, next.report.tasks)) return;
        if (current?.kind === 'board') await showUpdate(next.report);
      } catch (error) {
        if (stopped) return;
        if (repository !== undefined && session?.repository !== repository) {
          session = emptyBoard(file, repository);
          if (current?.kind === 'board') await showUpdate(session.report);
        }
        if (!warned) showError(new Error('Sessions could not refresh. ' + String(error)));
        warned = true;
      } finally {
        busy = false;
      }
    };
    // Keep the original URI, including the authority of a Remote SSH filesystem.
    const timer = setInterval(update, 3000);
    stopWatching = () => { stopped = true; clearInterval(timer); };
  }

  async function showUpdate(report: Dashboard['board']) {
    const scopeChanged = current?.kind === 'board' && current.scope !== report.scope;
    current = report;
    if (panel && scopeChanged) panel.webview.html = reportHtml(context.extensionPath, report, true, !!debt, !!folder);
    else await panel?.webview.postMessage(report);
  }

  async function show(kind: Report['kind'], action?: 'choose' | 'scope' | 'open') {
    const request = ++generation;
    let report: Report | undefined;
    let selected: typeof session;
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
      if (!action && session) report = session.report;
      else {
        const all = action === 'scope' ? session?.report.scope !== 'all' : session?.report.scope === 'all';
        const repository = workspace && !all ? await projectRepository(workspace, true) : undefined;
        if (request !== generation) return;
        if (action === 'choose') selected = await chooseFile(repository);
        else if (session) selected = await readBoard(session.file, repository);
        else selected = await sessionSource(context, repository);
        report = selected?.report;
      }
    } else {
      report = { kind };
    }
    if (!report || request !== generation) return;
    const html = reportHtml(context.extensionPath, report, true,
      !!(debt || report.kind === 'debt') && !!(session || report.kind === 'board'), !!workspace);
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
        session = undefined;
      });
      panel.webview.onDidReceiveMessage(message => handle(message).catch(showError));
    }
    current = report;
    if (report.kind === 'debt') debt = report;
    if (selected) {
      session = selected;
      watchUsage(selected.file);
    }
    folder = workspace;
    panel.title = `Ponytail · ${titles[kind]}`;
    panel.webview.html = html;
    panel.reveal();
  }

  async function handle(message: unknown) {
    if (!current) return;
    if (message === 'ready' && current.kind === 'board') return panel?.webview.postMessage(current);
    if (message === 'export') return save(context.extensionPath, current, current.kind === 'board' ? session?.repository : undefined);
    if (message === 'dashboard' && debt && session) {
      return save(context.extensionPath, {kind:'dashboard', debt, board:session.report}, session.repository);
    }
    if ((message === 'choose' || message === 'scope') && current.kind === 'board') return show('board', message);
    if (message === 'gain' || message === 'debt' || message === 'board') return show(message);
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
      vscode.commands.registerCommand('ponytail.' + kind, () => show(kind, 'open').catch(showError))),
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      generation++;
      if (debt || session) panel?.dispose();
    }),
    { dispose: () => { generation++; panel?.dispose(); } },
  );
}
