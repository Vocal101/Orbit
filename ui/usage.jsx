import { WakeButton } from './wake'
import { useState, useEffect, useRef } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  CircleHelp,
  Clock3,
  Link2,
  CalendarDays,
  Download,
} from 'lucide-react'
import {
  useApp,
  count,
  full,
  date,
  clock,
  ago,
  days,
  dayKey,
  total,
  Logo,
  Select,
  PanelHead,
  duration,
  Dialog,
  api,
} from './shared'

export function stats(sessions, span, providers, metric = 0) {
  const dates = days(span * 2),
    keys = dates.map(dayKey)
  return Object.values(providers).map((p) => {
    const values = keys.map((d) =>
      total(sessions, (s) => {
        if (s.provider !== p.id || !s.days[d]) return 0
        const a = s.days[d]
        return metric === 3 ? a[0] - a[1] : a[metric]
      }),
    )
    return {
      ...p,
      values: values.slice(span),
      previous: total(values.slice(0, span), (n) => n),
      sum: total(values.slice(span), (n) => n),
    }
  })
}
function curve(values, max) {
  const x = (i) => (i * 600) / (values.length - 1),
    y = (i) => 150 - (148 * values[i]) / max
  let d = 'M0 ' + y(0)
  for (let i = 1; i < values.length; i++) {
    const dx = (x(i) - x(i - 1)) * 0.43
    d += ' C' + (x(i - 1) + dx) + ' ' + y(i - 1) + ' ' + (x(i) - dx) + ' ' + y(i) + ' ' + x(i) + ' ' + y(i)
  }
  return d
}
function Plot({ series, span }) {
  const [hover, set] = useState(null)
  const peak = Math.max(4, ...series.flatMap((p) => p.values)),
    unit = 10 ** Math.floor(Math.log10(peak / 4))
  const max = Math.ceil(peak / 4 / unit) * 4 * unit,
    dates = days(span)
  const i = hover != null ? Math.min(hover, span - 1) : null
  const pct = (n) => (n * 100) / (span - 1) + '%'
  return (
    <div className="chart">
      <div
        className="plot"
        tabIndex={0}
        role="group"
        aria-label="Daily tokens. Use the arrow keys to move between dates."
        onKeyDown={(e) => {
          if (e.key.startsWith('Arrow')) {
            e.preventDefault()
            set(Math.max(0, Math.min((i ?? -1) + (e.key === 'ArrowLeft' ? -1 : 1), span - 1)))
          }
        }}
        onBlur={() => set(null)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          set(Math.max(0, Math.round(((e.clientX - r.x) / r.width) * (span - 1))))
        }}
        onPointerLeave={() => set(null)}
      >
        {[0, 1, 2, 3, 4].map((n) => (
          <div key={n} className="gridline" style={{ top: n * 25 + '%' }}>
            <span>{count((max * (4 - n)) / 4)}</span>
          </div>
        ))}
        <svg viewBox="0 0 600 150" preserveAspectRatio="none">
          {series.map((p) => {
            const d = curve(p.values, max)
            return (
              <g key={p.id}>
                <defs>
                  <linearGradient id={'fill' + p.id} x2="0" y2="1">
                    <stop stopColor={p.color} stopOpacity=".32" />
                    <stop offset="100%" stopColor={p.color} stopOpacity=".015" />
                  </linearGradient>
                </defs>
                <path fill={'url(#fill' + p.id + ')'} d={d + ' L600 150 H0Z'} />
                <path
                  d={d}
                  stroke={p.color}
                  strokeWidth="2.6"
                  vectorEffect="non-scaling-stroke"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>
            )
          })}
        </svg>
        {dates.map(
          (d, n) =>
            (span === 7 || n === span - 1 || (n % Math.ceil(span / 6) === 0 && n < span - 3)) && (
              <span key={n} className="xlabel" style={{ left: pct(n) }}>
                {date(d)}
              </span>
            ),
        )}
        {i !== null && (
          <>
            <div className="cursor" style={{ left: pct(i) }}>
              {series.map((p) => (
                <i
                  key={p.id}
                  style={{ background: p.color, top: (1 - (0.98667 * p.values[i]) / max) * 100 + '%' }}
                />
              ))}
            </div>
            <div className={'tooltip ' + (i > span / 2 ? 'right' : '')} style={{ left: pct(i) }}>
              <b>{date(dates[i])}</b>
              {series.map((p) => (
                <div key={p.id}>
                  <i style={{ background: p.color }} />
                  {p.name}
                  <b>{full(p.values[i])}</b>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
export function Chart() {
  const { span, setSpan, series, metric } = useApp(),
    [hidden, setHidden] = useState([])
  const shown = series.filter((p) => !hidden.includes(p.id))
  const sum = total(shown, (p) => p.sum),
    prev = total(shown, (p) => p.previous),
    change = prev ? Math.round((100 * (sum - prev)) / prev) : 0
  return (
    <section className="card chartcard">
      <PanelHead title={['Token usage', 'Cached tokens', 'Output tokens', 'Uncached tokens'][metric]}>
        <Select label="Usage period" value={span} onChange={(e) => setSpan(+e.target.value)}>
          {[7, 14, 30].map((n) => (
            <option key={n} value={n}>
              Last {n} days
            </option>
          ))}
        </Select>
      </PanelHead>
      <div className="summary">
        <div className="num" title={full(sum)}>
          {count(sum)}
        </div>
        {!!prev && (
          <span
            className={'delta ' + (change < 0 ? 'down' : '')}
            title={'Compared with the preceding ' + span + ' days'}
          >
            {change < 0 ? <ArrowDownRight size={14} /> : <ArrowUpRight size={14} />}
            {Math.abs(change)}%
          </span>
        )}
        <div className="legend">
          {series.map((p) => (
            <button
              key={p.id}
              aria-pressed={!hidden.includes(p.id)}
              onClick={() =>
                setHidden(
                  hidden.includes(p.id)
                    ? hidden.filter((h) => h !== p.id)
                    : shown.length === 1
                      ? []
                      : [...hidden, p.id],
                )
              }
            >
              <i style={{ background: p.color }} />
              {p.name}
            </button>
          ))}
        </div>
      </div>
      <Plot series={shown} span={span} />
    </section>
  )
}
export function Providers() {
  const { series, span, data, modal, go } = useApp(),
    sum = total(series, (p) => p.sum)
  return (
    <section className="card providers">
      <PanelHead title="Provider usage">
        <button className="icon" title="Usage and limits" onClick={() => go('Usage')}>
          <ArrowUpRight size={19} />
        </button>
      </PanelHead>
      {series.map((p) => {
        const pct = sum ? (p.sum / sum) * 100 : 0
        const current = data.limits[p.id]?.filter((w) => !w.reset || w.reset > Date.now()) || []
        const lim = current.find((w) => w.minutes === 10080) || current[0]
        const valid = lim && (!lim.reset || lim.reset > Date.now())
        return (
          <div className="providerblock" key={p.id}>
            <button className="provrow" onClick={() => modal({ type: 'provider', id: p.id })}>
              <Logo id={p.id} size={23} />
              <b>{p.name}</b>
              <strong title={full(p.sum)}>{count(p.sum)}</strong>
            </button>
            <div className="track" title={pct.toFixed(1) + '% of tokens in the last ' + span + ' days'}>
              <div style={{ width: pct + '%', background: p.color }} />
            </div>
            <div className="underbar">
              <span>{Math.round(pct)}% of tokens</span>
              <button
                onClick={() =>
                  modal(
                    !valid && p.id === 'claude' && data.hook !== 'on'
                      ? { type: 'hook' }
                      : { type: 'provider', id: p.id },
                  )
                }
                title={valid ? lim.used + '% used · ' + date(lim.reset, true) : 'View limits'}
              >
                {valid && lim.reset ? (
                  <>
                    <Clock3 size={13} />
                    {lim.minutes === 10080 ? 'Weekly' : '5h'} reset in {duration(lim.reset - Date.now())}
                  </>
                ) : p.id === 'claude' && data.hook !== 'on' ? (
                  <>
                    <Link2 size={14} />
                    Connect limits
                  </>
                ) : (
                  <>
                    View limits
                    <ChevronRight size={13} />
                  </>
                )}
              </button>
            </div>
          </div>
        )
      })}
    </section>
  )
}
export function ResetReminders({ list = false }) {
  const { prefs, configure, providers, toast } = useApp()
  const notified = useRef(new Set())
  const due = (prefs.reminders || []).filter((k) => Number(k.split('/')[2]) <= Date.now())
  function message(k) {
    const [provider, minutes] = k.split('/')
    return (
      (providers[provider]?.name || provider) +
      ' · ' +
      (minutes === '300' ? '5-hour' : minutes === '10080' ? 'Weekly' : minutes + ' min') +
      ' reset time reached'
    )
  }
  useEffect(() => {
    if (list) return
    const fresh = due.filter((k) => {
      if (notified.current.has(k)) return false
      notified.current.add(k)
      try {
        if (localStorage.getItem('orbit-reset-' + k)) return false
        localStorage.setItem('orbit-reset-' + k, '1')
      } catch {}
      return true
    })
    if (!fresh.length) return
    toast(fresh.map(message).join(' · '))
    window.chrome?.webview?.postMessage('quota-reset')
  }, [due.join(','), list])
  if (!list) return null
  return due.map((k) => (
    <div className="item" key={k}>
      <Clock3 size={16} />
      <span className="desc">
        <strong>{message(k)}</strong>
        <small>{date(+k.split('/')[2], true)}</small>
      </span>
      <button
        className="link"
        onClick={() => {
          configure({ reminders: prefs.reminders.filter((id) => id !== k) })
          try {
            localStorage.removeItem('orbit-reset-' + k)
          } catch {}
        }}
      >
        Dismiss
      </button>
    </div>
  ))
}

function Projection({ w, provider }) {
  const { prefs, configure, data } = useApp()
  if (!w.reset || w.reset <= Date.now()) return null
  const f = w.forecast
  const id = [provider, w.minutes, w.reset].join('/')
  const reminders = prefs.reminders || []
  const on = reminders.includes(id)
  const when = (t) => (new Date(t).toDateString() === new Date().toDateString() ? clock(t) : date(t, true))
  const weekly = data.limits[provider].find((l) => l.minutes === 10080)
  const suggest =
    f?.start > Date.now() &&
    ['codex', 'claude'].includes(provider) &&
    (!weekly || (weekly.used < 75 && weekly.reset > Date.now() && !weekly.forecast?.limit))
  return (
    <section className="projection">
      {f && (
        <p title={'Estimate from provider readings over ' + duration(f.elapsed)}>
          {f.limit
            ? 'At this pace, you’ll reach the limit around ' + when(f.limit) + '.'
            : 'At this pace, about ' + f.left + '% will remain at reset.'}
          {suggest && <span>Try starting Night Shift at {when(f.start)} for an hour before reset.</span>}
        </p>
      )}
      <label title="Orbit will remind you at this provider’s reported reset time.">
        <input
          type="checkbox"
          checked={on}
          onChange={() =>
            configure({
              reminders: on ? reminders.filter((k) => k !== id) : [...reminders, id],
            })
          }
        />
        Notify me at this reset
      </label>
    </section>
  )
}

export function Limits({ p }) {
  const { data, modal } = useApp()
  const rows = data.limits[p.id] || []
  return (
    <section className="card inset">
      <h3>
        <Logo id={p.id} size={21} />
        {p.name}
      </h3>
      {!rows.length && (
        <p>
          {p.id === 'claude'
            ? data.hook === 'on'
              ? 'Connected across sessions. Limits appear after Claude Code reports them in a new interactive session.'
              : 'Connect the Claude Code status line to see your plan limits and reset times.'
            : 'No limit readings yet. Current limits will appear after the provider reports them.'}
        </p>
      )}
      {rows.map((w) => (
        <div className="window" key={w.minutes}>
          <div>
            <b>{w.minutes === 10080 ? 'Weekly' : w.minutes === 300 ? '5-hour' : w.minutes + ' min'} limit</b>
            <span>{w.reset && w.reset < Date.now() ? 'Awaiting update' : w.used + '% used'}</span>
          </div>
          <div className="track">
            <div
              style={{
                background: p.color,
                width: (w.reset && w.reset < Date.now() ? 0 : Math.min(100, w.used)) + '%',
              }}
            />
          </div>
          <div className="muted">
            <span>
              {w.reset
                ? (w.reset < Date.now() ? 'Reset ' : 'Resets ') + date(w.reset, true)
                : 'Reset unknown'}
            </span>
            <span>Updated {ago(w.seen).toLowerCase()}</span>
          </div>
          <Projection w={w} provider={p.id} />
        </div>
      ))}
      {p.id === 'claude' && (
        <button className="btn" onClick={() => modal({ type: 'hook' })}>
          <Link2 size={15} />
          {data.hook === 'off'
            ? 'Connect limits'
            : data.hook === 'on'
              ? 'Connected across sessions'
              : 'Status line settings'}
        </button>
      )}
    </section>
  )
}
export function Hook() {
  const { data, dismiss, run, refresh } = useApp()
  const on = data.hook === 'on',
    custom = data.hook === 'custom'
  return (
    <Dialog title="Claude Code limits">
      <p>
        Orbit can display the 5-hour and weekly limits Claude Code reports. Only percentages, reset times and
        the reading time are saved.
      </p>
      {!on && !custom && (
        <p>
          For one session, use <b>New session → Claude Code</b> in Orbit. Enable the status line below to
          share limits from sessions you start outside Orbit too.
        </p>
      )}
      {custom ? (
        <>
          <p>
            You already have a custom status line. Orbit will leave it alone. To share limits, pipe the same
            JSON into this command in your script.
          </p>
          <pre>{data.command}</pre>
        </>
      ) : (
        <>
          <p>
            {on
              ? 'Disconnecting removes Orbit’s status line. The last reading stays visible until it expires.'
              : 'This adds a status line to your Claude Code user settings. It shows quota usage in your terminal and saves a local backup of your settings first.'}
          </p>
          <p>
            Restart Claude Code after changing this setting. Limits appear once Claude reports them during
            use.
          </p>
          <button
            className="btn primary"
            onClick={() =>
              run(
                async () => {
                  await api('hook', { enable: !on })
                  await refresh()
                  dismiss()
                },
                on ? 'Status line removed' : 'Connected. Restart Claude Code to receive readings.',
              )
            }
          >
            {on ? 'Disconnect status line' : 'Enable status line'}
          </button>
        </>
      )}
    </Dialog>
  )
}
export function Usage() {
  const { series, metric, setMetric, span } = useApp()
  function download() {
    const rows = days(span).map((d, i) => [dayKey(d), ...series.map((p) => p.values[i])])
    const url = URL.createObjectURL(
      new Blob([[['date', ...series.map((p) => p.id)], ...rows].map((row) => row.join(',')).join('\r\n')], {
        type: 'text/csv',
      }),
    )
    const tag = document.createElement('a')
    tag.href = url
    tag.download =
      'orbit-' + dayKey(new Date()) + '-' + ['total', 'cache', 'output', 'uncached'][metric] + '.csv'
    tag.click()
    setTimeout(() => URL.revokeObjectURL(url), 500)
  }
  return (
    <div className="stack">
      <div className="toolbar">
        <Select value={metric} label="Token type" onChange={(e) => setMetric(+e.target.value)}>
          {['All tokens', 'Cache reads', 'Output only', 'Exclude cache reads'].map((m, i) => (
            <option key={m} value={i}>
              {m}
            </option>
          ))}
        </Select>
        <button className="btn" onClick={download}>
          <Download size={16} />
          Export CSV
        </button>
      </div>
      <div className="pair">
        <Chart />
        <Providers />
      </div>
      <div className="toolbar">
        <h2 style={{ marginRight: 'auto' }}>Plan limits</h2>
        <WakeButton />
      </div>
      <div className="twocol">
        {series.map((p) => (
          <Limits key={p.id} p={p} />
        ))}
      </div>
      <p className="note">
        Totals include input, cache reads, cache writes and output recorded in local sessions and sub-agents.
        Provider shares use the selected period. The change compares it with the preceding {span} days. Plan
        limits come from separate provider readings. Estimates use recent changes within the same window.
        Reset reminders appear in Orbit and can also appear on Windows while the desktop window is open.
      </p>
    </div>
  )
}
