import { locate, detectDesktopCli } from './nightshift/lib/runner.mjs'
import { checkProfile, profileArgs } from './nightshift/lib/profiles.mjs'
import { modelCatalog } from './lib/model-catalog.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path, { join } from 'node:path'
import http from 'node:http'
import { Worker } from 'node:worker_threads'
import { spawn } from 'node:child_process'
import { json, normal, tidy } from './lib/logs.mjs'
import { saveJson } from './nightshift/lib/common.mjs'
import { night, savedNight, initNight, canQuit, startScheduler } from './lib/night.mjs'

const root = import.meta.dirname,
  home = os.homedir(),
  port = Number(process.env.ORBIT_PORT || 47736)
const host = '127.0.0.1:' + port,
  origin = 'http://' + host
const store = process.env.ORBIT_HOME || join(process.env.LOCALAPPDATA, 'Orbit')
const prefFile = join(store, 'preferences.json')
const views = ['list', 'pets', 'office', 'space']
const prefs = json(prefFile, {}) || {}
let preferences = {
  pins: Array.isArray(prefs.pins) ? prefs.pins : [],
  hasPins: !!prefs.hasPins,
  view: views.includes(prefs.view) ? prefs.view : 'list',
  paused: prefs.paused === true,
  ...(Array.isArray(prefs.reminders) ? { reminders: prefs.reminders } : {}),
}
const settings = join(process.env.CLAUDE_CONFIG_DIR || join(home, '.claude'), 'settings.json')
const hook = {
  type: 'command',
  command:
    '"' +
    process.execPath.replaceAll('\\', '/') +
    '" "' +
    join(root, 'claude-status.mjs').replaceAll('\\', '/') +
    '"',
}
const installedHook = (command) => {
  const match = /^"([^"]+)\/node\.exe" "([^"]+)\/claude-status\.mjs"$/i.exec(command || '')
  if (!match || match[1] !== match[2]) return false
  const dir = match[1]
  return (
    normal(path.dirname(dir)) === normal(join(store, 'apps')) &&
    /^[a-f0-9]{32}$/i.test(path.basename(dir)) &&
    fs.existsSync(join(dir, 'claude-status.mjs'))
  )
}
const connected = () => {
  const h = json(settings, {})?.statusLine
  return !h ? 'off' : h.command === hook.command || installedHook(h.command) ? 'on' : 'custom'
}
detectDesktopCli()
const cli = { codex: locate('codex'), claude: locate('claude') }
let state,
  details = {},
  revision = 0,
  worker,
  problem = ''
const valid = (condition, msg = 'Invalid request') => {
  if (!condition) throw Error(msg)
}
function index() {
  worker = new Worker(new URL('./lib/indexer.mjs', import.meta.url))
  worker.on('message', (data) => {
    if (data.error) {
      problem = data.error
      return
    }
    problem = ''
    details = data.details
    delete data.details
    state = {
      ...data,
      home,
      user: os.userInfo().username,
      store,
      hook: connected(),
      command: hook.command,
      cli: Object.keys(cli).filter((k) => cli[k]),
      at: Date.now(),
      revision: ++revision,
    }
  })
  worker.on('error', (e) => {
    problem = e.message
  })
  worker.on('exit', (code) => {
    if (code) setTimeout(index, 15000)
  })
}
function native(exe, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { stdio: 'ignore', detached: true, windowsHide: true, ...opts })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve({ ok: true })
    })
  })
}
function open() {
  const bin = [
    process.env['ProgramFiles(x86)'] + '/Microsoft/Edge/Application/msedge.exe',
    process.env.ProgramFiles + '/Google/Chrome/Application/chrome.exe',
  ].find((p) => fs.existsSync(p))
  return bin
    ? native(bin, ['--app=' + origin, '--window-size=1440,960', '--no-first-run'])
    : native('explorer.exe', [origin])
}
function folder(p) {
  valid(
    typeof p === 'string' &&
      /^[a-z]:[\\/]/i.test(p) &&
      !/[;\r\n"]/i.test(p) &&
      fs.statSync(p, { throwIfNoEntry: false })?.isDirectory(),
    'Choose an existing local folder.',
  )
  return path.resolve(p)
}
async function api(b, res) {
  if (b.action === 'state') {
    if (!state) return { loading: true, problem }
    return {
      ...(state.revision === b.revision ? { revision } : state),
      night: savedNight(),
      codexModels: modelCatalog(),
      preferences,
      hook: connected(),
      problem,
    }
  }
  if (b.action === 'preferences') {
    const { view, paused, pins, reminders } = b.patch
    const next = { ...preferences }
    if (reminders !== undefined) {
      valid(
        Array.isArray(reminders) &&
          reminders.length <= 64 &&
          reminders.every((key) => typeof key === 'string' && /^[a-z0-9-]{1,31}\/\d{1,7}\/\d{13}$/.test(key)),
      )
      next.reminders = [...new Set(reminders)]
    }
    if (view !== undefined) {
      valid(views.includes(view))
      next.view = view
    }
    if (paused !== undefined) {
      valid(typeof paused === 'boolean')
      next.paused = paused
    }
    if (pins !== undefined) {
      valid(
        Array.isArray(pins) &&
          pins.length <= 5000 &&
          pins.every((p) => typeof p === 'string' && p.length <= 1024),
      )
      next.pins = [...new Set(pins)]
      next.hasPins = true
    }
    saveJson(prefFile, next)
    preferences = next
    return preferences
  }
  if (b.action === 'refresh') {
    worker.postMessage('scan')
    return { ok: true }
  }
  if (b.action === 'detail') {
    valid(Object.hasOwn(details, b.id), 'Session not found.')
    return details[b.id]
  }
  if (b.action === 'night') return night(b, res)
  if (b.action === 'hook') {
    valid(
      connected() === (b.enable ? 'off' : 'on'),
      'The Claude Code status line has changed. Check your settings.',
    )
    const s = fs.existsSync(settings) ? json(settings) : {}
    valid(
      s && typeof s === 'object' && !Array.isArray(s),
      'Could not parse Claude Code settings. No changes made.',
    )
    if (b.enable) s.statusLine = hook
    else delete s.statusLine
    fs.mkdirSync(path.dirname(settings), { recursive: true })
    if (fs.existsSync(settings)) fs.copyFileSync(settings, settings + '.orbit-backup-' + Date.now())
    fs.writeFileSync(settings + '.orbit-tmp', JSON.stringify(s, null, 2) + '\n')
    fs.renameSync(settings + '.orbit-tmp', settings)
    return { hook: connected() }
  }
  if (b.action === 'open') {
    const p = b.path === 'providers' ? join(store, 'providers') : folder(b.path)
    return native('explorer.exe', [p])
  }
  if (b.action === 'session') {
    const cwd = folder(b.path)
    valid(['codex', 'claude'].includes(b.provider) && cli[b.provider], 'CLI not installed.')
    const exe = cli[b.provider],
      args = []
    if (b.id) {
      valid(
        /^[a-f0-9-]{36}$/i.test(b.id) &&
          state.sessions.some((s) => s.id === b.id && !s.parent && s.provider === b.provider),
        'Cannot resume this session.',
      )
      args.push(b.provider === 'codex' ? 'resume' : '--resume', b.id)
    }
    if (!b.id && b.profile) {
      const profile = checkProfile(b.profile, modelCatalog())
      valid(profile.provider === b.provider, 'Choose a model for this provider.')
      args.push(...profileArgs(profile))
    }
    // Only this terminal gets the additional settings. Respect existing status lines.
    if (b.provider === 'claude' && connected() === 'off' && b.captureLimits !== false) {
      const local = ['settings.json', 'settings.local.json'].some(
        (name) => json(join(cwd, '.claude', name))?.statusLine,
      )
      if (!local) {
        const file = join(store, 'claude-session.json')
        fs.writeFileSync(file, JSON.stringify({ statusLine: hook }))
        args.push('--settings', file)
      }
    }
    const env = { ...process.env }
    for (const k of [
      'CLAUDECODE',
      'CLAUDE_CODE_ENTRYPOINT',
      'CODEX_THREAD_ID',
      'CODEX_CI',
      'CODEX_SANDBOX',
      'CODEX_MANAGED_BY_NPM',
    ])
      delete env[k]
    const wt = join(process.env.LOCALAPPDATA, 'Microsoft/WindowsApps/wt.exe')
    if (fs.existsSync(wt))
      return native(wt, ['new-tab', '--startingDirectory', cwd, exe, ...args], { env, windowsHide: false })
    return native(exe, args, { cwd, env, windowsHide: false })
  }
  if (b.action === 'shutdown') {
    valid(canQuit(), 'Stop the active Night Shift run before quitting Orbit.')
    server.close()
    setTimeout(() => process.exit(), 350)
    return { ok: true }
  }
  throw Error('Unknown control')
}
const server = http.createServer(async (req, res) => {
  const send = (code, o) => {
    res.writeHead(code, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(o))
  }
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  )
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin))
    return send(403, { error: 'Local use only' })
  try {
    if (req.method === 'GET' && req.url === '/health') return send(200, { app: 'Orbit' })
    if (req.method === 'POST' && req.url === '/api') {
      valid(req.headers['x-orbit'] === '1' && req.headers['content-type'] === 'application/json')
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        valid(body.length < 1500000)
      }
      const result = await api(JSON.parse(body), res)
      if (!res.writableEnded) send(200, result)
      return
    }
    const file = req.url === '/' ? 'index.html' : req.url.slice(1)
    const mime = {
      html: 'text/html; charset=utf-8',
      css: 'text/css',
      js: 'application/javascript',
      png: 'image/png',
      woff2: 'font/woff2',
      ico: 'image/x-icon',
      svg: 'image/svg+xml',
    }[file.split('.').at(-1)]
    if (req.method !== 'GET' || !mime || !/^[-a-z0-9]+\.\w+$/.test(file))
      return send(404, { error: 'Not found' })
    const bytes = fs.readFileSync(join(root, 'public', file))
    res.writeHead(200, { 'Content-Type': mime })
    res.end(bytes)
  } catch (e) {
    send(400, { error: e.message })
  }
})
const opening = process.argv.includes('--open')
server.on('error', async (e) => {
  if (
    opening &&
    e.code === 'EADDRINUSE' &&
    (await fetch(origin + '/health')
      .then((r) => r.json())
      .then((v) => v.app === 'Orbit')
      .catch(() => false))
  )
    return open()
  console.error(e)
  process.exitCode = 1
})
server.listen(port, '127.0.0.1', () => {
  initNight(() => state?.limits)
  startScheduler()
  index()
  console.log(origin)
  if (opening) open()
})
