import fs from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'
import { randomUUID, createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { json } from './logs.mjs'

const dir = process.env.NIGHTSHIFT_APP || join(os.homedir(), 'Nightshift')
const workspace = join(
  process.env.NIGHTSHIFT_HOME || join(process.env.LOCALAPPDATA, 'Nightshift'),
  'workspace.json',
)
const base = 'http://127.0.0.1:' + Number(process.env.NIGHTSHIFT_PORT || 47361)
const helpers = await import(pathToFileURL(join(dir, 'lib/plan.mjs'))).catch(() => null)
const digest = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex')
let launching
async function ping() {
  try {
    return (
      (await (await fetch(base + '/health', { signal: AbortSignal.timeout(1500), redirect: 'error' })).json())
        .app === 'Nightshift'
    )
  } catch {
    return false
  }
}
async function startService() {
  if (!helpers) throw Error('Nightshift is unavailable. Check NIGHTSHIFT_APP.')
  if (await ping()) return
  const c = spawn(process.execPath, ['server.mjs'], {
    cwd: dir,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  })
  let failed = false
  c.on('error', () => (failed = true))
  c.unref()
  for (let i = 0; i < 35 && !failed; i++) {
    await sleep(300)
    if (await ping()) return
  }
  throw Error('Nightshift did not respond. Open Nightshift and try again.')
}
async function call(action, data = {}) {
  const response = await fetch(base + '/api', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(16000),
    headers: { 'content-type': 'application/json', 'x-nightshift': '1' },
    body: JSON.stringify({ action, ...data }),
  })
  const result = await response.json()
  if (!response.ok) throw Error(result.error || 'Nightshift request failed')
  return result
}
function version(state) {
  return digest([state.settings, helpers.queue(state), state.scan.finished])
}
function view(s, online) {
  if (!s || !helpers) return { available: !!helpers, queue: [], runs: [], projects: [], agents: [] }
  const ranked = helpers.orderProjects(s)
  const projects = ranked.map(({ id, name, path, stale }) => ({ id, name, path, stale }))
  const queue = helpers.queue(s, ranked).map((t) => {
    const project = ranked.find((p) => p.id === t.project)
    return { ...t, name: project?.name || 'New project', context: project?.context }
  })
  return {
    available: true,
    online,
    queue,
    projects,
    version: version(s),
    auto: s.settings.autoQueue,
    progress: s.progress,
    checking: s.checking,
    agents: s.agents || [],
    error: s.error,
    scanned: s.scan.finished,
    runs: s.runs.map(({ id, status, options, started, finished, count, items }) => ({
      id,
      status,
      options,
      started,
      finished,
      count: count ?? items?.length,
    })),
  }
}
export function savedNight() {
  return view(json(workspace), false)
}
export async function night(b) {
  if (!launching) launching = startService().finally(() => (launching = null))
  await launching
  const state = await call('state')
  const action = b.op
  if (action === 'report') return call('report', { id: b.id })
  if (action === 'results') {
    if (!state.runs.some((r) => r.id === b.id)) throw Error('Unknown run')
    await call('open', { id: b.id })
    return { ok: true }
  }
  if (action === 'state') return view(state, true)
  if (action === 'stop' || action === 'sweep' || action === 'refresh')
    return view(await call(action, { id: b.id }), true)
  if (b.version !== version(state)) throw Error('The queue changed. Refresh it before continuing.')
  if (action === 'start') {
    const preview = helpers.queue(state)
    if (!preview.length) throw Error('Add a task first.')
    await call('start', { options: b.options, preview })
    return view(await call('state'), true)
  }
  const s = state.settings
  let patch
  if (action === 'auto') patch = { autoQueue: !!b.enabled }
  else if (action === 'add') {
    if (!b.text?.trim()) throw Error('Write a task first.')
    if (b.project && !helpers.orderProjects(state).some((p) => p.id === b.project && !p.stale))
      throw Error('Re-scan this project in Nightshift.')
    patch = {
      tasks: [
        ...s.tasks,
        { id: randomUUID(), project: b.project || '', text: b.text.trim(), source: 'Orbit' },
      ],
    }
  } else if (action === 'remove') {
    const item = helpers.queue(state).find((t) => t.id === b.id)
    if (!item) throw Error('This task has moved.')
    patch = item.auto ? { skip: [...s.skip, item.id] } : { tasks: s.tasks.filter((t) => t.id !== item.id) }
  } else throw Error('Unknown Nightshift control')
  return view(await call('settings', { patch }), true)
}
