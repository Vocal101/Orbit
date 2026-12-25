import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { testsReported } from '../nightshift/lib/review.mjs'
import { snapshot } from '../nightshift/lib/snapshot.mjs'
import { handoff } from '../ui/handoff.js'

test('session handoff uses the closest eligible project and keeps context editable', () => {
  const session = { cwd: 'C:/Work/Demo/src', title: 'Update the theme', branch: 'feature' }
  const detail = {
    tasks: [{ title: 'Already done', status: 'completed' }, { title: 'Test contrast', status: 'pending' }],
    events: [{ title: 'Added theme controls' }],
  }
  const projects = [
    { id: 'parent', path: 'C:/work' },
    { id: 'right', path: 'C:/work/demo' },
    { id: 'stale', path: session.cwd, stale: true },
  ]
  const draft = handoff(session, detail, projects, 'Codex')
  assert.equal(draft.project, 'right')
  assert.match(draft.text, /Test contrast/)
  assert.doesNotMatch(draft.text, /Already done/)
  assert.match(draft.evidence, /Added theme controls/)
  assert.match(draft.evidence, /feature/)
  assert.equal(handoff({ ...session, cwd: 'C:/workshop' }, detail, projects, 'Codex').project, '')
})

test('test notes distinguish skips, failures and missing results', () => {
  assert.equal(testsReported({ done: 'Tests passed. 0 failures.' }), 'Passed')
  assert.equal(testsReported({ notes: 'Tests failed' }), 'Failures reported')
  assert.equal(testsReported({ note: 'Tests not run' }), 'Skipped or incomplete')
  assert.equal(testsReported({ done: 'Wrote more tests' }), 'Unknown')
})

test('finished batches support safe review, shared files and one persistent answer per task', async (t) => {
  const dir = fs.mkdtempSync(join(tmpdir(), 'orbit-review-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4 }))
  process.env.ORBIT_HOME = dir
  delete process.env.NIGHTSHIFT_HOME
  const home = join(dir, 'nightshift')
  const root = join(dir, 'Demo')
  fs.mkdirSync(root)
  const file = join(root, 'example.txt')
  fs.writeFileSync(file, 'original\n')
  const project = { id: 'project01', path: root, name: 'Demo', findings: [], recent: [] }
  const folder = join(home, 'runs', 'demo-run')
  const batches = []
  const items = []
  const copies = []
  for (let i = 0; i < 2; i++) {
    const item = { id: 'task-' + i, project: project.id, path: root, name: 'Demo', text: 'Change ' + i }
    items.push(item)
    const batch = join(folder, 'batch-' + i)
    const output = join(batch, 'output', '2026-12-25')
    const copy = join(output, 'task')
    copies.push(copy)
    const { base } = snapshot(project, copy)
    fs.writeFileSync(join(copy, 'example.txt'), 'result ' + i + '\n')
    fs.mkdirSync(join(copy, '.sleepytoken'))
    fs.writeFileSync(join(copy, '.sleepytoken', 'TASK.md'), item.text)
    if (!i) {
      fs.writeFileSync(join(copy, '.sleepytoken', 'DONE.md'), 'Tests passed')
      fs.writeFileSync(join(copy, 'new file.txt'), 'new content\n')
      fs.writeFileSync(join(copy, '.env'), 'omit')
    } else {
      fs.writeFileSync(join(copy, '.sleepytoken', 'QUESTIONS.md'), 'Keep the old API?')
      fs.writeFileSync(join(copy, '.sleepytoken', 'NOTES.md'), 'I updated the UI.')
    }
    fs.writeFileSync(
      join(output, 'tasks.json'),
      JSON.stringify([{ status: i ? 'pending' : 'done', waiting_on_user: !!i, dir: copy }]),
    )
    batches.push({ items: [item], folder: batch, bases: { [project.id]: base }, finished: 1 })
  }
  const saved = {
    settings: { roots: [root], tasks: [items[1]], autoQueue: false },
    scan: { projects: [project], finished: 1 },
    sweeps: [],
    runs: [{ id: 'demo-run', items, batches, folder, finished: 3, status: 'Needs review', options: {} }],
  }
  fs.writeFileSync(join(home, 'workspace.json'), JSON.stringify(saved))
  const { night, savedNight } = await import('../lib/night.mjs?review')
  const call = (op, index = 0, args = {}) => night({ op, index, id: 'demo-run', ...args })
  const inspection = await call('inspection')
  assert.equal(inspection.waiting, 1)
  assert.equal(inspection.done, 1)
  assert.equal(inspection.patches, 2)
  assert.deepEqual(inspection.rows[0].overlaps, [1])
  assert.equal(inspection.rows[0].tests, 'Passed')
  assert.deepEqual(inspection.rows[0].files, ['example.txt', 'new file.txt'])
  const preview = await call('preview')
  assert.equal(preview.issue, '')
  assert.match(preview.diff, /\+result 0/)
  assert.match(preview.diff, /\+new content/)
  assert.doesNotMatch(preview.diff, /\.env|DONE.md/)
  assert.equal(fs.readFileSync(file, 'utf8'), 'original\n')
  assert.equal(execFileSync('git', ['diff', '--cached', '--name-only'], { cwd: copies[0] }).length, 0)
  const apply = () => call('decide', 0, { choice: 'apply', hash: preview.hash })
  fs.writeFileSync(join(copies[0], 'example.txt'), 'newer\n')
  await assert.rejects(apply(), /changed/)
  fs.writeFileSync(join(copies[0], 'example.txt'), 'result 0\n')
  fs.writeFileSync(file, 'local edits\n')
  await assert.rejects(apply(), /cleanly/)
  assert.equal(fs.existsSync(join(root, 'new file.txt')), false)
  assert.equal(fs.readFileSync(file, 'utf8'), 'local edits\n')
  fs.writeFileSync(file, 'original\n')
  const change = (mode) =>
    call('settings', 0, { version: savedNight().version, patch: { permission: { id: project.id, mode } } })
  await change('disabled')
  await assert.rejects(apply(), /permissions/)
  await change('approval')
  await apply()
  assert.match(fs.readFileSync(file, 'utf8'), /^result 0/)
  assert.match(fs.readFileSync(join(root, 'new file.txt'), 'utf8'), /new content/)
  await assert.rejects(apply(), /already/)
  assert.match((await call('preview', 1)).issue, /cleanly/)
  await call('decide', 1, { choice: 'discard' })
  assert.equal((await call('inspection')).patches, 0)
  await call('decide', 1, { choice: 'restore' })
  assert.equal((await call('inspection')).patches, 1)
  const answer = (text) => call('answer', 1, { answer: text, version: savedNight().version })
  await assert.rejects(answer(' '), /Enter your answer/)
  const result = await answer('Keep it.')
  assert.equal(result.settings.tasks.length, 1)
  const pin = result.settings.tasks[0]
  assert.equal(pin.reply.answer, 'Keep it.')
  assert.match(pin.reply.question, /old API/)
  assert.match(pin.reply.progress, /updated the UI/)
  assert.equal(pin.text, items[1].text)
  await assert.rejects(answer('Repeat'), /already/)
  await call('reviewed')
  const restart = await import('../lib/night.mjs?review-restart')
  const state = await restart.night({ op: 'state' })
  assert.ok(restart.savedNight().runs[0].reviewed)
  assert.equal(state.runs[0].decisions[0], 'Applied')
  assert.equal(state.runs[0].answers[1], 'Keep it.')
})
