import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import { join, basename, dirname } from 'node:path'
import { parentPort } from 'node:worker_threads'
import { recordLimits } from './forecast.mjs'
import { json, list, parseLog, clean, tidy, normal, windows, toMs, uniqueDays } from './logs.mjs'
const home = os.homedir(),
  codexHome = process.env.CODEX_HOME || join(home, '.codex'),
  claudeHome = process.env.CLAUDE_CONFIG_DIR || join(home, '.claude')
const store = process.env.ORBIT_HOME || join(process.env.LOCALAPPDATA, 'Orbit')
fs.mkdirSync(join(store, 'providers'), { recursive: true })
const cache = new DatabaseSync(join(store, 'index.sqlite'))
cache.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS logs(file TEXT PRIMARY KEY, data TEXT)')
const write = cache.prepare('INSERT OR REPLACE INTO logs VALUES (?,?)')
cache.exec('CREATE TABLE IF NOT EXISTS quota (id INTEGER PRIMARY KEY, history TEXT)')
let recorded = cache.prepare('SELECT history FROM quota WHERE id = 1').get()?.history || '{}'
const history = JSON.parse(recorded)
const parsed = new Map(
  cache
    .prepare('SELECT * FROM logs')
    .all()
    .map((r) => [r.file, JSON.parse(r.data)]),
)
for (const [file, s] of parsed) if (s.provider === 'claude' && !s.messages) parsed.delete(file)
let bySession
const daysAgo = (ms) => (Date.now() - ms) / 86400000
function database(name, fn) {
  const file = list(codexHome)
    .filter((f) => f.isFile() && new RegExp('^' + name + '_[0-9]+\\.sqlite$').test(f.name))
    .sort((a, b) => b.name.localeCompare(a.name, 'en', { numeric: true }))[0]
  if (!file) return
  let db
  try {
    db = new DatabaseSync(join(codexHome, file.name), { readOnly: true })
    fn(db)
  } catch (e) {
    console.warn(name, e.message)
  } finally {
    db?.close()
  }
}
function codexInfo() {
  const threads = new Map(),
    turns = new Map(),
    projects = []
  database('state', (db) => {
    for (const r of db
      .prepare(
        'SELECT id, name,title,source,agent_nickname,agent_path,model,git_branch,cwd,created_at,updated_at,tokens_used FROM threads WHERE archived=0',
      )
      .all()) {
      let parent
      if (r.source?.startsWith('{'))
        try {
          parent = JSON.parse(r.source).subagent?.thread_spawn?.parent_thread_id
        } catch {}
      threads.set(r.id, {
        name: clean(r.name, 120),
        title: clean(r.title, 110),
        parent,
        nickname: r.agent_nickname,
        role: r.agent_path?.split('/').pop(),
        model: r.model,
        branch: r.git_branch,
        cwd: tidy(r.cwd),
        started: r.created_at * 1000,
        updated: r.updated_at * 1000,
        count: r.tokens_used,
      })
    }
    for (const edge of db.prepare('SELECT * FROM thread_spawn_edges').all()) {
      const child = threads.get(edge.child_thread_id)
      if (child) child.parent = edge.parent_thread_id
    }
    for (const p of db
      .prepare('SELECT name,path FROM project_roots JOIN projects ON projects.id=project_roots.project_id')
      .all())
      projects.push({ name: clean(p.name), path: tidy(p.path) })
  })
  database('thread_history', (db) => {
    for (const r of db
      .prepare('SELECT thread_id,status,started_at,completed_at FROM thread_turns ORDER BY rollout_ordinal')
      .iterate()) {
      turns.set(r.thread_id, {
        status: { inProgress: 'Running', completed: 'Completed', interrupted: 'Stopped', failed: 'Failed' }[
          r.status
        ],
        at: toMs(r.completed_at || r.started_at),
      })
    }
  })
  return { threads, turns, projects }
}
function claudeInfo() {
  const sessions = new Map()
  for (const f of list(join(claudeHome, 'sessions'))) {
    if (!/^\d+\.json$/.test(f.name)) continue
    const r = json(join(f.parentPath, f.name))
    if (!r?.sessionId) continue
    let live = false
    if (Number.isInteger(r.pid) && r.pid > 0)
      try {
        process.kill(r.pid, 0)
        live = true
      } catch {}
    sessions.set(r.sessionId, {
      name: clean(r.name, 110),
      cwd: tidy(r.cwd),
      live,
      status: r.status,
      updated: r.statusUpdatedAt || r.updatedAt,
      started: r.startedAt,
    })
  }
  return sessions
}
function sources() {
  const files = []
  function visit(dir, provider, depth = 0) {
    for (const f of list(dir)) {
      const file = join(dir, f.name)
      if (f.isDirectory() && depth < 7) {
        visit(file, provider, depth + 1)
        continue
      }
      if (!f.isFile() || !f.name.match(/\.jsonl(\.zst)?$/)) continue
      const sub = provider === 'claude' && f.name.startsWith('agent-')
      const id = provider === 'codex' ? f.name.match(/([a-f0-9-]{36})\.jsonl/i)?.[1] : f.name.slice(0, -6)
      if (!id) continue
      const parent = sub ? basename(dirname(dir)) : null
      const info = sub ? json(file.replace(/\.jsonl$/, '.meta.json')) : null
      const stat = fs.statSync(file, { throwIfNoEntry: false })
      if (stat)
        files.push({
          file,
          provider,
          id,
          stat,
          parent,
          description: clean(info?.description, 120),
          role: info?.agentType,
          finished: info?.finished,
        })
    }
  }
  visit(join(codexHome, 'sessions'), 'codex')
  visit(join(claudeHome, 'projects'), 'claude')
  return files.sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs)
}
const nowStatus = (status, ms) => (status === 'Running' && Date.now() - ms > 600000 ? 'Idle' : status)
function extensions() {
  const extensions = []
  for (const f of list(join(store, 'providers'))) {
    if (!f.isFile() || !/^[a-z][a-z0-9-]{0,30}\.json$/.test(f.name)) continue
    const id = f.name.slice(0, -5),
      data = json(join(f.parentPath, f.name))
    if (
      !data?.name ||
      ['codex', 'claude', 'constructor', 'prototype'].includes(id) ||
      !Array.isArray(data.sessions)
    )
      continue
    const sessions = []
    for (const row of data.sessions.slice(0, 2000)) {
      if (!row?.id || !row.title) continue
      const updated = toMs(row.updated),
        days = {}
      for (const [d, n] of Object.entries(row.dailyTokens || {}))
        if (/^\d{4}-\d\d-\d\d$/.test(d) && Number.isSafeInteger(n) && n >= 0) days[d] = [n, 0, 0]
      sessions.push({
        id: id + '-' + clean(row.id),
        parent: row.parent ? id + '-' + clean(row.parent) : null,
        title: clean(row.title),
        model: clean(row.model),
        provider: id,
        cwd: clean(row.cwd),
        started: toMs(row.started) || updated,
        updated,
        days,
        status: nowStatus(
          ['Running', 'Idle', 'Waiting', 'Failed', 'Completed', 'Stopped'].includes(row.status)
            ? row.status
            : 'Idle',
          updated,
        ),
        tools: 0,
        events: (Array.isArray(row.events) ? row.events : [])
          .slice(-48)
          .map((e) => ({ title: clean(e?.title), at: toMs(e?.at), kind: 'note' })),
        tasks: [],
      })
    }
    extensions.push({
      id,
      name: clean(data.name, 24),
      sessions,
      limits: windows(data.limits, toMs(data.updated)),
    })
  }
  return extensions
}
function snapshot(files, pending, errors) {
  const { threads, turns, projects } = codexInfo(),
    live = claudeInfo(),
    items = new Map()
  const limits = { codex: [], claude: [] }
  for (const f of files) {
    const { file, provider, id } = f
    if (items.has(id)) continue
    const s = parsed.get(file) || {},
      cx = threads.get(id),
      cc = live.get(id)
    if (!cx && !cc && !s.started) continue
    const turn = turns.get(id)
    const updated =
      Math.max(cx?.updated || 0, s.updated || 0, turn?.at || 0, cc?.updated || 0) || f.stat.mtimeMs
    const parent = cx?.parent || f.parent || s.parent
    let status = turn?.status || s.status || 'Idle'
    if (cc?.live)
      status =
        cc.status === 'idle' ? 'Idle' : /waiting|input|permission/.test(cc.status) ? 'Waiting' : 'Running'
    else if (provider === 'claude' && !parent && status === 'Running' && daysAgo(updated) > 0.0015)
      status = 'Idle'
    if (f.finished === true) status = 'Completed'
    if (!cc?.live) status = nowStatus(status, updated)
    let cwd = cx?.cwd || s.cwd || cc?.cwd || ''
    if (normal(cwd) === normal(home)) {
      const best = Object.entries(s.roots || {}).sort((a, b) => b[1] - a[1])[0]
      if (best && best[1] >= 2 && fs.statSync(best[0], { throwIfNoEntry: false })?.isDirectory())
        cwd = best[0]
    }
    const role = clean(cx?.role || f.role || '').replace(/[_-]/g, ' ')
    const nickname = clean(cx?.nickname || s.nickname)
    const title =
      f.description ||
      cx?.name ||
      cc?.name ||
      s.name ||
      (role && role !== 'root' ? role[0].toUpperCase() + role.slice(1) : null) ||
      cx?.title ||
      s.title ||
      nickname
    if (!title && !parent && !cc?.live && !s.tools && !s.events?.length) continue
    if (s.limits?.[0]?.seen > (limits[provider][0]?.seen || 0))
      limits[provider] = s.limits.map((w) => ({ ...w }))
    if (provider === 'claude') bySession ??= uniqueDays(parsed.values())
    items.set(id, {
      id,
      provider,
      parent,
      nickname,
      role,
      title: title || (parent ? 'Sub-agent' : 'Untitled session'),
      cwd,
      model: cx?.model || s.model,
      branch: cx?.branch || s.branch,
      updated,
      started: cx?.started || s.started || cc?.started || updated,
      status,
      live: cc?.live || status === 'Running' || status === 'Waiting',
      days: bySession?.get(s.id) || s.days || {},
      tools: s.tools || 0,
      events: s.events || [],
      tasks: s.tasks || [],
      indexed: !!s.started,
    })
  }
  for (const [id, cc] of live)
    if (cc.live && !items.has(id))
      items.set(id, {
        id,
        title: cc.name || 'Claude Code',
        live: true,
        cwd: cc.cwd,
        provider: 'claude',
        status: cc.status === 'idle' ? 'Idle' : 'Running',
        days: {},
        updated: cc.updated,
        started: cc.started,
        events: [],
        tasks: [],
        tools: 0,
      })
  const usage = json(join(store, 'claude-limits.json'))
  if (usage) limits.claude = windows(usage.limits, usage.at)
  const providers = [
    { id: 'codex', name: 'Codex' },
    { id: 'claude', name: 'Claude Code' },
  ]
  for (const p of extensions()) {
    providers.push({ id: p.id, name: p.name })
    limits[p.id] = p.limits
    for (const s of p.sessions) items.set(s.id, s)
  }
  for (const s of items.values())
    if (s.parent && items.get(s.parent)?.cwd && (!s.cwd || normal(s.cwd) === normal(home)))
      s.cwd = items.get(s.parent).cwd
  const details = {},
    sessions = []
  for (const { events, tasks, ...s } of items.values()) {
    details[s.id] = { events, tasks }
    const note = events.findLast((e) => e.kind === 'note') || events.findLast((e) => e.kind === 'tool')
    sessions.push({
      ...s,
      latest: s.parent ? note?.title?.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').slice(0, 170) : undefined,
      steps: tasks.length,
      done: tasks.filter((t) => t.status === 'completed').length,
    })
  }
  if (!pending) {
    recordLimits(history, limits)
    const serialized = JSON.stringify(history)
    if (serialized !== recorded) {
      cache.prepare('INSERT OR REPLACE INTO quota VALUES (1, ?)').run(serialized)
      recorded = serialized
    }
  }
  const data = { sessions, details, limits, providers, projects, pending, errors, files: files.length }
  if (parentPort) parentPort.postMessage(data)
  else
    console.log(
      JSON.stringify({
        files: files.length,
        pending,
        errors,
        providers: providers.map((p) => [p.id, sessions.filter((s) => s.provider === p.id).length]),
        limits,
        top: sessions.slice(0, 6).map((s) => [s.title, s.status, s.cwd, s.tools]),
      }),
    )
}
let busy = false
async function scan() {
  if (busy) return
  busy = true
  try {
    const files = sources(),
      existing = new Set(files.map((f) => f.file))
    for (const p of parsed.keys())
      if (!existing.has(p)) {
        parsed.delete(p)
        bySession = undefined
        cache.prepare('DELETE FROM logs WHERE file=?').run(p)
      }
    const changed = files.filter(
      ({ file, stat }) => parsed.get(file)?.mtime !== stat.mtimeMs || parsed.get(file)?.size !== stat.size,
    )
    let pending = changed.length,
      errors = 0,
      t = Date.now()
    if (pending > 10) snapshot(files, pending, errors)
    for (const f of changed) {
      try {
        const s = await parseLog(f, parsed.get(f.file), f.stat)
        write.run(f.file, JSON.stringify(s))
        parsed.set(f.file, s)
        if (s.provider === 'claude') bySession = undefined
      } catch (e) {
        errors++
        if (errors < 4) console.warn('Log unavailable', e.message)
      }
      pending--
      if (Date.now() - t > 3500 && pending) {
        snapshot(files, pending, errors)
        t = Date.now()
      }
    }
    snapshot(files, 0, errors)
  } catch (e) {
    console.error(e)
    parentPort?.postMessage({ error: e.message })
  } finally {
    busy = false
  }
}
await scan()
if (parentPort) {
  parentPort.on('message', scan)
  setInterval(scan, 6000)
}
