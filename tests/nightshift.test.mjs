import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import fs from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { extract, sweep, session } from '../nightshift/lib/sweep.mjs'
import { clean } from '../nightshift/lib/common.mjs'
import { queue, orderProjects } from '../nightshift/lib/plan.mjs'
import { snapshot } from '../nightshift/lib/snapshot.mjs'
import { launch, report, patchFile } from '../nightshift/lib/runner.mjs'
function fixture(t) {
  const dir = fs.mkdtempSync(join(tmpdir(), 'Nightshift-check-'))
  const demo = join(dir, 'demo folder')
  fs.mkdirSync(demo)
  fs.writeFileSync(join(demo, 'index.html'), 'Hello\n')
  fs.writeFileSync(join(demo, 'notes.md'), '- [ ] add a graph\n- [x] fix the view\n')
  fs.writeFileSync(join(demo, '.env'), 'fake secret')
  t.after(() => fs.rmSync(dir, { force: true, recursive: true, maxRetries: 4 }))
  return { dir, demo }
}
test('extracts open issues only and redacts common sensitive text', () => {
  assert.equal(
    extract('// TODO: add the tests\n// FIXME: check for null\nconst TODO="unrelated"', 'demo.ts').length,
    2,
  )
  assert.deepEqual(
    extract('## Next steps\n- Import projects\n- [x] already done\n## Done\n- fixed offline', 'r.md').map(
      (x) => x.title,
    ),
    ['Import projects'],
  )
  assert.doesNotMatch(clean('token=xxxx someone@example.com https://example.org'), /xxxx|example/)
})
test('handles session formats, skips subagents, and extracts actual workspace data', (t) => {
  const { dir, demo } = fixture(t)
  const path = join(dir, 'log.jsonl')
  const write = (...rows) => fs.writeFileSync(path, rows.map((x) => JSON.stringify(x)).join('\n'))
  write(
    { type: 'session_meta', payload: { source: 'vscode', cwd: demo } },
    {
      type: 'response_item',
      payload: { role: 'user', content: [{ type: 'input_text', text: 'Please add a date to the timeline' }] },
    },
  )
  assert.equal(session(path, 'Codex').messages.length, 1)
  write({ type: 'session_meta', payload: { source: { subagent: {} } } })
  assert.equal(session(path, 'Codex'), null)
  write({ type: 'user', cwd: demo, message: { content: 'Please add a date to the timeline' } })
  assert.equal(session(path, 'Claude Code').cwd, demo)
  const r = sweep({
    home: dir,
    roots: [dir],
    seconds: 15,
    exclude: [],
    hidden: [],
    app: join(dir, 'app'),
    store: join(dir, 'db'),
  })
  assert.equal(r.projects.length, 1)
  assert.equal(r.projects[0].findings.length, 1)
})
test('manual order, disabled projects and auto-fill', () => {
  const projects = ['a', 'b', 'c'].map((id, i) => ({ id, score: i, findings: [], recent: [] }))
  const settings = {
    order: ['a', 'c', 'b'],
    meta: {},
    hidden: [],
    tasks: [],
    manual: false,
    autoQueue: true,
    n: 2,
    skip: [],
  }
  const state = { settings, scan: { projects } }
  assert.deepEqual(
    queue(state).map((x) => x.project),
    ['c', 'b'],
  )
  settings.manual = true
  assert.deepEqual(
    queue(state).map((x) => x.project),
    ['a', 'c'],
  )
  settings.hidden = ['c']
  assert.deepEqual(
    orderProjects(state).map((x) => x.id),
    ['a', 'b'],
  )
  settings.tasks = [{ id: 't1', project: 'b', text: 'Pinned' }]
  assert.deepEqual(
    queue(state).map((x) => x.project),
    ['b', 'a'],
  )
})
test('snapshot includes the working tree, excludes ignored and sensitive files', (t) => {
  const { dir, demo } = fixture(t)
  const git = (...args) => execFileSync('git', ['-C', demo, ...args])
  git('init', '-q')
  fs.writeFileSync(join(demo, '.gitignore'), 'ignore.txt')
  fs.writeFileSync(join(demo, 'ignore.txt'), 'ignored')
  const dest = join(dir, 'snapshot')
  const res = snapshot({ git: true, path: demo }, dest)
  assert.ok(res.base)
  assert.equal(fs.existsSync(join(dest, '.env')), false)
  assert.equal(fs.existsSync(join(dest, 'ignore.txt')), false)
  assert.equal(fs.readFileSync(join(dest, 'index.html'), 'utf8'), 'Hello\n')
})
function scenario(t, script) {
  const { dir, demo } = fixture(t),
    fake = join(dir, 'agent.cjs')
  fs.writeFileSync(fake, script)
  const opts = {
    commands: { codex: [process.execPath, fake, '{prompt}'], claude: [process.execPath, fake, '{prompt}'] },
  }
  const r = {
    folder: join(dir, 'job'),
    items: [{ name: 'Demo', path: demo, project: 'demo', text: 'Add a date' }],
    options: { agents: ['codex'], minutes: 3, limit: 1, reserve: 0 },
  }
  return { demo, opts, r }
}
test('real runner with a local test agent writes isolated changes, a report and an exportable patch', async (t) => {
  const { demo, opts, r } = scenario(
    t,
    `const fs=require('fs');if(!fs.existsSync('.sleepytoken/SPEC.md'))fs.writeFileSync('.sleepytoken/SPEC.md','a plan');else{fs.writeFileSync('index.html','Updated');fs.writeFileSync('.sleepytoken/DONE.md','Completed test change')}`,
  )
  await launch(r, () => {}, opts)
  assert.equal(r.status, 'Completed', r.log)
  assert.equal(fs.readFileSync(join(demo, 'index.html'), 'utf8'), 'Hello\n')
  const rep = report(r)
  assert.equal(rep.tasks[0].done, 'Completed test change')
  assert.match(rep.report, /date/i)
  const diff = await patchFile(r, 0)
  assert.match(diff.toString(), /\+Updated/)
  assert.doesNotMatch(diff.toString(), /SPEC\.md/)
  execFileSync('git', ['apply', '--check', '-'], { cwd: demo, input: diff })

  // Recover a completed run through Orbit and exercise the binary API response.
  const home = join(demo, 'profile')
  process.env.ORBIT_HOME = home
  delete process.env.NIGHTSHIFT_HOME
  const store = join(home, 'nightshift')
  fs.mkdirSync(store, { recursive: true })
  const run = { ...r, id: 'sample' }
  fs.writeFileSync(
    join(store, 'workspace.json'),
    JSON.stringify({ settings: {}, scan: { projects: [] }, runs: [run], sweeps: [] }),
  )
  const { night } = await import('../lib/night.mjs?patch')
  const headers = {}
  let body
  await night(
    { op: 'patch', id: 'sample', index: 0 },
    { setHeader: (k, v) => (headers[k] = v), end: (bytes) => (body = bytes) },
  )
  assert.match(headers['Content-Disposition'], /sample-0.patch/)
  assert.equal(headers['Content-Type'], 'application/octet-stream')
  assert.deepEqual(body, diff)
})
test('scheduled run stops before its agent launches', async (t) => {
  const { opts, r } = scenario(t, 'throw Error("must not run")')
  r.options.at = new Date(Date.now() + 3600000).toTimeString().slice(0, 5)
  let sent = false
  await launch(
    r,
    () => {
      if (r.pid && !sent) {
        sent = true
        setTimeout(() => fs.writeFileSync(join(r.folder, 'STOP'), ''), 1350)
      }
    },
    opts,
  )
  assert.equal(r.status, 'Stopped', r.log)
  assert.equal(report(r).tasks.length, 0)
})
