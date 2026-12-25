import { ProfileEditor, ProfileLine } from './profile'
import {
  profileFor,
  profileLabel,
  agentKey,
  accepts,
  providerNames,
  automatic,
} from '../nightshift/lib/profiles.mjs'
import { WakeButton } from './wake'
import { handoff } from './handoff'
import { useState as use, useEffect, useRef, createContext, useContext } from 'react'
import { useApp as useOrbit, key, Logo } from './shared'
import {
  CalendarClock,
  Sunrise,
  LayoutGrid,
  ScanLine,
  History,
  Settings,
  Plus,
  RefreshCw,
  Check,
  GripVertical,
  Search,
  Square,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  ArrowUp,
  ArrowDown,
  ArrowUpToLine,
  X,
  Folder,
  FolderOpen,
  Sparkles,
  Play,
  Trash2,
  Pencil,
  LoaderCircle,
  EyeOff,
  Undo2,
  ListOrdered,
  Moon,
  ExternalLink,
  ChartNoAxesCombined,
  Gamepad2,
  Inbox,
  Code2,
  Mail,
  Globe,
  Orbit,
  Layers,
  Blocks,
  Server,
  Terminal,
  Boxes,
  AudioLines,
  Laptop,
  Compass,
  Database,
  AppWindow,
  Download,
  Activity,
  Grip,
} from 'lucide-react'
import {
  orderProjects,
  queue,
  candidate,
  permissions,
  shiftWindow,
  initialPlan,
  maxShiftTasks,
  suggestions,
  suspendedPins,
} from '../nightshift/lib/plan.mjs'
import { scheduleDefaults, validateSchedule, occurrences, everyNight } from '../nightshift/lib/recurrence.mjs'
import './shift.css'

const Context = createContext()
const useApp = () => useContext(Context)
const date = (n) =>
  new Date(n).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
function ago(ts) {
  if (!ts) return 'Never'
  const n = (Date.now() - ts) / 60000
  return n < 1
    ? 'Just now'
    : n < 60
      ? Math.floor(n) + 'm ago'
      : n < 1440
        ? Math.floor(n / 60) + 'h ago'
        : Math.floor(n / 1440) + 'd ago'
}
const remove = (arr, id) => arr.filter((x) => x !== id)
const move = (arr, from, to) => {
  const a = [...arr]
  a.splice(to, 0, ...a.splice(from, 1))
  return a
}
async function api(action, extra = {}) {
  const response = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Orbit': '1' },
    body: JSON.stringify({ action: 'night', op: action, ...extra }),
  })
  if (response.ok && action === 'patch') return response.blob()
  const data = await response.json()
  if (!response.ok) throw Error(data.error)
  return data
}
function Icon({ title, children, onClick, cls = '', ...props }) {
  return (
    <button
      aria-label={title}
      title={title}
      type="button"
      className={'nsIcon ' + cls}
      onClick={onClick}
      {...props}
    >
      {children}
    </button>
  )
}
function Toggle({ on, onClick, label }) {
  return (
    <button
      type="button"
      className={'toggle ' + (on ? 'on' : '')}
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
    >
      <i />
    </button>
  )
}
function Modal({ title, children, wide = false, back, locked = false }) {
  const ref = useRef(),
    { close, msg } = useApp()
  useEffect(() => {
    ref.current.showModal()
    return () => ref.current?.close()
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      ref={ref}
      onCancel={locked ? (e) => e.preventDefault() : close}
      onClick={(e) => {
        if (!locked && e.target === ref.current) close()
      }}
    >
      <div>
        <div className="modalhead line">
          {back && (
            <Icon title="Back" disabled={locked} onClick={back}>
              <ChevronLeft />
            </Icon>
          )}
          <h2>{title}</h2>
          <Icon cls="end" title="Close" disabled={locked} onClick={close}>
            <X />
          </Icon>
        </div>
        <div className="body">{children}</div>
        {msg && (
          <div role="status" className="nsToast">
            {msg}
          </div>
        )}
      </div>
    </dialog>
  )
}
const colors = ['#b697ff', '#61d8b2', '#72b6ff', '#f3ae72', '#e390c9', '#67d6ea', '#ee8a91']
const glyphs = [
  Gamepad2,
  ChartNoAxesCombined,
  Mail,
  Layers,
  Globe,
  Orbit,
  Blocks,
  Terminal,
  Boxes,
  AudioLines,
  Laptop,
  Compass,
  Database,
  AppWindow,
  Code2,
  Server,
]
function mark(p) {
  const n = p?.name?.toLowerCase() || ''
  const fixed = [
    /game|arena|play|studio/,
    /stock|finance|trade/,
    /mail/,
    /platform|brand/,
    /site|web/,
    /node|lib/,
    /sdk/,
  ].findIndex((r) => r.test(n))
  const idx = fixed < 0 ? parseInt(p?.id?.slice(-4) || 'f', 16) : fixed
  return [glyphs[idx % glyphs.length], colors[idx % colors.length]]
}
function ProjectIcon({ p, small }) {
  const [I, c] = mark(p)
  return (
    <span className={small ? 'mini' : 'pic'} style={{ '--c': c }}>
      <I />
    </span>
  )
}
function Brand({ name }) {
  return <Logo id={name} />
}
const agentName = (a) => (a === 'claude' ? 'Claude Code' : 'Codex')
const nav = [
  ['Projects', LayoutGrid],
  ['Findings', Inbox],
  ['Run history', History],
]
export function Night() {
  const orbit = useOrbit()
  const [failure, fail] = use('')
  const [data, set] = use(),
    [continuous, setContinuous] = use(false),
    [tab, setTab] = use('Projects'),
    [modal, openDialog] = use(null),
    [msg, notify] = use(''),
    [offline, setOffline] = use(false)
  function show(m) {
    notify('')
    openDialog(m)
  }
  const ref = useRef(0),
    timer = useRef()
  function toast(text) {
    notify(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => notify(''), 3800)
  }
  function update(d) {
    if (d.settings) {
      ref.current = d.rev
      set(d)
    } else if (d.rev) set((old) => old && { ...old, progress: d.progress })
  }
  async function act(action, options, onError = toast) {
    try {
      const d = await api(action, options)
      update(d)
      if (
        action === 'start' ||
        action === 'settings' ||
        action === 'stop' ||
        action === 'schedule' ||
        action === 'skipNight' ||
        action === 'answer' ||
        action === 'decide' ||
        action === 'applySelected' ||
        action === 'reviewed'
      )
        orbit.refresh()
      return d
    } catch (e) {
      onError(e.message)
      return null
    }
  }
  const save = (patch) => act('settings', { patch, version: data.version })
  const close = () => show(null)
  function go(page) {
    setTab(page)
    close()
    window.scrollTo({ top: 0 })
  }
  useEffect(() => {
    let end = false,
      timeout
    async function poll() {
      let delay = 2600
      try {
        const d = await api('state', { rev: ref.current })
        if (end) return
        if (d.settings && ref.current && d.rev < ref.current) ref.current = 0
        update(d)
        setOffline(false)
        if (d.progress || d.checking) delay = 550
      } catch (e) {
        fail(e.message)
        setOffline(true)
        ref.current = 0
      }
      if (!end) timeout = setTimeout(poll, delay)
    }
    poll()
    return () => {
      end = true
      clearTimeout(timeout)
      clearTimeout(timer.current)
    }
  }, [])
  useEffect(() => {
    const target = orbit.nightTarget
    if (!data || !target) return
    if (target.run) {
      setTab('Run history')
      show({ type: 'run', id: target.run })
    } else if (target.session) {
      if (!data.scan.finished && data.progress) return
      const eligible = orderProjects(data).filter((p) => p.mode !== 'disabled')
      const item = handoff(target.session, target.detail, eligible, target.provider)
      show({ type: 'task', item, fromSession: target.session.cwd || '' })
    } else {
      const p = orderProjects(data).find((p) => key(p.path) === key(target.path))
      if (p) show({ type: 'task', project: p.id })
      else toast('This project is no longer in the latest sweep.')
    }
    orbit.clearNightTarget()
  }, [data, orbit.nightTarget])
  if (!data)
    return (
      <div className="shift">
        <p role="status">{offline ? failure || 'Reopen Orbit to reconnect.' : 'Opening Night Shift…'}</p>
      </div>
    )
  const s = data.settings,
    projects = orderProjects(data),
    plan = continuous ? initialPlan(data, true) : queue(data, projects),
    findings = projects.flatMap((p) => p.findings),
    count = findings.filter((f) => !f.dismissed).length
  const active = data.runs.find((r) => !r.finished)
  const ctx = {
    data,
    s,
    save,
    act,
    toast,
    msg,
    tab,
    go,
    modal,
    continuous,
    setContinuous,
    show,
    close,
    projects,
    plan,
    findings,
    count,
    active,
  }
  const Dialog = {
    schedule: Schedule,
    settings: SettingsDialog,
    report: SweepReport,
    task: Task,
    project: Project,
    edit: EditFinding,
    review: Review,
    suggestions: Suggestions,
    run: Run,
    bulk: BulkReview,
    agents: AgentsDialog,
  }[modal?.type]
  return (
    <Context.Provider value={ctx}>
      <div className="shift">
        <div className="top">
          <div className="frame line">
            <div className="shifttabs" role="navigation" aria-label="Night Shift">
              {nav.map(([n, I]) => (
                <button
                  key={n}
                  aria-label={n}
                  aria-current={tab === n ? 'page' : undefined}
                  onClick={() => go(n)}
                >
                  <I />
                  {n}
                  {n === 'Findings' && count > 0 && <span className="badge">{count}</span>}
                  {n === 'Run history' && active && <i className="nsDot" />}
                </button>
              ))}
            </div>
            <div className="end line tools">
              <button className="connection" onClick={() => show({ type: 'agents' })}>
                <i className={'nsDot ' + (offline ? 'off' : '')} />
                {offline ? 'Offline' : 'Agents'}
              </button>
              <Icon title="Night Shift settings" onClick={() => show({ type: 'settings' })}>
                <Settings />
              </Icon>
            </div>
          </div>
        </div>
        <div className="frame shiftcontent">
          {offline && <div className="warning">Connection lost. Open Orbit again to reconnect.</div>}
          {data.error && <div className="warning">{data.error}</div>}
          {tab === 'Projects' && (
            <>
              <Hero />
              <ScheduleSummary />
            </>
          )}
          {tab === 'Findings' && (
            <div className="pageTitle">
              <h1>Findings</h1>
              <p>Check the source, edit a finding, or add it to your queue.</p>
            </div>
          )}
          {tab === 'Run history' ? (
            <HistoryPage />
          ) : (
            <div className="layout">
              {tab === 'Projects' ? <Projects /> : <Findings />}
              <div className="shiftSide">
                <Queue />
                <Agents />
              </div>
            </div>
          )}
        </div>
        {Dialog && <Dialog key={modal.type + (modal.id || '')} />}
        {msg && !modal && (
          <div className="nsToast" role="status">
            {msg}
          </div>
        )}
      </div>
    </Context.Provider>
  )
}
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const displayTime = (value) =>
  new Date('2000-01-01T' + value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
function Schedule() {
  const { data, s, act, close, toast, projects, active } = useApp()
  const original = s.schedule
  const enabled = original?.enabled
  const [draft, set] = use(() => ({
    ...scheduleDefaults,
    agents: data.agents.filter((a) => a.ready).map((a) => a.name),
    ...original,
    enabled: true,
  }))
  const [busy, pending] = use(false)
  const [base] = use(JSON.stringify(original))
  const changed = base !== JSON.stringify(s.schedule)
  const put = (k, v) => set((d) => ({ ...d, [k]: v }))
  const flip = (key, v) =>
    put(key, draft[key].includes(v) ? draft[key].filter((i) => i !== v) : [...draft[key], v])
  const pool = projects.filter((p) => p.mode === 'autonomous' && !p.stale)
  const problem = validateSchedule(draft)
  const now = Date.now()
  const { next } = occurrences({ ...draft, since: now }, data.scheduleLog, now)
  const savedNext = occurrences(original, data.scheduleLog, now).next
  async function send(op, payload, notice) {
    if (busy || changed) return
    pending(true)
    const result = await act(op, { ...payload, version: data.version })
    pending(false)
    if (result) {
      close()
      toast(notice)
    }
  }
  return (
    <Modal title="Recurring schedule" wide>
      <div className="night-hours">
        <label>
          <span>
            <Moon size={15} /> Bedtime
          </span>
          <input type="time" value={draft.at} onChange={(e) => put('at', e.target.value)} />
        </label>
        <ChevronRight size={18} />
        <label>
          <span>
            <Sunrise size={16} /> Wake-up
          </span>
          <input type="time" value={draft.until} onChange={(e) => put('until', e.target.value)} />
        </label>
      </div>
      <div className="line day-heading">
        <h3>Repeat on</h3>
        <button className="text end" onClick={() => put('days', everyNight)}>
          Every night
        </button>
        <button className="text" onClick={() => put('days', [1, 2, 3, 4, 5])}>
          Weeknights
        </button>
      </div>
      <div className="night-days" role="group" aria-label="Start nights">
        {everyNight.map((d) => (
          <button
            key={d}
            aria-label={weekdays[d]}
            aria-pressed={draft.days.includes(d)}
            onClick={() => flip('days', d)}
          >
            {weekdays[d].slice(0, 3)}
          </button>
        ))}
      </div>
      {next && (
        <p className="next-night">
          <CalendarClock size={16} /> Next start {date(next.startAt)} · Stop {date(next.wakeAt)} (local)
        </p>
      )}
      <h3>Coding agents</h3>
      <p>Only selected agents can run. Tasks assigned to other providers stay in the queue.</p>
      <div className="line wrap">
        {['codex', 'claude'].map((name) => (
          <button
            key={name}
            aria-pressed={draft.agents.includes(name)}
            className={'nsBtn ' + (draft.agents.includes(name) ? 'checked' : '')}
            onClick={() => flip('agents', name)}
          >
            <Brand name={name} />
            {agentName(name)}
            {draft.agents.includes(name) && <Check size={14} />}
          </button>
        ))}
      </div>
      <div className="formrow three schedule-limits">
        {[
          ['taskLimit', 'Tasks per night', 1, maxShiftTasks],
          ['limit', 'Minutes per turn', 1, 720],
          ['reserve', 'Usage reserve (%)', 0, 99],
        ].map(([key, text, min, max]) => (
          <label key={key}>
            {text}
            <input
              type="number"
              min={min}
              max={max}
              value={draft[key] ?? ''}
              onChange={(e) => put(key, e.target.value === '' ? null : +e.target.value)}
            />
          </label>
        ))}
      </div>
      <div className="review-strip">
        <div className="line">
          <Moon size={15} />
          Continuous Night Shift
        </div>
        <p>
          Each night uses all projects marked Autonomous. Pinned tasks for those projects go first. Orbit
          refills until wake-up, a limit, a run error or an empty queue.
        </p>
        {pool.length ? (
          <div className="allowed-projects">
            {pool.map((p) => (
              <span key={p.id}>{p.name}</span>
            ))}
          </div>
        ) : (
          <p className="warning">
            No autonomous projects yet. Choose Autonomous beneath a project name to let Orbit start work.
          </p>
        )}
      </div>
      {data.startupAvailable && (
        <label className="startup-checkbox">
          <input type="checkbox" checked={draft.signIn} onChange={(e) => put('signIn', e.target.checked)} />
          Start Orbit in the background when I sign in to Windows
        </label>
      )}
      <p className="schedule-note">
        Keep the PC awake and Orbit running. You can close the window. Runs use your signed-in accounts and
        may incur charges. Reserves depend on reported usage.
      </p>
      {enabled && savedNext && (
        <button
          className="text"
          disabled={busy || changed}
          onClick={() => send('skipNight', { key: savedNext.key }, 'Next night skipped')}
        >
          Skip next start · {date(savedNext.startAt)}
        </button>
      )}
      {changed && (
        <p className="warning">This schedule changed in another window. Reopen it before editing.</p>
      )}
      {problem && <p className="warning">{problem}</p>}
      <footer className="line wrap schedule-footer">
        {enabled && (
          <button
            className="nsBtn"
            disabled={busy || changed}
            onClick={() =>
              send(
                'schedule',
                { schedule: { ...original, enabled: false, signIn: false } },
                'Schedule paused',
              )
            }
          >
            {active?.options.recurring ? 'Pause and stop run' : 'Pause schedule'}
          </button>
        )}
        <button
          className="nsBtn primary end"
          disabled={busy || changed || !!problem}
          onClick={() => send('schedule', { schedule: draft }, 'Recurring schedule saved')}
        >
          <CalendarClock size={15} />
          {enabled ? 'Save schedule' : 'Enable schedule'}
        </button>
      </footer>
    </Modal>
  )
}
function ScheduleSummary() {
  const { data, s, show, active } = useApp()
  const schedule = s.schedule
  if (!schedule?.enabled) return null
  const { next } = occurrences(schedule, data.scheduleLog)
  const latest = data.scheduleLog?.[0]
  const running = active?.options?.recurring
  const label = running
    ? 'Running until ' + displayTime(active.options.until)
    : latest?.status === 'Checking'
      ? 'Checking projects…'
      : next
        ? 'Next start ' + date(next.startAt)
        : 'Schedule enabled'
  return (
    <button className="night-summary" onClick={() => show({ type: 'schedule' })}>
      <CalendarClock size={18} />
      <span>
        <b>
          {schedule.days.length === 7
            ? 'Every night'
            : everyNight
                .filter((d) => schedule.days.includes(d))
                .map((d) => weekdays[d].slice(0, 3))
                .join(', ')}{' '}
          · {displayTime(schedule.at)} – {displayTime(schedule.until)}
        </b>
        <small>
          {label}
          {latest?.status === 'Skipped' && latest.startAt >= schedule.since ? ' · ' + latest.reason : ''}
        </small>
      </span>
      <ChevronRight className="end" size={16} />
    </button>
  )
}
function Hero() {
  const { data, act, projects, show, count, toast } = useApp(),
    { scan, progress: g } = data
  return (
    <section className="hero">
      <h1>{g ? 'Sweeping projects…' : 'Overnight workspace'}</h1>
      {g ? (
        <p className="stats" aria-live="polite">
          {g.total ? g.done + ' of ' + g.total + ' projects · ' : ''}
          {g.phase}
        </p>
      ) : (
        <div className="stats">
          <span>{projects.length} projects</span>
          <b />
          <button onClick={() => show({ type: 'report' })}>{count} findings</button>
          <b />
          <span>Last sweep {scan.finished ? ago(scan.finished).toLowerCase() : 'pending'}</span>
        </div>
      )}
      <div className="line heroActions">
        {g ? (
          <button className="nsBtn" onClick={() => act('cancel')}>
            <Square />
            Stop sweep
          </button>
        ) : (
          <div className="split">
            <button onClick={() => act('sweep')}>
              <ScanLine />
              Run sweep
            </button>
            <Icon title="Sweep settings" onClick={() => show({ type: 'settings' })}>
              <ChevronDown />
            </Icon>
          </div>
        )}
        <button className="nsBtn schedule-open" onClick={() => show({ type: 'schedule' })}>
          <CalendarClock size={16} />
          Schedule
        </button>
        <WakeButton className="nsBtn schedule-open" />
        {scan.finished && (
          <button className="ghost" onClick={() => show({ type: 'report' })}>
            View report
            <ChevronRight />
          </button>
        )}
      </div>
      {g && (
        <div
          className="progress"
          style={{ width: (g.total ? Math.max(3, (g.done / g.total) * 90) : 3) + '%' }}
        />
      )}
    </section>
  )
}
function SearchBox({ value, change, placeholder, autoFocus }) {
  return (
    <div className="nsSearch line">
      <Search />
      <input
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => change(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      {value && (
        <Icon title="Clear search" onClick={() => change('')}>
          <X />
        </Icon>
      )}
    </div>
  )
}
const guidance = {
  autonomous: 'Can work on recurring nights and take additional tasks in continuous runs.',
  approval: 'Suggest work and wait for your approval in Review run.',
  manual: 'Only work on tasks you explicitly add to the queue.',
  disabled: 'Skip future sweeps and suspend all queued work for this project.',
}
function Permission({ p, compact = false }) {
  const { save, active } = useApp()
  const change = (mode) => save({ permission: { id: p.id, mode } })
  if (compact)
    return (
      <span className={'project-mode mode-' + p.mode} onClick={(e) => e.stopPropagation()}>
        <i />
        <select
          aria-label={'Permission for ' + p.name}
          title={guidance[p.mode]}
          value={p.mode}
          onChange={(e) => change(e.target.value)}
        >
          {Object.entries(permissions).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <ChevronDown />
      </span>
    )
  return (
    <section className="mode-block">
      <h3>Night Shift permissions</h3>
      <div className="mode-grid" role="group" aria-label="Night Shift permissions">
        {Object.entries(permissions).map(([id, label]) => (
          <button
            key={id}
            className={'mode-choice mode-' + id}
            aria-pressed={p.mode === id}
            onClick={() => change(id)}
          >
            <span>
              <i />
              {label}
              {id === p.mode && <Check size={14} />}
            </span>
            <small>{guidance[id]}</small>
          </button>
        ))}
      </div>
      {active && <p>Restricting a project used by this shift stops the run.</p>}
    </section>
  )
}
function Projects() {
  const { projects, show, s, save, toast, data } = useApp(),
    [search, setSearch] = use(''),
    [open, setOpen] = use(false),
    [drop, setDrop] = use(''),
    [limit, more] = use(16)
  const ids = projects.map((p) => p.id)
  const rows = projects.filter((p) =>
    (p.name + ' ' + p.lang + ' ' + p.path).toLowerCase().includes(search.toLowerCase()),
  )
  function rank(from, to) {
    if (from !== to && from >= 0 && to >= 0) save({ manual: true, order: move(ids, from, to) })
  }
  return (
    <section className="panel projectPanel">
      <div className="line panelHead">
        <h2>Project priorities</h2>
        <div className="line end">
          <div className="segments">
            <button
              className={!s.manual ? 'selected' : ''}
              onClick={() => save({ manual: false })}
              title="Rank by recent work, sessions and open items"
            >
              <Sparkles />
              Auto
            </button>
            <button
              className={s.manual ? 'selected' : ''}
              onClick={() => save({ manual: true, order: s.order.length ? s.order : ids })}
            >
              <ListOrdered />
              Manual
            </button>
          </div>
          <Icon
            title="Search projects"
            cls={open ? 'lit' : ''}
            onClick={() => {
              setOpen(!open)
              setSearch('')
            }}
          >
            {open ? <X /> : <Search />}
          </Icon>
        </div>
      </div>
      {open && (
        <div className="pad">
          <SearchBox
            value={search}
            change={setSearch}
            autoFocus
            placeholder="Search by project, language or folder"
          />
        </div>
      )}
      {s.manual && (
        <p className="manualHelp">
          Drag a row to reorder. To set an exact rank, open a project and choose Edit project.
        </p>
      )}
      <div className="tableHead row">
        <span />
        <span>Project</span>
        <span>Findings</span>
        <span title="Last 14 days of local edits, commits and sessions">
          Activity <small>14d</small>
        </span>
        <span>Last active</span>
        <span />
      </div>
      {rows.slice(0, limit).map((p) => {
        const idx = ids.indexOf(p.id),
          n = p.findings.filter((x) => !x.dismissed).length
        const openP = () => show({ type: 'project', id: p.id })
        return (
          <div
            key={p.id}
            className={'row projectRow ' + (drop === p.id ? 'dragOver' : '')}
            onClick={openP}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('text/plain', p.id)
              e.dataTransfer.effectAllowed = 'move'
            }}
            onDragEnd={() => setDrop('')}
            onDragOver={(e) => {
              e.preventDefault()
              setDrop(p.id)
            }}
            onDrop={(e) => {
              e.preventDefault()
              setDrop('')
              rank(ids.indexOf(e.dataTransfer.getData('text/plain')), idx)
            }}
          >
            <button
              className="nsRank"
              onClick={openP}
              aria-label={'Priority ' + (idx + 1) + ' · ' + p.name}
              title="Drag to reorder or open to set rank"
              onKeyDown={(e) => {
                if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
                  e.preventDefault()
                  rank(idx, Math.max(0, Math.min(ids.length - 1, idx + (e.key === 'ArrowDown' ? 1 : -1))))
                }
              }}
            >
              <GripVertical />
              {idx + 1}
            </button>
            <div className="pname line" title={p.lang}>
              <ProjectIcon p={p} />
              <div className="mode-name">
                <button title={p.name} className="project-link">
                  <strong>{p.name}</strong>
                </button>
                <Permission p={p} compact />
                {p.stale && p.mode !== 'disabled' && <small>Previous sweep</small>}
              </div>
            </div>
            <span>
              <span className={'count ' + (!n ? 'zero' : '')}>{n || '–'}</span>
            </span>
            <span
              className="spark"
              title={p.activity.reduce((a, b) => a + b, 0) + ' edits, commits and sessions over 14 days'}
            >
              {p.activity.map((v, i) => (
                <i
                  key={i}
                  style={
                    v
                      ? {
                          height: 5 + 18 * Math.sqrt(v / Math.max(...p.activity)) + 'px',
                          opacity: 0.55 + (0.45 * v) / Math.max(...p.activity),
                        }
                      : {}
                  }
                />
              ))}
            </span>
            <time title={new Date(p.last).toLocaleString()}>{ago(p.last)}</time>
            <ChevronRight />
          </div>
        )
      })}
      {!rows.length && (
        <div className="nsEmpty">
          {data.progress ? (
            <>
              <LoaderCircle className="spin" />
              Scanning your folders…
            </>
          ) : search ? (
            'No matching projects.'
          ) : (
            <button className="nsBtn" onClick={() => show({ type: 'settings' })}>
              Choose project folders
            </button>
          )}
        </div>
      )}
      <footer className="line">
        {rows.length > limit ? (
          <button className="ghost" onClick={() => more(limit + 25)}>
            Show more projects
            <ChevronDown />
          </button>
        ) : (
          <span>{rows.length} projects</span>
        )}
        <button className="text end" onClick={() => show({ type: 'settings' })}>
          <Plus />
          Add folder
        </button>
      </footer>
    </section>
  )
}
function Suggestions({ back, onAdded }) {
  const { s, data, plan, projects, save, close, toast } = useApp()
  const [scope, setScope] = use('all')
  const [version] = use(data.version)
  const [busy, setBusy] = use(false)
  const dormant = suspendedPins(s, plan)
  const free = Math.max(0, maxShiftTasks - plan.length - dormant.length)
  const eligible = projects.filter((p) => !p.stale && ['approval', 'autonomous'].includes(p.mode))
  const pool = eligible.filter(
    (p) => scope === 'all' || p.id === scope || (scope === 'auto' && p.mode === 'autonomous'),
  )
  const options = suggestions(data, plan, pool).slice(0, free)
  const [chosen, pick] = use(() => options.slice(0, Math.max(0, 20 - plan.length) || 5).map((t) => t.id))
  const selected = options.filter((t) => chosen.includes(t.id))
  const changed = version !== data.version
  function take(n) {
    pick(options.slice(0, n).map((t) => t.id))
  }
  async function append() {
    if (!selected.length || busy || changed) return
    setBusy(true)
    const result = await save({ tasks: [...plan, ...selected, ...dormant] })
    setBusy(false)
    if (!result) return
    if (onAdded) onAdded(result.version, plan.length + selected.length)
    else close()
    toast('Added ' + selected.length + ' · ' + (plan.length + selected.length) + ' queued')
  }
  return (
    <Modal title="Suggest tasks" back={back} wide>
      <div className="line suggest-top">
        <div aria-live="polite">
          <strong>{plan.length} queued</strong> <span>+ {selected.length} selected</span>
        </div>
        <select
          aria-label="Filter suggested tasks"
          className="end"
          value={scope}
          onChange={(e) => {
            setScope(e.target.value)
            pick([])
          }}
        >
          <option value="all">All eligible projects</option>
          <option value="auto">Autonomous only</option>
          {eligible.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      {dormant.length > 0 && (
        <p>
          {dormant.length} suspended pins count toward the {maxShiftTasks}-task limit.
        </p>
      )}
      {options.length > 0 ? (
        <>
          <div className="line wrap suggest-shortcuts">
            {plan.length < 20 && options.length >= 20 - plan.length && (
              <button className="nsBtn" onClick={() => take(20 - plan.length)}>
                Fill to 20
              </button>
            )}
            {[5, 10]
              .filter((n) => options.length >= n)
              .map((n) => (
                <button className="nsBtn" key={n} onClick={() => take(n)}>
                  First {n}
                </button>
              ))}
            <button className="nsBtn" onClick={() => take(options.length)}>
              All {options.length}
            </button>
            <button className="text end" disabled={!chosen.length} onClick={() => pick([])}>
              Clear
            </button>
          </div>
          <div className="suggest-list" role="group" aria-label="Suggested tasks">
            {options.map((t) => {
              const p = pool.find((p) => p.id === t.project)
              return (
                <label key={t.id}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(t.id)}
                    onChange={(e) =>
                      pick(e.target.checked ? [...chosen, t.id] : chosen.filter((id) => id !== t.id))
                    }
                  />
                  <span>
                    <span className="line wrap">
                      <strong>{p.name}</strong>
                      <small className={'review-mode mode-' + p.mode}>{permissions[p.mode]}</small>
                    </span>
                    <span>{t.text}</span>
                    <small>
                      {t.source}
                      {t.evidence && !t.evidence.startsWith(t.source + ' · ') ? ' · ' + t.evidence : ''}
                    </small>
                  </span>
                </label>
              )
            })}
          </div>
          <p>
            This pins the current queue in order, then adds your picks. Only Autonomous projects can run on a
            recurring schedule.
            {s.schedule?.enabled ? ' Nightly limit · ' + s.schedule.taskLimit + ' tasks.' : ''}
          </p>
        </>
      ) : (
        <p className="hint">
          {free
            ? 'No more suggestions here. Try another project, run a fresh sweep or add a task by hand.'
            : 'Queue full. Finish or remove tasks to free up space.'}
        </p>
      )}
      {changed && <p className="warning">The queue changed. Reopen suggestions to see the latest tasks.</p>}
      <footer className="line">
        <button className="nsBtn" onClick={back || close}>
          Cancel
        </button>
        <button className="nsBtn primary" disabled={!selected.length || busy || changed} onClick={append}>
          <Plus size={15} />
          Add {selected.length} {selected.length === 1 ? 'task' : 'tasks'}
        </button>
      </footer>
    </Modal>
  )
}

function Queue() {
  const { s, save, plan, projects, show, active, continuous, setContinuous } = useApp()
  const autonomous = projects.filter((p) => p.mode === 'autonomous' && !p.stale)
  function toggle() {
    save({ autoQueue: !s.autoQueue })
  }
  return (
    <section className="panel nsQueue">
      <div className="line panelHead">
        <h2>{s.schedule?.enabled ? 'One-time queue' : active ? 'Next queue' : 'Run queue'}</h2>
        <span className="badge">{plan.length}</span>
        <Icon title="Add task" cls="end plus" onClick={() => show({ type: 'task' })}>
          <Plus />
        </Icon>
      </div>
      <div className="line autofill">
        <Sparkles />
        Auto-fill from priorities
        <Toggle on={s.autoQueue} onClick={toggle} label="Auto-fill from priorities" />
      </div>
      {!active ? (
        <div className={'continuous-card' + (continuous ? ' selected' : '')}>
          <div className="line">
            <Moon size={15} />
            Continuous Night Shift
            <Toggle
              on={continuous}
              onClick={() => setContinuous(!continuous)}
              label="Continuous Night Shift"
            />
          </div>
          <small>
            {continuous
              ? autonomous.length
                ? 'Refill from ' +
                  autonomous.length +
                  ' autonomous project' +
                  (autonomous.length === 1 ? '' : 's') +
                  '. Set limits in Review run.'
                : 'Set a project to Autonomous to allow refills.'
              : s.schedule?.enabled
                ? 'This switch only affects one-time runs.'
                : 'Finish this queue and stop.'}
          </small>
        </div>
      ) : (
        <div className="continuous-card">
          <div className="line">
            <Moon size={15} />
            {active.options.recurring
              ? 'Recurring shift'
              : active.options.continuous
                ? 'Continuous Night Shift'
                : 'Single run'}{' '}
            · {active.status}
          </div>
          {active.options.continuous && (
            <small>
              Batch {active.batch || 1} · {active.done || 0} completed · Wake at {active.options.until}
            </small>
          )}
          <small>Queue changes apply to the next run.</small>
        </div>
      )}
      <div className="suggest-bar">
        <button className="nsBtn full suggest-button" onClick={() => show({ type: 'suggestions' })}>
          <Sparkles />
          Suggest tasks
        </button>
      </div>
      <div className="tasks">
        {plan.map((t, i) => {
          const p = projects.find((p) => p.id === t.project)
          return (
            <button key={t.id} className="task" onClick={() => show({ type: 'task', item: t, index: i })}>
              <div className="taskTop">
                <span className="tag" style={{ color: mark(p)[1] }}>
                  <ProjectIcon p={p} small />
                  {p?.name || 'New project'}
                </span>
                <small className="queue-source">{t.auto ? 'Suggested' : 'Pinned'}</small>
                <Pencil />
              </div>
              <span className="brief">{t.text}</span>
              {profileFor(s, p?.path, t).provider !== 'auto' && (
                <ProfileLine profile={profileFor(s, p?.path, t)} />
              )}
            </button>
          )
        })}
      </div>
      {!plan.length && <div className="nsEmpty">Add a task or choose a finding.</div>}
      <div className="queueBottom">
        {active ? (
          <button className="nsBtn primary full" onClick={() => show({ type: 'run', id: active.id })}>
            <Activity />
            {active.status} · View run
          </button>
        ) : (
          <button
            className="nsBtn primary full"
            onClick={() => show({ type: plan.length ? 'review' : 'task' })}
          >
            {plan.length ? (
              <>
                <Play fill="currentColor" />
                Review run
              </>
            ) : (
              <>
                <Plus />
                Add task
              </>
            )}
          </button>
        )}
      </div>
    </section>
  )
}
function AgentUsage({ agent }) {
  const { data } = useOrbit()
  const windows = (data.limits?.[agent.name] || []).filter(
    (w) => w.reset > Date.now() && [300, 10080].includes(w.minutes),
  )
  if (windows.length)
    return windows.map((w) => (
      <span key={w.minutes} className="agentLimit">
        {w.minutes === 300 ? '5h' : 'Weekly'} · {Math.round(100 - w.used)}% left · Resets {date(w.reset)}
      </span>
    ))
  if (agent.left == null) return 'Usage unavailable.'
  return (
    Math.round(agent.left) + '% left at last report' + (agent.reset ? ' · Resets ' + date(agent.reset) : '')
  )
}
function Agents({ detail = false }) {
  const { data, act, show } = useApp()
  return (
    <section className={detail ? '' : 'panel agentbox'}>
      <div className="panelHead line">
        <h2>{detail ? 'Connections' : 'Agents'}</h2>
        <Icon title="Refresh connections" cls="end" onClick={() => act('refresh')}>
          <RefreshCw className={data.checking ? 'spin' : ''} />
        </Icon>
      </div>
      {data.agents.map((a) => (
        <div key={a.name}>
          <button
            className="nsAgent line"
            onClick={() =>
              detail ? !a.ready && a.installed && act('login', { agent: a.name }) : show({ type: 'agents' })
            }
          >
            <Brand name={a.name} />
            {agentName(a.name)}
            <span className={'end line ' + (a.ready ? 'nsGreen' : 'amber')}>
              <i className={'nsDot ' + (a.ready ? '' : 'off')} />
              {a.ready ? 'Connected' : a.installed ? 'Sign in' : 'Not installed'}
            </span>
          </button>
          {detail && (
            <p className="agentDetail">
              {a.version ? 'v' + a.version + ' · ' : ''}
              {a.error ||
                (!a.installed ? (
                  'Install this CLI and restart Orbit.'
                ) : a.ready ? (
                  <AgentUsage agent={a} />
                ) : (
                  'Select Sign in to open the CLI login, then refresh.'
                ))}
            </p>
          )}
        </div>
      ))}
      {!data.agents.length && <p className="pad">Checking connections…</p>}
    </section>
  )
}
function AgentsDialog() {
  return (
    <Modal title="Coding agents">
      <Agents detail />
      <p>
        Orbit uses your local CLI logins. An agent receives the task, its evidence and access to the project
        copy when you start a run. Your plan’s usage limits and any paid overages apply.
      </p>
    </Modal>
  )
}
function FindingRow({ p, f }) {
  const { show, save, s, plan } = useApp()
  const queued = plan.find((t) => t.id === f.id)
  return (
    <div className="finding">
      <div className="line">
        <span className="kind">{f.kind}</span>
        <span className="nsMuted crop" title={f.source}>
          {f.source}
        </span>
        <Icon cls="end" title="Edit finding" onClick={() => show({ type: 'edit', f })}>
          <Pencil />
        </Icon>
        <Icon
          title={f.dismissed ? 'Restore' : 'Dismiss'}
          onClick={() =>
            save({
              dismissed: f.dismissed ? remove(s.dismissed, f.id) : [...s.dismissed, f.id],
              tasks: removeTask(s.tasks, f.id),
            })
          }
        >
          {f.dismissed ? <Undo2 /> : <EyeOff />}
        </Icon>
      </div>
      <div className="line findingText">
        <span>{f.title}</span>
        {!f.dismissed && (
          <Icon
            cls={'end ' + (queued ? 'lit' : 'plus')}
            title={queued ? 'Edit queued task' : 'Queue finding'}
            onClick={() =>
              show({ type: 'task', item: queued || candidate(p, f), index: plan.indexOf(queued) })
            }
          >
            {queued ? <Check /> : <Plus />}
          </Icon>
        )}
      </div>
    </div>
  )
}
const removeTask = (arr, id) => arr.filter((t) => t.id !== id)
function Findings() {
  const { projects, findings, show } = useApp()
  const [q, search] = use(''),
    [kind, filter] = use('All sources'),
    [hide, dismiss] = use(false),
    [max, more] = use(45)
  const groups = projects
    .map((p) => ({
      ...p,
      show: p.findings.filter(
        (f) =>
          f.dismissed === hide &&
          (kind === 'All sources' || f.kind === kind) &&
          (p.name + ' ' + f.source + ' ' + f.title).toLowerCase().includes(q.toLowerCase()),
      ),
    }))
    .filter((p) => p.show.length)
  const count = groups.reduce((n, p) => n + p.show.length, 0)
  let limit = max
  return (
    <section className="panel">
      <div className="line filters">
        <SearchBox value={q} change={search} placeholder="Search findings" />
        <select aria-label="Filter by source" value={kind} onChange={(e) => filter(e.target.value)}>
          {['All sources', ...new Set(findings.map((x) => x.kind))].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button className={'ghost ' + (hide ? 'lit' : '')} onClick={() => dismiss(!hide)}>
          <EyeOff />
          {hide ? 'Show open' : 'Dismissed'}
        </button>
      </div>
      {groups.map((p) => {
        const list = p.show.slice(0, Math.max(0, limit))
        limit -= list.length
        if (!list.length) return null
        return (
          <div key={p.id}>
            <button className="line group" onClick={() => show({ type: 'project', id: p.id })}>
              <ProjectIcon p={p} small />
              {p.name}
              <span className="badge">{p.show.length}</span>
              <ChevronRight className="end" />
            </button>
            {list.map((f) => (
              <FindingRow key={f.id} p={p} f={f} />
            ))}
          </div>
        )
      })}
      {!count && <div className="nsEmpty">No matching findings.</div>}
      {count > max && (
        <footer>
          <button className="text" onClick={() => more(max + 50)}>
            Show more · {count - max} remaining
          </button>
        </footer>
      )}
    </section>
  )
}
function EditFinding() {
  const {
      modal: { f },
      s,
      save,
      close,
    } = useApp(),
    [text, edit] = use(f.title)
  return (
    <Modal title="Edit finding">
      <label>
        {f.source}
        <textarea value={text} rows={6} maxLength={650} onChange={(e) => edit(e.target.value)} />
      </label>
      <p>Edits stay in Orbit. Any task you’ve manually queued keeps its own instructions.</p>
      <footer>
        <button
          className="nsBtn primary"
          disabled={!text.trim()}
          onClick={async () => {
            if (await save({ edit: { id: f.id, text } })) close()
          }}
        >
          Save finding
        </button>
      </footer>
    </Modal>
  )
}
function Project() {
  const {
    projects,
    modal: { id },
    s,
    show,
    save,
    close,
    act,
  } = useApp()
  const idx = projects.findIndex((p) => p.id === id),
    p = projects[idx]
  const [name, rename] = use(p?.name),
    [notes, change] = use(p?.context),
    [rank, prioritize] = use(idx + 1),
    [profile, setProfile] = use(s.projectAgents?.[agentKey(p?.path)] || null),
    [edit, setEdit] = use(false)
  if (!p) return <Modal title="Project unavailable">Refresh your project folders.</Modal>
  const findings = p.findings.filter((f) => !f.dismissed)
  async function submit() {
    if (
      await save({
        meta: { id, name, notes },
        projectAgent: { path: p.path, profile },
        ...(rank !== idx + 1
          ? {
              order: move(
                projects.map((x) => x.id),
                idx,
                rank - 1,
              ),
              manual: true,
            }
          : {}),
      })
    ) {
      setEdit(false)
    }
  }
  return (
    <Modal title={p.name} wide>
      <div className="line nsPath">
        <Folder />
        <span>{p.path}</span>
        <Icon title="Open folder" cls="end" onClick={() => act('open', { id })}>
          <ExternalLink />
        </Icon>
      </div>
      <Permission p={p} />
      {edit ? (
        <>
          <div className="formrow">
            <label>
              Display name
              <input maxLength={80} value={name} onChange={(e) => rename(e.target.value)} />
            </label>
            <label>
              Priority
              <select value={rank} onChange={(e) => prioritize(+e.target.value)}>
                {projects.map((x, i) => (
                  <option key={i} value={i + 1}>
                    #{i + 1}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <ProfileEditor
            title="Project agent"
            value={profile}
            onChange={setProfile}
            inherit={{ label: 'app default', profile: s.agentDefault }}
          />
          <label>
            Instructions for agents
            <textarea
              rows={4}
              maxLength={1200}
              placeholder="Goals, constraints, or files to focus on"
              value={notes}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <div className="line">
            <button className="ghost" onClick={() => setEdit(false)}>
              Cancel
            </button>
            <button className="nsBtn primary end" onClick={submit}>
              Save changes
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="actions line">
            <button
              className="nsBtn"
              onClick={() => {
                setProfile(s.projectAgents?.[agentKey(p.path)] || null)
                setEdit(true)
              }}
            >
              <Pencil />
              Edit project
            </button>
            <button
              disabled={idx === 0}
              className="nsBtn"
              onClick={async () => {
                if (
                  await save({
                    manual: true,
                    order: move(
                      projects.map((x) => x.id),
                      idx,
                      0,
                    ),
                  })
                )
                  prioritize(1)
              }}
            >
              <ArrowUpToLine />
              Make #1
            </button>
            <button
              disabled={p.mode === 'disabled'}
              className="nsBtn primary end"
              onClick={() => show({ type: 'task', project: id })}
            >
              <Plus />
              Add task
            </button>
          </div>
          <p>
            #{idx + 1} in {s.manual ? 'manual' : 'automatic'} order. Active {ago(p.last).toLowerCase()} with{' '}
            {p.files} files indexed, {p.chats.length} recent session{p.chats.length === 1 ? '' : 's'} shown
            and {p.changed} local changes.
          </p>
          <ProfileLine
            profile={profileFor(s, p.path)}
            source={s.projectAgents?.[agentKey(p.path)] ? 'project override' : 'app default'}
          />
          {p.context && <p className="hint">{p.context}</p>}
        </>
      )}
      {p.chats.length > 0 && (
        <details open>
          <summary>Recent requests</summary>
          {p.chats.map((chat, i) => (
            <div className="entry" key={i}>
              <small>
                {chat.agent} · {date(chat.ts)}
              </small>
              <p>{chat.goal}</p>
            </div>
          ))}
        </details>
      )}
      {p.git && (
        <details>
          <summary>
            Git · {p.branch || 'No branch'} ({p.changed} changes)
          </summary>
          {p.commits.map((c) => (
            <p key={c.hash}>
              {c.hash} · {c.subject}
            </p>
          ))}
          {p.changes.map((c) => (
            <div className="entry" key={c.file}>
              {c.status} · {c.file}
            </div>
          ))}
        </details>
      )}
      <details>
        <summary>Recently edited files</summary>
        {p.recent.map((c) => (
          <div className="entry" key={c.file}>
            {c.file} · {ago(c.ts)}
          </div>
        ))}
      </details>
      <details open>
        <summary>{findings.length} open findings</summary>
        {findings.map((f) => (
          <FindingRow key={f.id} p={p} f={f} />
        ))}
      </details>
      <footer>
        <button
          className="ghost"
          onClick={async () => {
            if (await save({ hidden: [...s.hidden, id] })) close()
          }}
        >
          <EyeOff />
          Hide project from sweeps
        </button>
      </footer>
    </Modal>
  )
}

function Task() {
  const { s, projects: all, plan, modal, save, close, toast, act, data } = useApp()
  const projects = all.filter((p) => p.mode !== 'disabled')
  const session = modal.fromSession !== undefined
  const t = modal.item,
    idx = modal.index ?? -1,
    exists = idx >= 0
  const [project, pick] = use(t?.project ?? modal.project ?? projects.find((p) => !p.stale)?.id ?? ''),
    [text, change] = use(t?.text || ''),
    [evidence, setEvidence] = use(t?.evidence || ''),
    [pos, position] = use(exists ? idx : 0),
    [profile, setProfile] = use(t?.profile || null)
  const projectPath = projects.find((p) => p.id === project)?.path
  async function submit(remove = false) {
    const item = {
      ...t,
      id: t?.id || crypto.randomUUID(),
      profile,
      text,
      project,
      ...(session
        ? { evidence }
        : t && t.project !== project
          ? { evidence: '', source: 'Manual', reply: undefined }
          : {}),
    }
    const patch = {}
    if (remove) {
      patch.tasks = removeTask(s.tasks, t.id)
      patch.skip = [...s.skip, t.id]
    } else if (pos !== (exists ? idx : 0)) {
      const all = removeTask(plan, item.id)
      all.splice(pos, 0, item)
      patch.tasks = [...all, ...suspendedPins(s, plan)]
      patch.autoQueue = false
    } else {
      const tasks = removeTask(s.tasks, item.id)
      tasks.splice(pos, 0, item)
      patch.tasks = tasks
    }
    if (await save(patch)) {
      close()
      toast(remove ? 'Removed from queue' : 'Task saved')
    }
  }
  return (
    <Modal title={session ? 'Send to Night Shift' : exists ? 'Edit task' : 'Add task'}>
      {session && (
        <p>
          {t.source}
          {key(modal.fromSession) !== key(projectPath) && ' · ' + (modal.fromSession || 'Unknown folder')}
        </p>
      )}
      <div className="formrow">
        <label>
          Project
          <select value={project} onChange={(e) => pick(e.target.value)}>
            <option value="">{session ? 'Choose project' : 'New project'}</option>
            {projects.map((p) => (
              <option value={p.id} key={p.id} disabled={session && p.stale}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Queue position
          <select value={pos} onChange={(e) => position(+e.target.value)}>
            {Array.from({ length: Math.min(plan.length + (exists ? 0 : 1), maxShiftTasks) }, (_, i) => (
              <option value={i} key={i}>
                #{i + 1}
              </option>
            ))}
          </select>
        </label>
      </div>
      {session &&
        (!projectPath || projects.find((p) => p.id === project)?.stale ? (
          <div className="hint">
            Select an available project. If the folder is missing, check your scan folders and permissions.
            <button className="text" disabled={!!data.progress} onClick={() => act('sweep')}>
              {data.progress ? 'Scanning…' : 'Run sweep'}
            </button>
          </div>
        ) : (
          <p className="nsPath">
            {projectPath} · {permissions[projects.find((p) => p.id === project).mode]}
          </p>
        ))}
      <label>
        Task instructions
        <textarea
          autoFocus
          rows={3}
          value={text}
          maxLength={2000}
          onChange={(e) => change(e.target.value)}
          placeholder="What should the agent do?"
        />
      </label>
      <ProfileEditor
        title="Task agent"
        value={profile}
        onChange={setProfile}
        inherit={{
          label: s.projectAgents?.[agentKey(projectPath)] ? 'project default' : 'app default',
          profile: profileFor(s, projectPath),
        }}
      />
      {session && (
        <label>
          Session context · optional
          <textarea
            rows={4}
            maxLength={1500}
            value={evidence}
            onChange={(e) => setEvidence(e.target.value)}
          />
          <small className="context-help">
            Review this excerpt before sharing it with the selected agent.
          </small>
        </label>
      )}
      {t?.reply && project === t.project && <Reply reply={t.reply} />}
      {!session && t?.evidence && project === t.project && (
        <div className="hint">
          <small>Source · {t.source}</small>
          <p>{t.evidence}</p>
        </div>
      )}
      <p>
        {pos !== (exists ? idx : 0)
          ? 'Setting a position saves this queue in manual order.'
          : t?.auto
            ? 'Saving pins this task ahead of automatic suggestions.'
            : 'Pinned tasks run before automatic suggestions.'}
      </p>
      <footer className="line schedule-footer">
        {exists && (
          <button className="ghost" onClick={() => submit(true)}>
            <Trash2 />
            Remove
          </button>
        )}
        <button
          className="nsBtn primary end"
          disabled={!text.trim() || (session && !projects.some((p) => p.id === project && !p.stale))}
          onClick={() => submit()}
        >
          {exists ? 'Save task' : 'Add to queue'}
        </button>
      </footer>
    </Modal>
  )
}
function SettingsDialog() {
  const { s, save, data, act, show, close, toast } = useApp()
  const [roots, paths] = use(s.roots.join('\n')),
    [ignore, exclude] = use(s.exclude.join('\n')),
    [opts, change] = use({
      agentDefault: s.agentDefault || automatic,
      days: s.days,
      seconds: s.seconds,
      n: s.n,
      codex: s.codex,
      claude: s.claude,
      hidden: s.hidden,
    })
  const put = (k, v) => change({ ...opts, [k]: v })
  const lines = (t) =>
    t
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
  async function submit(run) {
    if (await save({ ...opts, roots: lines(roots), exclude: lines(ignore) })) {
      close()
      if (run) act('sweep')
      else toast('Preferences saved')
    }
  }
  return (
    <Modal title="Workspace settings" wide>
      <ProfileEditor
        title="Default agent"
        value={opts.agentDefault}
        onChange={(v) => put('agentDefault', v)}
      />
      <label>
        Project folders <small>One local folder per line</small>
        <textarea rows={3} value={roots} onChange={(e) => paths(e.target.value)} />
      </label>
      <label>
        Excluded folders
        <textarea
          rows={2}
          value={ignore}
          onChange={(e) => exclude(e.target.value)}
          placeholder="Optional local paths, one per line"
        />
      </label>
      <div className="formrow three">
        <label>
          Sweep budget
          <select value={opts.seconds} onChange={(e) => put('seconds', +e.target.value)}>
            {[30, 60, 120, 300, 600].map((x) => (
              <option key={x} value={x}>
                {x < 60 ? '30 seconds' : x / 60 + ' min'}
              </option>
            ))}
          </select>
        </label>
        <label>
          Session history
          <select value={opts.days} onChange={(e) => put('days', +e.target.value)}>
            {[7, 14, 21, 30, 60, 90].map((n) => (
              <option key={n} value={n}>
                {n} days
              </option>
            ))}
          </select>
        </label>
        <label>
          Auto-fill up to
          <select value={opts.n} onChange={(e) => put('n', +e.target.value)}>
            {Array.from({ length: maxShiftTasks }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1} task{i ? 's' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      {['codex', 'claude'].map((a) => (
        <div className="line preference" key={a}>
          <Brand name={a} />
          {agentName(a)} session excerpts
          <Toggle on={opts[a]} label={agentName(a) + ' sessions'} onClick={() => put(a, !opts[a])} />
        </div>
      ))}
      <p>
        Sweeps stay local. Recent session excerpts are matched by working folder or project name. A sweep ends
        early when it finishes. Auto ranking favors recent activity, repeated sessions, pending changes and
        open findings.
      </p>
      {opts.hidden.length > 0 && (
        <details>
          <summary>Hidden projects ({opts.hidden.length})</summary>
          {opts.hidden.map((id) => (
            <div className="line entry" key={id}>
              {data.scan.projects.find((p) => p.id === id)?.name || id}
              <button className="text end" onClick={() => put('hidden', remove(opts.hidden, id))}>
                Restore
              </button>
            </div>
          ))}
        </details>
      )}
      {s.skip.length > 0 && (
        <button
          className="text"
          onClick={() => {
            save({ skip: [] })
            toast('Suggestions restored')
          }}
        >
          Restore skipped suggestions
        </button>
      )}
      <footer className="line wrap">
        <button className="ghost" onClick={() => act('open', { id: 'store' })}>
          <FolderOpen />
          Data folder
        </button>
        <button className="nsBtn end" onClick={() => submit(false)}>
          Save
        </button>
        <button disabled={!!data.progress} className="nsBtn primary" onClick={() => submit(true)}>
          Save & sweep
        </button>
      </footer>
    </Modal>
  )
}
function exportReport(r, projects, s) {
  const safe = (x) =>
    String(x)
      .replace(/[\r\n]+/g, ' ')
      .replace(/[\\`*_[\]<>#!|]/g, '\\$&')
  const lines = [
    '# Orbit · Night Shift project sweep',
    '',
    new Date(r.finished).toLocaleString(),
    '',
    r.projects +
      ' projects, ' +
      r.files +
      ' files read, ' +
      r.sessions +
      ' recent sessions and ' +
      r.count +
      ' findings.',
    '',
    'Projects are in ' +
      (s.manual ? 'manual' : 'automatic') +
      ' priority order. Session requests may already be complete.',
    '',
  ]
  for (const issue of r.issues) lines.push('- ' + safe(issue))
  projects.forEach((p, i) => {
    lines.push(
      '',
      '## ' + (i + 1) + '. ' + safe(p.name),
      '',
      safe(p.path),
      '',
      p.lang + ' · Last active ' + date(p.last) + ' · ' + p.changed + ' local changes',
      '',
    )
    if (p.context) lines.push(safe(p.context), '')
    if (p.commits.length) lines.push('Last commit · ' + safe(p.commits[0].subject), '')
    if (p.recent.length)
      lines.push(
        'Recently edited · ' +
          p.recent
            .slice(0, 4)
            .map((x) => safe(x.file))
            .join(', '),
        '',
      )
    if (p.chats.length) lines.push('Latest ' + p.chats[0].agent + ' request · ' + safe(p.chats[0].goal), '')
    for (const f of p.findings)
      lines.push(
        '- ' + (f.dismissed ? '[x] Dismissed · ' : '[ ] ') + safe(f.title) + ' (' + safe(f.source) + ')',
      )
    if (!p.findings.length) lines.push('No findings.')
  })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/markdown' }))
  a.download = 'Nightshift-sweep-' + new Date(r.finished).toISOString().slice(0, 10) + '.md'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
function SweepReport() {
  const { modal, data, go, findings, projects, s, show } = useApp(),
    r = modal.report || data.sweeps[0]
  const latest = r.start === data.sweeps[0].start
  return (
    <Modal title="Sweep report">
      <p>
        {date(r.finished)} · Finished in {Math.max(1, Math.round((r.finished - r.start) / 1000))} seconds
      </p>
      <h3>
        {r.count} findings across {r.projects} projects
      </h3>
      <p>
        {r.added} new findings from {r.files.toLocaleString()} files and {r.sessions} matched sessions.
      </p>
      {latest && (
        <>
          <h3>Top priorities</h3>
          {projects.slice(0, 3).map((p) => (
            <button
              key={p.id}
              className="line historyItem"
              onClick={() => show({ type: 'project', id: p.id })}
            >
              <ProjectIcon p={p} />
              <span className="crop">
                <strong>{p.name}</strong>
                <small>
                  {p.changed ? p.changed + ' local changes · ' : ''}
                  {p.recent[0]?.file || p.commits[0]?.subject || p.lang}
                </small>
              </span>
              <ChevronRight className="end" />
            </button>
          ))}
        </>
      )}
      {latest && (
        <details>
          <summary>Findings by source</summary>
          {[...new Set(findings.map((f) => f.kind))].map((k) => (
            <div className="line entry" key={k}>
              {k}
              <strong className="end">{findings.filter((f) => f.kind === k).length}</strong>
            </div>
          ))}
        </details>
      )}
      {r.issues.length > 0 && (
        <div className="hint">
          <h3>Coverage notes</h3>
          {r.issues.map((i, k) => (
            <p key={k}>{i}</p>
          ))}
        </div>
      )}
      <p>
        Session excerpts and checklist items are leads. Check the original source to confirm the work is still
        open.
      </p>
      <footer>
        {latest && (
          <button
            className="nsBtn"
            title="Includes local paths and session excerpts"
            onClick={() => exportReport(r, projects, s)}
          >
            <Download />
            Save Markdown
          </button>
        )}
        <button className="nsBtn primary" onClick={() => go('Findings')}>
          Browse current findings
          <ChevronRight />
        </button>
      </footer>
    </Modal>
  )
}
function Review() {
  const { data, plan, projects, act, show, active, continuous, setContinuous } = useApp()
  const [selection, choose] = use(null),
    [version, setVersion] = use(data.version),
    [picking, setPicking] = use(false),
    [approved, approve] = use(false),
    [until, setUntil] = use('07:00'),
    [reviewTime] = use(Date.now),
    [taskLimit, setTaskLimit] = use(Math.max(12, plan.length)),
    [minutes, duration] = use(120),
    [limit, cap] = use(45),
    [reserve, keep] = use(15),
    [at, time] = use(''),
    [busy, pending] = use(false)
  const ready = data.agents.filter((a) => a.ready).map((a) => a.name)
  const allowed = projects.filter((p) => p.mode === 'autonomous' && !p.stale)
  const settings = data.settings
  const assignments = plan.map((t) => profileFor(settings, projects.find((p) => p.id === t.project)?.path, t))
  const routes = assignments.concat(continuous ? allowed.map((p) => profileFor(settings, p.path)) : [])
  const chosen = selection
    ? selection.filter((a) => ready.includes(a))
    : ready.filter((a) => routes.some((r) => accepts(r, [a])))
  const unavailable = assignments.find((r) => !accepts(r, chosen))
  const needsApproval = plan.filter((t) => projects.find((p) => p.id === t.project)?.mode === 'approval')
  const limits = useOrbit().data.limits
  const missing = chosen.filter((name) => !limits?.[name]?.some((w) => w.reset > Date.now()))
  const low = chosen.filter((name) =>
    limits?.[name]?.some((w) => w.reset > Date.now() && 100 - w.used <= reserve),
  )
  let timing,
    problem = ''
  if (continuous) {
    try {
      timing = shiftWindow(at, until, reviewTime)
    } catch (e) {
      problem = e.message
    }
    if (!at && low.length)
      problem =
        low.map(agentName).join(' and ') +
        ' already at the reserve. Choose another agent, adjust the reserve or schedule a later start.'
    if (!allowed.length)
      problem = 'Set at least one project to Autonomous for refills, or switch off Continuous Night Shift.'
    if (!Number.isInteger(taskLimit) || taskLimit < plan.length || taskLimit > maxShiftTasks)
      problem = 'Set a total task limit between ' + plan.length + ' and ' + maxShiftTasks + '.'
  }
  if (
    !Number.isInteger(reserve) ||
    reserve < 0 ||
    reserve > 99 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 720 ||
    (!continuous && (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440))
  )
    problem = 'Check the time and reserve limits.'
  if (unavailable)
    problem =
      'Select ' + providerNames[unavailable.provider] + ' or change the assigned task in the queue first.'
  const changed = version !== data.version
  async function start() {
    if (busy || changed || problem || (needsApproval.length && !approved)) return
    pending(true)
    const d = await act('start', {
      version,
      preview: plan,
      options: {
        agents: chosen,
        minutes,
        limit,
        reserve,
        at,
        approved,
        continuous,
        ...(continuous
          ? {
              until,
              taskLimit,
              allowed: allowed.map((p) => p.id),
              wakeAt: timing.wakeAt,
              startAt: timing.startAt,
            }
          : {}),
      },
    })
    pending(false)
    if (d?.started) {
      setContinuous(false)
      await act('state')
      show({ type: 'run', id: d.started })
    }
  }
  if (picking)
    return (
      <Suggestions
        back={() => setPicking(false)}
        onAdded={(revision, count) => {
          setVersion(revision)
          approve(false)
          setTaskLimit((value) => Math.max(value, count))
          setPicking(false)
        }}
      />
    )
  return (
    <Modal title="Review run" wide>
      <div className={'review-strip' + (continuous ? ' selected' : '')}>
        <div className="line">
          <Moon size={16} />
          Continuous Night Shift
          <Toggle label="Continuous Night Shift" on={continuous} onClick={() => setContinuous(!continuous)} />
        </div>
        {continuous ? (
          <>
            <p>
              After this queue finishes, Orbit checks for new work only in the autonomous projects below. Each
              batch gets fresh, separate copies of the original files.
            </p>
            <div className="allowed-projects">
              {allowed.map((p) => (
                <span key={p.id}>
                  {p.name} · {profileLabel(profileFor(settings, p.path))}
                  {!accepts(profileFor(settings, p.path), chosen) ? ' (excluded)' : ''}
                </span>
              ))}
            </div>
          </>
        ) : (
          <p>Run the listed tasks once. Stop when the queue is finished.</p>
        )}
      </div>
      <div className="line wrap">
        <h3>
          {continuous ? 'First batch' : 'Run queue'} · {plan.length} {plan.length === 1 ? 'task' : 'tasks'}
        </h3>
        <button
          className="nsBtn end suggest-review"
          disabled={changed || busy}
          onClick={() => setPicking(true)}
        >
          <Sparkles size={15} />
          Suggest tasks
        </button>
      </div>
      <ol className="preview">
        {plan.map((t, i) => {
          const p = projects.find((x) => x.id === t.project)
          return (
            <li key={i}>
              <strong>{p?.name || 'New project'}</strong>{' '}
              {p && <small className={'review-mode mode-' + p.mode}>{permissions[p.mode]}</small>}
              <p>{t.text}</p>
              <ProfileLine
                profile={assignments[i]}
                source={
                  t.profile
                    ? 'task override'
                    : settings.projectAgents?.[agentKey(p?.path)]
                      ? 'project default'
                      : 'app default'
                }
              />
              {(t.evidence || t.reply || p?.context) && (
                <details>
                  <summary>Context sent to agents</summary>
                  <p>{p?.context}</p>
                  <p>{t.evidence}</p>
                  {t.reply && <Reply reply={t.reply} />}
                </details>
              )}
            </li>
          )
        })}
      </ol>
      {!!needsApproval.length && (
        <label className="approval-check">
          <input type="checkbox" checked={approved} onChange={(e) => approve(e.target.checked)} />I approve
          the {needsApproval.length} listed {needsApproval.length === 1 ? 'task' : 'tasks'} marked “Approval
          required”.
        </label>
      )}
      <h3>Use agents</h3>
      <p>Auto can use any selected agent. Assigned tasks stay with their chosen provider.</p>
      <div className="line wrap">
        {data.agents.map((a) => (
          <button
            key={a.name}
            className={'nsBtn ' + (chosen.includes(a.name) ? 'checked' : '')}
            disabled={!a.ready}
            onClick={() => choose(chosen.includes(a.name) ? remove(chosen, a.name) : [...chosen, a.name])}
          >
            <Brand name={a.name} />
            {agentName(a.name)}
            {chosen.includes(a.name) ? <Check /> : a.ready ? '' : ' · Offline'}
          </button>
        ))}
        <button className="text end" onClick={() => show({ type: 'agents' })}>
          Manage
        </button>
      </div>
      <div className="formrow">
        <label>
          Start
          <select
            value={at ? 'later' : 'now'}
            onChange={(e) => time(e.target.value === 'now' ? '' : '23:00')}
          >
            <option value="now">Now</option>
            <option value="later">Later today or tomorrow</option>
          </select>
        </label>
        {at && (
          <label>
            Next local time
            <input type="time" value={at} onChange={(e) => time(e.target.value)} />
          </label>
        )}
        {continuous ? (
          <label>
            Wake-up time
            <input type="time" value={until} onChange={(e) => setUntil(e.target.value)} />
          </label>
        ) : (
          <label>
            Duration (min)
            <input
              type="number"
              min="1"
              max="1440"
              value={minutes || ''}
              onChange={(e) => duration(+e.target.value)}
            />
          </label>
        )}
      </div>
      <div className="formrow">
        <label>
          Minutes per agent turn
          <input type="number" min="1" max="720" value={limit || ''} onChange={(e) => cap(+e.target.value)} />
        </label>
        <label>
          {continuous ? 'Usage reserve (%)' : 'Codex reserve (%)'}
          <input type="number" min="0" max="99" value={reserve} onChange={(e) => keep(+e.target.value)} />
        </label>
      </div>
      {continuous && (
        <>
          <div className="formrow">
            <label>
              Total task limit
              <input
                type="number"
                value={taskLimit || ''}
                min={Math.max(1, plan.length)}
                max={maxShiftTasks}
                onChange={(e) => setTaskLimit(+e.target.value)}
              />
            </label>
            <div className="shift-end">
              {timing && (
                <>
                  <b>
                    {date(timing.startAt)} → {date(timing.wakeAt)}
                  </b>
                  <small>Local time · includes the first batch</small>
                </>
              )}
            </div>
          </div>
          <p>
            Stop at wake-up, at the task limit, when a selected account reports hitting its reserve, or when
            no work remains. Blocked tasks wait for review while other ready tasks continue.
          </p>
          {!!missing.length && (
            <p className="warning">
              No current usage reading for {missing.map(agentName).join(' or ')}. Orbit can only enforce the
              reserve when usage is reported.
            </p>
          )}
        </>
      )}
      <div className="hint">
        <strong>Review before starting</strong>
        <p>
          Orbit prepares the first project copies now. Agents process the tasks and files through your
          signed-in accounts. Use trusted projects only. File filters and reported usage reserves can miss
          sensitive data or overages. Claude has file tools only. Codex can run sandboxed commands.
        </p>
        <p>
          Results stay in a separate working folder for review. Keep this PC awake and plugged in. You can
          close the window while Orbit runs in the background.
        </p>
      </div>
      {changed && (
        <p className="warning">
          The queue changed. Close this review and reopen it to confirm the updated tasks.
        </p>
      )}
      {problem && <p className="warning">{problem}</p>}
      {!data.engine && <p className="warning">Local engine is missing.</p>}
      <footer className="line">
        <button
          className="nsBtn primary end"
          onClick={start}
          disabled={
            changed ||
            !plan.length ||
            busy ||
            !chosen.length ||
            !data.engine ||
            !!active ||
            !!problem ||
            (!!needsApproval.length && !approved)
          }
        >
          <Play />
          {at ? 'Schedule run' : 'Start run'}
        </button>
      </footer>
    </Modal>
  )
}
function HistoryPage() {
  const { data, show, go } = useApp()
  return (
    <>
      <div className="pageTitle">
        <h1>Run history</h1>
        <p>Track agent work and revisit previous sweeps.</p>
      </div>
      <section className="panel history">
        <div className="panelHead">
          <h2>Agent runs</h2>
        </div>
        {data.scheduleLog
          ?.filter((l) => l.status !== 'Started')
          .slice(0, 7)
          .map((l) => (
            <div className="historyItem" key={l.key}>
              <CalendarClock />
              <span className="crop">
                <strong>Recurring Night Shift · {date(l.startAt)}</strong>
                <small>{l.reason || 'Checking projects and agent availability…'}</small>
              </span>
              <span className="end">{l.status}</span>
            </div>
          ))}
        {!data.runs.length && !data.scheduleLog?.length && (
          <div className="nsEmpty">
            <Moon />
            Your first run will appear here.
            <button className="text" onClick={() => go('Projects')}>
              Review your queue
            </button>
          </div>
        )}
        {data.runs.map((r) => (
          <button className="historyItem" key={r.id} onClick={() => show({ type: 'run', id: r.id })}>
            <Play />
            <span className="crop">
              <strong>
                {r.options.recurring ? 'Recurring · ' : ''}
                {r.first}
              </strong>
              <small>
                {date(r.started)} ·{' '}
                {r.options.continuous ? 'Continuous · ' + (r.done || 0) + ' completed · ' : ''}
                {r.count} tasks · {r.options.agents.map(agentName).join(', ')}
                {r.reason ? ' · ' + r.reason : ''}
              </small>
            </span>
            <span className="end">{r.status}</span>
            <ChevronRight />
          </button>
        ))}
      </section>
      <section className="panel history">
        <div className="panelHead">
          <h2>Project sweeps</h2>
        </div>
        {data.sweeps.map((r) => (
          <button className="historyItem" key={r.start} onClick={() => show({ type: 'report', report: r })}>
            <ScanLine />
            <span>
              <strong>{date(r.finished)}</strong>
              <small>
                {r.projects} projects · {r.count} findings
              </small>
            </span>
            <span className="end">{Math.max(1, Math.round((r.finished - r.start) / 1000))}s</span>
            <ChevronRight />
          </button>
        ))}
      </section>
    </>
  )
}
function Reply({ reply }) {
  return (
    <div className="hint">
      <strong>Your decision</strong>
      <p>{reply.answer}</p>
      <details>
        <summary>Earlier question and progress</summary>
        <pre>
          {reply.question}
          {'\n'}
          {reply.progress}
        </pre>
      </details>
    </div>
  )
}
function Answer({ task, current, index }) {
  const { act, data, toast } = useApp()
  const [answer, set] = use('')
  const [busy, setBusy] = use(false)
  const saved = current.answers?.[index]
  async function submit() {
    setBusy(true)
    const result = await act('answer', { id: current.id, index, answer, version: data.version })
    if (result) toast('Answer saved and task pinned to the queue')
    setBusy(false)
  }
  return (
    <div className="hint">
      <strong>{saved ? 'Requeued with your answer' : 'Agent needs your input'}</strong>
      <pre>{task.questions || task.note || 'Waiting for your decision'}</pre>
      {saved ? (
        <p>{saved}</p>
      ) : (
        <>
          <label>
            Your answer
            <textarea
              maxLength={1500}
              rows={3}
              value={answer}
              onChange={(e) => set(e.target.value)}
              placeholder="Include the question numbers if there are several."
            />
          </label>
          <p>
            The next attempt uses a fresh project copy with your decision and earlier notes. Review any
            partial changes separately.
          </p>
          <button className="nsBtn primary" disabled={!answer.trim() || busy} onClick={submit}>
            Requeue with answer
          </button>
        </>
      )}
    </div>
  )
}

function PatchDiff({ preview }) {
  return (
    <>
      <ul className="diff-files">
        {preview.files.map((f) => (
          <li key={f.name}>
            <span>{f.name}</span>
            {f.add === '-' ? (
              <small>Binary</small>
            ) : (
              <b>
                <ins>+{f.add}</ins> <del>−{f.del}</del>
              </b>
            )}
          </li>
        ))}
      </ul>
      {preview.diff && (
        <pre className="diff" tabIndex={0} aria-label="Patch diff">
          {preview.diff.split('\n').map((line, i) => (
            <span
              key={i}
              className={
                /^diff --git |^@@/.test(line)
                  ? 'hunk'
                  : line.startsWith('+')
                    ? 'addition'
                    : line.startsWith('-')
                      ? 'deletion'
                      : ''
              }
            >
              {line}
              {'\n'}
            </span>
          ))}
        </pre>
      )}
    </>
  )
}

function PatchReview({ current, index, row, item, download }) {
  const { act, toast } = useApp()
  const id = current.id
  const [preview, set] = use(null)
  const [busy, pending] = use(false)
  const [confirm, ask] = use(false)
  const [error, fail] = use('')
  const decision = current.decisions?.[index]
  async function check() {
    pending(true)
    ask(false)
    fail('')
    set(null)
    try {
      set(await api('preview', { id, index }))
    } catch (e) {
      fail(e.message)
    } finally {
      pending(false)
    }
  }
  async function decide(choice) {
    pending(true)
    const ok = await act('decide', { id, index, choice, hash: preview?.hash })
    if (ok)
      toast(
        choice === 'apply'
          ? 'Applied to the working folder'
          : choice === 'discard'
            ? 'Discarded. The original result is still available.'
            : 'Patch restored',
      )
    ask(false)
    set(null)
    pending(false)
  }
  if (row && !row.files.length && !row.unavailable) return <p>No file changes found.</p>
  const overlaps = row?.overlaps.filter((i) => current.decisions?.[i] !== 'Discarded')
  return (
    <section className="file-review">
      <div className="line actions">
        {decision ? (
          <strong>{decision}</strong>
        ) : (
          <button className="nsBtn" disabled={busy} onClick={check}>
            <Code2 />
            {busy ? 'Working…' : preview ? 'Recheck changes' : 'Review patch'}
          </button>
        )}
        <button className="text" onClick={() => download(index)}>
          <Download />
          Export Git patch
        </button>
        {decision === 'Discarded' && (
          <button className="text" disabled={busy} onClick={() => decide('restore')}>
            Restore
          </button>
        )}
      </div>
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      {!decision && !!overlaps?.length && (
        <p className="warning">
          Also edited by {overlaps.map((i) => 'task ' + (i + 1)).join(', ')}. Review shared files together.
        </p>
      )}
      {preview && !decision && (
        <>
          <p className="nsPath">{item.path}</p>
          <PatchDiff preview={preview} />
          {preview.issue ? (
            <p className="warning" role="alert">
              {preview.issue}
            </p>
          ) : (
            <p className="nsGreen">
              {confirm
                ? 'Apply all listed changes to your original working folder? This won’t stage or commit them.'
                : 'Applies cleanly to the current folder.'}
            </p>
          )}
          <div className="line actions">
            {confirm ? (
              <button className="ghost" disabled={busy} onClick={() => ask(false)}>
                Cancel
              </button>
            ) : (
              <button className="ghost" disabled={busy} onClick={() => decide('discard')}>
                <Trash2 />
                Discard patch
              </button>
            )}
            {!preview.issue && (
              <button
                className="nsBtn primary end"
                disabled={busy}
                onClick={() => (confirm ? decide('apply') : ask(true))}
              >
                {confirm ? 'Confirm apply' : 'Apply patch'}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  )
}

function BulkReview() {
  const {
    modal: { id, items },
    show,
    act,
  } = useApp()
  const [patches, setPatches] = use(null)
  const [selected, select] = use(null)
  const [expanded, expand] = use(null)
  const [error, fail] = use('')
  const [busy, setBusy] = use(false)
  const [result, setResult] = use(null)
  const [attempt, retry] = use(0)
  const back = () => show({ type: 'run', id })
  useEffect(() => {
    let active = true
    setPatches(null)
    fail('')
    expand(null)
    api('previewAll', { id })
      .then((rows) => {
        if (!active) return
        const eligible = rows.filter((p) => !p.issue).map((p) => p.index)
        select((previous) => (previous === null ? eligible : previous.filter((i) => eligible.includes(i))))
        setPatches(rows)
      })
      .catch((e) => {
        if (active) fail(e.message)
      })
    return () => {
      active = false
    }
  }, [id, attempt])

  const chosen = patches?.filter((p) => !p.issue && selected.includes(p.index)) || []
  const files = chosen.reduce((sum, p) => sum + p.files.length, 0)
  const folders = new Set(chosen.map((p) => items[p.index].path)).size
  const count = chosen.length
  const skipped = patches?.filter((p) => p.issue).length
  async function apply() {
    if (!count || busy) return
    setBusy(true)
    const selection = chosen.map(({ index, hash }) => ({ index, hash }))
    const response = await act('applySelected', { id, selection }, fail)
    if (response) setResult(response.result)
    setBusy(false)
  }
  return (
    <Modal title="Review all patches" wide back={back} locked={busy}>
      {result ? (
        <section role="status">
          <h3>
            {result.applied.length} of {count} {count === 1 ? 'patch' : 'patches'} applied
          </h3>
          {result.error && <p className="warning">{result.error}</p>}
          {result.applied.map((i) => (
            <p key={i}>
              ✓ Task {i + 1} · {items[i].name} · {items[i].text.slice(0, 90)}
            </p>
          ))}
          <p>
            Check your working folders and run tests before committing. Orbit hasn’t staged or pushed
            anything.
          </p>
          <button className="nsBtn primary" onClick={back}>
            Back to run
          </button>
        </section>
      ) : error ? (
        <>
          <p role="alert" className="warning">
            {error}
          </p>
          <button className="nsBtn" onClick={() => retry((n) => n + 1)}>
            Recheck patches
          </button>
        </>
      ) : !patches ? (
        <p role="status">Checking patches against your current files…</p>
      ) : (
        <section className="bulk-review">
          <div className="line actions">
            <strong aria-live="polite">
              {count} of {patches.length} selected · {files} {files === 1 ? 'file' : 'files'}
            </strong>
            {patches.length > skipped && (
              <button
                className="text end"
                disabled={busy}
                onClick={() => select(count ? [] : patches.filter((p) => !p.issue).map((p) => p.index))}
              >
                {count ? 'Clear selection' : 'Select all eligible'}
              </button>
            )}
          </div>
          <p>
            Expand a task to check its diff. Confirming updates the selected working folders. Nothing is
            committed or pushed.
          </p>
          {!!skipped && (
            <p className="warning">
              {skipped} {skipped === 1 ? 'patch needs' : 'patches need'} individual review in Run details.
            </p>
          )}
          {patches.map((p) => {
            const i = p.index,
              item = items[i]
            return (
              <div key={i} className="bulk-entry">
                <div className="bulk-row">
                  <input
                    type="checkbox"
                    aria-label={'Select task ' + (i + 1)}
                    disabled={busy || !!p.issue}
                    checked={selected.includes(i)}
                    onChange={(e) => select(e.target.checked ? [...selected, i] : remove(selected, i))}
                  />
                  <div>
                    <strong>
                      Task {i + 1} · {item.name}
                    </strong>
                    <p>{item.text}</p>
                    <small>{item.path}</small>
                    {p.issue ? (
                      <p className="amber">{p.issue}</p>
                    ) : (
                      <small className={p.tests === 'Failures reported' ? 'amber' : ''}>
                        Tests · {p.tests} (agent report)
                      </small>
                    )}
                  </div>
                  {!p.issue && (
                    <button
                      className="text"
                      aria-expanded={expanded === i}
                      onClick={() => expand(expanded === i ? null : i)}
                    >
                      {expanded === i
                        ? 'Hide diff'
                        : p.files.length + (p.files.length === 1 ? ' file' : ' files')}{' '}
                      <ChevronDown />
                    </button>
                  )}
                </div>
                {expanded === i && <PatchDiff preview={p} />}
              </div>
            )
          })}
          <footer className="line actions">
            <button className="ghost" onClick={back} disabled={busy}>
              Back to run
            </button>
            {count > 0 && (
              <small className="end">
                {folders} {folders === 1 ? 'folder' : 'folders'}
              </small>
            )}
            <button className="nsBtn primary" disabled={!count || busy} onClick={apply}>
              {busy
                ? 'Checking and applying…'
                : count && count === patches.length
                  ? 'Apply all patches (' + count + ')'
                  : 'Apply selected (' + count + ')'}
            </button>
          </footer>
        </section>
      )}
    </Modal>
  )
}

function Run() {
  const {
      modal: { id },
      act,
      show,
      toast,
      data,
    } = useApp(),
    [r, set] = use(),
    [inspection, inspect] = use(),
    [problem, fail] = use('')
  const current = data.runs.find((x) => x.id === id)
  const pending = inspection?.rows.filter((row, i) => row.files.length && !current?.decisions?.[i]).length
  useEffect(() => {
    if (!current?.finished) return
    let ignore = false
    api('inspection', { id })
      .then((v) => {
        if (!ignore) inspect(v)
      })
      .catch((e) => {
        if (!ignore) fail(e.message)
      })
    return () => {
      ignore = true
    }
  }, [id, current?.finished])
  useEffect(() => {
    let done = false
    const get = () =>
      api('report', { id })
        .then((x) => !done && set(x))
        .catch((e) => {
          if (!done) fail(e.message)
        })
    get()
    if (current?.finished)
      return () => {
        done = true
      }
    const t = setInterval(get, 2200)
    return () => {
      done = true
      clearInterval(t)
    }
  }, [id, current?.finished])
  async function download(index) {
    try {
      const blob = await api('patch', { id, index })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = 'nightshift-' + id + '-' + index + '.patch'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    } catch (e) {
      toast(e.message)
    }
  }
  return (
    <Modal title="Run details" wide>
      {problem && (
        <p className="warning" role="alert">
          {problem}
        </p>
      )}
      {!r && !problem && <p>Opening results…</p>}
      {r && (
        <>
          <div className="line actions">
            <h3>{r.status}</h3>
            {current?.finished &&
              (current.reviewed ? (
                <small>Reviewed</small>
              ) : (
                <button
                  className="text"
                  onClick={async () => {
                    if (await act('reviewed', { id })) toast('Reviewed. Results stay in Run history.')
                  }}
                >
                  <Check />
                  Mark reviewed
                </button>
              ))}
            <button className="nsBtn end" onClick={() => act('open', { id })}>
              <FolderOpen />
              Results
            </button>
            {!current?.finished && (
              <button
                className="nsBtn"
                disabled={r.status === 'Stopping'}
                onClick={() => act('stop', { id })}
              >
                <Square />
                Stop run
              </button>
            )}
          </div>
          <p>
            {r.options.agents.map(agentName).join(' + ')} · {r.options.minutes} min
            {r.options.at ? ' · Scheduled for ' + r.options.at : ''}
          </p>
          {r.options.continuous && (
            <div className="continuous-card selected">
              <div className="line">
                <Moon size={16} /> {r.options.recurring ? 'Recurring Night Shift' : 'Continuous Night Shift'}
              </div>
              <small>
                {r.done || 0} completed · {r.items.length} of {r.options.taskLimit} tasks queued · Wake{' '}
                {date(r.options.wakeAt)} · Reserve {r.options.reserve}%
              </small>
              <progress aria-label="Continuous task progress" value={r.done || 0} max={r.options.taskLimit} />
            </div>
          )}
          {!r.options.continuous && (
            <p>
              {r.tasks.filter((t) => t?.status === 'done').length} of {r.items.length} completed
            </p>
          )}
          {r.reason && (
            <p className="hint" role="status">
              {r.reason}
            </p>
          )}
          {current?.finished &&
            (pending > 0 ? (
              <div className="line actions bulk-start">
                <strong>
                  {pending} {pending === 1 ? 'patch' : 'patches'} to review
                </strong>
                <button
                  className="nsBtn primary end"
                  onClick={() => show({ type: 'bulk', id, items: r.items })}
                >
                  <Layers /> Review all patches
                </button>
              </div>
            ) : !inspection && !problem ? (
              <p role="status">Checking for patches…</p>
            ) : null)}
          {r.items.map((item, i) => {
            const t = r.tasks[i]
            const row = inspection?.rows[i]
            const decision = current?.decisions?.[i]
            const question = t && (t.status === 'waiting' || t.questions?.trim())
            return (
              <details key={item.id} className="result-task">
                <summary>
                  {i + 1}. {item.name} ·{' '}
                  {current?.answers?.[i]
                    ? 'Requeued'
                    : t?.status || (current?.finished ? 'No report' : r.status)}
                  {t?.batch ? ' · Batch ' + t.batch : ''}
                  {decision
                    ? ' · ' + decision
                    : row?.files.length
                      ? ' · ' + row.files.length + (row.files.length === 1 ? ' file' : ' files')
                      : ''}
                  {!!row?.overlaps.some((n) => current.decisions?.[n] !== 'Discarded') &&
                    decision !== 'Discarded' && <span className="amber"> · Shared files</span>}
                  <small>{item.text.slice(0, 140)}</small>
                </summary>
                {item.text.length > 140 && <p>{item.text}</p>}
                {item.reply && <Reply reply={item.reply} />}
                {item.assignment && (
                  <ProfileLine profile={item.assignment} source={t?.agents?.map(agentName).join(' + ')} />
                )}
                {t && (
                  <>
                    {question && current?.finished ? (
                      <Answer current={current} index={i} task={t} />
                    ) : (
                      t.questions && <pre>{t.questions}</pre>
                    )}
                    {row && <p>Tests · {row.tests} (agent report)</p>}
                    {t.done && <pre>{t.done}</pre>}
                    {t.note && <p>{t.note}</p>}
                    {item.project && current?.finished && t.dir && (
                      <PatchReview current={current} index={i} item={item} row={row} download={download} />
                    )}
                    {(t.spec || t.notes) && (
                      <details>
                        <summary>Plan and progress notes</summary>
                        {t.spec && <pre>{t.spec}</pre>}
                        {t.notes && <pre>{t.notes}</pre>}
                      </details>
                    )}
                  </>
                )}
              </details>
            )
          })}
          {r.report && (
            <details>
              <summary>Run report</summary>
              <pre>{r.report}</pre>
            </details>
          )}
          <details open={!r.report}>
            <summary>Activity log</summary>
            <pre>{r.log || 'Starting…'}</pre>
          </details>
        </>
      )}
    </Modal>
  )
}
