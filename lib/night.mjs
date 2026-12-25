import fs from 'node:fs'
import os from 'node:os'
import path, { join } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import { spawn } from 'node:child_process'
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
import {
  runContinuous,
  stopRun,
  scanForRefill,
  nextBatch,
  runReport,
  runPatch,
} from '../nightshift/lib/continuous.mjs'
import { launch, connectionStatus, signIn, engine } from '../nightshift/lib/runner.mjs'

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
    version: version(),
    runs: state.runs.map(
      ({ items, id, status, started, finished, options, reason, stopReason, done, batches }) => ({
        id,
        status,
        started,
        finished,
        options,
        count: items.length,
        reason: reason || stopReason,
        done,
        batch: batches?.length,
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
        s.n = number(v, 1, 12)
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
      case 'tasks':
        valid(Array.isArray(v) && v.length <= 12, 'The initial queue can have up to 12 tasks')
        s.tasks = v.map((t) => {
          const text = str(t.text, 2000)
          valid(text, 'Write a task first')
          return {
            id: id(t.id),
            project: t.project ? id(t.project) : '',
            text,
            source: str(t.source || 'Manual', 500),
            evidence: str(t.evidence || '', 1500),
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
    if (!p) {
      valid(!item.project)
      return { ...item, name: 'New project' }
    }
    check(p)
    valid(p.mode !== 'manual' || !item.auto, 'Manual-only projects need an explicit task.')
    valid(p.mode !== 'approval' || options.approved === true, 'Approve the listed tasks before starting.')
    return { ...item, git: p.git, name: p.name, path: p.path, context: p.context, mode: p.mode }
  })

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
      return nextBatch(state.settings, approved, fresh, previous, remaining)
    }
    runContinuous(r, { save, commit: markDone, discover, usage: () => readLimits() }).then(refresh)
  } else {
    launch(r, save).then(() => {
      if (r.status === 'Completed') markDone(items)
      save()
      refresh()
    })
  }
  return id
}
function native(exe, args) {
  const c = spawn(exe, args, { detached: true, windowsHide: true, stdio: 'ignore' })
  c.on('error', () => {})
  c.unref()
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
    case 'start':
      valid(b.version === version(), 'The queue changed. Review your plan again.')
      return { started: start(b.options, b.preview) }
    case 'stop':
      valid(r && !r.finished)
      stopRun(r)
      save()
      break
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
    rev,
    engine: !!info(engine)?.isFile(),
    projects: ranked
      .filter((p) => p.mode !== 'disabled')
      .map(({ id, name, path, stale }) => ({ id, name, path, stale })),
    queue: queue(state, ranked).map(({ id, project }) => ({ id, project })),
    scanned: state.scan.finished,
    runs: state.runs.map(({ id, status, started, finished, options }) => ({
      id,
      status,
      started,
      finished,
      options,
    })),
  }
}

export function canQuit() {
  return !state?.runs.some((r) => !r.finished)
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
