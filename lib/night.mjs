import {
  automatic,
  checkProfile,
  accepts,
  profileFor,
  profileLabel,
  agentKey,
} from '../nightshift/lib/profiles.mjs'
import { modelCatalog } from './model-catalog.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path, { join } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import { spawn, spawnSync } from 'node:child_process'
import { info, inside, saveJson } from '../nightshift/lib/common.mjs'
import {
  orderProjects,
  queue,
  permission,
  permissions,
  initialPlan,
  shiftWindow,
  maxShiftTasks,
} from '../nightshift/lib/plan.mjs'
import { checkWake, defaultWake, wakeSettings } from '../nightshift/lib/wake.mjs'
import { sendWake } from './wake-agent.mjs'
import { occurrences, recordNight, scheduleSettings } from '../nightshift/lib/recurrence.mjs'
import {
  reserveHit,
  bedtimePlan,
  runContinuous,
  completedItems,
  stopRun,
  scanForRefill,
  nextBatch,
  runReport,
  runPatch,
} from '../nightshift/lib/continuous.mjs'
import { launch, connectionStatus, signIn, engine } from '../nightshift/lib/runner.mjs'
import {
  inspectRun,
  previewPatch,
  previewAll,
  applySelected,
  checkProject,
} from '../nightshift/lib/review.mjs'

const app = path.resolve(import.meta.dirname, '..')
const home = os.homedir()
const local = process.env.LOCALAPPDATA || join(home, 'AppData', 'Local')
const orbitHome = process.env.ORBIT_HOME || join(local, 'Orbit')
const store = path.resolve(process.env.NIGHTSHIFT_HOME || join(orbitHome, 'nightshift'))
const file = join(store, 'workspace.json')
const legacy =
  process.env.ORBIT_NIGHTSHIFT_IMPORT ||
  (!process.env.ORBIT_HOME && !process.env.NIGHTSHIFT_HOME && join(local, 'Nightshift', 'workspace.json'))
const defaults = {
  agentDefault: automatic,
  projectAgents: {},
  manual: false,
  permissions: {},
  completed: [],
  order: [],
  hidden: [],
  dismissed: [],
  edits: {},
  meta: {},
  tasks: [],
  n: 3,
  autoQueue: true,
  skip: [],
  roots: [process.env.NIGHTSHIFT_ROOT || home],
  exclude: [],
  days: 21,
  seconds: 120,
  claude: true,
  codex: true,
}
const blank = { projects: [], issues: [], files: 0, sessions: 0 }
let readLimits = () => ({})
let state,
  progress = null,
  error = '',
  worker,
  rev = 1,
  agents = [],
  checking = false
const bump = () => rev++
function save() {
  saveJson(file, state)
  bump()
}
function summary() {
  return {
    ...state,
    startupAvailable,
    version: version(),
    runs: state.runs.map(
      ({
        items,
        id,
        status,
        started,
        finished,
        options,
        reason,
        stopReason,
        done,
        batches,
        reviewed,
        decisions,
        answers,
      }) => ({
        id,
        status,
        started,
        finished,
        options,
        count: items.length,
        reason: reason || stopReason,
        done,
        batch: batches?.length,
        reviewed,
        decisions,
        answers,
        first: items[0]?.text,
      }),
    ),
    rev,
    progress,
    error,
    agents,
    checking,
    name: path.basename(home),
    store,
    engine: info(engine)?.isFile() || false,
  }
}
async function refresh() {
  if (checking) return
  checking = true
  bump()
  try {
    agents = await connectionStatus(store)
  } catch (e) {
    error = e.message
  } finally {
    checking = false
    bump()
  }
}
let attempted = false
function sweep() {
  attempted = true
  if (worker) throw Error('Already sweeping')
  progress = { phase: 'Finding projects', done: 0, total: 0 }
  error = ''
  bump()
  const w = (worker = new Worker(new URL('../nightshift/lib/sweep.mjs', import.meta.url), {
    workerData: {
      ...state.settings,
      exclude: protectedPaths(),
      boundaries: state.scan.projects.map((p) => p.path),
      app,
      store,
      home,
      codexHome: process.env.CODEX_HOME,
      claudeHome: process.env.CLAUDE_CONFIG_DIR,
    },
  }))
  function stop(message = '') {
    if (w === worker) {
      worker = null
      progress = null
      error = message
      bump()
    }
  }
  w.on('message', (m) => {
    if (w !== worker) return
    if (m.progress) {
      progress = m.progress
      return
    }
    const r = m.result
    const previous = new Set(state.scan.projects.flatMap((p) => p.findings.map((f) => f.id)))
    const ids = new Set(r.projects.map((p) => p.id))
    const findings = r.projects.flatMap((p) => p.findings)
    const blocked = (p) =>
      state.settings.hidden.includes(p.id) || permission(state.settings, p.id) === 'disabled'
    const prior = state.scan.projects.filter((p) => !ids.has(p.id) && blocked(p))
    const unseen = state.scan.projects.filter((p) => !ids.has(p.id) && !blocked(p))
    if (r.partial) r.projects.push(...unseen.map((p) => ({ ...p, stale: true })))
    if (!r.projects.length && state.scan.projects.length && r.issues.length) {
      stop(r.issues.join(' · '))
      return
    }
    state.sweeps.unshift({
      start: r.start,
      finished: r.finished,
      projects: ids.size,
      files: r.files,
      sessions: r.sessions,
      count: findings.length,
      added: findings.filter((f) => !previous.has(f.id)).length,
      issues: r.issues,
    })
    state.sweeps.length = Math.min(state.sweeps.length, 40)
    r.projects.push(...prior)
    state.scan = r
    stop()
    save()
  })
  w.on('error', (e) => stop(e.message))
  w.on('exit', () => stop('Sweep interrupted'))
}
function valid(condition, message = 'Invalid value') {
  if (!condition) throw Error(message)
}
function number(n, min, max) {
  valid(Number.isInteger(n) && n >= min && n <= max, 'Enter a number from ' + min + ' to ' + max)
  return n
}
function str(t, len = 1500) {
  valid(typeof t === 'string' && t.length <= len, 'Text must be at most ' + len + ' characters')
  return t.trim()
}
function id(x) {
  valid(typeof x === 'string' && /^[a-zA-Z0-9-]{5,65}$/.test(x) && x !== 'constructor')
  return x
}
function uniq(arr) {
  valid(Array.isArray(arr) && arr.length < 10000)
  return [...new Set(arr.map(id))]
}
function folder(t) {
  const p = str(t, 500).replace(/^~(?=[\\/]|$)/, home)
  valid(
    path.isAbsolute(p) &&
      !p.startsWith('\\\\') &&
      info(p)?.isDirectory() &&
      path.parse(p).root !== path.resolve(p),
    'Enter an existing local folder · ' + p,
  )
  return path.resolve(p)
}
function settings(patch) {
  const s = { ...state.settings }
  for (const [key, v] of Object.entries(patch)) {
    switch (key) {
      case 'manual':
      case 'autoQueue':
      case 'codex':
      case 'claude':
        valid(typeof v === 'boolean')
        s[key] = v
        break
      case 'order':
      case 'hidden':
      case 'dismissed':
      case 'skip':
        s[key] = uniq(v)
        break
      case 'n':
        s.n = number(v, 1, maxShiftTasks)
        break
      case 'days':
        s.days = number(v, 1, 90)
        break
      case 'seconds':
        s.seconds = number(v, 15, 600)
        break
      case 'roots':
      case 'exclude':
        valid(
          Array.isArray(v) && v.length <= 40 && (key === 'exclude' || v.length > 0),
          'Choose at least one folder',
        )
        s[key] = [...new Set(v.map(folder))]
        break
      case 'permission': {
        const key = id(v.id)
        valid(
          state.scan.projects.some((p) => p.id === key) &&
            typeof v.mode === 'string' &&
            Object.hasOwn(permissions, v.mode),
          'Invalid project or permission.',
        )
        s.permissions = { ...s.permissions, [key]: v.mode }
        break
      }
      case 'meta':
        s.meta = { ...s.meta, [id(v.id)]: { name: str(v.name, 80), notes: str(v.notes, 1200) } }
        break
      case 'edit':
        s.edits = { ...s.edits, [id(v.id)]: str(v.text, 650) }
        break
      case 'agentDefault':
        s.agentDefault = checkProfile(v, modelCatalog())
        break
      case 'projectAgent': {
        const key = agentKey(folder(v.path))
        s.projectAgents = { ...s.projectAgents }
        if (v.profile == null) delete s.projectAgents[key]
        else s.projectAgents[key] = checkProfile(v.profile, modelCatalog())
        break
      }
      case 'tasks':
        valid(
          Array.isArray(v) && v.length <= maxShiftTasks,
          'The queue can hold up to ' + maxShiftTasks + ' tasks including suspended pins.',
        )
        s.tasks = v.map((t) => {
          const text = str(t.text, 2000)
          valid(text, 'Write a task first')
          return {
            id: id(t.id),
            ...(t.profile == null ? {} : { profile: checkProfile(t.profile, modelCatalog()) }),
            project: t.project ? id(t.project) : '',
            text,
            source: str(t.source || 'Manual', 500),
            evidence: str(t.evidence || '', 1500),
            ...(t.reply
              ? {
                  reply: {
                    answer: str(t.reply.answer, 1500),
                    question: str(t.reply.question, 2000),
                    progress: str(t.reply.progress, 1500),
                  },
                }
              : {}),
          }
        })
        break
      default:
        throw Error('Unknown preference')
    }
  }
  const active = state.runs.find((r) => !r.finished)
  if (active) {
    const changedScope = ['roots', 'exclude', 'hidden'].some(
      (k) => JSON.stringify(s[k]) !== JSON.stringify(state.settings[k]),
    )
    const key = patch.permission?.id
    const involved = new Set([...(active.allowed || []), ...active.items.map((i) => i.project)])
    const path = state.scan.projects.find((p) => p.id === key)?.path
    const nested = path && state.scan.projects.some((p) => involved.has(p.id) && inside(p.path, path))
    const revoked =
      key &&
      permission(s, key) !== permission(state.settings, key) &&
      ((permission(s, key) === 'disabled' && nested) ||
        (involved.has(key) && permission(s, key) !== 'autonomous'))
    if (changedScope || revoked) stopRun(active, 'Project permissions or folders changed.')
  }
  state.settings = s
  save()
}
function protectedPaths() {
  return [
    ...state.settings.exclude,
    ...state.scan.projects
      .filter((p) => state.settings.hidden.includes(p.id) || permission(state.settings, p.id) === 'disabled')
      .map((p) => p.path),
  ]
}

function markDone(items) {
  const s = state.settings
  s.completed = [...new Set([...s.completed, ...items.map((i) => i.id)])]
  s.tasks = s.tasks.filter((t) => !items.some((i) => i.id === t.id && i.text === t.text))
}

function start(options, preview) {
  valid(!state.runs.some((r) => !r.finished), 'A run is already in progress.')
  const continuous = options?.continuous === true
  const projects = orderProjects(state)
  const plan = initialPlan(state, continuous)
  valid(
    plan.length && JSON.stringify(plan) === JSON.stringify(preview),
    'The queue changed. Review your plan again.',
  )
  valid(
    Array.isArray(options?.agents) &&
      options.agents.length &&
      options.agents.every((a) => agents.some((x) => x.name === a && x.ready)),
    'Select a signed-in agent',
  )
  const at = options.at || ''
  valid(typeof at === 'string' && (!at || /^([01]\d|2[0-3]):[0-5]\d$/.test(at)))
  const limit = number(options.limit, 1, 720),
    reserve = number(options.reserve, 0, 99)
  const config = { agents: [...new Set(options.agents)], at, limit, reserve, continuous }
  const approved = projects.filter((p) => p.mode === 'autonomous' && !p.stale)
  if (continuous) {
    valid(approved.length, 'Set at least one project to Autonomous first.')
    valid(typeof options.until === 'string', 'Choose a wake-up time.')
    const times = shiftWindow(at, options.until)
    valid(
      times.wakeAt === options.wakeAt && (!at || times.startAt === options.startAt),
      'Start or wake time changed. Reopen the review.',
    )
    valid(
      JSON.stringify(approved.map((p) => p.id)) === JSON.stringify(options.allowed),
      'Review the autonomous projects again.',
    )
    Object.assign(config, times, {
      until: options.until,
      taskLimit: number(options.taskLimit, plan.length, maxShiftTasks),
    })
  } else config.minutes = number(options.minutes, 1, 1440)

  const exclude = protectedPaths()
  function check(p) {
    valid(
      p.mode !== 'disabled' &&
        !p.stale &&
        !exclude.some((d) => inside(p.path, d)) &&
        state.settings.roots.some((d) => inside(p.path, d)),
      'Check permissions and re-scan ' + p.name + ' before starting.',
    )
  }
  if (continuous) approved.forEach(check)
  const items = plan.map((item) => {
    const p = projects.find((x) => x.id === item.project)
    const assignment = checkProfile(profileFor(state.settings, p?.path, item), modelCatalog())
    valid(
      accepts(assignment, config.agents),
      'Select the assigned agent for ' + profileLabel(assignment) + ' or change the task.',
    )
    item = { ...item, assignment }
    if (!p) {
      valid(!item.project)
      return { ...item, name: 'New project' }
    }
    check(p)
    valid(p.mode !== 'manual' || !item.auto, 'Manual-only projects need an explicit task.')
    valid(p.mode !== 'approval' || options.approved === true, 'Approve the listed tasks before starting.')
    return { ...item, git: p.git, name: p.name, path: p.path, context: p.context, mode: p.mode }
  })

  return beginRun(config, projects, approved, items)
}
function beginRun(config, projects, approved, items) {
  // Freeze the reviewed assignment defaults for the whole shift. Revocations
  // and other scope changes are still checked against the live settings.
  const routing = { projectAgents: state.settings.projectAgents, agentDefault: state.settings.agentDefault }
  const continuous = config.continuous
  const exclude = protectedPaths()
  const id = randomUUID().slice(0, 12)
  const boundaries = projects.map((p) => p.path)
  const r = {
    id,
    items,
    options: config,
    exclude,
    boundaries,
    started: Date.now(),
    status: 'Preparing',
    folder: join(store, 'runs', id),
  }
  if (continuous) r.allowed = approved.map((p) => p.id)
  fs.mkdirSync(r.folder, { recursive: true })
  state.runs.unshift(r)
  save()
  if (continuous) {
    const roots = approved.map((p) => p.path)
    const scanConfig = {
      app,
      home,
      store,
      roots,
      hidden: [],
      exclude,
      boundaries,
      seconds: state.settings.seconds,
    }
    const discover = async (previous, remaining, signal) => {
      const fresh = await scanForRefill(scanConfig, signal)
      return nextBatch({ ...state.settings, ...routing }, approved, fresh, previous, remaining, config.agents)
    }
    runContinuous(r, { save, commit: markDone, discover, usage: () => readLimits() }).then(refresh)
  } else {
    launch(r, save).then(() => {
      const finished = completedItems(r)
      r.done = finished.length
      if (finished.length) markDone(finished)
      save()
      refresh()
    })
  }
  return id
}
const startupAvailable = process.platform === 'win32' && !!process.env.ORBIT_LAUNCHER
function setSignIn(on) {
  valid(startupAvailable, 'Open the installed Windows app to change sign-in startup.')
  const result = spawnSync(process.env.ORBIT_LAUNCHER, [on ? '--enable-sign-in' : '--disable-sign-in'], {
    windowsHide: true,
    timeout: 10000,
  })
  valid(result.status === 0, 'Could not change the Windows sign-in shortcut. Check your Startup folder.')
}
function saveSchedule(input) {
  const schedule = scheduleSettings(input)
  const previous = state.settings.schedule
  const startupChanged = !state.wake?.signIn && !!previous?.signIn !== schedule.signIn
  if (startupChanged) setSignIn(schedule.signIn)
  state.settings.schedule = schedule
  try {
    save()
  } catch (e) {
    state.settings.schedule = previous
    if (startupChanged) setSignIn(!!previous?.signIn)
    throw e
  }
  if (!schedule.enabled) {
    const active = state.runs.find((r) => r.options?.recurring && !r.finished)
    if (active) {
      stopRun(active, 'Recurring schedule paused.')
      save()
    }
  }
}

function enableWake(input) {
  const previous = state.wake
  const next = wakeSettings(input, previous)
  const changeStartup = !state.settings.schedule?.signIn && !!previous?.signIn !== next.signIn
  if (changeStartup) setSignIn(next.signIn)
  state.wake = next
  try {
    save()
  } catch (e) {
    state.wake = previous
    if (changeStartup) setSignIn(!!previous?.signIn)
    throw e
  }
}

let preparing = false
// Only the background server calls this. Its plan is constructed here, never
// from a browser-provided queue or approval flag.
export async function checkSchedule(now = Date.now) {
  const schedule = state?.settings.schedule
  if (preparing || !schedule?.enabled) return
  const { due } = occurrences(schedule, state.scheduleLog, now())
  if (!due) return
  const entry = recordNight(state, due, 'Checking')
  save()
  const skip = (reason) => {
    entry.status = 'Skipped'
    entry.reason = reason
    save()
  }
  const active = () => state.runs.some((r) => !r.finished)
  if (active()) return skip('Another run was already active.')
  const before = version()
  const exclude = protectedPaths()
  const projects = orderProjects(state)
  const approved = projects.filter(
    (p) =>
      p.mode === 'autonomous' &&
      !p.stale &&
      state.settings.roots.some((root) => inside(p.path, root)) &&
      !exclude.some((dir) => inside(p.path, dir)),
  )
  if (!approved.length) return skip('No eligible autonomous projects.')
  preparing = true
  const cancel = new AbortController()
  const timer = setTimeout(() => cancel.abort(), Math.max(0, due.wakeAt - now()))
  try {
    const [accounts, fresh] = await Promise.all([
      connectionStatus(store),
      scanForRefill(
        {
          app,
          home,
          store,
          hidden: [],
          roots: approved.map((p) => p.path),
          exclude,
          boundaries: projects.map((p) => p.path),
          seconds: state.settings.seconds,
        },
        cancel.signal,
      ),
    ])
    if (state.settings.schedule !== schedule || version() !== before)
      return skip('The schedule or workspace changed during preparation.')
    if (active()) return skip('Another run started during preparation.')
    const startAt = now()
    if (startAt < due.startAt || startAt >= due.wakeAt || cancel.signal.aborted)
      return skip('Outside the scheduled hours.')
    const selected = schedule.agents.filter((name) => accounts.some((a) => a.name === name && a.ready))
    if (!selected.length) return skip('No selected agent is signed in.')
    const pool = approved.filter((p) => fresh.some((f) => p.id === f.id && p.path === f.path))
    if (!pool.length) return skip('No selected project folders were available.')
    const config = {
      recurring: true,
      continuous: true,
      agents: selected,
      at: '',
      until: schedule.until,
      limit: schedule.limit,
      reserve: schedule.reserve,
      taskLimit: schedule.taskLimit,
      scheduledFor: due.startAt,
      startAt,
      wakeAt: due.wakeAt,
      minutes: Math.ceil((due.wakeAt - startAt) / 60000),
    }
    const low = reserveHit(config, readLimits(), startAt)
    if (low) return skip(low)
    const items = bedtimePlan(state.settings, pool, fresh, schedule.taskLimit, selected)
    if (!items.length)
      return skip('No eligible work for the selected agents. Check project defaults and sign-ins.')
    entry.status = 'Started'
    entry.runId = beginRun(config, projects, pool, items)
    save()
  } catch (e) {
    skip(e.message)
  } finally {
    clearTimeout(timer)
    cancel.abort()
    preparing = false
  }
}

export function startScheduler() {
  function problem(e) {
    error = e.message
    bump()
  }
  function tick() {
    checkSchedule().catch(problem)
    checkWake(state, save, sendWake).catch(problem)
  }
  const timer = setInterval(tick, 10000)
  timer.unref()
  tick()
  return timer
}

function native(exe, args) {
  const c = spawn(exe, args, { detached: true, windowsHide: true, stdio: 'ignore' })
  c.on('error', () => {})
  c.unref()
}
const applying = new Set()
function requeue(r, index, input) {
  const item = r.items[index],
    task = runReport(r).tasks[index]
  const answer = str(input, 1500)
  valid(answer, 'Enter your answer first.')
  valid(task && (task.status === 'waiting' || task.questions?.trim()), 'No question found.')
  valid(!r.answers?.[index], 'This task has already been requeued.')
  if (item.project) checkProject(state, item)
  const pins = [...state.settings.tasks]
  const pos = pins.findIndex((t) => t.id === item.id)
  if (pos >= 0) {
    const pin = pins[pos]
    valid(
      ['text', 'project', 'evidence', 'profile', 'reply'].every(
        (key) => JSON.stringify(pin[key] || null) === JSON.stringify(item[key] || null),
      ),
      'The queued task has changed. Review the existing pin before requeueing.',
    )
  }
  const reply = {
    answer,
    question: (task.questions || task.note || '').trim().slice(0, 2000),
    progress: [item.reply?.answer, task.done, task.notes, task.note, task.spec]
      .filter(Boolean)
      .map((t) => t.slice(0, 700))
      .join('\n')
      .slice(0, 1500),
  }
  const next = { ...item, reply, source: 'Follow-up · ' + r.id }
  if (pos < 0) pins.push(next)
  else pins[pos] = next
  const prior = r.answers
  const priorSettings = state.settings
  r.answers = { ...prior, [index]: answer }
  try {
    settings({ tasks: pins })
  } catch (e) {
    r.answers = prior
    state.settings = priorSettings
    throw e
  }
}
export async function night(b, res) {
  if (!state) initNight()
  valid(state, error)

  const r = state.runs.find((x) => x.id === b.id)
  switch (b.op) {
    case 'state':
      if (b.rev === 0) {
        refresh()
        if (!state.scan.finished && !worker && !state.sweeps.length && !attempted) sweep()
      }
      if (b.rev === rev) return { rev, progress }
      break
    case 'sweep':
      sweep()
      break
    case 'cancel':
      if (worker) {
        const w = worker
        worker = null
        progress = null
        await w.terminate()
        bump()
      }
      break
    case 'settings':
      valid(b.version === version(), 'Night Shift changed. Review your changes and retry.')
      settings(b.patch)
      break
    case 'refresh':
      refresh()
      break
    case 'login':
      valid(['claude', 'codex'].includes(b.agent))
      signIn(b.agent, store, refresh)
      break
    case 'wake':
      enableWake(b.wake)
      return { ok: true }
    case 'schedule':
      valid(b.version === version(), 'Night Shift changed. Reopen the schedule to review it.')
      saveSchedule(b.schedule)
      break
    case 'skipNight': {
      valid(b.version === version(), 'The schedule changed. Reopen it and try again.')
      const { next } = occurrences(state.settings.schedule, state.scheduleLog)
      valid(next && next.key === b.key, 'That night is no longer the next shift.')
      recordNight(state, next, 'Skipped', 'Skipped by you.')
      save()
      break
    }
    case 'start':
      valid(b.version === version(), 'The queue changed. Review your plan again.')
      return { started: start(b.options, b.preview) }
    case 'stop':
      valid(r && !r.finished)
      stopRun(r)
      save()
      break
    case 'inspection':
      valid(r?.finished)
      return inspectRun(r, b.refresh === true)
    case 'reviewed':
      valid(r?.finished)
      r.reviewed = Date.now()
      save()
      break
    case 'answer':
      valid(r?.finished)
      valid(b.version === version(), 'The queue changed. Check your answer and retry.')
      requeue(r, number(b.index, 0, r.items.length - 1), b.answer)
      break
    case 'preview':
      valid(r?.finished)
      return previewPatch(state, r, number(b.index, 0, r.items.length - 1))
    case 'previewAll':
      valid(r?.finished)
      return previewAll(state, r)
    case 'applySelected': {
      valid(
        r?.finished &&
          Array.isArray(b.selection) &&
          b.selection.length > 0 &&
          b.selection.length <= Math.min(maxShiftTasks, r.items.length),
        'Select patches to apply.',
      )
      const selected = new Set()
      const projects = new Set()
      for (const entry of b.selection) {
        const i = number(entry?.index, 0, r.items.length - 1)
        const project = r.items[i].project
        valid(
          project && !selected.has(i) && !r.decisions?.[i],
          'Selection changed. Review the patches again.',
        )
        valid(
          typeof entry.hash === 'string' && /^[0-9a-f]{64}$/.test(entry.hash),
          'Review the patches first.',
        )
        valid(!applying.has(project), 'A patch is being applied. Try again shortly.')
        selected.add(i)
        projects.add(project)
      }
      for (const project of projects) applying.add(project)
      try {
        const result = await applySelected(state, r, b.selection, save)
        return { ...summary(), result }
      } finally {
        for (const project of projects) applying.delete(project)
      }
    }
    case 'decide': {
      valid(r?.finished && ['apply', 'discard', 'restore'].includes(b.choice))
      const i = number(b.index, 0, r.items.length - 1)
      const project = r.items[i].project
      valid(project && !applying.has(project), 'A patch is being applied. Try again shortly.')
      const decisions = (r.decisions ||= {})
      if (b.choice === 'restore') {
        valid(decisions[i] === 'Discarded')
        delete decisions[i]
      } else {
        valid(!decisions[i], 'This patch has already been reviewed.')
        if (b.choice === 'apply') {
          valid(typeof b.hash === 'string' && /^[0-9a-f]{64}$/.test(b.hash), 'Preview the patch first.')
          applying.add(project)
          try {
            await previewPatch(state, r, i, b.hash)
            decisions[i] = 'Applied'
          } finally {
            applying.delete(project)
          }
        } else decisions[i] = 'Discarded'
      }
      save()
      break
    }
    case 'report':
      valid(r)
      return {
        ...runReport(r),
        reason: r.reason || r.stopReason,
        done: r.done,
        batch: r.batches?.length,
        items: r.items,
        status: r.status,
        options: r.options,
      }
    case 'patch': {
      valid(r && r.finished)
      const bytes = await runPatch(r, number(b.index, 0, r.items.length - 1))
      res.setHeader(
        'Content-Disposition',
        'attachment; filename=nightshift-' + r.id + '-' + b.index + '.patch',
      )
      res.setHeader('Content-Type', 'application/octet-stream')
      res.end(bytes)
      return
    }
    case 'open': {
      let target = r ? runReport(r).folder || r.folder : state.scan.projects.find((x) => x.id === b.id)?.path
      if (b.id === 'store') target = store
      valid(target && info(target)?.isDirectory(), 'Folder unavailable')
      native('explorer.exe', [target])
      break
    }
    default:
      throw Error('Unknown action')
  }
  return summary()
}

function version() {
  return createHash('sha256')
    .update(JSON.stringify([state.settings, state.scan.finished]))
    .digest('hex')
}

export function savedNight() {
  if (!state) return { available: false, queue: [], projects: [], runs: [], error }
  const ranked = orderProjects(state)
  return {
    available: true,
    version: version(),
    agentDefault: state.settings.agentDefault,
    projectAgents: state.settings.projectAgents,
    startupAvailable,
    wake: state.wake || defaultWake,
    wakeLast: state.wakeLast || {},
    rev,
    engine: !!info(engine)?.isFile(),
    projects: ranked
      .filter((p) => p.mode !== 'disabled')
      .map(({ id, name, path, stale }) => ({ id, name, path, stale })),
    queue: queue(state, ranked).map(({ id, project }) => ({ id, project })),
    scanned: state.scan.finished,
    next: occurrences(state.settings.schedule, state.scheduleLog).next?.startAt,
    runs: state.runs.map(({ id, status, started, finished, options, reviewed, items }) => ({
      id,
      status,
      started,
      finished,
      reviewed,
      count: items.length,
      options,
    })),
  }
}

export function canQuit() {
  return !applying.size && !state?.runs.some((r) => !r.finished)
}

// Copy once. Historical reports retain their absolute paths, including any Git worktrees.
export function initNight(limits) {
  if (limits) readLimits = limits
  if (state) return
  try {
    fs.mkdirSync(store, { recursive: true })
    const source = info(file) ? file : legacy && info(legacy) ? legacy : null
    const saved = source
      ? JSON.parse(fs.readFileSync(source, 'utf8'))
      : { settings: defaults, scan: blank, sweeps: [], runs: [] }
    valid(
      saved.settings &&
        Array.isArray(saved.scan?.projects) &&
        Array.isArray(saved.runs) &&
        Array.isArray(saved.sweeps),
      'Invalid Night Shift workspace.',
    )
    saved.settings = { ...defaults, ...saved.settings }
    queue(saved)
    if (source && source !== file) {
      valid(
        saved.runs.every((r) => r.finished),
        'Finish or stop your run in the original Nightshift app, then reopen Night Shift to import it.',
      )
      fs.copyFileSync(source, file, fs.constants.COPYFILE_EXCL)
    }
    state = saved
    error = ''
    for (const last of Object.values(state.wakeLast || {}))
      if (last.status === 'Checking') last.status = 'Interrupted · no retry'
    for (const entry of state.scheduleLog || []) {
      if (entry.status === 'Checking') {
        entry.status = 'Skipped'
        entry.reason = 'Orbit restarted during preparation.'
      }
    }
    for (const r of state.runs.filter((x) => !x.finished)) {
      let alive = false
      try {
        if (r.pid) {
          process.kill(r.pid, 0)
          alive = true
        }
      } catch {}
      const recover = () => {
        r.status = 'Interrupted'
        r.finished = Date.now()
        save()
      }
      if (alive) {
        const check = setInterval(() => {
          try {
            process.kill(r.pid, 0)
            bump()
          } catch {
            clearInterval(check)
            recover()
          }
        }, 3000)
      } else recover()
    }
  } catch (e) {
    state = undefined
    error = e.message
  }
}
