<div align="center">

<img src="public/icon.png" width="86" alt="Orbit">

# Orbit

**Put your coding agents to work overnight. Wake up to patches you can review.**

Schedule Claude Code and Codex on Windows, use more of your available tokens while you sleep, and send an optional morning “hi” before you sit down to code.

[**Download Orbit.exe for Windows x64**](https://github.com/Vocal101/Orbit/releases/latest/download/Orbit.exe) &nbsp; · &nbsp; [Release notes & checksum](https://github.com/Vocal101/Orbit/releases/latest) &nbsp; · &nbsp; [Setup guide](docs/GUIDE.md)

[**Night Shift**](#night-shift) &nbsp; · &nbsp; [**Auto wake-up**](#auto-wake-up) &nbsp; · &nbsp; [Agent defaults](#agent-defaults) &nbsp; · &nbsp; [3D office](#3d-office) &nbsp; · &nbsp; [Quick start](#quick-start)

</div>

**Install with an AI agent** · Copy this prompt into Codex, Claude Code, or another agent with access to your Windows PC.

```text
Install Orbit on this Windows x64 PC from https://github.com/Vocal101/Orbit/releases/latest. Verify Orbit.exe against SHA256SUMS.txt from the same release. Only if it matches, save it in %LOCALAPPDATA%\Programs\Orbit, add a Start menu shortcut, and launch Orbit.
```

<br>

![Night Shift showing prioritized demo projects, project permissions, and a queue of tasks](docs/night-shift.png)

## Night Shift

**Give your spare tokens a job before your usage window resets.** Pick the projects you trust, set a bedtime and a wake-up time, and let your signed-in agents work through the queue. In the morning, [review and apply the patches](#apply-night-shift-changes) you want.

| A night with Orbit | What happens |
| --- | --- |
| **10:45 PM** · Plan | Run a sweep. Orbit finds open TODOs, unfinished notes, Git changes and recent requests. Choose **Suggest tasks → Fill to 20** or hand-pick your list. |
| **11:00 PM** · Start | Your recurring shift starts on the days you chose. Pinned tasks for **Autonomous** projects go first. |
| **During the night** · Keep working | A task asks for a decision. Orbit leaves it for you and moves to other ready work. Continuous mode rescans eligible folders after each batch. |
| **7:00 AM** · Review | Open **Overview → Morning briefing**. Inspect each patch, answer blocked tasks and apply the changes you approve. |

**Leaving a session unfinished?** Open its details and choose **Send to Night Shift**. Check the project, edit the remaining steps and remove any private context before adding it to the queue.

### Apply Night Shift changes

Night Shift works in separate copies. **Mark reviewed** clears the briefing and keeps your patches in **Run history**. It doesn’t apply any changes.

1. Open **Overview → Morning briefing → Review overnight work**. For an older night, open **Night Shift → Run history** and select the entry under **Agent runs** by date and time. The entry uses the first task’s title.
2. In **Run details**, choose **Review all patches**. Orbit 1.8.1 and later can review earlier runs while their working copies are still available. Only tasks that changed files produce patches.
3. Check the destination folders. Click a file count to inspect the diff. Orbit preselects completed patches that apply cleanly and don’t share files with another pending patch. Uncheck any you want to leave for later.
4. Click **Apply all patches** or **Apply selected** to confirm. This updates your local files. Run your tests, then stage, commit and push the changes you want to publish.

**If a patch needs individual review**, go back to **Run details**, expand the numbered task and scroll below its report. Choose **Review patch → Apply patch → Confirm apply** for a clean patch, or **Export Git patch** to resolve conflicts manually. This is also the workflow in Orbit 1.8.0. [More about review and requeueing](docs/GUIDE.md#morning-briefing-and-patch-review)

### A longer queue in a few clicks

Open **Suggest tasks** from the queue or **Review run**. Filter by project, pick the first five or ten suggestions, fill to 20, or add up to **50 tasks**. You can pull multiple distinct tasks from one project. Choosing suggestions pins the current order, then adds your picks.

<details>
<summary><strong>See the task picker</strong></summary>

<p align="center"><img src="docs/suggestions.png" width="620" alt="Five tasks queued with fifteen more selected to fill the queue to twenty"></p>

</details>

### You set the boundaries

- **One run** works through your reviewed queue. Turn on **Continuous Night Shift** to find more work in approved autonomous projects.
- **Recurring nights** use **Night Shift → Schedule**. Pick any start days, hours, agents, minutes per turn, usage reserve and nightly task limit. The default cap is 12. Raise it to 20 or more if you want a longer shift.
- **Project permissions** default to **Approval required**. Choose **Autonomous** for unattended work, **Manual only** for tasks you add yourself, or **Disabled** to leave a project out.

> [!IMPORTANT]
> Keep your PC awake and Orbit running. Agents use your existing accounts and may incur charges. A shift can end early if work runs out, a limit is reached or the runner encounters an error. Usage readings may lag. A reserve cannot guarantee a spending cap. Review patches before applying them.

[Plan your first shift and learn how project copies work →](docs/GUIDE.md#night-shift)

## Auto wake-up

**Start your morning before you open the editor.** If you usually sit down at 9 AM, schedule a temporary **hi** at 7 AM. If that request starts a five-hour usage window, two hours will have elapsed by the time you start coding.

<p align="center"><img src="docs/auto-wake.png" width="620" alt="Independent Claude Code and Codex wake-up times and weekday selectors"></p>

1. Open **Usage → Auto wake-up**. You can also find it in Night Shift and Settings.
2. Turn on **Claude Code**, **Codex**, or both. Set each provider’s local time and days independently.
3. Choose **Save wake-ups**. Check the next scheduled time and the most recent attempt in the same panel.

Both switches start **off**. Orbit attempts one short message per enabled provider on each selected day, independently of Night Shift. It uses an empty temporary folder and the CLIs’ session-persistence controls. Orbit discards the reply. If the PC is asleep or Orbit is closed for that minute, it skips the request.

> [!NOTE]
> A wake-up consumes usage. Each provider decides when its window starts and resets. Sending “hi” cannot force a reset or add quota. Temporary sessions limit local chat history. Providers may retain service records.

[How temporary CLI sessions work →](docs/GUIDE.md#auto-wake-up)

## Agent defaults

**Spend more reasoning time on the work that needs it.** Use a lighter model for routine fixes and switch a single task to **Codex → GPT-6.3-Astra → High** for a tricky migration, if your account supports it.

![Orbit’s default agent settings with GPT-6.3-Astra and High reasoning effort selected](docs/default-agent.png)

| Scope | Where to set it |
| --- | --- |
| App | **Settings → Default agent → Change default** |
| Project | **Projects → select a folder → Set project agent** |
| Task | **Night Shift → click a queued task → Task agent** |
| One interactive session | **New session → Model and Reasoning effort** |

Task choices take priority over project settings. Projects inherit the app default until you override it. **Review run** shows the agent, model and effort for each task. **Auto** keeps the original behavior so either selected agent can pick up work.

[Model availability, custom IDs and scheduled runs →](docs/GUIDE.md#agent-defaults)

## 3D office

**See who’s working, who’s waiting and what just finished.** Select a desk for the agent’s assignment, provider and recent activity. Try **Sub-agents → 3D office → Preview motion** to explore the sample team without spending tokens.

![Orbit’s interactive office in preview mode with six pixel workers and a selected agent’s details](docs/office.png)

Prefer a compact view? Switch to **List**, **Desk pets** or **Space fleet**. Orbit also brings together the work you started outside the app.

- **Sessions and projects** group both providers by folder. Search with **Ctrl K**, inspect a sub-agent or resume a supported session in your terminal.
- **Usage** shows daily token totals over 7, 14 or 30 days, with cache filters and CSV export. Provider-reported plan limits and reset times appear separately.
- **Plan limits** estimates when you might hit a limit or how much could remain at reset once enough readings arrive. Select **Notify me at this reset** for a one-time reminder.
- **Claude Code limits** can update from external interactive terminals. Choose **Usage → Connect limits → Enable status line**, then reopen Claude Code.

## Quick start

1. [Download **Orbit.exe**](https://github.com/Vocal101/Orbit/releases/latest/download/Orbit.exe) and keep it in a permanent folder on Windows x64. The executable is unsigned. Compare its SHA-256 with [the release checksum](https://github.com/Vocal101/Orbit/releases/latest).
2. Open Orbit. It includes Node.js, the dashboard and the Night Shift runner. The desktop window uses the [Microsoft WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).
3. Sign in to the [Codex CLI](https://developers.openai.com/codex/cli/) or [Claude Code](https://code.claude.com/docs/en/quickstart). Install [Git for Windows](https://gitforwindows.org/) for Night Shift project runs.
4. Start small. Review a single task in a trusted project before enabling unattended work.

Closing the window keeps Orbit running in the background. Optional Windows sign-in startup is available in the schedule dialogs. To update, finish active runs, choose **Settings → Quit Orbit**, replace the executable in place and reopen it.

### Local data and trust

Orbit indexes local session files and serves its dashboard on loopback. Your index, preferences and Night Shift workspace live under `%LOCALAPPDATA%\Orbit`. Starting work sends relevant context to your selected provider. Working copies can still contain sensitive files. Only run agents on trusted projects. Orbit does not automatically merge, publish or deploy results.

The screenshots above use demo data. If you [report a bug](https://github.com/Vocal101/Orbit/issues), remove private paths, prompts, source code and account information first.

### Explore further

[Full user guide](docs/GUIDE.md) · [Connect another provider](docs/GUIDE.md#additional-providers) · [Build from source](docs/GUIDE.md#local-data-and-development) · [Third-party notices](licenses/)

Orbit is an independent desktop app. Night Shift uses a modified [Sleepy Token](https://github.com/erkamyaman/sleepytoken) runner. See the [engine source](nightshift/engine) and [license](nightshift/engine/LICENSE).
