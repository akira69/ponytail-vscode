# Ponytail dashboard

These screenshots show Ponytail 0.2.2 in VS Code and its exported HTML in a browser. Gain uses the published Ponytail benchmark. Debt and Sessions use example data. The token and credit totals come from three synthetic Copilot chat calls.

[Gain](#gain) · [Debt](#debt) · [Sessions](#sessions) · [Desktop](#desktop)

## Inside VS Code

Click the status bar button to choose a mode or open a report.

![Ponytail status bar button](dashboard/bar.png)

![Ponytail menu with Ultra selected](dashboard/picker.png)

[See the menu in the full VS Code window](dashboard/menu.png)

The export actions sit below the reports in the sidebar. **Export HTML** saves the current report. **Export dashboard** appears after you open both Debt and Sessions.

![VS Code dark theme with compact export actions](dashboard/vscode-dark.png)

![VS Code light theme with compact export actions](dashboard/vscode-light.png)

## Gain

Select a metric to compare the same tasks with and without Ponytail. Each colored bar shows the percentage saved.

![Gain on a narrow screen](dashboard/gain-mobile.jpg)

## Debt

Search the comments, select a file or filter for shortcuts with no recorded trigger to revisit them.

![Debt on a narrow screen](dashboard/debt-mobile.jpg)

## Sessions

Select a model and date range to see session totals and activity.

![Sessions on a narrow screen](dashboard/board-mobile.jpg)

## Desktop

On a larger screen the report controls move to the left sidebar. The theme control switches between dark, light and system settings.

![Gain on desktop](dashboard/gain.jpg)
![Debt on desktop](dashboard/debt.jpg)
![Sessions on desktop](dashboard/board.jpg)

## Export from VS Code

Click the Ponytail icon at the bottom of the editor. Open Debt, then open Sessions and select the local Copilot JSONL file. Choose **Export dashboard** to save all three reports together. **Export HTML** saves the current report alone. Check the full contents before sharing, including entries hidden by filters.
