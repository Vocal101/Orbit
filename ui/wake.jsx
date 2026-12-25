import { useState } from 'react'
import { Sunrise, Clock3 } from 'lucide-react'
import { defaultWake, wakeSlot, wakeProviders } from '../nightshift/lib/wake.mjs'
import { everyNight } from '../nightshift/lib/recurrence.mjs'
import { useApp, api, Dialog, Logo, date } from './shared'
import './wake.css'

const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function WakeButton({ className = 'btn' }) {
  const { data, modal } = useApp()
  const enabled = wakeProviders.filter((p) => data.night.wake?.[p]?.enabled)
  return (
    <button
      aria-label="Auto wake-up"
      title={enabled.length ? 'Enabled for ' + enabled.length + ' providers' : 'Auto wake-up'}
      className={className}
      onClick={() => modal({ type: 'wake' })}
    >
      <Sunrise size={16} />
      Auto wake-up{enabled.length > 0 && <span className="wake-dot" aria-hidden="true" />}
    </button>
  )
}

export function WakeDialog() {
  const { data, run, refresh, dismiss } = useApp()
  const { night } = data
  const [draft, set] = useState(night.wake || defaultWake)
  const [busy, pending] = useState(false)
  const active = wakeProviders.some((name) => draft[name].enabled)
  const valid = wakeProviders.every((name) => draft[name].at && draft[name].days.length)
  async function save() {
    pending(true)
    await run(
      async () => {
        await api('night', { op: 'wake', wake: draft })
        await refresh()
        dismiss()
      },
      active ? 'Auto wake-up scheduled' : 'Auto wake-up off',
    )
    pending(false)
  }
  return (
    <Dialog title="Auto wake-up" wide>
      <div className="wake-editor">
        <p>
          Send <b>hi</b> in a temporary CLI session on selected mornings. Each request uses your account. The
          provider decides when a five-hour window starts or resets.
        </p>
        {wakeProviders.map((name) => {
          const title = name === 'claude' ? 'Claude Code' : 'Codex'
          const row = draft[name],
            last = night.wakeLast?.[name]
          const next = wakeSlot(row, last)
          const put = (patch) => set({ ...draft, [name]: { ...row, ...patch, since: Date.now() } })
          return (
            <section key={name} aria-label={title} className={row.enabled ? 'enabled' : ''}>
              <div className="wake-row">
                <Logo id={name} size={22} />
                <strong>{title}</strong>
                <input
                  aria-label={title + ' time'}
                  type="time"
                  value={row.at}
                  onChange={(e) => put({ at: e.target.value })}
                />
                <button
                  className="wake-toggle"
                  role="switch"
                  aria-label={'Wake ' + title}
                  aria-checked={row.enabled}
                  onClick={() => put({ enabled: !row.enabled })}
                >
                  <i />
                </button>
              </div>
              <div className="wake-days" role="group" aria-label={title + ' days'}>
                {everyNight.map((d) => (
                  <button
                    key={d}
                    aria-pressed={row.days.includes(d)}
                    aria-label={days[d]}
                    onClick={() =>
                      put({ days: row.days.includes(d) ? row.days.filter((x) => x !== d) : [...row.days, d] })
                    }
                  >
                    {days[d].slice(0, 3)}
                  </button>
                ))}
              </div>
              <div className="wake-info">
                <Clock3 size={13} />
                <span>
                  {!row.days.length
                    ? 'Select a day'
                    : !row.at
                      ? 'Choose a time'
                      : !row.enabled
                        ? 'Off'
                        : next
                          ? 'Next · ' + date(next.at, true)
                          : 'Check time'}
                </span>
                <button onClick={() => put({ days: everyNight })}>Every day</button>
                <button onClick={() => put({ days: everyNight.slice(0, 5) })}>Weekdays</button>
              </div>
              {row.enabled && !data.cli.includes(name) && (
                <small>Install the {title} CLI before the scheduled time.</small>
              )}
              {last && (
                <small>
                  Last attempt · {date(last.at, true)} · {last.status}
                </small>
              )}
            </section>
          )
        })}
        {night.startupAvailable && (
          <label>
            <input
              type="checkbox"
              checked={active && draft.signIn}
              disabled={!active}
              onChange={(e) => set({ ...draft, signIn: e.target.checked })}
            />
            Start Orbit in the background when I sign in to Windows
          </label>
        )}
        <p className="wake-footnote">
          Times are local. Keep this PC awake with Orbit running. Missed times are skipped. Orbit uses
          Claude.ai and ChatGPT sign-ins and discards replies. Provider records may remain.
        </p>
        <div className="wake-row">
          <button className="btn" onClick={dismiss}>
            Cancel
          </button>
          <button className="btn primary" disabled={!valid || busy || !night.available} onClick={save}>
            Save wake-ups
          </button>
        </div>
      </div>
    </Dialog>
  )
}
