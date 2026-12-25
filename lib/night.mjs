import fs from 'node:fs'
import os from 'node:os'
import path, { join } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import { spawn } from 'node:child_process'
import { info, inside } from '../nightshift/lib/common.mjs'
import { orderProjects, queue } from '../nightshift/lib/plan.mjs'
import { launch, report, patchFile, connectionStatus, signIn, engine } from '../nightshift/lib/runner.mjs'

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
let state,
  progress = null,
  error = '',
  worker,
  rev = 1,
  agents = [],
  checking = false
const bump = () => rev++
function save() {
  const tmp = file + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(state))
  fs.renameSync(tmp, file)
  bump()
}
function summary() {
  return {
    ...state,
    version: version(),
    runs: state.runs.map(({ items, id, status, started, finished, options }) => ({
      id,
      status,
      started,
      finished,
      options,
      count: items.length,
      first: items[0]?.text,
    })),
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
    const prior = state.scan.projects.filter((p) => !ids.has(p.id) && state.settings.hidden.includes(p.id))
    const unseen = state.scan.projects.filter((p) => !ids.has(p.id) && !state.settings.hidden.includes(p.id))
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
      case 'meta':
        s.meta = { ...s.meta, [id(v.id)]: { name: str(v.name, 80), notes: str(v.notes, 1200) } }
        break
      case 'edit':
        s.edits = { ...s.edits, [id(v.id)]: str(v.text, 650) }
        break
      case 'tasks':
        valid(Array.isArray(v) && v.length <= 12, 'A run can have up to 12 tasks')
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
  state.settings = s
  save()
}
function start(options, preview) {
  valid(!state.runs.some((r) => !r.finished), 'A run is already in progress.')
  const projects = orderProjects(state),
    plan = queue(state, projects)
  valid(
    plan.length && JSON.stringify(plan) === JSON.stringify(preview),
    'The queue changed. Review your plan again.',
  )
  valid(
    Array.isArray(options.agents) &&
      options.agents.length &&
      options.agents.every((a) => agents.some((x) => x.name === a && x.ready)),
    'Select a signed-in agent',
  )
  valid(!options.at || /^([01]\d|2[0-3]):[0-5]\d$/.test(options.at))
  const minutes = number(options.minutes, 1, 1440),
    limit = number(options.limit, 1, 720),
    reserve = number(options.reserve, 0, 99)
  const items = plan.map((item) => {
    const p = projects.find((x) => x.id === item.project)
    if (!p) {
      valid(!item.project)
      return { ...item, name: 'New project' }
    }
    valid(
      !p.stale &&
        !state.settings.exclude.some((d) => inside(p.path, d)) &&
        state.settings.roots.some((d) => inside(p.path, d)),
      'Re-scan this project before starting.',
    )
    return { ...item, git: p.git, name: p.name, path: p.path, context: p.context }
  })
  const id = randomUUID().slice(0, 12)
  const r = {
    id,
    items,
    options: { minutes, limit, reserve, agents: [...new Set(options.agents)], at: options.at || '' },
    exclude: state.settings.exclude,
    started: Date.now(),
    status: 'Preparing',
    folder: join(store, 'runs', id),
  }
  state.runs.unshift(r)
  save()
  launch(r, save).then(() => {
    if (r.status === 'Completed') {
      const ids = items.map((i) => i.id)
      state.settings.skip = [...new Set([...state.settings.skip, ...ids])]
      state.settings.tasks = state.settings.tasks.filter(
        (t) => !items.some((i) => i.id === t.id && i.text === t.text),
      )
    }
    save()
    refresh()
  })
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
      fs.writeFileSync(join(r.folder, 'STOP'), 'stop')
      r.status = 'Stopping'
      save()
      break
    case 'report':
      valid(r)
      return { ...report(r), items: r.items, status: r.status, options: r.options }
    case 'patch': {
      valid(r && r.finished)
      const bytes = await patchFile(r, number(b.index, 0, 11))
      res.setHeader(
        'Content-Disposition',
        'attachment; filename=nightshift-' + r.id + '-' + b.index + '.patch',
      )
      res.setHeader('Content-Type', 'application/octet-stream')
      res.end(bytes)
      return
    }
    case 'open': {
      let target = r ? report(r).folder || r.folder : state.scan.projects.find((x) => x.id === b.id)?.path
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
    projects: ranked.map(({ id, name, path, stale }) => ({ id, name, path, stale })),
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
export function initNight() {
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
