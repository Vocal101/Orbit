import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { defaultWake, wakeSettings, wakeSlot, checkWake } from '../nightshift/lib/wake.mjs'
import { sendWake } from '../lib/wake-agent.mjs'

const time = (day, h = 7, m = 0) => new Date(2026, 11, day, h, m).getTime()
const enabled = { enabled: true, at: '07:00', days: [1, 2, 3, 4, 5] }
const pair = { claude: enabled, codex: enabled, signIn: false, revision: 0 }

test('providers are independently opt-in, follow start days and skip missed times', () => {
  assert.equal(wakeSlot(defaultWake.codex, null, time(25)), null)
  const w = wakeSettings({ ...pair, codex: { ...enabled, at: '09:30', days: [6] } }, undefined, time(24))
  assert.equal(wakeSlot(w.claude, null, time(25)).at, time(25))
  assert.equal(wakeSlot(w.codex, null, time(25)).at, time(26, 9, 30))
  assert.equal(wakeSlot(w.claude, null, time(25, 7, 1)).at, time(28))
  assert.equal(wakeSlot(w.claude, { key: '2026-12-25' }, time(25)).at, time(28))
  const late = wakeSettings(pair, undefined, time(25) + 123)
  assert.equal(wakeSlot(late.claude, null, time(25) + 456).at, time(28))
  assert.throws(() => wakeSettings(pair, w), /changed/)
  for (const change of [{ at: '24:00' }, { at: '7:30' }, { days: [] }, { days: [7] }, { enabled: 'yes' }])
    assert.throws(() => wakeSettings({ ...pair, claude: { ...enabled, ...change } }))
  assert.equal(wakeSettings({ ...defaultWake, signIn: true }).signIn, false)
})

test('durable claims precede sends even on overlapping ticks, errors and restart', async () => {
  const state = { wake: wakeSettings(pair, undefined, time(24)) }
  let saved
  const save = () => {
    saved = structuredClone(state)
  }
  const calls = []
  const send = async (provider, current) => {
    assert.equal(saved.wakeLast[provider].status, 'Checking')
    calls.push(provider)
    await Promise.resolve()
    if (provider === 'claude') throw Error('private message')
    return current() ? 'Sent' : 'Skipped'
  }
  const tick = () => checkWake(state, save, send, () => time(25) + 18000)
  await Promise.all([tick(), tick()])
  await checkWake(saved, save, send, () => time(25) + 30000)
  assert.deepEqual(calls, ['claude', 'codex'])
  assert.equal(saved.wakeLast.codex.status, 'Sent')
  assert.match(saved.wakeLast.claude.status, /Failed/)
  assert.doesNotMatch(JSON.stringify(saved), /private message/)
  await checkWake(state, save, send, () => time(28))
  assert.equal(calls.length, 4)
})
test('a failed durable claim never sends a message', async () => {
  const state = { wake: wakeSettings(pair, undefined, time(24)) }
  let sent = 0
  await assert.rejects(
    checkWake(
      state,
      () => {
        throw Error('disk full')
      },
      async () => sent++,
      () => time(25),
    ),
  )
  assert.equal(sent, 0)
})
test('temporary sessions use a single fixed hi from an empty folder and require provider account sign-in', async () => {
  for (const name of ['codex', 'claude']) {
    for (const condition of ['ok', 'api', 'cancel', 'missing']) {
      const calls = []
      const run = async (exe, args, options) => {
        assert.equal(exe, name)
        assert.deepEqual(fs.readdirSync(options.cwd), [])
        assert.equal(options.windowsHide, true)
        assert(!options.env.OPENAI_API_KEY && !options.env.ANTHROPIC_API_KEY)
        calls.push(args)
        if (calls.length === 1)
          return {
            stdout:
              name === 'codex'
                ? condition === 'api'
                  ? 'Logged in with an API key'
                  : 'Logged in using ChatGPT'
                : JSON.stringify({
                    loggedIn: true,
                    authMethod: condition === 'api' ? 'apiKey' : 'claude.ai',
                  }),
            stderr: '',
          }
        return { stdout: 'private response' }
      }
      const status = await sendWake(name, () => condition !== 'cancel', {
        resolve: (n) => (condition === 'missing' ? null : n),
        run,
      })
      if (condition !== 'ok') {
        assert.match(status, /Skipped/)
        assert(calls.length <= 1)
        continue
      }
      assert.equal(status, 'Sent')
      assert.equal(calls.length, 2)
      const command = calls[1]
      assert(command.includes('hi'))
      assert(command.includes(name === 'claude' ? '--no-session-persistence' : '--ephemeral'))
      if (name === 'claude') assert.equal(command[command.indexOf('--tools') + 1], '')
      else assert.equal(command[command.indexOf('--sandbox') + 1], 'read-only')
    }
  }
})
