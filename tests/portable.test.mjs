import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import net from 'node:net'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { spawn, spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'

const exe = resolve('Orbit.exe')
test(
  'standalone package launches without a source folder or system Node, and receives external Claude limits',
  { skip: process.platform !== 'win32' || !fs.existsSync(exe), timeout: 60000 },
  async (t) => {
    const dir = fs.mkdtempSync(join(os.tmpdir(), 'orbit package-'))
    const local = join(dir, 'Local App Data'),
      app = join(dir, 'Orbit.exe'),
      home = join(local, 'Orbit')
    fs.copyFileSync(exe, app)
    const socket = net.createServer()
    socket.listen(0, '127.0.0.1')
    await once(socket, 'listening')
    const port = socket.address().port
    socket.close()
    const env = {
      ...process.env,
      LOCALAPPDATA: local,
      ORBIT_PORT: String(port),
      CLAUDE_CONFIG_DIR: join(dir, '.claude'),
      CODEX_HOME: join(dir, '.codex'),
      NIGHTSHIFT_ROOT: join(dir, 'demo'),
    }
    // .NET's special-folder API reads the Windows profile, ignoring a test
    // LOCALAPPDATA override. Isolate the launcher's extraction directory too.
    env.ORBIT_HOME = home
    for (const name of Object.keys(env)) if (name.toLowerCase() === 'path') delete env[name]
    env.PATH = join(process.env.WINDIR, 'System32')
    const api = async (action, extra = {}) => {
      const r = await fetch('http://127.0.0.1:' + port + '/api', {
        method: 'POST',
        headers: { 'x-orbit': '1', 'content-type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      })
      const value = await r.json()
      assert(r.ok, value.error)
      return value
    }
    async function until(check) {
      for (let i = 0; i < 100; i++) {
        const result = await api('state').catch(() => null)
        if (result && !result.loading && check(result)) return result
        await wait(150)
      }
      throw Error('Timed out waiting for packaged Orbit.')
    }
    const child = spawn(app, ['--server-only'], { cwd: dir, env, windowsHide: true, stdio: 'ignore' })
    const exit = once(child, 'exit')
    t.after(async () => {
      await api('shutdown').catch(() => {})
      await wait(1000)
      if (dir.startsWith(join(os.tmpdir(), 'orbit package-')) && fs.existsSync(app))
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 350 })
    })
    const s = await until((v) => v.hook === 'off')
    assert.equal(s.store, home)
    assert.equal(s.night.available, true)
    assert.equal(s.night.engine, true)
    assert.equal(s.night.wake.claude.enabled, false)
    assert.equal(s.night.wake.codex.enabled, false)

    const night = async (op, extra) => api('night', { op, ...extra })
    const workspace = await night('state')
    assert.equal(workspace.store, join(home, 'nightshift'))
    assert.equal(workspace.scan.projects.length, 0)
    const wake = { ...s.night.wake, claude: { enabled: false, days: [1, 3], at: '07:10' } }
    await night('wake', { wake })
    assert.equal((await api('state')).night.wake.claude.at, '07:10')
    await assert.rejects(night('wake', { wake }), /changed/)
    fs.mkdirSync(env.NIGHTSHIFT_ROOT)
    fs.writeFileSync(join(env.NIGHTSHIFT_ROOT, 'index.html'), '<p>Hello</p>')
    fs.writeFileSync(join(env.NIGHTSHIFT_ROOT, 'notes.md'), '- [ ] Write a guide')
    await night('settings', { version: workspace.version, patch: { codex: false, claude: false } })
    await night('sweep')
    const indexed = await until((v) => v.night.projects.length === 1)
    assert.equal(indexed.night.queue.length, 1)
    assert.equal((await night('state')).scan.projects[0].findings[0].title, 'Write a guide')
    assert.equal(s.sessions.length, 0)
    assert.equal(s.night.agentDefault.provider, 'auto')
    const project = indexed.night.projects[0]
    const taskProfile = { provider: 'claude', model: 'sonnet', effort: 'medium' }
    const agentDefault = { provider: 'codex', model: 'gpt-6.3-astra', effort: 'high' }
    const projectAgent = { path: project.path, profile: { ...agentDefault, effort: 'low' } }
    const saved = await night('settings', {
      version: indexed.night.version,
      patch: {
        agentDefault,
        projectAgent,
        tasks: [{ id: 'profile-one', project: project.id, text: 'Check the task', profile: taskProfile }],
      },
    })
    assert.deepEqual(saved.settings.tasks[0].profile, taskProfile)
    const loaded = (await api('state')).night
    assert.deepEqual(loaded.agentDefault, agentDefault)
    assert.deepEqual(loaded.projectAgents[project.path.toLowerCase()], projectAgent.profile)
    await assert.rejects(
      night('settings', {
        version: loaded.version,
        patch: { agentDefault: { ...agentDefault, model: '--unsafe' } },
      }),
      /model ID/,
    )
    assert.equal((await api('hook', { enable: true })).hook, 'on')
    const { statusLine } = JSON.parse(fs.readFileSync(join(env.CLAUDE_CONFIG_DIR, 'settings.json'), 'utf8'))
    const [, runtime, script] = statusLine.command.match(/^"([^"]+)" "([^"]+)"$/)
    assert(resolve(runtime).startsWith(home))
    assert(resolve(script).startsWith(home))
    for (const asset of [
      'Microsoft.Web.WebView2.Core.dll',
      'Microsoft.Web.WebView2.WinForms.dll',
      'WebView2Loader.dll',
      'licenses/webview2-license.txt',
      'licenses/three.txt',
      'public/office.js',
      'nightshift/lib/continuous.mjs',
      'nightshift/lib/recurrence.mjs',
      'nightshift/lib/wake.mjs',
      'lib/wake-agent.mjs',
      'lib/model-catalog.mjs',
      'lib/forecast.mjs',
      'nightshift/lib/review.mjs',
      'nightshift/lib/profiles.mjs',
    ])
      assert(fs.statSync(resolve(runtime, '../' + asset)).size > 0, asset)
    assert.equal(s.preferences.view, 'list')
    const engine = spawnSync(resolve(runtime, '../nightshift/bin/sleepytoken.exe'), ['--version'], {
      env,
      windowsHide: true,
      encoding: 'utf8',
    })
    assert.equal(engine.status, 0, engine.stderr)
    assert.match(engine.stdout, /sleepytoken/)
    const payload = JSON.stringify({
      session_id: 'private-id',
      rate_limits: {
        five_hour: { used_percentage: 23, resets_at: 2000000000 },
        seven_day: { used_percentage: 51, resets_at: 2000050000 },
      },
    })
    const bash = join(process.env.ProgramFiles, 'Git', 'bin', 'bash.exe')
    const [command, args] = fs.existsSync(bash)
      ? [bash, ['--noprofile', '--norc', '-c', statusLine.command]]
      : [runtime, [script]]
    const externalEnv = { ...env }
    delete externalEnv.ORBIT_HOME
    const output = spawnSync(command, args, {
      env: externalEnv,
      cwd: dir,
      input: payload,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 10000,
    })
    assert.equal(output.status, 0, output.stderr)
    assert.match(output.stdout, /5h 23% used.*resets.*Weekly 51% used.*resets/)
    const result = await until((v) => v.limits.claude.length === 2)
    assert.deepEqual(
      result.limits.claude.map((w) => [w.minutes, w.used, w.reset]),
      [
        [300, 23, 2000000000000],
        [10080, 51, 2000050000000],
      ],
    )
    assert.equal((await exit)[0], 0)
  },
)
