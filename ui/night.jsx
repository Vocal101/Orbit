import { MoonStar, ArrowRight, Clock3, Layers } from 'lucide-react'
import { useApp } from './shared'
export { Night } from './shift'
export function NightCard() {
  const { data, go } = useApp(),
    n = data.night,
    r = n.runs.find((r) => !r.finished)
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
