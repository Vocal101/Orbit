import { useState, useEffect } from 'react'
import {
  MoonStar,
  ArrowRight,
  ArrowUpRight,
  Clock3,
  Layers,
  Trash2,
  Plus,
  ChevronRight,
  ScanSearch,
  RefreshCw,
  ListChecks,
  CalendarClock,
  Square,
  Play,
} from 'lucide-react'
import { api, useApp, PanelHead, Status, Logo, Dialog, Select, Empty, date, ago } from './shared'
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
          <b>{r ? (r.status === 'Scheduled' ? r.options.at : r.status) : 'Not scheduled'}</b>
        </div>
        <button className="btn violet" onClick={() => go('Night Shift')}>
          Manage Night Shift
          <ArrowRight size={16} />
        </button>
      </div>
    </section>
  )
}
const send = (op, data = {}) => api('night', { op, ...data })
export function Night() {
  const { data, run, refresh, nightPath, clearNightPath } = useApp()
  const [n, set] = useState(data.night),
    [busy, setBusy] = useState(false),
    [form, show] = useState(''),
    [task, text] = useState(''),
    [pid, choose] = useState(''),
    [report, read] = useState(null)
  const [opts, change] = useState({ at: '23:00', minutes: 420, limit: 45, reserve: 15, agents: [] })
  const current = n.runs.find((r) => !r.finished)
  const opt = (k, v) => change({ ...opts, [k]: v })
  const close = () => show('')
  async function act(op, args = {}, success) {
    if (busy) return
    setBusy(true)
    await run(async () => {
      const v = await send(op, { version: n.version, ...args })
      if (op === 'report') {
        read({ ...v, runId: args.id })
        show('report')
        return
      }
      set(v)
      if (op === 'add') {
        text('')
        choose('')
      }
      close()
      await refresh()
    }, success)
    setBusy(false)
  }
  useEffect(() => {
    if (nightPath) {
      choose(n.projects.find((p) => p.path.toLowerCase() === nightPath.toLowerCase())?.id || '')
      show('add')
      clearNightPath()
    }
    if (!n.available) return
    let stopped = false,
      polling = false
    async function poll() {
      if (stopped || polling || busy || form === 'review') return
      polling = true
      try {
        const v = await send('state')
        if (!stopped) set(v)
      } catch {
        if (!stopped)
          set((o) => ({
            ...o,
            online: false,
            error: 'Could not connect to Nightshift. Use Refresh to reconnect.',
          }))
      } finally {
        polling = false
      }
    }
    poll()
    const id = setInterval(poll, 5000)
    return () => {
      stopped = true
      clearInterval(id)
    }
  }, [busy, form])
  function review() {
    opt(
      'agents',
      n.agents.filter((a) => a.ready).map((a) => a.name),
    )
    show('review')
  }
  if (!n.available)
    return (
      <Empty title="Nightshift isn’t installed">
        Set NIGHTSHIFT_APP to your Nightshift project folder and restart Orbit.
      </Empty>
    )
  const ready = n.agents.some((a) => a.ready)
  return (
    <div className="stack">
      <div className="art banner">
        <div>
          <h2>{current ? current.status : 'Overnight queue'}</h2>
          <p>{current ? 'Nightshift is managing this run.' : n.queue.length + ' tasks ready for review'}</p>
        </div>
        {current ? (
          <button className="btn" onClick={() => show('stop')}>
            <Square size={14} />
            Stop run
          </button>
        ) : (
          <button
            className="btn primary"
            disabled={!n.queue.length || busy || !ready || n.checking}
            onClick={review}
          >
            <CalendarClock size={16} />
            Review & schedule
          </button>
        )}
      </div>
      <div className="toolbar">
        <button className="btn" onClick={() => act('refresh')} disabled={busy}>
          <RefreshCw size={15} />
          Refresh
        </button>
        <button className="btn" disabled={busy || !!n.progress} onClick={() => act('sweep')}>
          <ScanSearch size={16} />
          {n.progress ? n.progress.phase : 'Scan projects'}
        </button>
        <span className="grow" />
        {n.agents.map((a) => (
          <span key={a.name} className="inline">
            <Logo id={a.name} />
            {a.name === 'codex' ? 'Codex' : 'Claude Code'}{' '}
            <span className={a.ready ? 'green' : 'muted'}>{a.ready ? 'Ready' : 'Offline'}</span>
          </span>
        ))}
      </div>
      {n.error && <p className="error">{n.error}</p>}
      {!ready && (
        <p>
          {n.online
            ? n.checking
              ? 'Checking provider sign-in…'
              : 'Sign in to Codex or Claude Code in Nightshift, then refresh.'
            : 'Connecting to the local Nightshift service…'}
        </p>
      )}
      <section className="card">
        <PanelHead title="Task queue">
          <button className="btn" disabled={busy || !!current} onClick={() => show('add')}>
            <Plus size={16} />
            Add task
          </button>
        </PanelHead>
        <label className="switchrow">
          <input
            type="checkbox"
            checked={!!n.auto}
            disabled={busy || !!current}
            onChange={(e) => act('auto', { enabled: e.target.checked })}
          />
          Fill open slots with suggestions from Nightshift
        </label>
        {n.queue.map((t, i) => (
          <div className="queue item" key={t.id}>
            <span className="rank">{i + 1}</span>
            <span className="desc">
              <strong>{t.text}</strong>
              <small>
                {t.name} · {t.auto ? 'Suggested' : 'Manual'}
              </small>
            </span>
            <button
              className="icon"
              disabled={busy || !!current}
              title={t.auto ? 'Skip suggestion' : 'Remove task'}
              onClick={() => act('remove', { id: t.id })}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        {!n.queue.length && <Empty title="No tasks queued">Add a task or turn on suggestions.</Empty>}
      </section>
      <section className="card">
        <PanelHead title="Run history" />
        {n.runs.map((r) => (
          <button className="item" key={r.id} onClick={() => act('report', { id: r.id })}>
            <Clock3 size={17} />
            <div className="desc">
              <strong>{date(r.started, true)}</strong>
              <small>
                {r.count} tasks · {r.options.agents.join(', ')}
              </small>
            </div>
            <Status value={r.status} />
            <ChevronRight size={15} />
          </button>
        ))}
        {!n.runs.length && (
          <p className="inset">Your first run will appear here with its log and morning report.</p>
        )}
      </section>
      <p className="note">
        This is the same queue used by your local Nightshift app. Changes sync both ways. Keep this computer
        awake and Nightshift running through the scheduled window.
      </p>
      {form === 'add' && (
        <Dialog title="Queue a task" close={close}>
          <label className="field">
            Project
            <Select value={pid} onChange={(e) => choose(e.target.value)} label="Project">
              <option value="">New project</option>
              {n.projects
                .filter((p) => !p.stale)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </Select>
          </label>
          <label className="field">
            Instructions
            <textarea
              placeholder="What should the agent work on?"
              autoFocus
              maxLength={2000}
              value={task}
              onChange={(e) => text(e.target.value)}
            />
          </label>
          <button
            className="btn primary"
            disabled={busy || !task.trim()}
            onClick={() => act('add', { project: pid, text: task }, 'Task added to Nightshift')}
          >
            Add to queue
          </button>
        </Dialog>
      )}
      {form === 'stop' && (
        <Dialog title="Stop this run?" close={close}>
          <p>
            Nightshift will stop working through the queue. Work saved so far remains available in the run
            folder.
          </p>
          <button className="btn danger" disabled={busy} onClick={() => act('stop', { id: current?.id })}>
            Stop run
          </button>
        </Dialog>
      )}
      {form === 'review' && (
        <Dialog title="Review overnight run" close={close} wide>
          <p>
            Review every task. Nightshift will send the selected project context to the chosen agents and work
            in separate copies. No changes are merged automatically.
          </p>
          <div className="review">
            {n.queue.map((t) => (
              <div key={t.id}>
                <b>{t.name}</b> · {t.text}
                {t.context && <small>Project guidance · {t.context}</small>}
                {t.evidence && <small>{t.evidence}</small>}
              </div>
            ))}
          </div>
          <div className="toolbar">
            {n.agents
              .filter((a) => a.ready)
              .map((a) => (
                <label className="inline" key={a.name}>
                  <input
                    type="checkbox"
                    checked={opts.agents.includes(a.name)}
                    onChange={(e) =>
                      opt(
                        'agents',
                        e.target.checked ? [...opts.agents, a.name] : opts.agents.filter((x) => x !== a.name),
                      )
                    }
                  />
                  <Logo id={a.name} />
                  {a.name === 'codex' ? 'Codex' : 'Claude Code'}
                </label>
              ))}
          </div>
          <div className="twocol">
            <label className="field">
              Start time (local)
              <input
                type="time"
                disabled={!opts.at}
                value={opts.at}
                onChange={(e) => opt('at', e.target.value)}
              />
            </label>
            {[
              ['minutes', 'Duration (min)', 1440],
              ['limit', 'Per turn (min)', 720],
              ['reserve', 'Codex reserve (%)', 99],
            ].map(([k, l, max]) => (
              <label key={k} className="field">
                {l}
                <input
                  type="number"
                  min={k === 'reserve' ? 0 : 1}
                  max={max}
                  value={opts[k]}
                  onChange={(e) => opt(k, e.target.value === '' ? '' : +e.target.value)}
                />
              </label>
            ))}
          </div>
          <label className="inline">
            <input
              type="checkbox"
              checked={!opts.at}
              onChange={(e) => opt('at', e.target.checked ? '' : '23:00')}
            />
            Start immediately
          </label>
          <p>
            The reserve only works when Nightshift can read the provider’s remaining quota. It cannot
            guarantee a spending cap.
          </p>
          <button
            disabled={!opts.agents.length || busy}
            className="btn primary"
            onClick={() => act('start', { options: opts }, 'Run sent to Nightshift')}
          >
            <Play size={15} />
            {opts.at ? 'Schedule for ' + opts.at : 'Start run now'}
          </button>
        </Dialog>
      )}
      {form === 'report' && (
        <Dialog title="Run report" wide close={close}>
          <div className="toolbar">
            <Status value={report.status} />
            <button className="btn" onClick={() => run(() => send('results', { id: report.runId }))}>
              <ArrowUpRight size={16} />
              Open results
            </button>
            <button
              className="icon"
              aria-label="Update report"
              onClick={() => act('report', { id: report.runId })}
            >
              <RefreshCw size={16} />
            </button>
          </div>
          <pre>{report.report || report.log || 'Waiting for Nightshift…'}</pre>
          {report.tasks.map((t, i) => (
            <div key={i}>
              <h3>{t.title}</h3>
              <pre>{t.done || t.questions || t.notes || t.status}</pre>
            </div>
          ))}
        </Dialog>
      )}
    </div>
  )
}
