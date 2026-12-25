import fs from 'node:fs'
import path from 'node:path'
import { createZstdDecompress } from 'node:zlib'

export const clean = (val, max = 220) =>
  String(val ?? '')
    .slice(0, 2500)
    .replace(
      /https?:\/\/\S+|(?:sk-|ghp_|github_pat_|xox[baprs]-|AKIA|eyJ)[\w.-]{10,}|[a-z0-9_=-]{45,}/gi,
      '[redacted]',
    )
    .replace(
      /\b[\w-]*(?:token|key|secret|passw(?:or)?d|authorization|bearer)\s*[:=]\s*["']?[^\s'"]+/gi,
      '[redacted]',
    )
    .replace(/[\0-\x1f\s]+/g, ' ')
    .trim()
    .slice(0, max)
export function json(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}
export function list(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
}
export const tidy = (p) => String(p || '').replace(/^\\\\\?\\/, '')
export const normal = (p) => tidy(p).replaceAll('/', '\\').replace(/\\$/, '').toLowerCase()
export const toMs = (t) => (typeof t === 'number' ? t * (t < 1e11 ? 1000 : 1) : Date.parse(t) || 0)
export function dayKey(ms) {
  const d = new Date(ms)
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  )
}
export function windows(data, seen) {
  const out = []
  for (const [k, w] of Object.entries(data || {})) {
    if (!w || typeof w !== 'object') continue
    const minutes =
      w.window_minutes || { five_hour: 300, seven_day: 10080, primary: 300, secondary: 10080 }[k]
    const used = w.used_percent ?? w.used_percentage
    if (!minutes || !Number.isFinite(used)) continue
    out.push({ minutes, used, reset: toMs(w.resets_at), seen })
  }
  return out
}
const filename = (p) => path.win32.basename(String(p || ''))
const human = (t) =>
  clean(t, 70)
    .replace(/^(mcp__|functions\.)/, '')
    .replace(/[_\.]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (x) => x.toUpperCase())
function event(s, at, title, kind = 'tool') {
  title = clean(title, 420)
  if (!title || !at) return
  const prev = s.events.at(-1)
  if (prev?.title === title && kind === 'tool') {
    prev.n = (prev.n || 1) + 1
    prev.at = at
  } else s.events.push({ at, kind, title })
  if (kind === 'tool') s.tools++
  if (s.events.length > 48) s.events.shift()
}
function addUsage(s, ms, u, delta = 1) {
  if (!ms || !u) return
  const cache = u.cache_read_input_tokens ?? u.cached_input_tokens ?? 0
  const output = u.output_tokens || 0
  const total =
    u.total_tokens ??
    (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) + output
  const d = (s.days[dayKey(ms)] ??= [0, 0, 0])
  d[0] += delta * total
  d[1] += delta * cache
  d[2] += delta * output
}
const safeParse = (t) => {
  try {
    return JSON.parse(t)
  } catch {
    return {}
  }
}
function taskList(todos) {
  return (Array.isArray(todos) ? todos : [])
    .slice(0, 40)
    .map((t) => ({ title: clean(t.step || t.content || t.subject), status: t.status || 'pending' }))
}
function codex(s, o, at) {
  const p = o.payload || {}
  if (o.type === 'session_meta') {
    s.cwd = tidy(p.cwd)
    s.parent = p.source?.subagent?.thread_spawn?.parent_thread_id
    s.nickname = p.source?.subagent?.thread_spawn?.agent_nickname
    return
  }
  if (o.type === 'token_usage_record') {
    if (p.thread_id && p.thread_id !== s.id) return
    s.model = p.model || s.model
    if (p.usage && (!p.response_id || p.response_id !== s.lastId)) {
      if (!s.hasRecords) {
        s.days = {}
        s.hasRecords = true
      }
      s.lastId = p.response_id
      addUsage(s, at, p.usage)
    }
    return
  }
  if (o.type === 'turn_context') {
    s.model = p.model || s.model
    return
  }
  if (o.type === 'response_item') {
    if (p.type === 'function_call' && p.name?.endsWith('update_plan'))
      s.tasks = taskList(safeParse(p.arguments).plan)
    return
  }
  if (o.type !== 'event_msg') return
  if (p.type === 'token_count') {
    const lim = p.rate_limits
    if (lim && (!lim.limit_id || lim.limit_id === 'codex')) {
      const w = windows(lim, at)
      if (w.length) s.limits = w
    }
    const u = p.info?.total_token_usage
    if (u && !s.hasRecords && u.total_tokens !== s.lastCount) {
      addUsage(s, at, p.info.last_token_usage || u)
      s.lastCount = u.total_tokens
    }
  } else if (p.type === 'task_started') {
    s.status = 'Running'
    s.tasks = []
    s.turnStart = at
    event(s, at, 'Turn started', 'start')
  } else if (['task_complete', 'turn_complete', 'turn_aborted', 'error'].includes(p.type)) {
    s.status = p.type === 'turn_aborted' ? 'Stopped' : p.type === 'error' ? 'Failed' : 'Completed'
    event(s, at, s.status, 'end')
  } else if (p.type === 'agent_message') event(s, at, p.message, 'note')
  else if (p.type === 'item_completed') {
    const i = p.item || {}
    if (i.type === 'AgentMessage') event(s, at, (i.content || []).map((x) => x.text).join(' '), 'note')
    if (i.type === 'UserMessage' && !s.title) {
      s.title = clean(i.content?.find((x) => x.text)?.text, 110)
    }
    if (i.type === 'FileChange') {
      const files = Array.isArray(i.changes) ? i.changes.map((c) => c.path) : Object.keys(i.changes || {})
      event(s, at, 'File changes' + (files.length ? ' · ' + files.map(filename).slice(0, 3).join(', ') : ''))
      for (const f of files) track(s, f)
    }
    if (i.type === 'CommandExecution') {
      event(
        s,
        at,
        (i.exit_code ? 'Command exited ' + i.exit_code : 'Ran command') +
          (i.cwd ? ' in ' + filename(i.cwd) : ''),
      )
      if (i.cwd && normal(i.cwd) !== normal(s.cwd)) track(s, path.join(i.cwd, '_'))
    }
    if (i.type === 'Plan' && i.steps) s.tasks = taskList(i.steps)
    if (
      /^(McpToolCall|WebSearch|ImageView|ImageGeneration|CollabAgentToolCall|DynamicToolCall|Extension)$/.test(
        i.type,
      )
    )
      event(s, at, human(i.tool || i.kind || i.type))
  }
}
function track(s, file) {
  if (!file || !s.cwd) return
  const rel = path.win32.isAbsolute(file) ? path.win32.relative(s.cwd, file) : file
  const parts = rel.split(/[\\/]/)
  if (
    parts.length < 2 ||
    parts[0].startsWith('.') ||
    /^(appdata|downloads|desktop|documents|onedrive|tmp|temp)$/i.test(parts[0])
  )
    return
  const root = path.win32.join(s.cwd, parts[0])
  s.roots[root] = (s.roots[root] || 0) + 1
}
function claude(s, o, at) {
  const m = o.message || {}
  if (o.cwd) s.cwd = tidy(o.cwd)
  if (o.gitBranch && o.gitBranch !== 'HEAD') s.branch = clean(o.gitBranch, 90)
  if (o.type === 'custom-title') s.name = clean(o.customTitle, 110)
  if (o.type === 'agent-name' && !s.name) s.name = clean(o.agentName, 110)
  if (o.type === 'user' && typeof m.content === 'string' && !o.isMeta && !m.content.startsWith('<')) {
    if (!s.title) s.title = clean(m.content, 110)
    s.status = 'Running'
    s.turnStart = at
    event(s, at, 'Request received', 'start')
  }
  if (o.type !== 'assistant') return
  if (m.model && m.model !== '<synthetic>') s.model = m.model
  const id = m.id && o.requestId ? m.id + '-' + o.requestId : m.id || o.requestId || o.uuid
  if (id && m.usage) {
    const before = s.messages[id]
    if (before) addUsage(s, before.at, before.usage, -1)
    addUsage(s, at, m.usage)
    const u = m.usage
    s.messages[id] = {
      at,
      usage: {
        input_tokens: u.input_tokens,
        output_tokens: u.output_tokens,
        cache_read_input_tokens: u.cache_read_input_tokens,
        cache_creation_input_tokens: u.cache_creation_input_tokens,
      },
    }
  }
  for (const part of Array.isArray(m.content) ? m.content : []) {
    if (part.type === 'text') event(s, at, part.text, 'note')
    if (part.type !== 'tool_use') continue
    const a = part.input || {}
    const f = filename(a.file_path || a.path)
    event(s, at, human(part.name) + (f ? ' · ' + f : a.description ? ' · ' + clean(a.description, 110) : ''))
    if (/^(Write|Edit|MultiEdit)$/.test(part.name)) track(s, a.file_path)
    if (part.name === 'TodoWrite') s.tasks = taskList(a.todos)
    if (part.name === 'TaskCreate') s.tasks.push({ title: clean(a.subject), status: 'pending' })
    if (part.name === 'TaskUpdate' && s.tasks[+a.taskId - 1] && a.status)
      s.tasks[+a.taskId - 1].status = a.status
  }
  s.status = o.isApiErrorMessage ? 'Failed' : m.stop_reason === 'end_turn' ? 'Completed' : 'Running'
}
function processLine(s, line) {
  const head = line.subarray(0, 500).toString()
  if (!head.includes('"type"') && s.provider === 'codex') return
  if (
    s.provider === 'codex' &&
    (/"type":"(world_state|compacted)"/.test(head) ||
      (head.includes('"type":"response_item"') && !head.includes('"function_call"')))
  )
    return
  if (s.provider === 'claude' && /^{"type":"(api-|file-|data-flow|queue-|atis-)/.test(head)) return
  const o = safeParse(line.toString())
  if (!o.type) return
  const at = toMs(o.timestamp)
  if (at) {
    s.started ||= at
    s.updated = Math.max(s.updated, at)
  }
  if (s.provider === 'codex') codex(s, o, at)
  else claude(s, o, at)
}
export async function parseLog({ provider, id, file }, prev, stat) {
  const packed = file.endsWith('.zst')
  const s =
    prev && !packed && prev.size < stat.size
      ? structuredClone(prev)
      : {
          provider,
          id,
          days: {},
          events: [],
          tasks: [],
          tools: 0,
          offset: 0,
          updated: 0,
          roots: {},
          messages: provider === 'claude' ? {} : undefined,
        }
  s.size = stat.size
  s.mtime = stat.mtimeMs
  if (!s.size) return s
  const source = fs.createReadStream(file, { start: s.offset, end: s.size - 1, highWaterMark: 256 * 1024 })
  const input = packed ? source.pipe(createZstdDecompress({ chunkSize: 128 * 1024 })) : source
  if (packed) source.on('error', (e) => input.destroy(e))
  let parts = [],
    length = 0,
    offset = s.offset
  for await (const chunk of input) {
    let start = 0
    while (start < chunk.length) {
      const end = chunk.indexOf(10, start)
      const fragment = chunk.subarray(start, end < 0 ? chunk.length : end)
      length += fragment.length
      if (length <= 12000000) parts.push(fragment)
      if (end < 0) break
      if (length <= 12000000 && length)
        processLine(s, parts.length === 1 ? fragment : Buffer.concat(parts, length))
      offset += length + 1
      parts = []
      length = 0
      start = end + 1
    }
  }
  if (length && length <= 12000000) {
    const line = Buffer.concat(parts, length)
    if (safeParse(line.toString()).type) {
      processLine(s, line)
      offset += length
    }
  }
  s.offset = offset
  return s
}
// Forks can contain a copy of their parent's API response. Assign it once.
export function uniqueDays(logs) {
  const seen = new Set(),
    result = new Map()
  const sorted = [...logs]
    .filter((s) => s.messages)
    .sort(
      (a, b) =>
        Number(a.id.startsWith('agent-')) - Number(b.id.startsWith('agent-')) ||
        a.started - b.started ||
        a.id.localeCompare(b.id),
    )
  for (const s of sorted) {
    const r = { days: {} }
    for (const [id, m] of Object.entries(s.messages)) {
      if (seen.has(id)) continue
      seen.add(id)
      addUsage(r, m.at, m.usage)
    }
    result.set(s.id, r.days)
  }
  return result
}
