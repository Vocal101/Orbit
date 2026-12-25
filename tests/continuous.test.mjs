import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import fs from 'node:fs'
import { initialPlan, queue, orderProjects, shiftWindow, refill } from '../nightshift/lib/plan.mjs'
import {
  runContinuous,
  stopRun,
  runPatch,
  runReport,
  scanForRefill,
  nextBatch,
  reserveHit,
} from '../nightshift/lib/continuous.mjs'
import { argsFor, launch } from '../nightshift/lib/runner.mjs'

function example() {
  const settings = {
    permissions: { auto1: 'autonomous', manual: 'manual', block: 'disabled' },
    tasks: [],
    order: [],
    hidden: [],
    dismissed: [],
    edits: {},
    meta: {},
    skip: [],
    n: 4,
    autoQueue: true,
  }
  const projects = ['auto1', 'review', 'manual', 'block'].map((id, i) => ({
    id,
    name: id,
    score: 10 - i,
    path: id,
    recent: [],
    findings: ['First', 'Second', 'Third'].map((title) => ({
      kind: 'TODO',
      title,
      id: id + title,
      source: 'notes.md',
    })),
  }))
  return { settings, scan: { projects } }
}
function job() {
  return {
    items: [{ id: 'first', project: 'auto1', text: 'First' }],
    allowed: ['auto1'],
    folder: join(tmpdir(), 'orbit-test-dry'),
    options: {
      agents: ['codex', 'claude'],
      wakeAt: 5000,
      startAt: 10,
      taskLimit: 3,
      reserve: 15,
      at: '21:00',
      until: '07:00',
      continuous: true,
    },
  }
}
const events = () => ({
  save() {},
  commit() {},
  usage: () => ({}),
  now: () => 200,
  execute: async (batch) => {
    batch.status = 'Completed'
    batch.finished = 199
  },
  discover: async (previous) => [{ id: 'task' + previous.length, project: 'auto1', text: 'Another task' }],
})

test('review queue, explicit tasks, autonomous refills and disabled projects stay separate', () => {
  const data = example(),
    s = data.settings
  assert.deepEqual(
    queue(data).map((i) => i.project),
    ['auto1', 'review'],
  )
  s.tasks = [
    { id: 'one', text: 'ignore', project: 'block' },
    { id: 'two', text: 'pinned', project: 'manual' },
  ]
  assert.deepEqual(
    queue(data).map((i) => i.project),
    ['manual', 'auto1', 'review'],
  )
  const previous = queue(data)
  s.permissions.review = 'autonomous'
  assert.deepEqual(
    refill(data, ['auto1'], previous, 3).map((i) => i.id),
    ['auto1Second'],
  )
  s.autoQueue = false
  assert.deepEqual(initialPlan(data, true), [s.tasks[1]])
  s.tasks = []
  assert.deepEqual(initialPlan(data, false), [])
  assert.equal(initialPlan(data, true).length, 2)
  s.completed = ['auto1First']
  assert.equal(initialPlan(data, true)[0].id, 'auto1Second')
  s.permissions.auto1 = 'disabled'
  assert.deepEqual(refill(data, ['auto1'], [], 2), [])
})
test('refills ignore stale suggestions, repeated instructions, new projects, blocked paths and skipped findings', () => {
  const state = example(),
    allowed = orderProjects(state).slice(0, 1),
    prev = queue(state)
  state.settings.skip = ['auto1Second']
  state.settings.edits.auto1Third = 'First'
  assert.deepEqual(nextBatch(state.settings, allowed, state.scan.projects, prev, 3), [])
  delete state.settings.edits.auto1Third
  assert.equal(nextBatch(state.settings, allowed, state.scan.projects, prev, 3)[0].id, 'auto1Third')
  const p = state.scan.projects[0]
  for (const patch of [{ stale: true }, { path: 'wrong' }])
    assert.deepEqual(nextBatch(state.settings, allowed, [{ ...p, ...patch }], prev, 3), [])
})
test('wake time is shared by all batches across midnight and start time applies only once', async () => {
  const now = new Date(2026, 11, 20, 20, 0).getTime()
  const w = shiftWindow('23:00', '07:00', now)
  assert.equal(w.minutes, 480)
  assert.equal(new Date(w.wakeAt).getDate(), 21)
  assert.throws(() => shiftWindow('23:00', '23:00', now))
  assert.throws(() => shiftWindow('20:00', '07:00', now))
  assert.throws(() => shiftWindow('', '24:60', now))
  const r = job(),
    committed = []
  await runContinuous(r, { ...events(), commit: (items) => committed.push(...items) })
  assert.equal(r.done, 3)
  assert.equal(committed.length, 3)
  assert.equal(r.status, 'Completed')
  assert.match(r.reason, /Task limit/)
  assert.deepEqual(
    r.batches.map((b) => b.options.at),
    ['21:00', '', ''],
  )
  for (const b of r.batches) {
    const args = argsFor(b)
    assert.equal(args[args.indexOf('--until') + 1], '07:00')
    assert(!args.includes('--for'))
  }
})
test('wake, reserve, revocation and incomplete work stop the chain without an extra launch', async () => {
  const windows = { claude: [{ reset: 201, used: 85 }] }
  assert.match(reserveHit(job().options, windows, 200), /Claude Code/)
  assert.equal(reserveHit(job().options, windows, 201), '')
  for (const condition of ['time', 'quota', 'stop', 'failure', 'empty', 'scope', 'duplicate']) {
    const r = job()
    let runs = 0
    await runContinuous(r, {
      ...events(),
      execute: async (b) => {
        runs++
        b.status = condition === 'failure' ? 'Needs review' : 'Completed'
        b.finished = 201
      },
      discover: async () => {
        if (condition === 'stop') stopRun(r, 'Access revoked.')
        if (condition === 'empty') return []
        return [
          {
            id: condition === 'duplicate' ? 'first' : 'second',
            project: condition === 'scope' ? 'review' : 'auto1',
          },
        ]
      },
      usage: () => (condition === 'quota' && runs ? windows : {}),
      now: () => (condition === 'time' && runs ? 5000 : 200),
    })
    assert.equal(runs, 1, condition)
    assert.equal(
      r.status,
      {
        time: 'Stopped',
        quota: 'Stopped',
        stop: 'Stopped',
        failure: 'Needs review',
        empty: 'Completed',
        scope: 'Failed',
        duplicate: 'Failed',
      }[condition],
    )
    assert(r.reason)
  }
})

test(
  'the bundled engine performs two isolated batches, rescans approved folders and exports both patches',
  { timeout: 90000 },
  async (t) => {
    const dir = fs.mkdtempSync(join(tmpdir(), 'orbit continuous-'))
    t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }))
    const root = join(dir, 'demo')
    fs.mkdirSync(root)
    fs.writeFileSync(join(root, 'index.html'), 'source')
    fs.writeFileSync(join(root, 'notes.md'), '- [ ] Add the date\n- [ ] Add a title\n')
    const opts = {
      home: dir,
      store: join(dir, 'store'),
      app: join(dir, 'app'),
      hidden: [],
      roots: [root],
      seconds: 10,
      exclude: [],
    }
    const discover = () => scanForRefill(opts, new AbortController().signal)
    const fresh = await discover()
    assert.equal(fresh.length, 1)
    const settings = example().settings
    settings.permissions[fresh[0].id] = 'autonomous'
    const approved = orderProjects({ settings, scan: { projects: fresh } })
    const fake = join(dir, 'test-agent.cjs')
    fs.writeFileSync(
      fake,
      `const fs=require('fs');if(!fs.existsSync('.sleepytoken/SPEC.md'))fs.writeFileSync('.sleepytoken/SPEC.md','plan');else{fs.writeFileSync('index.html','Updated');fs.writeFileSync('.sleepytoken/DONE.md','Done')}`,
    )
    const commands = {
      codex: [process.execPath, fake, '{prompt}'],
      claude: [process.execPath, fake, '{prompt}'],
    }
    const r = job()
    r.folder = join(dir, 'run')
    r.allowed = approved.map((p) => p.id)
    r.items = nextBatch(settings, approved, fresh, [], 2)
    r.options = {
      agents: ['codex'],
      until: new Date(Date.now() + 1200000).toTimeString().slice(0, 5),
      at: '',
      startAt: Date.now(),
      wakeAt: Date.now() + 1200000,
      taskLimit: 2,
      limit: 2,
      reserve: 0,
    }
    await runContinuous(r, {
      save() {},
      commit() {},
      usage: () => ({}),
      execute: (b, save, opts) => launch(b, save, { ...opts, commands }),
      discover: async (previous, n) => nextBatch(settings, approved, await discover(), previous, n),
    })
    assert.equal(r.status, 'Completed', r.reason + ' ' + runReport(r).log)
    assert.equal(r.batches.length, 2)
    assert.equal(new Set(r.items.map((i) => i.id)).size, 2)
    assert.deepEqual(
      runReport(r).tasks.map((t) => t.batch),
      [1, 2],
    )
    for (const i of [0, 1]) assert.match((await runPatch(r, i)).toString(), /\+Updated/)
    assert.equal(fs.readFileSync(join(root, 'index.html'), 'utf8'), 'source')
  },
)
