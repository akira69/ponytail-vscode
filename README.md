# Ponytail Copilot Sync

<img src="media/ponytail-integration.png" alt="Ponytail community integration" width="96">

Give GitHub Copilot a persistent coding style in VS Code. [DietrichGebert’s Ponytail](https://github.com/DietrichGebert/ponytail) encourages Copilot to reuse existing code, make the smallest complete change and test the logic that matters. The Ponytail status bar menu also opens **Gain**, **Debt** and **Sessions**.

**VS Code extension 0.2.5** · [Release notes](https://github.com/akira69/ponytail-vscode/releases/tag/v0.2.5) · [Dashboard screenshots](https://github.com/akira69/ponytail-vscode/blob/v0.2.5/docs/dashboard.md) · [Download the interactive HTML example](https://github.com/akira69/ponytail-vscode/releases/download/v0.2.5/ponytail-dashboard-90-days.html)

Try the **90-day demo** in a browser without installing the extension or enabling telemetry. Explore 525 synthetic sessions across four fictional models and 64 marked shortcuts across 15 files. Gain uses the published benchmark.

[![Ponytail Sessions in VS Code showing 30 days of synthetic token usage across four models](https://raw.githubusercontent.com/akira69/ponytail-vscode/v0.2.5/docs/dashboard/vscode-dark.png)](https://github.com/akira69/ponytail-vscode/blob/v0.2.5/docs/dashboard.md)

## Get started

1. Open VS Code **1.142.0 or later** with GitHub Copilot Chat available.
2. Install [Ponytail Copilot Sync from the Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=Finch13.ponytail-dietrichgebert-sync). To install the GitHub build, [download the 0.2.5 VSIX](https://github.com/akira69/ponytail-vscode/releases/download/v0.2.5/ponytail-dietrichgebert-sync-0.2.5.vsix), run **Extensions: Install from VSIX…** in the Command Palette and choose the downloaded file.
3. Open a project. Click **Ponytail: FULL** in the bottom status bar or run **Ponytail: Modes and Reports**. Choose a mode and use Copilot Chat as usual.

![Ponytail menu showing the four modes and three reports with Ultra selected](https://raw.githubusercontent.com/akira69/ponytail-vscode/v0.2.5/docs/dashboard/picker.png)

**New in 0.2.5** — [Sessions](#set-up-copilot-sessions) detects your configured Copilot usage file and starts with the open Git project. Choose **All projects** to see the whole file, including calls that Copilot could not link to a repository. Ponytail leaves your telemetry settings unchanged.

## Choose a mode

| Mode | What Copilot is asked to do |
| --- | --- |
| **Full** (default) | Make the smallest complete change and test meaningful logic. |
| **Lite** | Build the requested change and mention a simpler option. |
| **Ultra** | Also question whether the work needs to exist. |
| **Off** | Stop automatically adding Ponytail guidance to future requests. |

The selected mode persists across windows for the same workspace. Multi-root windows use the first folder. Opening reports leaves the mode unchanged, even when it is Off. Start a new chat if you need to clear earlier guidance from the conversation.

The extension supplies instructions to the Copilot agent you already use. There is no separate `@ponytail` participant or Ponytail API key. Use the status bar or **Ponytail: Set Mode** to change the saved mode. [Slash commands](https://code.visualstudio.com/docs/agent-customization/agent-skills#use-skills-as-slash-commands) apply to the current conversation.

## Open a report

Choose a report from the Ponytail menu, then switch reports in the sidebar. In narrow windows the controls move to the top. Gain and Debt work without telemetry.

| Report | Data source | What to try |
| --- | --- | --- |
| **Gain** | The published upstream Claude Code benchmark | Choose lines of code, output tokens, cost or time. Compare the baseline and quality checks. These figures describe the benchmark only. |
| **Debt** | Marked shortcuts in saved files in the first workspace folder | Select **No trigger** to find decisions with no reminder about when to revisit them. Click a file and line to open the source. |
| **Sessions** | [Copilot usage for the open project](#set-up-copilot-sessions) | Switch to all projects, filter by model and period, compare tokens, model time and known AI credits, or save a share card. |

[See both VS Code themes and the mobile and desktop reports](https://github.com/akira69/ponytail-vscode/blob/v0.2.5/docs/dashboard.md)

### Track a shortcut in Debt

A shortcut is a deliberate trade-off. A trigger tells you when to revisit it. For example, add this comment to a saved source file and choose **Refresh** in Debt.

`// shortcut: Keep the queue in memory, move it to shared storage when a second worker starts`

Debt lists **Keep the queue in memory** as the decision and the rest as the trigger. The first comma, semicolon or `→` separates the two. A missing trigger means the comment gives no condition for revisiting the decision.

The scanner recognizes `shortcut:` and older `ponytail:` markers after `//`, `#`, `/*`, `--` or `<!--`. It can also match examples in documentation. It follows nested `.gitignore` rules and Git’s case setting when available. It skips symlinks, binary files, `.git`, `node_modules` and `.vscode-test`. Files over 2 MiB and inaccessible paths count as skipped. Results stop at 2,000 markers and show up to 2,048 characters per note.

## Set up Copilot Sessions

Sessions reads a JSON Lines file (`.jsonl`) that VS Code writes using OpenTelemetry. Each line records an event. If you already have this file, go straight to step 3. Ponytail leaves your editor settings unchanged.

1. Check your organization’s telemetry policy and existing configuration. For Agent Host sessions, search **User Settings** for **Agent Host OTel** and use the settings below. For extension-hosted or older Local sessions, see the `github.copilot.chat.otel.*` settings in the [VS Code OpenTelemetry guide](https://code.visualstudio.com/docs/agents/guides/monitoring-agents).
2. Start a new Copilot conversation and let a response finish.
3. Click **Ponytail → Sessions**. Ponytail opens a single configured local JSONL file automatically. It checks the enabled file exporters in User Settings and ignores paths set by the workspace. If both exporters point to different files, choose one. If detection fails, browse for the file.

| Agent Host user setting | Value |
| --- | --- |
| `chat.agentHost.otel.enabled` | `true` |
| `chat.agentHost.otel.exporterType` | `file` |
| `chat.agentHost.otel.outfile` | A private absolute path ending in `.jsonl` outside your repository |
| `chat.agentHost.otel.captureContent` | `false` |

**Current project** shows only calls that Copilot links to the open Git repository. In a multi-root workspace, Ponytail uses the first folder. It reads `origin` or the only remote from VS Code’s Git extension. SSH and HTTPS addresses for the same GitHub repository match. Clones, worktrees and branches with that remote count together. A trace is a group of related events. Traces with missing or conflicting repository details stay out of project totals.

**All projects** shows the whole selected file. With no folder open, Sessions starts in this view. **Change usage file** keeps your current scope. Closing the panel clears both choices.

**No Git remote found?** VS Code may still be opening the repository, Git may be disabled in Restricted Mode, or the folder may have no remote. Ponytail pauses file reads for **Current project** until it can identify the repository. Choose **All projects** to read the file without filtering by repository.

While the panel is open, Ponytail checks for changes every three seconds. Changing the Git remote updates project totals even if the file stays the same. If the remote changes while you save an export, review the refreshed report and export again.

**Remote SSH** asks you to confirm the configured path or browse for the file where Copilot runs. Ponytail reads one file through VS Code’s filesystem and keeps the remote connection attached to that selection.

**Empty report?** Try **All projects** to check for calls without repository details. Confirm that the file contains completed chat calls with both token counts. Clear the search and select **All** to check older sessions. A line still being written may briefly appear as skipped. If a read fails, Sessions keeps the last successful snapshot only for the same project. Rotate the file before it exceeds 32 MiB or 10,000 sessions.

### Read the totals

- **Sessions** groups calls by conversation. Nested calls follow the nearest parent conversation. If the conversation is unknown, the trace groups related calls. Duplicate trace and call ID pairs count once.
- **Dates** use the first call’s day in the viewer’s time zone, including in offline HTML. Someone opening the same file in another time zone may see a different calendar day.
- **Tokens** add reported input and output tokens. **Model time** adds call durations, so overlapping calls can add up to more than elapsed time.
- **Known AI credits** include a session only when every counted call supplies `github.copilot.nano_aiu`. Missing credits can leave the total incomplete. Use your provider’s billing records for actual charges.
- **Show more** reveals another 100 rows. Search covers all sessions in the selected model and period, including rows you have yet to load. Search narrows the table only.

## Export and share

**Export HTML** saves the active report. **Export dashboard** appears once you open Debt and Sessions in the same panel. It saves all three views, using the last completed Debt scan and the current Sessions snapshot. Refresh Debt after saving changes.

**Sessions exports respect the project scope.** Exporting from **All projects** includes the whole file’s usage. Model, date and search filters only change the display. Review filenames, comments, model names and usage before sharing. Sessions uses generic names and omits raw identifiers, prompts and responses. Keep the original JSONL file private.

Open the HTML in a browser to explore it offline. Live updates and source navigation require VS Code.

## Included skills

| Skill | Use it for |
| --- | --- |
| `/ponytail` | Apply the core coding guidance in this conversation. |
| `/ponytail-review` | Review a change for correctness, security, tests, performance and complexity. |
| `/ponytail-audit` | Examine the repository and rank actionable findings. |
| `/ponytail-debt` | List deliberate shortcuts and deferred work. |
| `/ponytail-gain` | Summarize published upstream benchmark results. |
| `/ponytail-task-to-pr` | Start a GitHub pull request or continue a review. Requires Git and a signed-in GitHub CLI. Runs only when invoked and asks before posting. |
| `/ponytail-help` | Explain controls, scope and usage. |

The extension adds `ponytail-reviewer` and `ponytail-researcher` to the Agent dropdown. **Do not add these two agents manually.** The extension installs all seven skills, so do not install a second copy from the Agent Plugin.

## Optional subagent guidance

The **Optional Agent Plugin** adds only the subagent-start hook. Install it through Copilot’s plugin manager from [this repository](https://github.com/akira69/ponytail-vscode) if you want eligible subagents to receive the active guidance automatically. When upgrading, update both the extension and Agent Plugin.

The hook requires Node.js on PATH and plugin hooks enabled in a trusted Copilot environment. Organization policy may restrict it. The built-in `general-purpose` agent does not emit the start hook, so the prepared instructions remind the parent to pass guidance explicitly.

## Updates and attribution

[akira69](https://github.com/akira69/ponytail-vscode) maintains this independent community integration under publisher `Finch13`. The original approach, prompts, skills and artwork come from [DietrichGebert’s Ponytail](https://github.com/DietrichGebert/ponytail). Extension 0.2.5 bundles upstream [Ponytail 5.4.0](https://github.com/DietrichGebert/ponytail/releases/tag/v5.4.0).

A daily workflow proposes upstream releases for review. Installed extensions use bundled guidance. Marketplace installations can use VS Code auto-update. To upgrade a GitHub installation, install the new VSIX. The optional plugin updates separately.

`upstream.json` records the imported commit and checksums. The package includes the original `UPSTREAM-README.md`, which also covers features for other hosts.

[Report an issue](https://github.com/akira69/ponytail-vscode/issues) · [Changelog](CHANGELOG.md) · [Maintainer guide](docs/MAINTAINING.md) · [MIT license](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md)
