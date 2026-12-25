const minute = 60000

// Keep one observation per minute, never one per dashboard poll. The reset
// instant identifies a window. A falling balance of used quota starts a new series.
export function observe(samples, w) {
  if (!w.seen || !w.reset || !Number.isFinite(w.used) || w.used < 0 || w.used > 100) return []
  const last = samples.at(-1)
  if (last && w.seen < last.seen) return samples
  if (last && (w.reset !== last.reset || w.used < last.used)) samples = []
  else if (last && Math.floor(w.seen / minute) === Math.floor(last.seen / minute)) samples.pop()
  samples.push({ seen: w.seen, used: w.used, reset: w.reset })
  return samples.slice(-1500)
}

export function forecast(samples, w, now = Date.now()) {
  const weekly = w.minutes >= 10080
  const span = (weekly ? 1440 : 90) * minute
  if (
    !w.minutes ||
    w.reset <= now ||
    w.seen > now ||
    w.used >= 100 ||
    w.reset - w.seen > (w.minutes + 2) * minute ||
    now - w.seen > (weekly ? 120 : 15) * minute
  )
    return
  const points = samples.filter((s) => s.reset === w.reset && s.seen >= w.seen - span && s.seen <= w.seen)
  if (points.length < 3 || points.at(-1).seen !== w.seen || points.at(-1).used !== w.used) return
  const first = points[0]
  const elapsed = w.seen - first.seen
  const delta = w.used - first.used
  if (
    elapsed < (weekly ? 360 : 10) * minute ||
    delta < 1 ||
    points.filter((p, i) => i && p.used > points[i - 1].used).length < 2
  )
    return
  const rate = delta / elapsed
  const limit = w.seen + (100 - w.used) / rate
  if (limit <= now) return
  const left = Math.round(Math.max(0, 100 - w.used - (w.reset - w.seen) * rate))
  const start = w.reset - 60 * minute
  return {
    elapsed,
    left,
    limit: limit < w.reset ? limit : null,
    start: w.minutes === 300 && left >= 25 && start > now ? start : null,
  }
}

// A small local cache lets us keep observing when the dashboard is closed.
export function recordLimits(history, limits, now = Date.now()) {
  const active = new Set()
  for (const [provider, rows] of Object.entries(limits)) {
    for (const w of rows) {
      const key = provider + '/' + w.minutes
      if (!(w.reset > now && w.seen <= now && w.seen >= now - 86400000)) continue
      active.add(key)
      history[key] = observe(history[key] || [], w)
      w.forecast = forecast(history[key], w, now)
    }
  }
  for (const key of Object.keys(history))
    if (!active.has(key) && !(history[key].at(-1)?.reset > now)) delete history[key]
}
