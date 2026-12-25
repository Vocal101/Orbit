import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { queue, orderProjects, suggestions, suspendedPins, maxShiftTasks } from '../nightshift/lib/plan.mjs'
import { launch } from '../nightshift/lib/runner.mjs'
import { runContinuous, runReport, runPatch } from '../nightshift/lib/continuous.mjs'

function workspace() {
  const projects = ['alpha', 'bravo', 'charlie', 'delta', 'echoo', 'foxtrot', 'hidden'].map((id, i) => ({
    id,
    name: id,
    score: 10 - i,
    stale: id === 'foxtrot',
    recent: [],
    findings: Array.from({ length: 30 }, (_, n) => ({
      id: id + n,
      source: 'notes.md',
      kind: 'TODO',
      title: 'Improve panel ' + n,
    })),
  }))
  return {
    scan: { projects },
    settings: {
      order: [],
      hidden: ['hidden'],
      tasks: [],
      meta: {},
      edits: {},
      skip: [],
      dismissed: [],
      autoQueue: true,
      n: 3,
      permissions: { alpha: 'autonomous', delta: 'manual', echoo: 'disabled' },
    },
  }
}

test('3 → 20 → 50 keeps current order and cycles eligible projects without repeats', () => {
  const state = workspace()
  const s = state.settings,
    first = queue(state)
  assert.equal(first.length, 3)
  s.dismissed = ['alpha1']
  s.completed = ['bravo1']
  s.skip = ['charlie1']
  s.edits.alpha2 = 'IMPROVE  PANEL 0'
  s.edits.alpha3 = '[redacted]'
  const more = suggestions(state, first)
  assert.deepEqual(
    more.slice(0, 3).map((t) => t.id),
    ['alpha4', 'bravo2', 'charlie2'],
  )
  assert.equal(s.tasks.length, 0)
  s.tasks = [...first, ...more.slice(0, 17)]
  assert.equal(queue(state).length, 20)
  s.tasks.push(...suggestions(state, queue(state)))
  assert.equal(new Set(queue(state).map((t) => t.id)).size, maxShiftTasks)
  assert.equal(suggestions(state, queue(state)).length, 0)
  assert.deepEqual(queue(state).slice(0, 3), first)
  assert(queue(state).every((t) => ['alpha', 'bravo', 'charlie'].includes(t.project)))
  s.permissions.alpha = 'disabled'
  assert.deepEqual(
    suspendedPins(s, queue(state)),
    s.tasks.filter((t) => t.project === 'alpha'),
  )
})
test('a single eligible project can supply a long queue even with auto-fill off', () => {
  const state = workspace()
  state.settings.autoQueue = false
  const one = orderProjects(state).filter((p) => p.mode === 'autonomous')
  assert.equal(suggestions(state, queue(state), one).length, 30)
})

test(
  'real 20-task queue yields on failure and questions, preserves patch indices and refills',
  { timeout: 180000 },
  async (t) => {
    const dir = fs.mkdtempSync(join(tmpdir(), 'orbit-queue-'))
    t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }))
    const path = join(dir, 'demo')
    fs.mkdirSync(path)
    fs.writeFileSync(join(path, 'index.html'), 'original')
    const fake = join(dir, 'agent.cjs')
    fs.writeFileSync(
      fake,
      [
        "const fs=require('fs'), file=n=>'.sleepytoken/'+n+'.md'",
        "const id=fs.readFileSync(file('TASK'),'utf8').match(/Panel (\\d+)/)[1]",
        'fs.appendFileSync(' + JSON.stringify(join(dir, 'order')) + ",id+' ')",
        "if(id==='0') process.exit(1)",
        "if(id==='1') fs.writeFileSync(file('QUESTIONS'),'# Questions for you\\n\\n## Q1 (blocking): Which zone?\\n\\nAnswer:\\n')",
        "if(!fs.existsSync(file('SPEC'))) fs.writeFileSync(file('SPEC'),'plan')",
        "else {fs.writeFileSync('index.html','Updated '+id);fs.writeFileSync(file('DONE'),'done')}",
      ].join('\n'),
    )
    const cmd = [process.execPath, fake, '{prompt}']
    const item = (i) => ({ id: 'panel' + i, path, name: 'Demo', project: 'alpha', text: 'Panel ' + i })
    const wakeAt = Date.now() + 1200000
    const r = {
      items: Array.from({ length: 20 }, (_, i) => item(i)),
      allowed: ['alpha'],
      folder: join(dir, 'run'),
      options: {
        agents: ['codex'],
        at: '',
        startAt: Date.now(),
        wakeAt,
        until: new Date(wakeAt).toTimeString().slice(0, 5),
        taskLimit: 21,
        limit: 2,
        reserve: 0,
      },
    }
    r.items[2] = { ...item(2), project: 'missing', path: join(dir, 'missing') }
    const done = []
    await runContinuous(r, {
      save() {},
      commit: (items) => done.push(...items),
      usage: () => ({}),
      discover: async () => [item(20)],
      execute: (batch, save, opts) => launch(batch, save, { ...opts, commands: { codex: cmd, claude: cmd } }),
    })
    const report = runReport(r)
    assert.equal(r.status, 'Needs review', report.log)
    assert.deepEqual(
      report.tasks.slice(0, 4).map((t) => t.status),
      ['failed', 'waiting', 'skipped', 'done'],
      report.log,
    )
    assert.equal(done.length, 18, report.log)
    assert.equal(done.at(-1).id, 'panel20')
    assert.match(fs.readFileSync(join(dir, 'order'), 'utf8'), /^0 1 3 /)
    assert.match((await runPatch(r, 19)).toString(), /\+Updated 19/)
    assert.equal(fs.readFileSync(join(path, 'index.html'), 'utf8'), 'original')
  },
)
