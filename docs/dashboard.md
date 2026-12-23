# Ponytail dashboard

[Download the interactive 90-day demo](https://github.com/akira69/ponytail-vscode/releases/download/v0.2.5/ponytail-dashboard-90-days.html) and open it in a browser. This 0.2.5 snapshot uses a fictional shop project. All usage records, model names and workspace comments are synthetic. Gain shows the published benchmark.

[Inside VS Code](#inside-vs-code) · [Gain](#gain) · [Debt](#debt) · [Sessions](#sessions) · [Desktop](#desktop) · [Export](#export-from-vs-code)

## Inside VS Code

Click the Ponytail icon in the bottom status bar. The check mark shows your current mode. Opening a report leaves it unchanged.

![Ponytail status bar button](dashboard/bar.png)

![Ponytail menu with Ultra selected](dashboard/picker.png)

[See the menu in the full VS Code window](dashboard/menu.png)

The export actions sit below the reports in the sidebar. **Export HTML** saves the current report. **Export dashboard** appears after you open both Debt and Sessions.

![VS Code dark theme with compact export actions](dashboard/vscode-dark.png)

![VS Code light theme with compact export actions](dashboard/vscode-light.png)

## Gain

Choose **Output tokens** to see how the published benchmark compares the same tasks with and without Ponytail. A 45% reduction means the benchmark used 55% of the baseline output tokens. Gain uses the upstream study and does not read your Copilot history.

![Gain on a narrow screen](dashboard/gain-mobile.jpg)

## Debt

The example contains **64 shortcuts in 15 files**. Choose **No trigger** to see the 15 decisions that lack a condition for revisiting them. Select **All**, then search for `second worker` to find the in-memory queue. Its comment explains when the team should move to shared storage.

In VS Code, click a location to open the source and choose **Refresh** after saving edits. [How to mark a shortcut](../README.md#track-a-shortcut-in-debt).

![Debt on a narrow screen](dashboard/debt-mobile.jpg)

## Sessions

In VS Code, open **Sessions** to see calls that match the open folder’s Git remote. Choose **All projects** to include calls from other repositories and calls with no repository information. The HTML snapshot keeps the scope you exported. [Set up Copilot usage](../README.md#set-up-copilot-sessions).

The demo groups **3,376 calls into 525 sessions** across four fictional models. Select **All** and **Tokens** to see 23.3 million input and output tokens across the full history. Switch to **30d** and select **Atlas Pro** to compare one model with the combined chart.

The screenshots show 186 sessions and 7.9 million tokens in the last 30 days. Calendar boundaries follow the viewer’s time zone, so your period totals can vary. Search narrows the table, including sessions beyond the first 100 rows. **Show more** loads another 100 rows. [Set up your own Copilot usage file](../README.md#set-up-copilot-sessions).

![Sessions on a narrow screen](dashboard/board-mobile.jpg)

## Desktop

On a larger screen the controls move to the left sidebar. The combined HTML example offers dark, light and system themes. In VS Code the panel follows your editor theme.

![Gain on desktop](dashboard/gain.jpg)
![Debt on desktop](dashboard/debt.jpg)
![Sessions on desktop](dashboard/board.jpg)

## Export from VS Code

1. Open **Debt** and refresh the scan after saving edits.
2. Open **Sessions** in the same panel. Confirm the detected Copilot file if prompted. Keep **Current project** to export just the open repository’s usage, or select **All projects** for every session in the file.
3. Choose **Export dashboard** to save all three reports. To save one report, open it and choose **Export HTML**.

The HTML includes all entries in the selected reports, even those hidden by filters or pagination. Check the full contents before sharing. Older exports contain their original rendering code. Export again with 0.2.3 or later to get the calendar fixes.
