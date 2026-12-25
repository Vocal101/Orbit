import { maxShiftTasks } from './plan.mjs'

const clock = /^([01]\d|2[0-3]):[0-5]\d$/
export const everyNight = [1, 2, 3, 4, 5, 6, 0]
export const scheduleDefaults = {
  enabled: false,
  days: everyNight,
  at: '23:00',
  until: '07:00',
  agents: [],
  taskLimit: 12,
  limit: 45,
  reserve: 15,
  signIn: false,
}
export function validateSchedule(input) {
  if (typeof input?.enabled !== 'boolean' || typeof input?.signIn !== 'boolean')
    return 'Invalid schedule settings.'
  if (
    typeof input.at !== 'string' ||
    typeof input.until !== 'string' ||
    !clock.test(input.at) ||
    !clock.test(input.until)
  )
    return 'Choose a valid bedtime and wake-up time.'
  if (input.at === input.until) return 'Choose different bedtime and wake-up times.'
  if (!Array.isArray(input.days) || !input.days.length || !input.days.every((d) => everyNight.includes(d)))
    return 'Choose at least one night.'
  if (
    !Array.isArray(input.agents) ||
    !input.agents.every((a) => ['codex', 'claude'].includes(a)) ||
    (input.enabled && !input.agents.length)
  )
    return 'Select at least one coding agent.'
  for (const [key, title, min, max] of [
    ['taskLimit', 'Total tasks', 1, maxShiftTasks],
    ['limit', 'Minutes per turn', 1, 720],
    ['reserve', 'Usage reserve', 0, 99],
  ]) {
    if (!Number.isInteger(input[key]) || input[key] < min || input[key] > max)
      return title + ' must be between ' + min + ' and ' + max + '.'
  }
  return ''
}
export function scheduleSettings(input, now = Date.now()) {
  const problem = validateSchedule(input)
  if (problem) throw Error(problem)
  const { enabled, at, until, agents, days, taskLimit, limit, reserve, signIn } = input
  return {
    enabled,
    at,
    until,
    agents: [...new Set(agents)],
    days: [...new Set(days)],
    taskLimit,
    limit,
    reserve,
    signIn: enabled && signIn,
    since: now,
  }
}

const two = (value) => String(value).padStart(2, '0')
// Nights belong to their local start date, including after midnight. Construct
// wall times on each date so DST changes don't shift tomorrow's schedule.
export function occurrences(schedule, log = [], now = Date.now()) {
  let due = null,
    next = null
  if (!schedule?.enabled || validateSchedule(schedule)) return { due, next }
  const today = new Date(now)
  const time = (day, value, extra = 0) => {
    const [h, m] = value.split(':').map(Number)
    return new Date(day.getFullYear(), day.getMonth(), day.getDate() + extra, h, m).getTime()
  }
  for (let offset = -1; offset <= 14; offset++) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset, 12)
    if (!schedule.days.includes(day.getDay())) continue
    const key = day.getFullYear() + '-' + two(day.getMonth() + 1) + '-' + two(day.getDate())
    if (log.some((l) => l.key === key)) continue
    const startAt = time(day, schedule.at),
      wakeAt = time(day, schedule.until, schedule.until < schedule.at ? 1 : 0)
    if (startAt < schedule.since || wakeAt <= startAt || wakeAt <= now) continue
    if (startAt <= now) due = { key, startAt, wakeAt }
    else {
      next = { key, startAt, wakeAt }
      break
    }
  }
  return { due, next }
}

// Claim before checking accounts or scanning, including for skipped nights.
// A restart or a second timer tick cannot silently run the same date twice.
export function recordNight(state, slot, status, reason = '') {
  const entry = { ...slot, status, reason }
  state.scheduleLog = [entry, ...(state.scheduleLog || [])].slice(0, 45)
  return entry
}
