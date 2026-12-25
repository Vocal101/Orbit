import fs from 'node:fs'
import path, { join, basename, extname } from 'node:path'
import { spawnSync } from 'node:child_process'
import { parentPort, workerData } from 'node:worker_threads'
import { day, idFor, norm, inside, entries, info, read, ignoreDir, privateFile, clean } from './common.mjs'

const code =
  /\.(?:[mc]?[jt]sx?|vue|svelte|astro|luau?|rs|go|pyw?|php|swift|kt|java|cs|cc|cpp|h|c|rb|dart|css|scss|html?|gd|ps1|sh|sql)$/i
const notes = /\.(?:mdx?|org|txt)$/i
const marker =
  /^(?:\.git|package\.json|cargo\.toml|go\.mod|pyproject\.toml|requirements\.txt|project\.godot|pom\.xml|build\.gradle|pubspec\.yaml|composer\.json|default\.project\.json|index\.html?|gemfile|cmakelists\.txt|.*\.(?:sln|csproj|xcodeproj|rbxlx?|uproject))$/i
const reserved =
  /^(?:contacts|favorites|downloads|music|videos|pictures|links|onedrive|saved games|searches|intelgraphicsprofiles|3d objects|desktop\.ini|muse hub)$/i
function git(dir, ...args) {
  const res = spawnSync(
    'git',
    ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=NUL', '-C', dir, ...args],
    {
      windowsHide: true,
      timeout: 4800,
      encoding: 'utf8',
      maxBuffer: 4e6,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' },
    },
  )
  return res.status === 0 ? res.stdout.trimEnd() : null
}
function languages(files) {
  const count = new Map()
  for (const f of files) {
    let lang = {
      js: 'JavaScript',
      mjs: 'JavaScript',
      cjs: 'JavaScript',
      jsx: 'React',
      tsx: 'TypeScript',
      ts: 'TypeScript',
      lua: 'Lua',
      luau: 'Luau',
      py: 'Python',
      html: 'HTML',
      css: 'CSS',
      cs: 'C#',
      rs: 'Rust',
      cpp: 'C++',
      java: 'Java',
      vue: 'Vue',
      go: 'Go',
      swift: 'Swift',
      php: 'PHP',
      gd: 'GDScript',
      dart: 'Dart',
      rb: 'Ruby',
      kt: 'Kotlin',
    }[extname(f).toLowerCase().slice(1)]
    if (lang) count.set(lang, (count.get(lang) || 0) + 1)
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] || 'Local project'
}
export function extract(text, file) {
  const out = []
  let section = false
  const isNote = notes.test(file)
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    if (line.length > 1800) continue
    if (isNote && /^#+\s/.test(line))
      section =
        /^#+\s+(?:ideas?|open issues|next(?: steps)?|to-?do|remaining|backlog|pending|follow.up|known issues|planned)\b/i.test(
          line,
        )
    const m = isNote
      ? line.match(/^\s*(?:[-+*]\s+)?(?:\[\s\]|TODO\b|FIXME\b|NEXT:|IDEA:|BUG:)\s*[:\-]?\s*(.+)/i) ||
        (section && !/\[x\]|~~/i.test(line) && line.match(/^\s*(?:[-+*]|\d+\.)\s+(.+)/))
      : line.match(/(?:\/\/|#|\/\*+|^\s*\*|--|<!--)\s*(?:TODO|FIXME|BUG|HACK)\b(?:\([^)]*\))?[\s:!-]+(.+)/i)
    if (!m) continue
    const title = clean(m[1].replace(/(\*\/|-->)\s*$/, '').replace(/[*`]/g, ''), 340)
    if (title.length > 4)
      out.push({
        kind: /FIXME|\bBUG\b/i.test(line) ? 'Fix' : isNote ? 'Note' : 'TODO',
        title,
        source: file + ':' + (i + 1),
      })
  }
  return out
}
function detect(dir, names) {
  return (
    names.some((n) => marker.test(n)) ||
    (names.some((n) => /^readme\b/i.test(n)) &&
      names.some((n) => code.test(n) || /^(src|app|lib)$/i.test(n))) ||
    names.filter((n) => code.test(n)).length >= 3
  )
}
function windows(file) {
  let fd
  try {
    fd = fs.openSync(file, 'r')
    const size = fs.fstatSync(fd).size,
      head = Math.min(524288, size)
    function chunk(start, length) {
      const buf = Buffer.alloc(length)
      const n = fs.readSync(fd, buf, 0, length, start)
      return buf.toString('utf8', 0, n)
    }
    if (size <= 1300000) return chunk(0, size).split('\n')
    const a = chunk(0, head).split('\n')
    a.pop()
    return a.concat(
      chunk(size - 750000, 750000)
        .split('\n')
        .slice(1),
    )
  } catch {
    return []
  } finally {
    if (fd != null) fs.closeSync(fd)
  }
}
export function session(file, agent) {
  let cwd = '',
    messages = []
  for (const line of windows(file)) {
    if (!line || line.length > 480000) continue
    const start = line.slice(0, 1500)
    if (agent === 'Codex' && !/session_meta|"role":"user"|"type":"user_message"/.test(start)) continue
    if (agent === 'Claude Code' && !/"type":"user"/.test(start)) continue
    let d
    try {
      d = JSON.parse(line)
    } catch {
      continue
    }
    const o = d.payload || d
    if (d.type === 'session_meta') {
      if (o.source?.subagent || o.parent_thread_id) return null
      cwd = o.cwd || ''
      continue
    }
    if (d.isMeta || d.isSidechain || d.toolUseResult || d.isCompactSummary) continue
    let text = ''
    if (agent === 'Claude Code' && d.type === 'user') {
      cwd = d.cwd || cwd
      let value = d.message?.content
      text = Array.isArray(value)
        ? value
            .filter((v) => v.type === 'text')
            .map((v) => v.text)
            .join(' ')
        : value
    } else if (o.role === 'user' && Array.isArray(o.content)) {
      text = o.content
        .filter((v) => v.type === 'input_text')
        .map((v) => v.text)
        .join(' ')
    } else if (o.type === 'user_message') text = o.message
    if (
      typeof text !== 'string' ||
      text.length > 15000 ||
      /^\s*(?:<|# AGENTS\.md|# Files mentioned|You are |This session is being continued|Base directory for this skill|Environment context|# Instructions)/i.test(
        text,
      )
    )
      continue
    text = clean(text, 500)
    if (text.length >= 16 && !messages.includes(text)) messages.push(text)
  }
  return { cwd, messages }
}
function add(p, f) {
  const id = idFor(p.id + '|' + f.title.toLowerCase())
  if (p.findings.some((x) => x.id === id)) return
  p.findings.push({ ...f, id, project: p.id })
}
function stamp(p, t, now) {
  if (!t || t > now + day) return
  p.last = Math.max(t, p.last)
  const age = Math.floor((now - t) / day)
  if (age >= 0 && age < 14) p.activity[13 - age]++
}
export function sweep(cfg, progress = () => {}) {
  const start = Date.now(),
    end = start + cfg.seconds * 1000,
    issues = [],
    projects = [],
    seen = new Set(),
    roots = []
  let files = 0,
    dirs = 0,
    sessions = 0,
    partial = false,
    unreadable = 0
  const timedOut = () => {
    if (Date.now() > end) {
      partial = true
      return true
    }
    return false
  }
  const excluded = (dir) =>
    cfg.exclude.some((x) => inside(dir, x)) ||
    inside(dir, cfg.app) ||
    inside(dir, cfg.store) ||
    cfg.hidden.includes(idFor(norm(dir)))
  function discover(dir, depth, force = false) {
    if (timedOut() || excluded(dir) || seen.has(norm(dir))) return
    const st = info(dir)
    if (!st?.isDirectory()) {
      if (force) issues.push('Folder unavailable · ' + dir)
      return
    }
    if (++dirs > 5500) {
      partial = true
      return
    }
    seen.add(norm(dir))
    const list = entries(dir),
      names = list.map((x) => x.name),
      home = norm(dir) === norm(cfg.home)
    if (!home && (detect(dir, names) || (force && names.some((n) => code.test(n) || notes.test(n))))) {
      roots.push(dir)
      return
    }
    if (depth < 1) return
    for (const d of list) {
      if (
        !d.isDirectory() ||
        d.isSymbolicLink() ||
        ignoreDir(d.name) ||
        (home && reserved.test(d.name)) ||
        (/^tools$/i.test(d.name) && basename(dir) === 'dev')
      )
        continue
      const extra = /^(?:source|dev|documents|projects|code|codex|repos)$/i.test(d.name)
      discover(join(dir, d.name), extra ? Math.max(2, depth - 1) : depth - 1)
    }
  }
  progress({ phase: 'Discovering projects', done: 0, total: 0 })
  for (const root of cfg.roots) discover(root, cfg.refill ? 0 : norm(root) === norm(cfg.home) ? 2 : 4, true)
  for (const [idx, dir] of roots.entries()) {
    if (timedOut()) break
    const p = {
      id: idFor(norm(dir)),
      name: basename(dir),
      path: dir,
      last: 0,
      activity: Array(14).fill(0),
      findings: [],
      recent: [],
      chats: [],
      commits: [],
      changes: [],
      changed: 0,
      git: !!info(join(dir, '.git')),
      branch: '',
      files: 0,
    }
    progress({ phase: p.name, done: idx, total: roots.length, files })
    if (p.git) {
      const status = git(dir, 'status', '--porcelain=v1', '--branch', '-z', '-unormal')
      if (status != null) {
        const [branch, ...rows] = status.split('\0')
        p.branch = branch.replace(/^## (?:No commits yet on )?/, '').split('...')[0]
        const missing = +(branch.match(/behind (\d+)/)?.[1] || 0)
        if (missing)
          add(p, {
            kind: 'Git',
            title: `Review ${missing} incoming commit${missing > 1 ? 's' : ''} on ${p.branch}`,
            source: 'Git · last fetched upstream',
          })
        for (let i = 0; i < rows.length; i++) {
          const line = rows[i]
          if (!line) continue
          if (/[RC]/.test(line.slice(0, 2))) i++
          const filename = line.slice(3)
          if (privateFile(basename(filename))) continue
          if (/^(UU|AA|DD|[AU]U|U[AD]|DU)/.test(line))
            add(p, { kind: 'Conflict', title: 'Resolve merge conflict in ' + filename, source: 'Git status' })
          if (p.changes.length < 80) p.changes.push({ file: filename, status: line.slice(0, 2).trim() })
          p.changed++
        }
        if (p.changed)
          add(p, {
            kind: 'Git',
            title: `Review ${p.changed} uncommitted change${p.changed === 1 ? '' : 's'} on ${p.branch}`,
            source: 'Git status',
          })
      } else issues.push(p.name + ' · Git status unavailable')
      for (const line of (git(dir, 'log', '-60', '--format=%ct%x09%h%x09%s') || '').split('\n')) {
        const [ts, hash, subject] = line.split('\t')
        if (!hash) continue
        stamp(p, +ts * 1000, start)
        if (p.commits.length < 5) p.commits.push({ ts: +ts * 1000, hash, subject: clean(subject, 150) })
      }
    }
    const boundaries = new Set((cfg.boundaries || []).map(norm))
    const listing = [],
      queue = [dir]
    let cut = false
    for (let k = 0; k < queue.length; k++) {
      if (timedOut() || k >= 900 || listing.length >= 3500) {
        cut = true
        break
      }
      for (const f of entries(queue[k])) {
        const file = join(queue[k], f.name)
        if (f.isSymbolicLink() || cfg.exclude.some((x) => inside(file, x))) continue
        if (f.isDirectory()) {
          if (
            !boundaries.has(norm(file)) &&
            !ignoreDir(f.name) &&
            !/^(?:wp-admin|wp-includes|test-results|wordpress|wp-uploads|uploads|third[_-]?party|bower_components|playwright-report)$/i.test(
              f.name,
            ) &&
            !info(join(file, '.git'))
          )
            queue.push(file)
          continue
        }
        if (
          !f.isFile() ||
          privateFile(f.name) ||
          /(\.min\.|\.bundle\.|^LICENSE|\.lock|^CHANGELOG|^package-lock|^third.party)/i.test(f.name) ||
          !(code.test(f.name) || notes.test(f.name) || marker.test(f.name))
        )
          continue
        const stat = info(file)
        if (!stat) {
          unreadable++
          continue
        }
        const rel = path.relative(dir, file)
        listing.push({ file, rel, ts: stat.mtimeMs, size: stat.size })
        stamp(p, stat.mtimeMs, start)
      }
    }
    p.lang = languages(listing.map((x) => x.rel))
    listing.sort((a, b) => b.ts - a.ts)
    p.files = listing.length
    p.recent = listing.slice(0, 8).map(({ rel, ts }) => ({ file: rel, ts }))
    let bytes = 0
    for (const x of listing.sort((a, b) => +notes.test(b.rel) - +notes.test(a.rel))) {
      if (timedOut() || bytes > 22e6 || p.findings.length >= 200) {
        cut = true
        break
      }
      if (x.size > 500000 || (!notes.test(x.rel) && !code.test(x.rel))) continue
      bytes += x.size
      files++
      const text = read(x.file, 500000)
      if (x.size && !text) unreadable++
      for (const finding of extract(text, x.rel).slice(0, 200 - p.findings.length))
        add(p, { ...finding, ts: x.ts })
    }
    if (cut) issues.push(p.name + ' · file or time limit reached')
    p.last ||= info(dir)?.mtimeMs || 0
    projects.push(p)
  }
  const byDepth = [...projects].sort((a, b) => b.path.length - a.path.length)
  for (const [agent, folder, on] of [
    ['Codex', '.codex/sessions', cfg.codex],
    ['Claude Code', '.claude/projects', cfg.claude],
  ]) {
    if (!on || timedOut()) continue
    const logs = [],
      since = start - cfg.days * day
    function collect(dir, depth) {
      if (!depth || timedOut()) return
      for (const f of entries(dir)) {
        if (f.isSymbolicLink() || f.name === 'subagents') continue
        const target = join(dir, f.name)
        if (f.isDirectory()) collect(target, depth - 1)
        else if (f.name.endsWith('.jsonl')) {
          const ts = info(target)?.mtimeMs || 0
          if (ts > since) logs.push({ target, ts })
        }
      }
    }
    progress({ phase: agent + ' sessions', done: roots.length, total: roots.length, files })
    const base = agent === 'Codex' ? cfg.codexHome : cfg.claudeHome
    collect(base ? join(base, agent === 'Codex' ? 'sessions' : 'projects') : join(cfg.home, folder), 5)
    if (logs.length > 320) issues.push(agent + ' · newest 320 sessions sampled')
    for (const { target, ts } of logs.sort((a, b) => b.ts - a.ts).slice(0, 320)) {
      if (timedOut()) break
      const chat = session(target, agent)
      if (!chat?.cwd || !chat.messages.length || excluded(chat.cwd)) continue
      let proj = byDepth.find((p) => inside(chat.cwd, p.path))
      const isHome = norm(chat.cwd) === norm(cfg.home)
      if (!proj && isHome) {
        const context = chat.messages.slice(0, 2).join(' ').toLowerCase()
        const matches = byDepth.filter(
          (p) =>
            context.includes(p.path.toLowerCase()) ||
            (p.name.length >= 5 && context.split(/[,;:!?"'()\s]+/).includes(p.name.toLowerCase())),
        )
        if (matches.length === 1) proj = matches[0]
      }
      if (!proj) continue
      sessions++
      stamp(proj, ts, start)
      const goal =
        chat.messages.find(
          (x) =>
            x.length >= 28 &&
            /\b(fix|implement|change|build|make|create|improve|update|finish|add|debug|need|want|work on|refactor|later|next)\b/i.test(
              x,
            ),
        ) || chat.messages[0]
      if (proj.chats.length < 6) proj.chats.push({ agent, ts, goal })
      if (
        goal.length >= 28 &&
        proj.chats.length <= 3 &&
        !goal.includes('[redacted]') &&
        /\b(fix|implement|build|improve|finish|add|debug|later|next|backlog|todo|broken|still|update|change)\b/i.test(
          goal,
        )
      ) {
        add(proj, {
          kind: 'Session',
          title: goal,
          source: agent + ' · ' + new Date(ts).toLocaleDateString(),
          ts,
        })
      }
    }
  }
  for (const p of projects) {
    const weights = { Conflict: 10, Fix: 8, TODO: 7, Note: 6, Git: 5, Session: 4 }
    p.findings.sort((a, b) => weights[b.kind] - weights[a.kind] || (b.ts || 0) - (a.ts || 0))
    const age = Math.max(0, (start - p.last) / day)
    p.score = Math.round(
      64 * Math.exp(-age / 7) +
        Math.min(12, p.chats.length * 3) +
        Math.min(12, Math.log2(1 + p.activity.reduce((a, b) => a + b, 0)) * 2) +
        Math.min(8, p.findings.length * 2) +
        (p.changed ? 4 : 0) +
        (p.findings[0]?.kind === 'Conflict' ? 25 : 0),
    )
  }
  if (unreadable) issues.push(unreadable + ' files could not be read')
  if (partial)
    issues.unshift('Sweep limit reached. Increase the budget or narrow the folders and sweep again.')
  return { projects, files, sessions, issues, partial, start, finished: Date.now() }
}
if (parentPort)
  parentPort.postMessage({ result: sweep(workerData, (progress) => parentPort.postMessage({ progress })) })
