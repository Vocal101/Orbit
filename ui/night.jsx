import { MoonStar, ArrowRight, Clock3, Layers, Sunrise } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, date, useApp } from './shared'
export { Night } from './shift'

function Briefing({ run }) {
  const { openNight } = useApp()
  const [stats, set] = useState(null)
  useEffect(() => {
    let canceled = false
    api('night', { op: 'inspection', id: run.id })
      .then((s) => {
        if (!canceled) set(s)
      })
      .catch(() => {
        if (!canceled) set({ error: true })
      })
    return () => {
      canceled = true
    }
  }, [run.id])
  return (
    <section className="card nightcard briefing">
      <div className="art">
        <h2>
          <Sunrise size={22} />
          Morning briefing
        </h2>
      </div>
      <div className="nighttext" aria-live="polite">
        <div>
          <b>{run.status}</b>
          <span>{date(run.finished, true)}</span>
        </div>
        {!stats ? (
          <span>Checking {run.count} tasks…</span>
        ) : stats.error ? (
          <span>Open the run for details.</span>
        ) : (
          <>
            <div>
              <span>
                Completed
                {stats.projects
                  ? ' · ' + stats.projects + (stats.projects === 1 ? ' project' : ' projects')
                  : ''}
              </span>
              <b className="green">
                {stats.done} / {run.count}
              </b>
            </div>
            <div>
              <span>Awaiting answers</span>
              <b className={stats.waiting ? 'attention' : ''}>{stats.waiting}</b>
            </div>
            <div>
              <span>Failed{stats.other ? ' · ' + stats.other + ' other unfinished' : ''}</span>
              <b className={stats.failed ? 'error' : ''}>{stats.failed}</b>
            </div>
            <div>
              <span>Patches to review</span>
              <b>{stats.patches}</b>
            </div>
            {!!stats.unavailable && <span>{stats.unavailable} unavailable for review</span>}
          </>
        )}
        <button className="btn violet" onClick={() => openNight({ run: run.id })}>
          Review overnight work <ArrowRight size={16} />
        </button>
      </div>
    </section>
  )
}
export function NightCard() {
  const { data, go } = useApp(),
    n = data.night,
    r = n.runs.find((r) => !r.finished)
  const last = n.runs[0]
  if (last?.finished && !last.reviewed && last.count) return <Briefing key={last.id} run={last} />
  return (
    <section className="card nightcard">
      <div className="art">
        <h2>
          <MoonStar size={21} />
          Night Shift
        </h2>
      </div>
      <div className="nighttext">
        <div>
          <span>
            <Layers size={16} />
            Queued tasks
          </span>
          <b>{n.queue.length}</b>
        </div>
        <div>
          <span>
            <Clock3 size={16} />
            Next run
          </span>
          <b>
            {r
              ? r.status === 'Scheduled'
                ? r.options.at
                : r.status
              : n.next
                ? new Date(n.next).toLocaleString([], {
                    weekday: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                  })
                : 'Not scheduled'}
          </b>
        </div>
        <button className="btn violet" onClick={() => go('Night Shift')}>
          Manage Night Shift
          <ArrowRight size={16} />
        </button>
      </div>
    </section>
  )
}
