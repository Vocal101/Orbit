import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

function fixture(t) {
  const dir = fs.mkdtempSync(join(os.tmpdir(), 'orbit-merge-'))
  const root = join(dir, 'sample')
  fs.mkdirSync(root)
  fs.writeFileSync(join(root, 'index.html'), 'Hello')
  fs.writeFileSync(join(root, 'notes.md'), '- [ ] Document keyboard navigation\n')
  const legacy = join(dir, 'old-workspace.json')
  const home = join(dir, 'Orbit')
  process.env.ORBIT_HOME = home
  delete process.env.NIGHTSHIFT_HOME
  process.env.ORBIT_NIGHTSHIFT_IMPORT = legacy
  const file = join(home, 'nightshift', 'workspace.json')
  const saved = {
    settings: {
      roots: [root],
      codex: false,
      claude: false,
      tasks: [{ id: 'task-one', text: 'Pinned task', project: '' }],
      manual: true,
    },
    scan: { projects: [], finished: 1, issues: [] },
    sweeps: [{ finished: 1 }],
    runs: [
      {
        id: 'earlier',
        items: [],
        status: 'Completed',
        started: 1,
        finished: 2,
        folder: join(dir, 'run'),
        log: 'Old run',
      },
    ],
  }
  fs.writeFileSync(legacy, JSON.stringify(saved))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }))
  return { file, saved, legacy }
}

test('imports once, keeps prior history, sweeps locally and rejects stale edits and launches', async (t) => {
  const { file, saved, legacy } = fixture(t)
  const { initNight, night, savedNight, canQuit } = await import('../lib/night.mjs?import')
  initNight()
  assert.equal(canQuit(), true)
  assert.deepEqual(JSON.parse(fs.readFileSync(file)), saved)
  assert.equal(savedNight().queue[0].id, 'task-one')
  assert.equal((await night({ op: 'report', id: 'earlier' })).log, 'Old run')
  const original = await night({ op: 'state' })
  await night({ op: 'sweep' })
  let s
  for (let i = 0; i < 100; i++) {
    await wait(50)
    s = await night({ op: 'state' })
    if (!s.progress) break
  }
  assert.equal(s.error, '')
  assert.equal(s.sweeps.length, 2)
  assert.equal(s.scan.projects.length, 1)
  const project = s.scan.projects[0]
  assert.equal(project.findings.length, 1)
  const result = await night({
    op: 'settings',
    version: s.version,
    patch: {
      meta: { id: project.id, name: 'Renamed', notes: 'Add tests' },
      edit: { id: project.findings[0].id, text: 'Add shortcuts' },
    },
  })
  assert.equal(savedNight().projects[0].name, 'Renamed')
  assert.equal(result.settings.edits[project.findings[0].id], 'Add shortcuts')
  await assert.rejects(night({ op: 'start', version: original.version, preview: [] }), /queue changed/)
  await assert.rejects(night({ op: 'start', version: result.version, preview: [] }), /queue changed/)
  await assert.rejects(night({ op: 'settings', version: s.version, patch: { tasks: [] } }), /changed/)
  assert.deepEqual(JSON.parse(fs.readFileSync(legacy)), saved)
  const restart = await import('../lib/night.mjs?restart')
  restart.initNight()
  assert.equal(restart.savedNight().projects[0].name, 'Renamed')
  assert.equal(restart.savedNight().runs.length, 1)
})

test('leaves the original workspace alone while the standalone app has a pending run', async (t) => {
  const { legacy, saved, file } = fixture(t)
  delete saved.runs[0].finished
  fs.writeFileSync(legacy, JSON.stringify(saved))
  const { initNight, night } = await import('../lib/night.mjs?active')
  initNight()
  await assert.rejects(night({ op: 'state' }), /Finish or stop/)
  assert.equal(fs.existsSync(file), false)
  saved.runs[0].finished = 4
  fs.writeFileSync(legacy, JSON.stringify(saved))
  assert.equal((await night({ op: 'state' })).runs[0].finished, 4)
})

test('recovers interrupted runs without launching another worker', async (t) => {
  const { file, saved } = fixture(t)
  delete saved.runs[0].finished
  fs.mkdirSync(join(file, '..'), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(saved))
  const { initNight, canQuit, savedNight } = await import('../lib/night.mjs?interrupted')
  initNight()
  assert.equal(savedNight().runs[0].status, 'Interrupted')
  assert.equal(canQuit(), true)
})

test('permission changes persist and disabled projects stay out of scans, the dashboard and queue', async (t) => {
  const { saved, legacy } = fixture(t)
  saved.settings.tasks = []
  fs.writeFileSync(legacy, JSON.stringify(saved))
  const { night, savedNight } = await import('../lib/night.mjs?permissions')
  async function scan() {
    await night({ op: 'sweep' })
    for (let i = 0; i < 100; i++) {
      await wait(50)
      const s = await night({ op: 'state' })
      if (!s.progress) return s
    }
    throw Error('Sweep timeout')
  }
  let state = await scan()
  const key = state.scan.projects[0].id
  assert.equal(savedNight().queue.length, 1)
  const change = (mode) =>
    night({ op: 'settings', version: state.version, patch: { permission: { id: key, mode } } })
  await assert.rejects(change('unknown'), /Invalid project/)
  state = await change('manual')
  assert.equal(savedNight().queue.length, 0)
  state = await night({
    op: 'settings',
    version: state.version,
    patch: { tasks: [{ id: 'user-1', project: key, text: 'Explicit task' }] },
  })
  assert.equal(savedNight().queue.length, 1)
  state = await change('disabled')
  state = await scan()
  assert.equal(state.sweeps[0].files, 0)
  assert.equal(savedNight().projects.length, 0)
  assert.equal(savedNight().queue.length, 0)
  assert.equal(state.scan.projects[0].id, key)
  const restart = await import('../lib/night.mjs?restored-permissions')
  const again = await restart.night({ op: 'state' })
  assert.equal(again.settings.permissions[key], 'disabled')
  assert.equal(restart.savedNight().queue.length, 0)
  state = await change('approval')
  assert.equal(savedNight().queue.length, 1)
})

test('workspace updates survive a transient Windows rename failure without removing the prior file', async (t) => {
  const { saveJson } = await import('../nightshift/lib/common.mjs')
  const { legacy } = fixture(t)
  const before = fs.readFileSync(legacy, 'utf8')
  const rename = fs.renameSync
  let tried = false
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (to === legacy && !tried) {
      tried = true
      assert.equal(fs.readFileSync(to, 'utf8'), before)
      throw Object.assign(Error('Busy'), { code: 'EPERM' })
    }
    return rename(from, to)
  })
  saveJson(legacy, { updated: true })
  assert(tried)
  assert.deepEqual(JSON.parse(fs.readFileSync(legacy)), { updated: true })
})
