# Changelog

## 0.2.5

- Open Sessions directly from a configured Copilot JSONL file. Choose a source when multiple files are configured or when using Remote SSH.
- See the open Git project by default. Switch to **All projects** to include other repositories and untagged calls. Changing files keeps the selected scope.
- Match GitHub SSH and HTTPS remotes regardless of hostname capitalization. Exclude conflicting repository details from project totals.
- Refresh when the Git remote changes, pause project file reads when Git is unavailable, and guard HTML exports against a project change during save.

## 0.2.4

- Preview the status menu and dashboard in [VS Code and browser screenshots](https://github.com/akira69/ponytail-vscode/blob/v0.2.4/docs/dashboard.md).
- Try the [90-day offline demo](https://github.com/akira69/ponytail-vscode/releases/download/v0.2.4/ponytail-dashboard-90-days.html) with 525 synthetic sessions, four fictional models and 64 marked shortcuts.
- Clarify installation, Copilot telemetry setup, report totals and what HTML exports include. Extension and plugin behavior is unchanged from 0.2.3.

## 0.2.3

[GitHub release and VSIX](https://github.com/akira69/ponytail-vscode/releases/tag/v0.2.3) · [90-day HTML demo with synthetic data](https://github.com/akira69/ponytail-vscode/releases/download/v0.2.3/ponytail-dashboard-90-days.html)

Built with Ponytail 5.4.0. Re-export saved dashboards to apply the calendar fixes. If you use the optional Agent Plugin, update it separately for the workspace mode fix.

- Sessions uses the viewer's calendar across time zones and daylight saving changes. Nested agents follow their nearest conversation.
- Show empty and no-match messages, load 100 rows at a time and skip redraws for unrelated telemetry. Search and exports still cover every row.
- Preserve Off and other workspace choices across trailing path separators. Debt follows Git's case matching.
- Update the built-in help for Copilot JSONL and both export options. Add rendered dashboard tests and simplify test builds.

## 0.2.2

- Export HTML and Export dashboard now use compact sidebar actions with icons and visible keyboard focus.
- Sessions now reads a local VS Code Copilot OpenTelemetry JSONL file and refreshes as calls finish. This replaces the earlier CSV import. Credits are shown only when reported.

## 0.2.1

- Switch between Gain, Debt and Sessions from one sidebar with the high-resolution Ponytail icon. Narrow windows show the controls at the top.
- Compare benchmark savings and shortcut proportions with glowing bars. The Sessions report keeps its original time-series charts and project filters.
- Save a combined offline dashboard after opening Debt and Sessions. Export HTML still saves one report at a time.
- Reuse selected Band ledgers within a panel and follow the VS Code theme on all three pages.

## 0.2.0

- Choose a guidance mode or report from the bottom Ponytail menu. Light themes use the thicker original outline. Dark themes use a filled face with outlined hair and ponytail.
- Compare published Gain metrics and explore workspace Debt with search, file filters, missing triggers and links to source lines.
- Open the original upstream Claude Board with selected Band CSV ledgers. Export any report as interactive offline HTML.
- Track the upstream Board renderer and logo with the existing release checks. The integration remains pinned to Ponytail 5.4.0.

## 0.1.6

- Update to Ponytail 5.4.0 with improved review guidance and the manual-only `/ponytail-task-to-pr` skill.
- Ignore oversized mode files and save workspace changes before updating the shared setting. Replace mode files atomically on macOS and Linux while preserving hidden files on Windows.
- Skip subagent guidance for incomplete events or a missing VS Code skill.
- Refresh build dependencies and check that generated instructions match the committed files.

## 0.1.5

- Restore VSIX packaging with VS Code 1.142-compatible API types and prevent incompatible dependency updates.
- Report failed upstream updates in a single GitHub issue with troubleshooting steps.
- Update development and packaging tools. The bundled Ponytail guidance remains at v5.3.3.

## 0.1.4

- Move the six extension skills out of the Agent Plugin discovery folder to prevent duplicate Copilot skills when both packages are installed.
- Preserve optional subagent guidance using the extension-only core skill path, and clarify that both extension and plugin need updates to remove old duplicates.
- Keep the scheduled upstream workflow aligned with the CI dependency-audit policy.

## 0.1.3

- Keep the reviewer and researcher agents in the VS Code extension only, avoiding duplicate Agent dropdown entries when the optional Agent Plugin is installed.
- Clarify that the optional Agent Plugin adds subagent-start guidance, not custom agents.

## 0.1.2

- Fix mode changes failing with EPERM when Windows state files have the Hidden attribute, preserving file attributes and correctly replacing shorter mode names.
- Replace the geometric status-bar icon with a thin-lined Ponytail face based on the original artwork.
- Exclude temporary browser previews from the packaged extension.

## 0.1.1

- Explain the community integration's purpose and credit DietrichGebert's original Ponytail project at the start of the Marketplace listing.
- Add a quick start, mode descriptions, skill reference, and clear extension versus optional Agent Plugin requirements.
- Add an icon based on upstream Ponytail artwork with generic editor and plug corner badges, with source and license attribution.
- Move build and release details to the maintainer guide. No runtime behavior changes.

## 0.1.0

- Initial Marketplace release: persistent Off/Lite/Full/Ultra controls, bundled Ponytail skills and chat instructions, and a separate Copilot Agent Plugin for eligible subagents.
- Verify imported upstream assets and propose reviewed release updates through GitHub Actions.
