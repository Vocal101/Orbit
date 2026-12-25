import fs from 'node:fs'
import { join } from 'node:path'
import { windows } from './lib/logs.mjs'
// Claude Code pipes its status-line JSON here. Keep only the two rate windows.
try {
  const input = JSON.parse(fs.readFileSync(0, 'utf8'))
  const at = Date.now(),
    limits = {}
  for (const key of ['five_hour', 'seven_day']) {
    const item = input.rate_limits?.[key]
    if (Number.isFinite(item?.used_percentage)) {
      limits[key] = { used_percentage: item.used_percentage }
      if (Number.isFinite(item.resets_at)) limits[key].resets_at = item.resets_at
    }
  }
  const rows = windows(limits, at)
  if (rows.length) {
    const dir = process.env.ORBIT_HOME || join(process.env.LOCALAPPDATA, 'Orbit')
    fs.mkdirSync(dir, { recursive: true })
    const file = join(dir, 'claude-limits.json'),
      tmp = file + process.pid + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify({ limits, at }))
    fs.renameSync(tmp, file)
    const display = rows.map((w) => {
      const weekly = w.minutes === 10080
      const text = (weekly ? 'Weekly' : '5h') + ' ' + Math.round(w.used) + '% used'
      const time =
        w.reset &&
        new Date(w.reset).toLocaleString('en-US', {
          ...(weekly ? { weekday: 'short' } : {}),
          hour: 'numeric',
          minute: '2-digit',
        })
      return time ? text + ' • resets ' + time : text
    })
    console.log(display.join('  |  '))
  } else console.log('Claude Code')
} catch {}
