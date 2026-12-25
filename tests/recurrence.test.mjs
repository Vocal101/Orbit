import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  scheduleDefaults,
  scheduleSettings,
  occurrences,
  recordNight,
} from '../nightshift/lib/recurrence.mjs'
import { bedtimePlan } from '../nightshift/lib/continuous.mjs'

const clock = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).getTime()
const options = { ...scheduleDefaults, enabled: true, agents: ['codex'] }
const friday = clock(25, 20)

test('a Friday night belongs to Friday even when starting late on Saturday', () => {
  const s = scheduleSettings({ ...options, days: [5] }, friday)
  assert.equal(occurrences(s, [], friday).next.startAt, clock(25, 23))
  assert.equal(occurrences(s, [], clock(25, 22, 59)).due, null)
  const first = occurrences(s, [], clock(25, 23)).due
  assert.equal(first.key, '2026-12-25')
  assert.equal(first.wakeAt, clock(26, 7))
  assert.deepEqual(occurrences(s, [], clock(26, 3)).due, first)
  assert.equal(occurrences(s, [], clock(26, 7)).due, null)
  assert.equal(occurrences(s, [], clock(26, 7)).next.key, '2027-01-01')
  assert.equal(occurrences(s, [], clock(26, 23)).due, null)
})
test('activation never backfills a missed start, and a skipped date is not repeated', () => {
  const s = scheduleSettings(options, clock(26, 1))
  const state = {}
  const { next, due } = occurrences(s, [], clock(26, 2))
  assert.equal(due, null)
  assert.equal(next.key, '2026-12-26')
  recordNight(state, next, 'Skipped')
  assert.equal(occurrences(s, state.scheduleLog, clock(26, 23)).due, null)
  assert.equal(occurrences(s, state.scheduleLog, clock(27, 1)).next.key, '2026-12-27')
  assert.equal(occurrences(s, state.scheduleLog, clock(27, 23)).due.key, '2026-12-27')
  assert.equal(occurrences({ ...s, enabled: false }, [], clock(26, 23)).due, null)
})
test('same-day schedules and invalid settings', () => {
  const s = scheduleSettings({ ...options, at: '05:30', until: '06:00' }, friday)
  assert.equal(occurrences(s, [], clock(26, 5, 35)).due.wakeAt, clock(26, 6))
  for (const patch of [
    { agents: [] },
    { agents: ['unknown'] },
    { days: [] },
    { days: [7] },
    { taskLimit: 0 },
    { limit: 721 },
    { at: '5:00' },
    { at: '07:00' },
    { reserve: 100 },
    { until: '24:00' },
  ]) {
    assert.throws(() => scheduleSettings({ ...options, ...patch }))
  }
})
test('nightly planning uses only the eligible autonomous pool and honors the total cap', () => {
  const settings = {
    tasks: ['manual', 'review', 'disabled', '', 'alpha', 'beta'].map((project, i) => ({
      id: 'pin' + i,
      project,
      text: 'task' + i,
    })),
    n: 3,
    skip: [],
    permissions: { alpha: 'autonomous', beta: 'autonomous' },
    edits: {},
    meta: {},
    dismissed: [],
    hidden: [],
  }
  const pool = ['alpha', 'beta'].map((id) => ({ id, path: id, mode: 'autonomous', findings: [], recent: [] }))
  assert.deepEqual(
    bedtimePlan(settings, pool, pool, 1).map((t) => t.project),
    ['alpha'],
  )
  assert.deepEqual(
    bedtimePlan(settings, pool, pool, 9).map((t) => t.project),
    ['alpha', 'beta'],
  )
})
test('the background scheduler persists one decision per date across restarts, skips and pauses', async (t) => {
  const store = fs.mkdtempSync(join(tmpdir(), 'orbit-clock-'))
  t.after(() => fs.rmSync(store, { recursive: true, force: true, maxRetries: 3 }))
  process.env.ORBIT_HOME = store
  process.env.NIGHTSHIFT_HOME = store
  const saved = {
    settings: { schedule: scheduleSettings(options, friday) },
    scan: { projects: [] },
    sweeps: [],
    runs: [],
  }
  fs.writeFileSync(join(store, 'workspace.json'), JSON.stringify(saved))
  const app = await import('../lib/night.mjs?scheduler')
  app.initNight()
  const tick = () => app.checkSchedule(() => clock(25, 23))
  await Promise.all([tick(), tick()])
  const again = await import('../lib/night.mjs?scheduler-reload')
  again.initNight()
  await again.checkSchedule(() => clock(26, 2))
  const current = await again.night({ op: 'state' })
  assert.equal(current.scheduleLog.length, 1)
  assert.match(current.scheduleLog[0].reason, /No eligible/)
  assert.equal(current.runs.length, 0)
  const n = await again.night({
    op: 'schedule',
    schedule: { ...options, enabled: false },
    version: current.version,
  })
  assert.equal(n.settings.schedule.enabled, false)
  await again.checkSchedule(() => clock(27, 23))
  assert.equal((await again.night({ op: 'state' })).scheduleLog.length, 1)
  await assert.rejects(
    again.night({ op: 'schedule', version: current.version, schedule: options }),
    /changed/,
  )
})
