import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { once } from 'node:events'
// No real runner or project is used. This service implements the Nightshift API
// against an isolated fixture and checks the preview sent to the start endpoint.
test('queue, review, reject a stale plan, schedule, report and stop with a stub service', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-night-'))
  fs.mkdirSync(path.join(dir, 'lib'))
  fs.writeFileSync(
    path.join(dir, 'lib', 'plan.mjs'),
    'export const queue=s=>s.settings.tasks; export const orderProjects=s=>s.scan.projects',
  )
  const state = {
    settings: { tasks: [], autoQueue: false, skip: [] },
    scan: { projects: [], finished: 100 },
    agents: [{ name: 'codex', ready: true }],
    runs: [],
  }
  const server = http.createServer(async (req, res) => {
    const send = (o) => res.end(JSON.stringify(o))
    if (req.url === '/health') return send({ app: 'Nightshift' })
    assert.equal(req.headers['x-nightshift'], '1')
    let body = ''
    for await (const chunk of req) body += chunk
    const b = JSON.parse(body)
    if (b.action === 'settings') Object.assign(state.settings, b.patch)
    if (b.action === 'start') {
      assert.deepEqual(b.preview, state.settings.tasks)
      assert.equal(b.options.at, '23:00')
      state.runs.push({ id: 'a', status: 'Scheduled', items: b.preview, options: b.options })
      return send({ started: 'a' })
    }
    if (b.action === 'report') return send({ report: 'ok' })
    if (b.action === 'stop') state.runs[0].status = 'Stopped'
    send(state)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    fs.rmSync(dir, { recursive: true, force: true })
  })
  process.env.NIGHTSHIFT_PORT = String(server.address().port)
  process.env.NIGHTSHIFT_APP = dir
  process.env.NIGHTSHIFT_HOME = dir
  const { night } = await import('../lib/night.mjs')
  const old = await night({ op: 'state' })
  const n = await night({ op: 'add', version: old.version, text: 'Test task' })
  assert.equal(n.queue.length, 1)
  await assert.rejects(night({ op: 'start', version: old.version }), /queue changed/)
  const r = await night({
    op: 'start',
    version: n.version,
    options: { at: '23:00', agents: ['codex'], reserve: 20, minutes: 60, limit: 10 },
  })
  assert.equal(r.runs[0].status, 'Scheduled')
  assert.equal((await night({ op: 'report', id: 'a' })).report, 'ok')
  assert.equal((await night({ op: 'stop', id: 'a' })).runs[0].status, 'Stopped')
  assert.equal((await night({ op: 'remove', version: n.version, id: n.queue[0].id })).queue.length, 0)
})
