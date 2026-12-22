# Ponytail Copilot Sync

<img src="media/ponytail-integration.png" alt="Community integration icon based on upstream Ponytail artwork, with editor and plug badges" width="128">

**DietrichGebert's Ponytail coding guidance, packaged for GitHub Copilot in Visual Studio Code.** Choose a persistent guidance level, use the bundled review skills, and encourage smaller, maintainable changes.

## Why this extension exists

[Ponytail](https://github.com/DietrichGebert/ponytail) is DietrichGebert's project. The original prompts, coding approach, skills, and artwork come from upstream; credit belongs to their creators.

This community integration makes that work convenient to install and use in GitHub Copilot in VS Code. Our contribution is the editor packaging, mode selector, host-specific instructions, and maintenance of reviewed upstream updates. It is independently maintained by [akira69](https://github.com/akira69/ponytail-vscode), published as `Finch13`, and is not an official upstream or Microsoft release.

Ponytail encourages the agent to understand the code, reuse what exists, and make the smallest complete change while retaining validation, error handling, security, and meaningful tests. It supplies instructions, not a separate AI model or a guarantee of model behavior.

## Get started

1. Install **Ponytail Copilot Sync** from the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=Finch13.ponytail-dietrichgebert-sync).
2. Open a project in VS Code **1.142.0 or later**, with GitHub Copilot chat available.
3. Click **Ponytail: FULL** in the bottom status bar or run **Ponytail: Modes and Reports** from the Command Palette.
4. Choose a mode, then use Copilot chat as usual. For example: “Review this change for correctness and unnecessary complexity.”

No separate Ponytail API key or service is required. Copilot has its own access requirements. The extension bundles its guidance locally and does not download prompts at runtime; Copilot itself still needs its normal model connection.

## Open a report

Click the Ponytail status icon and choose a report. Your mode stays selected, even when Ponytail is Off. Use the sidebar to move between reports. In narrow windows, the same controls appear across the top. [Preview the dashboard](https://github.com/akira69/ponytail-vscode/blob/v0.2.3/docs/dashboard.md).

| Report | What you can do |
|---|---|
| **Gain** | Select lines of code, output tokens, cost or time to compare Ponytail with the published baseline. Check the pass rates alongside it. These are upstream Claude Code benchmark results. They cannot measure savings in your workspace. |
| **Debt** | Review marked shortcuts in the first workspace folder. Search by path or comment, filter by file or **No trigger**, and click a line to open the source beside the report. Use **Refresh** after saving edits. |
| **Sessions** | Select the Copilot OpenTelemetry JSONL file from VS Code. Inspect calls grouped by conversation and model. Ponytail refreshes when the file changes. |

**Export HTML** saves just the current report as an interactive offline page. Sessions exports are snapshots with the share card.

**Export dashboard** appears after opening both Debt and Sessions in the same panel. It saves all three views in one offline file. It uses the last completed Debt scan and the current Copilot sessions. Use **Refresh** in Debt and **Change usage file** in Sessions to update them before exporting. Closing the panel clears those selections.

Both exports include all entries in the exported reports, even those hidden by filters. Review file names, comments and session details before sharing. Source navigation and refresh require VS Code.

The Debt scan reads saved text files up to 2 MiB in the first filesystem folder, honoring nested `.gitignore` rules. It skips symlinks, binary files, `.git`, `node_modules` and `.vscode-test`. The report flags large files and inaccessible paths and stops at 2,000 markers. It shows up to 2,048 characters per note. It looks for `shortcut:` and older `ponytail:` comments after `//`, `#`, `/*`, `--` or `<!--`. Write `// shortcut: single process, add a queue when workers scale`. The first comma, semicolon or arrow separates the decision from its revisit trigger. This text scan can match examples in documentation and cannot infer whether the trigger is sufficient.

Gain and Debt work without telemetry. Sessions requires a local Copilot file. See the setup below.

### Set up Copilot Sessions

1. In VS Code User Settings, find **Agent Host OTel**. If your organization allows it, enable `chat.agentHost.otel.enabled`, set `chat.agentHost.otel.exporterType` to `file` and set `chat.agentHost.otel.outfile` to a private absolute path ending in `.jsonl` outside your repository. Keep `chat.agentHost.otel.captureContent` off. For the older Local harness, use the equivalent `github.copilot.chat.otel.*` settings. Follow the [VS Code OpenTelemetry guide](https://code.visualstudio.com/docs/agents/guides/monitoring-agents) for your runtime. These settings affect where VS Code sends telemetry. Check your existing configuration before changing it.
2. Start a new Copilot conversation. Once VS Code has written the file, click **Ponytail → Sessions** and select it. The extension leaves your settings alone. It checks for changes every three seconds while the report panel is open. Use **Change usage file** to switch files. Closing the panel forgets the selection.
3. Use a file of at most 32 MiB and 10,000 sessions. Rotate large files. The dashboard shows the latest successful snapshot if a read fails. A partially written record can appear as skipped until VS Code finishes it.

Sessions counts completed `chat` spans with both input and output tokens. Repeated trace and span IDs count once. Records are grouped by conversation when available, otherwise by trace, and assigned to the first call's day in the viewer's time zone. Sessions follows the nearest parent conversation when agents share a trace. The table shows 100 rows at a time. Search and totals include all matching sessions. Model time adds call durations, including overlapping calls. Known AI credits count sessions where every call supplied `github.copilot.nano_aiu`. Missing data can make totals incomplete. These figures do not determine your bill.

In a Remote SSH window, select the file on the machine where the Copilot runtime writes it. Ponytail uses the VS Code filesystem for the selected URI. It does not copy telemetry between machines or combine separate files.

The original JSONL file can contain sensitive metadata. Keep it private. The dashboard uses generic session names and model names. It leaves out raw identifiers, paths, prompts and responses. The standalone export stops updating. A combined export also contains workspace Debt entries.

## Choose a mode

| Mode | Guidance |
| --- | --- |
| **Lite** | Build the requested change and mention a simpler option. |
| **Full** | Make the smallest complete change and check meaningful logic. The default. |
| **Ultra** | Also question whether the requested work needs to exist. |
| **Off** | Stop automatically adding Ponytail guidance to future requests. |

Your selection persists for the workspace. Multiple windows observe mode changes; multi-root windows currently use the first folder. Changing mode through a chat message or `/ponytail` does **not** change the saved setting. Off cannot remove instructions already in chat history; start a new chat when you need a clean context.

## Why no `@ponytail` or dedicated Ponytail agent?

Ponytail supplies guidance to the Copilot agent you already use. Selecting Lite, Full, or Ultra enables the corresponding chat instructions automatically in supported Copilot chat. You do not need to switch agents or type `/ponytail` before every request.

- **`/ponytail`** explicitly loads the core skill into the current conversation. Other slash skills, such as `/ponytail-review`, request a specific workflow. They do not change the saved mode. See [skills as slash commands](https://code.visualstudio.com/docs/agent-customization/agent-skills#use-skills-as-slash-commands).
- **`@ponytail`** would address a separate chat participant, which this extension does not register. Microsoft has deprecated extension-provided chat participants: they are unsupported in the newer Copilot harness and retained only for Local-harness compatibility. See [Microsoft's migration guidance](https://code.visualstudio.com/docs/agent-customization/migrate-customizations#replace-chat-participants).
- **A dedicated Ponytail agent** would be another role in the Agent dropdown. That is useful when a workflow needs its own tools or model, but ordinary Ponytail guidance does not: the selected mode adds it to your existing workflow. An extra general-purpose agent would duplicate that role and add another selection to maintain.

The optional reviewer and researcher agents below serve focused roles; neither is required to use Ponytail's persistent guidance.

## Included skills

| Skill | Use it for |
| --- | --- |
| `/ponytail` | The core minimal, maintainable coding approach. |
| `/ponytail-review` | Review a change for correctness, security, tests, performance, and complexity. |
| `/ponytail-audit` | Examine the whole repository and rank actionable findings. |
| `/ponytail-debt` | List deliberate shortcuts and deferred work. |
| `/ponytail-gain` | Show upstream benchmark results, not measurements of this extension. |
| `/ponytail-task-to-pr` | Start a GitHub pull request or continue a review. Requires Git and a signed-in GitHub CLI. Runs only when you invoke it and asks before posting. |
| `/ponytail-help` | Explain controls, scope, and usage. |

The extension contributes `ponytail-reviewer` and `ponytail-researcher` to the Agent dropdown automatically. **Do not add these two agents manually.** It also installs all seven listed skills; do not install a second copy from the Agent Plugin.

## Optional subagent guidance

The extension and plugin have separate jobs:

- **VS Code extension:** provides the mode control, skills, chat instructions, and the two custom agents above.
- **Optional Agent Plugin:** adds only the subagent-start hook, which supplies Ponytail guidance to eligible subagents. It does not add another copy of the skills or custom agents.

You can install both. The plugin does not add duplicate agents. Install the [GitHub Copilot Agent Plugin](https://github.com/akira69/ponytail-vscode) through Copilot's plugin manager only if you want its automatic subagent guidance.

When upgrading from an older release, update both the extension and Agent Plugin to remove previously discovered duplicate skills. If you do not use automatic subagent guidance, uninstall the optional plugin.

That optional hook requires Node.js on PATH and plugin hooks enabled in a supported, trusted Copilot environment; organization policy may restrict it. The built-in `general-purpose` subagent does not emit the start hook, so the parent must pass the guidance explicitly. The prepared prompts include that reminder.

## Updates, support, and attribution

A daily workflow checks upstream releases and proposes tested updates for maintainer review. Installed copies receive those changes only after a new extension version is published; enable VS Code extension auto-update if desired. Sideloaded VSIX packages and the optional Agent Plugin have separate update paths.

If the updater fails, GitHub Actions opens an **Upstream update failed** issue with the release (when known), failed step, troubleshooting advice, and a link to the run. Repeated failures refresh the open issue. Close it after verifying a successful retry.

- **Original Ponytail:** [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail).
- **Integration issues:** [akira69/ponytail-vscode/issues](https://github.com/akira69/ponytail-vscode/issues).
- **Release notes:** [CHANGELOG](CHANGELOG.md).
- **Build, provenance, and release process:** [maintainer guide](docs/MAINTAINING.md).
- **License and artwork credit:** [MIT license](LICENSE) and [third-party notices](THIRD-PARTY-NOTICES.md).

Raw upstream core/help sources are retained and verified by checksum. `upstream.json` records the imported release, commit, and checksums. The package includes `UPSTREAM-README.md` verbatim for reference; it also describes features for other hosts that this extension does not provide. A small, checked build adaptation supplies truthful VS Code controls while preserving the coding rules. Upstream benchmark figures are not promised results for Copilot; live model behavior depends on the host, model, and task.
