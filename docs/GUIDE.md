# Orbit user guide

[Orbit overview](../README.md) · [Night Shift](#night-shift) · [Auto wake-up](#auto-wake-up) · [Development](#local-data-and-development)

Download **Orbit.exe** from [the latest release](https://github.com/Vocal101/Orbit/releases/latest) and double-click it on Windows x64. The executable includes the dashboard, Node.js and the Night Shift engine. Keep it anywhere on the PC. It unpacks once per build under `%LOCALAPPDATA%\Orbit\apps` and opens a Windows desktop window owned by Orbit.exe. The desktop app uses the [Microsoft WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) for its interface. The [local dashboard](http://127.0.0.1:47736/) also works in your browser.

Opening Orbit again reuses its server. Closing a window leaves the indexer running. Use **Settings → Quit Orbit** to stop it before opening a newer build. Stop or finish any Night Shift run before quitting. Separate terminal sessions stay open. Windows sign-in startup is optional and off by default.

## Windows taskbar

Keep the executable in a stable location. Right-click the running Orbit icon and choose **Pin to taskbar**. An old Edge pin still belongs to the browser. Reopening Orbit brings its existing desktop window to the front. The desktop UI and the optional browser dashboard share the same local server. When upgrading from a browser-only build, visit the local dashboard once in your original browser profile to import any project pins.

## Sub-agent views

Choose a view in **Settings → Sub-agent view** or on **Sub-agents**. **List** is the default. **Desk pets** pairs Claude Code with a static orange pixel crab and Codex with a blue robot. **Space fleet** gives each agent a spacecraft.

**3D office** seats up to six sub-agents per floor. Each worker has a consistent pixel portrait in Overview and the details panel. Running agents type, waiting agents raise a hand and completed agents turn away from the keyboard. Select a worker, desk or name to see the assignment, project, provider, progress and recent events. **Full activity** opens the session history.

- Drag to rotate, Shift-drag to pan and scroll or pinch to zoom. With the room focused, use the left and right arrow keys, + and −, or 0 to reset.
- Switch floors with the arrows at the top left. Expand the room or hide names at the top right.
- **Preview motion** shows six sample workers without starting sessions or consuming tokens. **Live floor** returns to your agents.
- **Pause motion** freezes the animation. Orbit also respects reduced motion. The office loads [Three.js](../licenses/three.txt) locally and needs WebGL 2. If the renderer is unavailable, you can still select agents from a list.

## Connect Claude Code outside Orbit

1. Go to **Usage → Plan limits → Claude Code → Connect limits** and choose **Enable status line**. If the button already says **Connected across sessions**, the user-wide connection is active.
2. Start or restart an interactive Claude Code terminal in any project. Use Claude Code as usual. Once Claude provides a rate reading, the terminal shows usage and reset times and Orbit updates its two limit windows.
3. Open **Usage** to see when each window resets in your local time zone. The status line can update the reading while Orbit is closed. The next launch picks it up from disk.

The integration uses the signed-in CLI's [status-line fields](https://code.claude.com/docs/en/statusline). A plan that doesn't provide limits, a custom project status line, or a headless session without a status line can leave the last reading unchanged. A prior build's runtime folder can still be in use by a global status line. Disconnect through Settings before removing Orbit's local data.

## Daily workflow

- In **Sessions**, choose **Open** for attached or active sessions, **Running** for current work, or filter by folder and provider. **Ctrl K** finds projects, sessions, agents and models.
- Select a session to see its recent activity, token count, model and children. Select a child to see its own progress, tool calls and latest updates. When a plan exists, checked steps come from the recorded plan. The activity timeline keeps the last 48 events, grouping repeated tools. Counts reflect recorded work, not an estimate of time left.
- **Projects** joins providers by folder and includes folders discovered by Night Shift. Pin frequent projects, open their folders or start a new session. A chat started at Home can be attributed to its most frequently edited top-level folder. Always check the folder before resuming work.
- **New session** opens the selected CLI in Windows Terminal with your existing sign-in and permissions. **Resume in CLI** opens a supported parent thread by its session ID. A desktop-only feature or an unavailable folder can prevent a CLI from resuming a thread.
- The bell lists recently failed or waiting sessions and runs needing attention. Orbit checks local files about every six seconds. The live indicator requests an extra check.

### Hand a session to Night Shift

Open a session or sub-agent and select **Send to Night Shift**. Orbit matches the most specific enabled project folder and drafts instructions from the session title and unfinished plan steps. Review the path, change the agent if needed and edit or clear the recent activity excerpt. If no folder matches, choose an eligible project or run a sweep. **Add to queue** creates a pinned task. This does not resume the original thread or start a run. Autonomous projects can pick up pins at the next scheduled shift.

## Usage and reset times

**Usage** covers the most recent 7, 14 or 30 local calendar days including today. Hover on the chart or use its arrow keys to inspect dates. Click legend entries to toggle lines. The change is relative to the preceding equal-length period. Export downloads the selected token measure as daily CSV totals for each provider.

The provider bars on Overview show each provider's share of the selected token total. **Usage → Plan limits** shows provider-reported quotas. They are separate measurements. Input, cache creation, cache reads and output are included in totals. The cache filter helps compare fresh work. The counts cover visible local histories and can differ from account-wide billing or plan usage. Deleting logs removes their contribution. There is no price estimate.

- Codex windows and reset timestamps come from the most recent applicable local token event. A primary window can itself be weekly. Expired readings are flagged until a new one arrives.
- Claude Code token counts work from local logs. For plan readings, start **New session → Claude Code** with the session status line selected. This only supplies extra settings to that CLI process. Orbit respects an existing custom status line. For sessions launched elsewhere use **Connect limits → Enable status line** and reopen Claude Code. This opt-in change backs up the Claude user settings next to the original. Disconnect in Settings. If you have your own status line the dialog shows the command to integrate with it.
- Claude Code supplies [rate limits through its status line](https://code.claude.com/docs/en/statusline). Orbit saves the percentages, reading time and reset timestamps. No limits are invented if a subscription or CLI does not expose them. Only the most recent account reading per provider is displayed.
- Codex turn records, live Claude process metadata and log activity inform the status labels. Open and idle are distinct from running. Sessions without a confirmed live process or a completion event eventually turn idle. Provider changes to local formats can affect coverage.

### Usage forecasts and reminders

While Orbit runs, it keeps a local history of provider percentages and reset times in the index. Forecasts use the change between the earliest and latest recent readings in the same window. They require at least three observations, two increases and a change of at least one percentage point. The short-window estimate uses up to 90 minutes of readings spanning at least 10 minutes and expires after 15 minutes without an update. The weekly estimate uses up to 24 hours spanning at least six hours and expires after two hours. A new reset time or a drop in reported usage starts a fresh series.

An estimate assumes the same pace continues. For a five-hour window with at least 25% projected to remain, Orbit can suggest starting Night Shift an hour before reset. It never changes your schedule. A forecast cannot enforce a budget.

Choose **Notify me at this reset** under a window for a reminder at the reported time. The bell keeps the reminder until dismissed. Windows can show a notification while the desktop window is open. Reopen Orbit to see missed reminders. A reminder indicates that the scheduled time arrived, even if the provider has yet to report a new balance.

## Agent defaults

Choose **Settings → Default agent → Change default**, select Codex or Claude Code, then choose a model and reasoning effort. **Save default** applies to future sessions and Night Shift runs. The same app-wide setting is available in **Night Shift → Workspace settings**. Existing installations start on **Auto**.

1. **Set a project preference** in Projects by opening the folder and choosing **Set project agent**. Within Night Shift you can also select a project and choose **Edit project**. Orbit matches the folder path across both views.
2. **Override one task** by selecting it in the queue and choosing its agent, model and effort. Saving a suggestion pins it. Choose **Use project default** or **Use app default** to restore inheritance. Choosing **Auto** explicitly allows any selected agent to take that task.
3. **Review the assignments** in **Review run**. A task with an explicit agent requires that agent to be selected and signed in. An unattended schedule skips incompatible assignments and keeps the pins for later. Check the agent list under **Schedule** when changing your defaults. Continuous refills use the project and app choices from the start of the run.
4. **Override one interactive session** in **New session**. Changing the model there leaves the saved defaults intact. Resuming an existing session retains its own configuration. Auto wake-up uses its independent temporary sessions.

Orbit reads visible Codex model IDs and advertised effort levels from local CLI and desktop catalogs. If you have both Windows installations, Orbit checks their CLI versions and can use the newer desktop executable. The [Codex configuration reference](https://developers.openai.com/codex/config-reference/) describes model-specific reasoning effort. [Claude Code model aliases](https://code.claude.com/docs/en/model-config) follow the models available on your account. Choose **Custom model ID** for an exact identifier your CLI accepts.

Higher effort may consume more tokens or take longer. A model listed locally can still be unavailable on your plan. Provider policies can limit the effective effort. **CLI default** and **Model default** omit the corresponding override. Orbit passes these choices per launch and leaves your global CLI configuration intact.

## Auto wake-up

Choose **Auto wake-up** in Usage, Night Shift or Settings. The two schedules are independent of overnight tasks. Both default to 7 AM every day, switched off. Set a provider's local start time and days, then choose **Save wake-ups**. Each provider can run at most once per local calendar day. The scheduler skips missed minutes, including nonexistent times when the clocks change. An attempt is recorded before sending so restarts and errors cannot trigger an automatic retry that day.

Orbit checks the installed CLI for a Claude.ai or ChatGPT sign-in before sending the fixed prompt `hi` from a temporary folder. [Claude Code](https://code.claude.com/docs/en/cli-reference) uses print mode with `--no-session-persistence`, safe mode and tools disabled. [Codex](https://developers.openai.com/codex/cli/reference/) uses `exec --ephemeral`, read-only mode and the shell tool disabled. Orbit stores the latest attempt time and outcome for each provider and discards the reply. Update the CLI and check its sign-in if you see a failed or skipped attempt. Provider records may remain. Requests count toward usage. Window timing depends on your plan and on any existing activity. Temporary requests may not generate a local usage reading.

Windows must be awake with Orbit running. Enabling sign-in startup in either schedule creates one shared shortcut. Turn it off in both dialogs to remove the shortcut.

## Night Shift

Orbit includes the project scanner, queue, reports and [Sleepy Token](https://github.com/erkamyaman/sleepytoken) runner. You can use every Night Shift control inside Orbit. No separate app or server is required. Windows x64, Git for Windows and at least one signed-in coding CLI are needed for project runs. Sweeps and queue editing work without an agent login.

### Upgrading from Nightshift

Finish or stop any run in the old app, then exit it. On first launch Orbit copies the old `%LOCALAPPDATA%\Nightshift\workspace.json` into `%LOCALAPPDATA%\Orbit\nightshift`. This preserves priorities, preferences, notes, exclusions, tasks, scan results, sweep history and run records. Orbit stores future work under its own folder. Edits in the two apps are independent after import. Keep any original run folders for older reports and patches, which refer to their original paths. Orbit never starts an imported queue automatically.

### Project permissions

Choose the permission beneath a name in **Night Shift → Projects**, or open a project for the full descriptions. Priority controls ordering. Permission controls how Orbit can use the project.

| Permission | Reviewed queue | Continuous refills |
| --- | --- | --- |
| Approval required (default) | May suggest work. Check the approval box for the listed tasks before starting. | Never |
| Autonomous | May suggest work. Review the initial queue before starting. | Eligible only when continuous mode is on |
| Manual only | Only tasks you explicitly add or pin | Never |
| Disabled | Skip future sweeps and suspend any pins. The row stays available so you can restore access. | Never |

### Building a longer queue

Use **Suggest tasks** from the queue or **Review run** to see suggestions based on the latest sweep. Filter to one project or **Autonomous only** for recurring work. Select individual findings, the first five or ten, or all available suggestions up to the 50-task limit. **Fill to 20** appears when there are enough suggestions to reach twenty. The picker cycles through eligible projects in priority order, returning for more distinct findings from the same folders. Hidden, stale, disabled and manual-only projects are excluded.

Adding tasks pins the current queue and the new items together. An approval check resets when the list changes. Edit pins to revise or remove them. Pins from hidden or disabled projects remain suspended and count toward the storage limit. After adding tasks to a continuous review, check the updated task limit. The recurring nightly limit is separate. Change it under **Schedule**. Adding tasks during a run changes the next queue.

Tasks waiting on a decision are set aside. After an error, the runner tries other ready tasks before retrying. Three consecutive failed turns can retire an agent. Completed items leave the queue even if other tasks still need attention. Review incomplete tasks in **Run history**. Each task works from a separate copy, so avoid queueing dependent steps that require another task’s patch to be applied first.

### Recurring schedule

Open **Night Shift → Schedule**, choose bedtime and wake-up time, then select every night, weeknights or individual start days. Choose agents, a nightly task limit, a per-turn limit and a usage reserve. Check the next local start and stop times, then choose **Enable schedule**. For example, Friday 11 PM through 7 AM finishes on Saturday.

Only projects marked **Autonomous** are eligible. Each night Orbit checks the agents and scans those folders for work. Pinned tasks for eligible projects go first. The run continues with automatic refills within the nightly limits. The one-time queue controls are independent. Changes to the schedule apply to future starts. Pausing also stops an active recurring run. **Skip next start** leaves the other nights intact.

Orbit records each start date before it checks for work. It can catch up inside an already enabled window after a restart, but never replays a claimed night. If another run is active, no eligible tasks remain, or none of the chosen agents is signed in, the night is skipped. **Run history** shows runs and skipped nights. You can stop a shift early without cancelling future nights.

Keep Windows awake. You can close the Orbit window. **Quit Orbit** shuts down its background service. In the installed Windows app you can optionally start that service silently at sign-in. This creates an **Orbit Night Shift** shortcut in your Windows Startup folder. Pausing the schedule or clearing the checkbox removes it if Auto wake-up does not also request startup. Keep Orbit.exe in place while this is enabled.

### Continuous Night Shift

1. Give at least one trusted project **Autonomous** permission. Turn on **Continuous Night Shift** in the run queue and select **Review run**. This switch applies to one shift. It defaults to off.
2. Check the first batch and the list of autonomous projects. To start with just autonomous suggestions, switch off **Auto-fill from priorities** and clear any unwanted pins first. The initial queue can include approved and explicitly added work. Newly enabled projects cannot join an existing shift.
3. Choose agents, start time, local wake-up time, reserve, minutes per agent turn and total task limit (12 by default, up to 50, including the first batch). Choose **Start run** or **Schedule run**.
4. After each batch that finishes or has only isolated issues, Orbit checks the approved autonomous folders for new work. It combines fresh local findings with previously indexed session leads, skips dismissed or completed items and selects at most one new task per eligible project in the original priority order. **Auto-fill up to** controls batch size. Each batch uses fresh isolated copies of the source folders. Earlier patches are kept separately for you to review and reconcile.
5. The shift ends at wake-up, the total task limit, a reported reserve on a selected account, a runner error, an interrupted batch or exhaustion of eligible work. Reserves depend on reported usage. Missing or delayed readings can allow overages. Revoking access or changing the scan folders stops the run. Open **Run history** for the stop reason, reports and individual patches. Use **Stop run** to cancel a scheduled or active shift.

Keep the PC awake with Orbit running. Closing the desktop window leaves the server running. A restart does not automatically resume a shift.

### Prepare a run

1. **Night Shift → Projects** shows the last sweep. The first visit on a fresh installation starts a local scan. **Run sweep** refreshes it. Open **Night Shift settings** to choose folders, exclusions, time budget, session sources, history length and the number of suggestions. **View report** shows scan coverage and exports a Markdown file. Reports may contain local paths and request excerpts.
2. **Auto** ranks projects using recent activity, session frequency, uncommitted changes, conflicts and unfinished work. Use **Manual** to restore your own order. Drag a row, use arrow keys on the priority number or open the project to change its rank, name or instructions. Hide projects without touching their files.
3. **Findings** lets you search and filter evidence, edit suggestions, dismiss or restore them, and queue an item. Auto-fill suggests one task per eligible project, up to three by default. Add tasks for an existing or new project with the plus button. Edit a suggestion to pin it. Choosing a queue position saves the visible order and disables auto-fill.
4. Open **Agents** to check the local Codex and Claude Code logins, sign in, or refresh connections. **Review run** shows the exact tasks, evidence, project instructions, agents, time budget, per-turn limit and Codex reserve. Select **Now** or the next occurrence of a local time. The start time in **Review run** is one-time. The two agents can process tasks in parallel and hand off work when usage runs out.
5. Keep Windows awake and Orbit running. You can close the window. **Run history** shows sweep summaries, live run status, controls to stop, activity logs, reports, questions, plans and output folders. Completed tasks leave the queue. Review partial work before retrying. **Export Git patch** downloads changes relative to the initial snapshot. If applying an export manually, inspect the patch and run `git apply --check` first.

### Morning briefing and patch review

After a shift ends, the Night Shift card on **Overview** shows the most recent run’s results. **Review overnight work** opens that run. **Mark reviewed** restores the usual queue and schedule card. Run history keeps all results.

**Apply several patches together.** In Orbit 1.8.1 or later, open **Night Shift → Run history → Agent runs** and select a run by its start time. **Review all patches** works across batches and projects, including older nights with saved working copies. Expand a file count to read the diff and clear the checkbox for any task you want to skip. **Apply all patches** or **Apply selected** confirms the changes. Unchecked patches remain available.

Orbit leaves unfinished tasks, overlapping patches, conflicts and unsupported files for individual review. Already applied and discarded patches stay out of the selection. Orbit checks the selected patches again before writing, then applies one combined patch per project folder. If a later folder fails, earlier successful folders stay applied. Check the result list before retrying. These changes stay local and unstaged until you choose what to commit and push.

1. Expand a task to read the agent’s summary and test notes. Test labels are inferred from the report. Orbit does not independently rerun the tests. **Shared files** means another task in that run changed at least one of the same files. Check both patches before applying either.
2. Select **Review patch** to see the affected files and a unified diff. Green lines are additions and red lines are deletions. Orbit checks the current folder with Git. Choose **Apply patch → Confirm apply** to update that folder. Orbit rechecks the patch contents and applicability and leaves the Git index alone. Review and test the resulting changes before committing. **Discard patch** hides that proposal from the count. **Restore** makes it available again.
3. If a file conflicts, a project has been disabled or a patch contains binary, protected or oversized changes, review it manually using **Results** or **Export Git patch**. Exports include tracked edits and eligible new files. Check the results folder for omitted files. New projects have no destination for automatic application.
4. For a blocked task, write your decision in **Your answer** and select **Requeue with answer**. Include each question number if needed. Orbit updates an unchanged existing pin or adds one, preserving the original task, its explicit agent preference, the decision and excerpts of the question and progress notes. The next attempt starts from a fresh copy of the project. Inspect and apply any partial work you want to keep before starting it.

### What runs locally

- Scans inspect local Git state, project files and recent local session excerpts. The default sweep budget is two minutes. Discovery skips hidden and generated folders, symlinks and dependency trees. Add a project folder directly if discovery misses it. The scanner samples up to 320 recent logs per provider and skips recognized subagents. Each project has limits of 900 folders, about 3,500 files, 500 KB per text file, 22 MB of reads and 200 findings. Orbit retains the most recent index, up to 40 sweep summaries and run folders. Exclusions affect future scans and copies.
- Project copies are prepared when scheduling. Each project task gets a Git worktree based on a fresh snapshot of current files, including pending edits and eligible untracked files. Original Git history, ignored files, symlinks, nested repositories, common credential filenames, build outputs, dependencies, large binaries and files over 12 MB are omitted. Snapshots are limited to 300 MB and 15,000 files. Tests may need omitted dependencies.
- Starting a run shares task context and relevant project contents with your selected providers. Paid overages may apply. The Codex reserve relies on reported limits and cannot guarantee a spending cap. Review findings and use only trusted projects. File filters may miss secrets. A working copy does not isolate all system access. Claude has file tools with hooks disabled and strict MCP selection. Codex uses workspace-write with shell networking off and ignores user config. Orbit does not automatically merge, push or deploy results.
- Orbit sends each batch as a private queue. The engine does no additional discovery inside the batch. The vendored [engine source](../nightshift/engine) is based on upstream revision `0bc8125541c38a11022d0d497345a59db0d6bf87` under the [MIT license](../nightshift/engine/LICENSE). Local changes support cooperative stops and failing a task if its Git worktree cannot be created, reporting blocked decisions and prioritizing fresh work before retries. The upstream CLI has additional advanced options and different defaults.

## Additional providers

Open **Settings → Add provider → Open providers folder**. Have an adapter write a snapshot to a file such as `my-agent.json`. Start the filename with a lowercase letter, use up to 31 lowercase letters, digits or hyphens, and choose a unique name other than the built-ins. Write to a temporary file then rename it to avoid partial reads. Each new snapshot replaces the old one. Delete the file to disconnect. This interface is for monitoring. CLI launch and Night Shift execution use their built-in integrations.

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

Orbit listens on loopback only. Other programs running under your account can access local files and the service. The SQLite index at `%LOCALAPPDATA%\Orbit` contains condensed activity, local paths and token metadata. Treat it as private. Redaction of excerpts is best effort. The app reads Codex and Claude session files and opens Codex databases read-only. It does not read your API keys. Project pins, the view and motion preference live in the local preferences.json file. Use Settings to open the data folder. To rebuild the index, quit Orbit and remove only the index.sqlite files in that folder.

For development on Windows x64, install Node.js 24, Git, Rust 1.97 or later and the MSVC build tools. Run `npm ci`, `.\build-engine.ps1`, `npm run build`, `npm test` and `npm start`. Package the app with `.\build-launcher.ps1` in PowerShell. Add `-DesktopShortcut` to create a shortcut. Packaging downloads the pinned WebView2 SDK from NuGet, verifies its checksum, includes its notices, builds the engine from the locked Rust dependencies and uses the Windows .NET Framework compiler and a signed x64 Node.js binary with a matching license under `licenses/`. This release uses Node.js 24.22.3. Run `npm test` again after packaging for standalone launch, scan and status-line checks. The tests use a local stand-in agent for end-to-end run and Git patch checks.

Path and port overrides include `CODEX_HOME`, `CLAUDE_CONFIG_DIR`, `ORBIT_HOME`, `ORBIT_PORT`, `NIGHTSHIFT_HOME` and `NIGHTSHIFT_ROOT`. A custom Orbit or Night Shift data folder disables default workspace import. Set `ORBIT_NIGHTSHIFT_IMPORT` to an explicit workspace JSON path for a one-time import into an empty profile. Third-party notices are in `licenses/`.
