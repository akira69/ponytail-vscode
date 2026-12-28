# Maintaining Ponytail Copilot Sync

User-facing installation and usage are in the [README](../README.md).

## Upstream Source

This is the community-maintained VS Code integration at [akira69/ponytail-vscode](https://github.com/akira69/ponytail-vscode), built directly from the official [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) project. The core guidance, official skills, shared helper modules, and upstream README are imported from a released upstream commit. `upstream.json` is the authoritative release, commit, and checksum record; it changes with each reviewed update. The upstream README is mirrored verbatim as `UPSTREAM-README.md` and included in the VSIX.

The status-bar control, VS Code contributions, and Copilot `subagentStart` adapter are this project's integration layer. Raw core and help skills remain under `upstream/skills/` with upstream checksums. `prepare:skills` replaces only the core session-control paragraph with truthful VS Code controls and delegation guidance, and produces VS Code-specific help from `resources/ponytail-help.md`. The coding rules remain upstream-derived. If the upstream control paragraph changes, preparation fails for maintainer review; it never silently guesses. The same prepared core feeds main-chat instructions and subagent guidance. The copied upstream README describes Ponytail across agents, including features that are not provided by this VS Code integration.

## Upstream Updates

The task-to-PR skill also has a raw copy under `upstream/skills/`. Its VS Code adaptation reads all pages of reviews, comments, threads and replies using `resources/review-pages.md`. Keep manual invocation enabled and review the query when updating upstream. Check for new skills outside the allow-list on each release. The development overrides for `glob` and `minimatch` can be removed once Mocha and VSCE accept patched versions directly.

The updater checks the latest upstream release daily at 10:17 UTC and can also be run from **Actions > Upstream update > Run workflow**. It imports only allow-listed assets, records the tag/commit/checksums, validates the integration, runs tests under a virtual display, builds a VSIX, and opens a draft PR. If the pin is unchanged, it skips the build and PR. It does not follow unreleased upstream commits.

Validation runs with read-only repository permissions. A separate clean job applies only the imported paths and opens the PR with write permissions; it does not execute the imported code. Existing open PRs are reused, and an interrupted push can be retried without force-pushing. Review and merge remain manual. Bot-created PRs using `GITHUB_TOKEN` do not trigger ordinary CI: close and reopen the PR as a maintainer before merging. Enable **Settings > Actions > General > Allow GitHub Actions to create and approve pull requests** for this repository; the workflow creates draft PRs and never approves them.

Dependabot proposes npm and GitHub Actions updates weekly. Windows and Linux CI check lint, dependency advisories, upstream hashes, plugin structure, generated files and unit tests. Linux also runs the VS Code extension host and renders the dashboards in Chrome before packaging the tested build.

If the updater fails, GitHub Actions opens an **Upstream update failed** issue with the release, failed step and run link when available. Repeated failures update the open issue. Close it after a successful retry. A failed update leaves installed copies unchanged.

## Development

Use Node.js 24 and npm for development. The VS Code test runner requires Node.js 24.5 or later. Run these commands from the repository root.

```sh
npm ci
npm run lint
npm audit --audit-level=moderate
npm run prepare:skills
npm run generate:instructions
npm run check:upstream
npm run check:plugin
npm test
npm run test:dashboard
npm run package
npm exec -- vsce ls
```

`npm test` runs unit and VS Code extension-host tests. `npm run test:dashboard` opens the rendered reports offline in Chrome. Set `CHROME_BIN` to use a specific Chrome or Chromium executable. Both CI and the upstream updater run this check before packaging. `npm run package` prepares assets, compiles, and creates the VSIX. `npm exec -- vsce ls` lists the files selected for packaging.

## Report integration

Keep `upstream/hooks/band/board.ts` and `logo.ts` unchanged between reviewed pin updates. The upstream update workflow and checksum tests cover both.

- `src/copilot.ts` follows parent records to the closest conversation even when agents finish out of order. It passes absolute timestamps to the dashboard. The upstream task fields map project to model, turns to calls, agent minutes to summed model-call durations and cost to optional AI credits.
- `src/reports.ts` reads the two Copilot file exporters from user settings and gets the open folder’s remote from the VS Code Git extension. It checks the selected URI every three seconds. `src/copilot.ts` matches traces using `github.copilot.git.repository` or the legacy `copilot_chat.repo.remote_url` before grouping calls. Test mixed repositories, missing remote details and **All projects** when changing the reader.
- `src/page.ts` adapts the pinned template before inserting data. It builds calendar days in the viewer’s time zone and displays 100 table rows at a time. Search, totals and exports operate on the full dataset within their respective scopes.
- `test/dashboard.test.cjs` checks the rendered report across both daylight saving changes, time zones, empty results, search, pagination and live refresh. When changing the pin, also check credit labels, the share card and both exports.

For a manual smoke test, open a disposable folder with both shortcut formats. Switch between dark and light themes and check the status icon. Open each report with the mode set to Off. Select a Gain metric, filter Debt, open a source location, edit and refresh. Load a synthetic Copilot JSONL file. Append one chat span and confirm the selected period and metric survive automatic refresh. Verify that no prompt text or raw identifiers reach the exported session payload. Save each page and test its controls offline. Check narrow editor widths.

## Manual Release

1. Review the upstream diff. Keep the extension and Agent Plugin versions in sync in `package.json`, `package-lock.json` and `plugin.json`. Update the changelog, README download links and [dashboard gallery](dashboard.md). Use synthetic usage and Debt samples for public previews.
2. Run the checks above and inspect the installed VSIX. Record which Copilot and Remote SSH scenarios ran. Distinguish tests using sample files from checks with a signed-in account.
3. For a GitHub release, tag the tested merge commit. Attach the VSIX, a combined HTML demo and `SHA256SUMS`. Download the published assets to a fresh folder and run `sha256sum -c SHA256SUMS`. The expanded 0.2.3 demo has its own checksum. Run `sha256sum -c ponytail-dashboard-90-days.html.sha256` alongside the HTML file. Check the public links in a signed-out browser.
4. Marketplace publication and the Agent Plugin have separate distribution paths. Verify live Copilot guidance and delegation in a supported profile before Marketplace publication. Publishing to the Marketplace requires access to publisher `Finch13`. CI and the upstream updater do not publish releases.

### Marketplace publishing

1. Keep the Finch13 [Trusted Publishing policy](https://marketplace.visualstudio.com/manage) bound to owner `akira69`, repository `ponytail-vscode`, workflow `publish.yml` and environment `marketplace`. Keep the environment restricted to `main`.
2. After testing the final VSIX, pin its version and SHA-256 in `.github/workflows/publish.yml` through a reviewed change. Tag a commit on main as `vX.Y.Z`. Create a draft GitHub release and attach the tested `ponytail-dietrichgebert-sync-X.Y.Z.vsix`, demo and checksums **before publishing**.
3. Publishing a stable GitHub release starts **Stable VSIX release**. Its unprivileged tag job checks the attachment. **Publish VS Code Marketplace** then runs from main and verifies the triggering commit, release status, package identity and pinned digest before submitting the original file with OIDC. Ordinary pushes, prereleases and upstream update proposals do not publish.
4. Inspect [Actions](https://github.com/akira69/ponytail-vscode/actions/workflows/publish.yml) and [Marketplace version history](https://marketplace.visualstudio.com/items?itemName=Finch13.ponytail-dietrichgebert-sync&ssr=false#version-history). For an existing release, **Run workflow** on main verifies only by default. Check **Publish** only to recover a missed submission after confirming that version is neither live nor pending. Never replace a released binary.

## Maintainers

`upstream.json` is the authoritative upstream repository, release, commit, asset allow-list, and checksum record. Use the updater only to propose changes for review; it is not a release mechanism. The project license is MIT; see `LICENSE` and `THIRD-PARTY-NOTICES.md`.

## Upstream Contribution

A future upstream PR is reasonable for the reusable VS Code controls, contribution declarations, and Copilot adapter. Keep it in an integration subdirectory and reuse upstream assets during packaging. Do not replace upstream's root manifests or copy this repository wholesale: upstream [declined an Agent Plugins restructuring](https://github.com/DietrichGebert/ponytail/pull/911#issuecomment-5985831665) because of compatibility regressions in other clients. Publisher credentials and this repository's update/release automation stay with this integration. Propose the packaging approach to the maintainer before preparing a larger PR.

## Current Validation Limits

Extension-host tests cover activation, command registration, and mode persistence; they do not prove that a live Copilot request received the guidance or that delegated hooks ran. Verify those in a supported Copilot profile before release. Mode scope uses the first workspace folder in multi-root windows. Changes to the effective mode/configuration files refresh the status bar and instruction context within approximately one second; focus regain also refreshes them. Selecting Off cannot remove guidance already present in chat history.

## Testing Updates Without a New Release

Manual updater runs operate on the selected branch and its immutable dispatch commit. Scheduled runs still use the default branch. To exercise an update, create a disposable `codex/updater-smoke-*` branch, import an older real upstream release using `scripts/sync-upstream.cjs`, regenerate assets, commit, and push that branch. Dispatch **Upstream update** on it. The workflow should validate and open a draft PR targeting that test branch, named `upstream/<test-branch>/<release>`; main stays current.

Check the generated patch, source hashes, test results, and PR base. Dispatch again before merging to verify it reuses the open PR. Merge only into the test branch, then dispatch again to verify an unchanged pin skips validation and proposal. Delete the test branches afterward. The updater is tested using its real jobs and credentials, not a mocked release or a main-branch downgrade.
