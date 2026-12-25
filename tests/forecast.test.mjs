import test from 'node:test'
import assert from 'node:assert/strict'
import { recordLimits } from '../lib/forecast.mjs'

const minute = 60000
const now = 1800000000000
const reset = now + 150 * minute

function sample(history, used, time, end = reset, minutes = 300) {
  const w = { minutes, used, seen: time, reset: end }
  recordLimits(history, { claude: [w] }, time)
  return w
}

test('requires distinct, recent increases within the same quota window', () => {
  const h = {}
  for (const t of [0, 1, 2, 3]) assert.equal(sample(h, 10, now + t).forecast, undefined)
  assert.equal(h['claude/300'].length, 1)
  assert.equal(sample(h, 11, now + 6 * minute).forecast, undefined)
  const last = sample(h, 12, now + 12 * minute)
  assert.equal(last.forecast.left, 65)
  assert.equal(last.forecast.start, reset - 60 * minute)
  assert.equal(last.forecast.limit, null)
  recordLimits(h, { claude: [last] }, now + 30 * minute)
  assert.equal(last.forecast, undefined)
  assert.equal(sample(h, 2, now + 36 * minute).forecast, undefined)
  assert.equal(h['claude/300'].length, 1)
  sample(h, 3, now + 46 * minute)
  assert.equal(sample(h, 5, now + 56 * minute, reset + minute).forecast, undefined)
  assert.equal(h['claude/300'].length, 1)
})

test('forecasts exhaustion, handles weekly windows separately and never extrapolates expired readings', () => {
  const h = {}
  sample(h, 60, now)
  sample(h, 65, now + 5 * minute)
  const w = sample(h, 70, now + 10 * minute)
  assert.equal(w.forecast.limit, now + 40 * minute)
  assert.equal(w.forecast.left, 0)
  assert.equal(w.forecast.start, null)
  const weekly = now + 7 * 86400000
  sample(h, 1, now, weekly, 10080)
  sample(h, 3, now + 3 * 3600000, weekly, 10080)
  const week = sample(h, 4, now + 6 * 3600000, weekly, 10080)
  assert.equal(week.forecast.left, 15)
  assert.equal(week.forecast.start, null)
  assert.equal(sample(h, 80, reset).forecast, undefined)
})
