import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import net from 'node:net'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { spawn } from 'node:child_process'
import { join } from 'node:path'

test('isolated app supports provider snapshots, limits, local-only requests and reversible settings', async (t) => {
  const dir = fs.mkdtempSync(join(os.tmpdir(), 'orbit-smoke-'))
  const socket = net.createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = socket.address().port
  socket.close()
  fs.mkdirSync(join(dir, 'providers'))
  const write = (file, obj) => fs.writeFileSync(join(dir, file), JSON.stringify(obj))
  const stamp = new Date().toISOString()
  write('providers/my-local.json', {
    name: 'My local agent',
    updated: stamp,
    limits: { seven_day: { used_percentage: 52, resets_at: 2000000000 } },
    sessions: [
      { id: 'one', title: 'Parent', updated: stamp, status: 'Running', dailyTokens: { '2026-12-25': 77 } },
      {
        id: 'two',
        title: 'Child',
        parent: 'one',
        updated: stamp,
        status: 'Completed',
        events: [{ title: 'Done', at: stamp }],
      },
    ],
  })
  write('settings.json', { theme: 'dark' })
  write('claude-limits.json', {
    at: Date.now(),
    limits: { five_hour: { used_percentage: 49, resets_at: 2000000000 } },
  })
  const env = {
    ...process.env,
    ORBIT_HOME: dir,
    ORBIT_PORT: String(port),
    CLAUDE_CONFIG_DIR: dir,
    CODEX_HOME: dir,
    NIGHTSHIFT_HOME: dir,
  }
  const child = spawn(process.execPath, ['server.mjs'], {
    env,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  t.after(async () => {
    if (child.exitCode === null) {
      const done = once(child, 'exit')
      child.kill()
      await done
    }
    fs.rmSync(dir, { recursive: true, force: true })
  })
  await once(child.stdout, 'data')
  const api = async (data, extra = {}) =>
    fetch('http://127.0.0.1:' + port + '/api', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-orbit': '1', ...extra },
      body: JSON.stringify(data),
    })
  const state = () => api({ action: 'state' }).then((r) => r.json())
  let v
  for (let n = 0; n < 60; n++) {
    v = await state()
    if (!v.loading) break
    await wait(100)
  }
  assert.equal(v.sessions.length, 2)
  assert.equal(v.sessions[1].parent, v.sessions[0].id)
  assert.equal(v.limits['my-local'][0].used, 52)
  assert.equal(v.limits.claude[0].used, 49)
  assert.deepEqual(v.preferences, { pins: [], hasPins: false, view: 'list', paused: false })
  const changePreferences = (patch) => api({ action: 'preferences', patch })
  for (const view of ['office', 'pets', 'space', 'list']) {
    const response = await changePreferences({ view })
    assert.equal((await response.json()).view, view)
  }
  for (const patch of [{ pins: ['project', 'project'], paused: true }, { view: 'office' }]) {
    const response = await changePreferences(patch)
    assert.equal(response.status, 200, await response.text())
  }
  for (const patch of [{ view: 'unknown' }, { paused: 1 }, { pins: [{}] }])
    assert.equal((await changePreferences(patch)).status, 400)
  const expected = { view: 'office', paused: true, pins: ['project'], hasPins: true }
  assert.deepEqual((await state()).preferences, expected)
  assert.deepEqual(JSON.parse(fs.readFileSync(join(dir, 'preferences.json'))), expected)
  assert.equal(
    (await api({ action: 'detail', id: v.sessions[1].id }).then((r) => r.json())).events[0].title,
    'Done',
  )
  assert.equal((await api({ action: 'state' }, { origin: 'https://example.com' })).status, 403)
  assert.equal((await api({ action: 'hook', enable: true })).status, 200)
  assert.equal((await state()).hook, 'on')
  assert.equal((await api({ action: 'hook', enable: false })).status, 200)
  assert.deepEqual(JSON.parse(fs.readFileSync(join(dir, 'settings.json'))), { theme: 'dark' })
  write('settings.json', { statusLine: { command: 'custom' } })
  assert.equal((await api({ action: 'hook', enable: true })).status, 400)
  assert.equal((await state()).hook, 'custom')
})
