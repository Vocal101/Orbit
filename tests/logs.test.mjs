import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import { spawnSync } from 'node:child_process'
import { parseLog, uniqueDays, windows, dayKey } from '../lib/logs.mjs'
const timestamp = new Date().toISOString(),
  day = dayKey(Date.now())
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-tests-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}
const cx = (type, payload) => JSON.stringify({ timestamp, type, payload }) + '\n'
const cc = (id, n) =>
  JSON.stringify({
    type: 'assistant',
    timestamp,
    requestId: 'r' + id,
    message: {
      id,
      usage: {
        input_tokens: 2,
        cache_creation_input_tokens: 10,
        cache_read_input_tokens: 27,
        output_tokens: n,
      },
      content: [{ type: 'text', text: 'Update' }],
    },
  }) + '\n'
test('Codex primary can be a weekly window, and token records supersede counts', async (t) => {
  const file = path.join(fixture(t), 'codex.jsonl.zst')
  const usage = { total_tokens: 25, cached_input_tokens: 10, output_tokens: 4 }
  const limit = { primary: { used_percent: 62, window_minutes: 10080, resets_at: 2000000000 } }
  const txt =
    cx('event_msg', {
      type: 'token_count',
      rate_limits: limit,
      info: { last_token_usage: usage, total_token_usage: usage },
    }) +
    cx('token_usage_record', { thread_id: 't', usage }) +
    cx('token_usage_record', { thread_id: 'parent', usage })
  fs.writeFileSync(file, zstdCompressSync(txt))
  const result = await parseLog({ id: 't', provider: 'codex', file }, null, fs.statSync(file))
  assert.deepEqual(result.days[day], [25, 10, 4])
  assert.equal(result.limits[0].minutes, 10080)
  assert.equal(result.limits[0].reset, 2000000000000)
})
test('incremental reader preserves a partial final record and plan progress', async (t) => {
  const file = path.join(fixture(t), 'progress.jsonl')
  const event = cx('response_item', {
    type: 'function_call',
    name: 'update_plan',
    arguments: JSON.stringify({ plan: [{ step: 'Read', status: 'completed' }] }),
  })
  fs.writeFileSync(file, cx('event_msg', { type: 'task_started' }) + event.slice(0, 50))
  const read = (prev) => parseLog({ file, id: 't', provider: 'codex' }, prev, fs.statSync(file))
  const old = await read()
  fs.appendFileSync(file, event.slice(50) + cx('event_msg', { type: 'task_complete' }))
  const updated = await read(old)
  assert.equal(old.tasks.length, 0)
  assert.equal(updated.tasks[0].status, 'completed')
  assert.equal(updated.status, 'Completed')
  assert.equal(updated.events.length, 2)
})
test('Claude multi-block output and inherited messages count exactly once', async (t) => {
  const file = path.join(fixture(t), 'claude.jsonl')
  fs.writeFileSync(file, cc('a', 3) + cc('b', 4) + cc('a', 7))
  const parent = await parseLog({ file, provider: 'claude', id: 'parent' }, null, fs.statSync(file))
  fs.writeFileSync(file, cc('a', 7) + cc('c', 8))
  const child = await parseLog({ file, provider: 'claude', id: 'agent-one' }, null, fs.statSync(file))
  const sums = uniqueDays([child, parent])
  assert.deepEqual(sums.get('parent')[day], [89, 54, 11])
  assert.deepEqual(sums.get('agent-one')[day], [47, 27, 8])
})
test('status line saves only limit data and handles missing windows', (t) => {
  const dir = fixture(t)
  const result = spawnSync(process.execPath, ['claude-status.mjs'], {
    env: { ...process.env, ORBIT_HOME: dir },
    input: JSON.stringify({
      session_id: 'private',
      rate_limits: {
        seven_day: { used_percentage: 27, resets_at: 2000000000 },
        five_hour: { used_percentage: 12, resets_at: 1900000000 },
      },
    }),
  })
  assert.equal(result.status, 0)
  const text = fs.readFileSync(path.join(dir, 'claude-limits.json'), 'utf8')
  assert(!text.includes('private'))
  assert.deepEqual(
    windows(JSON.parse(text).limits, 1).map((w) => w.used),
    [12, 27],
  )
  assert.deepEqual(windows(null, 1), [])
})
