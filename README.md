# Orbit

Download **Orbit.exe** from [the latest release](https://github.com/Vocal101/Orbit/releases/latest) and double-click it on Windows x64. The executable includes the dashboard and Node.js. Keep it anywhere on the PC. It unpacks once per build under `%LOCALAPPDATA%\Orbit\apps` and opens a local app window in Edge or Chrome. The [local dashboard](http://127.0.0.1:47736/) also works in your browser.

Opening Orbit again reuses its server. Closing a window leaves the indexer running. Use **Settings → Quit Orbit** to stop it before opening a newer build. Nightshift and agent sessions stay open independently. No startup task is installed.

## Connect Claude Code outside Orbit

1. Go to **Usage → Plan limits → Claude Code → Connect limits** and choose **Enable status line**. If the button already says **Connected across sessions**, the user-wide connection is active.
2. Start or restart an interactive Claude Code terminal in any project. Use Claude Code as usual. Once Claude provides a rate reading, the terminal shows usage and reset times and Orbit updates its two limit windows.
3. Open **Usage** to see when each window resets in your local time zone. The status line can update the reading while Orbit is closed. The next launch picks it up from disk.

The integration uses the signed-in CLI's [status-line fields](https://code.claude.com/docs/en/statusline). A plan that doesn't provide limits, a custom project status line, or a headless session without a status line can leave the last reading unchanged. A prior build's runtime folder can still be in use by a global status line. Disconnect through Settings before removing Orbit's local data.

## Daily workflow

- In **Sessions**, choose **Open** for attached or active sessions, **Running** for current work, or filter by folder and provider. **Ctrl K** finds projects, sessions, agents and models.
- Select a session to see its recent activity, token count, model and children. Select a child to see its own progress, tool calls and latest updates. When a plan exists, checked steps come from the recorded plan. The activity timeline keeps the last 48 events, grouping repeated tools. Counts reflect recorded work, not an estimate of time left.
- **Projects** joins providers by folder and includes folders discovered by Nightshift. Pin frequent projects, open their folders or start a new session. A chat started at Home can be attributed to its most frequently edited top-level folder. Always check the folder before resuming work.
- **New session** opens the selected CLI in Windows Terminal with your existing sign-in and permissions. **Resume in CLI** opens a supported parent thread by its session ID. A desktop-only feature or an unavailable folder can prevent a CLI from resuming a thread.
- The bell lists recently failed or waiting sessions and runs needing attention. Orbit checks local files about every six seconds. The live indicator requests an extra check.

## Usage and reset times

**Usage** covers the most recent 7, 14 or 30 local calendar days including today. Hover on the chart or use its arrow keys to inspect dates. Click legend entries to toggle lines. The change is relative to the preceding equal-length period. Export downloads the selected token measure as daily CSV totals for each provider.

The provider bars on Overview show each provider's share of the selected token total. **Usage → Plan limits** shows provider-reported quotas. They are separate measurements. Input, cache creation, cache reads and output are included in totals. The cache filter helps compare fresh work. The counts cover visible local histories and can differ from account-wide billing or plan usage. Deleting logs removes their contribution. There is no price estimate.

- Codex windows and reset timestamps come from the most recent applicable local token event. A primary window can itself be weekly. Expired readings are flagged until a new one arrives.
- Claude Code token counts work from local logs. For plan readings, start **New session → Claude Code** with the session status line selected. This only supplies extra settings to that CLI process. Orbit respects an existing custom status line. For sessions launched elsewhere use **Connect limits → Enable status line** and reopen Claude Code. This opt-in change backs up the Claude user settings next to the original. Disconnect in Settings. If you have your own status line the dialog shows the command to integrate with it.
- Claude Code supplies [rate limits through its status line](https://code.claude.com/docs/en/statusline). Orbit saves the percentages, reading time and reset timestamps. No limits are invented if a subscription or CLI does not expose them. Only the most recent account reading per provider is displayed.
- Codex turn records, live Claude process metadata and log activity inform the status labels. Open and idle are distinct from running. Sessions without a confirmed live process or a completion event eventually turn idle. Provider changes to local formats can affect coverage.

## Night Shift

Orbit reads your existing Nightshift queue. Opening the Night Shift tab connects to the local service and starts it if needed. **Scan projects** refreshes its inventory. **Add task** pins a task. Suggestions come from Nightshift and can change when a suggestion is skipped or a task is added. Turning suggestions off leaves only manual tasks. Changes are shared with the standalone app.

Use **Review & schedule** to check the exact queue, evidence, project instructions, providers and time budget. Start immediately or select the next occurrence of a local time. A schedule is for one run. The Codex reserve depends on available quota readings and cannot guarantee a billing cap. A run sends work to the chosen providers and can consume paid usage. Nightshift prepares project copies when scheduling. Only include trusted projects. Keep Windows awake and Nightshift running through the window. Results are available from run history. Review changes before applying them. Nightshift is an optional separate application. See its local README for snapshot limits, sign-in, exclusions and patch export.

## Additional providers

Open **Settings → Add provider → Open providers folder**. Have an adapter write a snapshot to a file such as `my-agent.json`. Start the filename with a lowercase letter, use up to 31 lowercase letters, digits or hyphens, and choose a unique name other than the built-ins. Write to a temporary file then rename it to avoid partial reads. Each new snapshot replaces the old one. Delete the file to disconnect. This interface is for monitoring. CLI launch and Nightshift execution use their built-in integrations.

```json
{
  "name": "Local agent",
  "updated": "2026-12-25T06:00:00Z",
  "limits": { "seven_day": { "used_percentage": 15, "resets_at": 1798328262 } },
  "sessions": [
    {
      "id": "one",
      "title": "Improve keyboard navigation",
      "cwd": "C:\\Projects\\Example",
      "model": "example",
      "status": "Completed",
      "started": "2026-12-25T05:20:00Z",
      "updated": "2026-12-25T06:00:00Z",
      "dailyTokens": { "2026-12-24": 1200 },
      "events": [{ "title": "Completed review", "at": "2026-12-25T06:00:00Z" }]
    },
    { "id": "two", "parent": "one", "title": "Review tab order", "status": "Completed", "updated": "2026-12-25T05:50:00Z" }
  ]
}
```

Use short unique session IDs. Valid states are Running, Waiting, Idle, Completed, Stopped and Failed. Optional limits accept five_hour and seven_day with Unix reset seconds. Supply local dates for dailyTokens, excluding sub-agent totals from parents. Include at most 2,000 sessions per snapshot.

## Local data and development

Orbit listens on loopback only. Other programs running under your account can access local files and the service. The SQLite index at `%LOCALAPPDATA%\Orbit` contains condensed activity, local paths and token metadata. Treat it as private. Redaction of excerpts is best effort. The app reads Codex and Claude session files and opens Codex databases read-only. It does not read your API keys. Project pins live in the browser. Use Settings to open the data folder. To rebuild the index, quit Orbit and remove only the index.sqlite files in that folder.

For development on Windows x64, use Node.js 24, run `npm ci`, `npm run build`, `npm test` and `npm start`. To package the app, run `.\build-launcher.ps1` from PowerShell. Add `-DesktopShortcut` to create a desktop shortcut. The script uses the Windows .NET Framework compiler and a signed x64 Node.js binary with a matching distribution license under `licenses/`. This release uses Node.js 24.22.3. Run `npm test` again after packaging to include the standalone launch and status-line test. The tests use fixtures and a simulated Nightshift service. They never launch paid agent runs.

The default paths use the Windows home folder. Overrides include CODEX_HOME, CLAUDE_CONFIG_DIR, ORBIT_HOME, ORBIT_PORT, NIGHTSHIFT_APP, NIGHTSHIFT_HOME and NIGHTSHIFT_PORT. Nightshift is expected at `%USERPROFILE%\Nightshift` with its existing plan helpers and local API. Third-party notices for the bundled interface are in licenses.

