import { everyNight } from './recurrence.mjs'

export const wakeProviders = ['claude', 'codex']
const defaultTime = { enabled: false, at: '07:00', days: everyNight }
export const defaultWake = { claude: defaultTime, codex: defaultTime, signIn: false, revision: 0 }

function valid(row) {
  return (
    typeof row?.enabled === 'boolean' &&
    typeof row.at === 'string' &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(row.at) &&
    Array.isArray(row.days) &&
    row.days.length > 0 &&
    row.days.every((day) => everyNight.includes(day))
  )
}
export function wakeSettings(input, previous = defaultWake, now = Date.now()) {
  if (input?.revision !== previous.revision) throw Error('Auto wake-up changed. Reopen it and try again.')
  if (typeof input.signIn !== 'boolean') throw Error('Invalid startup option.')
  const next = { revision: previous.revision + 1 }
  for (const provider of wakeProviders) {
    const row = input[provider]
    if (!valid(row)) throw Error('Choose a local time and at least one day for each provider.')
    const { enabled, at, days } = row
    const before = previous[provider]
    next[provider] = {
      enabled,
      at,
      days: [...new Set(days)],
      since: before.enabled && before.at === at && before.days.join() === days.join() ? before.since : now,
    }
  }
  next.signIn = input.signIn && wakeProviders.some((name) => next[name].enabled)
  return next
}

// Use local calendar dates, with at most one attempt per provider per date.
// Skip nonexistent DST minutes and missed alarms instead of sending hours later.
export function wakeSlot(row, last, now = Date.now()) {
  if (!valid(row) || !row.enabled) return null
  const date = new Date(now),
    [h, m] = row.at.split(':').map(Number)
  for (let i = 0; i <= 14; i++) {
    const time = new Date(date.getFullYear(), date.getMonth(), date.getDate() + i, h, m)
    if (time.getHours() !== h || time.getMinutes() !== m || !row.days.includes(time.getDay())) continue
    const key = [time.getFullYear(), time.getMonth() + 1, time.getDate()].join('-')
    if (last?.key === key || +time < (row.since || 0) || now >= +time + 60000) continue
    return { key, at: +time }
  }
  return null
}

export async function checkWake(state, save, send, now = Date.now) {
  if (!state?.wake) return
  await Promise.all(
    wakeProviders.map(async (name) => {
      const row = state.wake[name]
      const slot = wakeSlot(row, state.wakeLast?.[name], now())
      if (!slot || slot.at > now()) return
      const entry = { ...slot, status: 'Checking' }
      state.wakeLast ??= {}
      state.wakeLast[name] = entry
      // Persist the claim before calling a provider, including on restart or timeout.
      save()
      const current = () =>
        state.wake[name].enabled &&
        state.wake[name].at === row.at &&
        state.wake[name].since === row.since &&
        now() >= slot.at &&
        now() < slot.at + 60000
      try {
        entry.status = await send(name, current)
      } catch {
        entry.status = 'Failed · check the CLI and sign-in'
      }
      save()
    }),
  )
}
