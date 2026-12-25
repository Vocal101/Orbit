import { ProfileSettings, ProfileEditor } from './profile'
import { automatic, profileFor, agentKey } from '../nightshift/lib/profiles.mjs'
import { WakeButton, WakeDialog } from './wake'
import { Portrait } from './office'
import { useEffect, useState, useRef, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Search,
  Plus,
  LayoutGrid,
  SquareTerminal,
  Bot,
  Folder,
  FolderOpen,
  ChartNoAxesCombined,
  MoonStar,
  Settings2,
  ChevronRight,
  ChevronDown,
  ChevronsUpDown,
  ArrowUpRight,
  ArrowRight,
  ExternalLink,
  RefreshCw,
  Clock3,
  GitBranch,
  GitFork,
  Check,
  CheckCircle2,
  FileCode2,
  Terminal,
  Link2,
  Circle,
  PanelLeft,
  PanelLeftClose,
  History,
  Activity,
  Bell,
  Menu,
  Boxes,
  Copy,
  Pin,
  PinOff,
  X,
  Power,
  Database,
  Layers,
  Monitor,
} from 'lucide-react'
import {
  C,
  useApp,
  dayKey,
  days,
  full,
  base,
  key,
  total,
  tokens,
  api,
  date,
  clock,
  ago,
  duration,
  count,
  PanelHead,
  Select,
  Dialog,
  Source,
  Logo,
  Status,
  Empty,
  SessionRow,
  TaskState,
} from './shared'
import { Night, NightCard } from './night'
import { Scene } from './scenes'
import { Crew, ScenePicker, SceneSettings } from './crew'
import { stats, Chart, Providers, Usage, Limits, Hook, ResetReminders } from './usage'
import './style.css'

const pages = {
  Overview: LayoutGrid,
  Sessions: SquareTerminal,
  'Sub-agents': Bot,
  Projects: Folder,
  Usage: ChartNoAxesCombined,
  'Night Shift': MoonStar,
}
const colors = ['#a68bff', '#fa9970', '#62d2ba', '#73adff', '#f0c364', '#f183bc']
const running = (s) => s.status === 'Running' || s.status === 'Waiting'
const recent = (a, b) => Number(running(b)) - Number(running(a)) || b.updated - a.updated
const match = (s, q) =>
  [s.title, s.project, s.model, s.provider, s.nickname, s.branch, s.cwd, s.role]
    .join(' ')
    .toLowerCase()
    .includes(q.toLowerCase().trim())
function prepare(data, pins) {
  const providers = Object.fromEntries(
    data.providers.map((p, i) => [p.id, { ...p, color: colors[i % colors.length] }]),
  )
  const roots = new Map(),
    map = new Map(),
    children = {},
    lookup = {}
  for (const p of [...data.night.projects, ...data.projects]) if (p.path) roots.set(key(p.path), p)
  const sorted = [...roots.keys()].filter((k) => k !== key(data.home)).sort((a, b) => b.length - a.length)
  function project(cwd) {
    const k = key(cwd),
      id = roots.has(k) ? k : sorted.find((root) => k.startsWith(root + '\\')) || k
    const p = roots.get(id)
    if (!map.has(id))
      map.set(id, {
        id,
        name: id === key(data.home) ? 'Home' : p?.name || base(cwd),
        path: p?.path || cwd,
        sessions: [],
        updated: 0,
        pinned: pins.includes(id),
      })
    return map.get(id)
  }
  const all = data.sessions
    .filter((s) => s.title !== 'Guardian review')
    .map((s) => {
      const p = project(s.cwd)
      const row = { ...s, project: p.name, projectId: p.id }
      p.sessions.push(row)
      p.updated = Math.max(s.updated, p.updated)
      if (s.parent) (children[s.parent] ??= []).push(row)
      lookup[s.id] = row
      return row
    })
    .sort(recent)
  for (const p of roots.values()) project(p.path)
  for (const p of map.values()) p.sessions.sort(recent)
  const projects = [...map.values()].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated || a.name.localeCompare(b.name),
  )
  return {
    all,
    providers,
    projects,
    lookup,
    children,
    sessions: all.filter((s) => !s.parent),
    agents: all.filter((s) => s.parent),
  }
}
function Sidebar() {
  const { data, page, go, modal, sessions, agents, providers, collapsed, collapse, menu, toggleMenu } =
    useApp()
  const counts = {
    Sessions: sessions.filter((s) => s.live).length,
    'Sub-agents': agents.filter(running).length,
  }
  return (
    <>
      {menu && <button aria-label="Close navigation" className="veil" onClick={() => toggleMenu(false)} />}
      <aside className={menu ? 'visible' : ''}>
        <div className="brand">
          <button className="word" onClick={() => go('Overview')}>
            <img src="/icon.png" alt="" />
            Orbit
          </button>
          <button className="icon collapse" aria-label="Toggle sidebar" onClick={() => collapse(!collapsed)}>
            <PanelLeft size={17} />
          </button>
        </div>
        <button className="search" onClick={() => modal({ type: 'search' })}>
          <Search size={16} />
          <span>Search</span>
          <kbd>Ctrl K</kbd>
        </button>
        <nav>
          {Object.entries(pages).map(([name, Icon]) => (
            <button
              title={name}
              className={page === name ? 'active' : ''}
              key={name}
              onClick={() => go(name)}
            >
              <Icon size={18} />
              <span>{name}</span>
              {!!counts[name] && <small>{counts[name]}</small>}
            </button>
          ))}
        </nav>
        <div className="sidegroup">
          <div className="sidetitle">
            <span>Providers</span>
            <button className="icon" aria-label="Add provider" onClick={() => modal({ type: 'add' })}>
              <Plus size={16} />
            </button>
          </div>
          {Object.values(providers).map((p) => (
            <button
              className="sprovider"
              key={p.id}
              title={p.name}
              onClick={() => modal({ type: 'provider', id: p.id })}
            >
              <Logo id={p.id} size={19} />
              <span>{p.name}</span>
              <i
                title="Local data"
                className={data.sessions.some((s) => s.provider === p.id) ? 'dot' : 'dot gray'}
              />
            </button>
          ))}
        </div>
        <div className="bottom">
          <button
            className={page === 'Settings' ? 'active' : ''}
            title="Settings"
            onClick={() => go('Settings')}
          >
            <Settings2 size={18} />
            <span>Settings</span>
          </button>
          <button className="profile" onClick={() => go('Settings')}>
            <b>{data.user[0].toUpperCase()}</b>
            <span>
              {data.user}
              <small>Local workspace</small>
            </span>
            <ChevronsUpDown size={15} />
          </button>
        </div>
      </aside>
    </>
  )
}
function ProjectRow({ p }) {
  const { modal } = useApp()
  const active = p.sessions.filter(running).length
  const ids = [...new Set(p.sessions.map((s) => s.provider))]
  return (
    <button className="item projectrow" title={p.path} onClick={() => modal({ type: 'project', id: p.id })}>
      <span className="foldericon">
        <Folder size={19} />
      </span>
      <span className="desc">
        <strong>
          {p.name} {p.pinned && <Pin size={12} />}
        </strong>
        <small>
          {p.sessions.filter((s) => !s.parent).length} sessions{active ? ' · ' + active + ' active' : ''}
        </small>
      </span>
      <span className="logos">
        {ids.map((id) => (
          <Logo id={id} key={id} size={16} />
        ))}
      </span>
      <span className="age">{p.updated ? ago(p.updated) : 'No sessions'}</span>
      <ChevronRight size={15} />
    </button>
  )
}
function Overview() {
  const { prefs, sessions, agents, projects, inspect, providers } = useApp()
  return (
    <div className="overview">
      <Chart />
      <Providers />
      <section className="card recent">
        <PanelHead title="Recent sessions" to="Sessions" />
        {sessions.slice(0, 5).map((s) => (
          <SessionRow s={s} key={s.id} compact />
        ))}
        {!sessions.length && <Empty title="No sessions found">Start a session to see activity here.</Empty>}
      </section>
      <NightCard />
      <section className="card">
        <PanelHead title="Recent projects" to="Projects" />
        {projects.slice(0, 4).map((p) => (
          <ProjectRow key={p.id} p={p} />
        ))}
      </section>
      <section className="card miniagents">
        <PanelHead title="Sub-agents" to="Sub-agents" />
        {agents.slice(0, 4).map((s) => (
          <button key={s.id} className="item" onClick={() => inspect(s)}>
            {prefs.view === 'list' || prefs.view === 'office' ? (
              <span className="foldericon">
                {prefs.view === 'office' ? <Portrait id={s.id} size={27} /> : <Bot size={18} />}
              </span>
            ) : (
              <span className="scene-mini">
                <Scene mode={prefs.view} id={s.id} status={s.status} provider={s.provider} />
              </span>
            )}
            <span className="desc">
              <strong>{s.nickname || s.title}</strong>
              <small>{s.nickname ? s.title : s.project}</small>
            </span>
            <Status value={s.status} />
          </button>
        ))}
        {!agents.length && <Empty title="No delegated tasks yet" />}
      </section>
    </div>
  )
}
function Filter({ name, list }) {
  const [q, query] = useState(''),
    [provider, select] = useState(''),
    [status, filter] = useState(''),
    [proj, scope] = useState(''),
    [limit, more] = useState(40)
  const { providers, projects, prefs } = useApp()
  const isP = name === 'Projects',
    agent = name === 'Sub-agents'
  const filtered = list.filter((s) =>
    isP
      ? [s.name, s.path].join(' ').toLowerCase().includes(q.toLowerCase()) &&
        (!provider || s.sessions.some((r) => r.provider === provider))
      : match(s, q) &&
        (!provider || s.provider === provider) &&
        (!proj || s.projectId === proj) &&
        (!status || (status === 'Open' ? s.live : s.status === status)),
  )
  return (
    <div className={agent && prefs.view === 'office' ? 'stack office-stack' : 'stack'}>
      <div className="toolbar">
        <label className="query">
          <Search size={16} />
          <input
            aria-label={'Search ' + name}
            placeholder={'Search ' + name.toLowerCase()}
            value={q}
            onChange={(e) => query(e.target.value)}
          />
        </label>
        <Select label="Provider" value={provider} onChange={(e) => select(e.target.value)}>
          <option value="">All providers</option>
          {Object.values(providers).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        {!isP && (
          <>
            <Select label="Status" value={status} onChange={(e) => filter(e.target.value)}>
              <option value="">All statuses</option>
              {['Open', 'Running', 'Waiting', 'Idle', 'Completed', 'Failed', 'Stopped'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </Select>
            <Select label="Filter projects" value={proj} onChange={(e) => scope(e.target.value)}>
              <option value="">All projects</option>
              {projects
                .filter((p) => p.sessions.length && p.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </Select>
          </>
        )}
      </div>
      {!isP && (
        <div className="quick">
          {['', ...(agent ? [] : ['Open']), 'Running', 'Waiting', 'Completed', 'Failed'].map((v) => (
            <button aria-pressed={status === v} key={v} onClick={() => filter(v)}>
              {v || 'All'}
              <b>
                {
                  list.filter(
                    (s) =>
                      match(s, q) &&
                      (!provider || s.provider === provider) &&
                      (!proj || s.projectId === proj) &&
                      (!v || (v === 'Open' ? s.live : s.status === v)),
                  ).length
                }
              </b>
            </button>
          ))}
        </div>
      )}
      {agent && <ScenePicker />}
      {agent && prefs.view !== 'list' ? (
        <Crew key={JSON.stringify([q, provider, status, proj])} agents={filtered} />
      ) : (
        <section className="card">
          <PanelHead title={filtered.length + ' ' + name.toLowerCase()} />
          {filtered
            .slice(0, limit)
            .map((s) =>
              isP ? <ProjectRow p={s} key={s.id} /> : <SessionRow s={s} key={s.id} agent={agent} />,
            )}
          {!filtered.length && <Empty title="No matches">Change a filter or search term.</Empty>}
          {limit < filtered.length && (
            <button className="btn load" onClick={() => more(limit + 50)}>
              Load more
            </button>
          )}
        </section>
      )}
    </div>
  )
}
function Details({ id }) {
  const { lookup, children, inspect, providers, modal, run, data, launch, openNight } = useApp(),
    s = lookup[id],
    kids = children[id] || []
  const [detail, set] = useState(null)
  useEffect(() => {
    let live = true
    api('detail', { id })
      .then((v) => {
        if (live) set(v)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [id, s?.updated])
  if (!s) return <Dialog title="Session unavailable" />
  const parent = lookup[s.parent]
  return (
    <Dialog title={s.parent ? 'Sub-agent activity' : 'Session details'} drawer>
      <div className="toolbar">
        <Source id={s.provider} />
        <b>{providers[s.provider]?.name}</b>
        <Status value={s.status} />
      </div>
      <h2 className="long">
        {s.nickname && s.nickname + ' · '}
        {s.title}
      </h2>
      <button className="path" onClick={() => modal({ type: 'project', id: s.projectId })}>
        <Folder size={16} />
        {s.project}
        <ChevronRight size={15} />
      </button>
      <div className="facts">
        <div>
          Tokens<b>{count(tokens(s))}</b>
        </div>
        <div>
          Tool calls<b>{full(s.tools)}</b>
        </div>
        <div>
          Time span<b>{duration(s.updated - s.started)}</b>
        </div>
      </div>
      <p>
        {s.model || 'Model not recorded'}
        {s.branch ? '  ·  ' + s.branch : ''}
        <br />
        Started {date(s.started, true)} · Updated {ago(s.updated)}
      </p>
      {parent && (
        <button className="path" onClick={() => inspect(parent)}>
          <GitFork size={16} />
          Parent session · {parent.title}
          <ChevronRight size={15} />
        </button>
      )}
      <div className="toolbar">
        {!s.parent && data.cli.includes(s.provider) && !running(s) && /^[a-f0-9-]{36}$/i.test(s.id) && (
          <button className="btn" onClick={() => launch(s.provider, s.cwd, s.id)}>
            <SquareTerminal size={16} />
            Resume in CLI
          </button>
        )}
        {data.night.available && (
          <button
            className="btn"
            disabled={!detail}
            onClick={() => openNight({ session: s, detail, provider: providers[s.provider].name })}
          >
            <MoonStar size={15} />
            Send to Night Shift
          </button>
        )}
        <button
          className="btn"
          onClick={() => run(() => navigator.clipboard.writeText(s.id), 'Session ID copied')}
        >
          <Copy size={14} />
          Copy ID
        </button>
      </div>
      {!!detail?.tasks.length && (
        <>
          <h3>
            Progress · {s.done}/{s.steps}
          </h3>
          <div className="track">
            <div style={{ width: (s.done / s.steps) * 100 + '%', background: colors[0] }} />
          </div>
          {detail.tasks.map((t, i) => (
            <p className="inline" key={i}>
              {t.status === 'completed' ? <CheckCircle2 size={16} className="green" /> : <Circle size={16} />}
              {t.title}
            </p>
          ))}
        </>
      )}
      {!!kids.length && (
        <>
          <h3>Sub-agents · {kids.length}</h3>
          <div className="actlog">
            <div className="track">
              <div
                style={{
                  width: (100 * kids.filter((k) => k.status === 'Completed').length) / kids.length + '%',
                  background: colors[0],
                }}
              />
            </div>
            {kids.filter((k) => k.status === 'Completed').length} of {kids.length} completed
          </div>
          {kids
            .slice()
            .sort(recent)
            .map((k) => (
              <button className="item" key={k.id} onClick={() => inspect(k)}>
                <Bot size={18} />
                <span className="desc">
                  <strong>{k.nickname || k.title}</strong>
                  <small>
                    {k.nickname ? k.title + ' · ' : ''}
                    {k.tools} tool calls
                  </small>
                </span>
                <Status value={k.status} />
                <ChevronRight size={15} />
              </button>
            ))}
        </>
      )}
      <h3>Recent activity</h3>
      <div className="timeline">
        {detail?.events
          .slice()
          .reverse()
          .map((e, i) => (
            <div key={i}>
              <time title={date(e.at, true)}>{clock(e.at)}</time>
              <span className={e.kind} />
              <div>
                {e.title}
                {e.n ? ' ×' + e.n : ''}
              </div>
            </div>
          ))}
      </div>
      {detail && !detail.events.length && <p>No activity events recorded.</p>}
    </Dialog>
  )
}
function Project({ id }) {
  const { projects, pin, modal, run, queueFor, data } = useApp(),
    p = projects.find((p) => p.id === id)
  const [tab, choose] = useState(false)
  if (!p) return <Dialog title="Project unavailable" />
  const agents = p.sessions.filter((s) => s.parent),
    parents = p.sessions.filter((s) => !s.parent)
  return (
    <Dialog title={p.name} drawer>
      <p className="filepath">{p.path}</p>
      <div className="toolbar">
        <button className="btn" onClick={() => pin(p)}>
          {p.pinned ? <PinOff size={15} /> : <Pin size={15} />}
          {p.pinned ? 'Unpin' : 'Pin project'}
        </button>
        {p.path && (
          <>
            <button className="btn" onClick={() => run(() => api('open', { path: p.path }))}>
              <FolderOpen size={15} />
              Open folder
            </button>
            <button className="btn" onClick={() => modal({ type: 'new', path: p.path })}>
              <Plus size={15} />
              New session
            </button>
          </>
        )}
        {data.night.projects.some((n) => key(n.path) === id) && (
          <button className="btn" onClick={() => queueFor(p.path)}>
            <MoonStar size={15} />
            Night Shift
          </button>
        )}
      </div>
      {p.path && <ProfileSettings key={p.id} path={p.path} />}
      <div className="facts">
        <div>
          Tokens<b>{count(total(p.sessions, tokens))}</b>
        </div>
        <div>
          Active<b>{p.sessions.filter(running).length}</b>
        </div>
        <div>
          Tool calls<b>{full(total(p.sessions, (s) => s.tools))}</b>
        </div>
      </div>
      <div className="tabs">
        <button className={!tab ? 'selected' : ''} onClick={() => choose(false)}>
          Sessions ({parents.length})
        </button>
        <button className={tab ? 'selected' : ''} onClick={() => choose(true)}>
          Sub-agents ({agents.length})
        </button>
      </div>
      {(tab ? agents : parents).map((s) => (
        <SessionRow compact s={s} key={s.id} />
      ))}
      {!(tab ? agents : parents).length && <Empty title="No activity yet" />}
    </Dialog>
  )
}
function SearchBox() {
  const [q, query] = useState('')
  const { all, projects } = useApp()
  const matches = all.filter((s) => match(s, q)).slice(0, 20)
  return (
    <Dialog title="Search workspace" wide>
      <label className="query">
        <Search size={18} />
        <input
          autoFocus
          placeholder="Sessions, projects, agents, models…"
          value={q}
          onChange={(e) => query(e.target.value)}
        />
      </label>
      <div className="results">
        {projects
          .filter((p) => p.name.toLowerCase().includes(q.toLowerCase()))
          .slice(0, 3)
          .map((p) => (
            <ProjectRow p={p} key={p.id} />
          ))}
        {matches.map((s) => (
          <SessionRow s={s} key={s.id} compact />
        ))}
        {!matches.length && !projects.some((p) => p.name.toLowerCase().includes(q.toLowerCase())) && (
          <Empty title="No matches" />
        )}
      </div>
    </Dialog>
  )
}
function NewSession({ path, id }) {
  const { data, providers, projects, launch } = useApp()
  const [override, set] = useState(null),
    [dir, change] = useState(path || data.home)
  const inherited = profileFor(data.night, dir)
  const preferred = inherited.provider === 'auto' ? data.cli[0] : inherited.provider
  const who = override?.provider || id || preferred
  const profile = override || (who === inherited.provider ? inherited : { ...automatic, provider: who })
  const source = data.night.projectAgents?.[agentKey(dir)] ? 'project' : 'app'
  const [capture, setCapture] = useState(true)
  return (
    <Dialog title="New session">
      <div className="choices">
        {data.cli.map((p) => (
          <button
            key={p}
            className={who === p ? 'chosen' : ''}
            onClick={() => set(p === inherited.provider ? inherited : { ...automatic, provider: p })}
          >
            <Logo id={p} size={22} />
            {providers[p]?.name}
            {who === p && <Check size={16} />}
          </button>
        ))}
      </div>
      <label className="field">
        Project folder
        <input
          list="folders"
          value={dir}
          onFocus={(e) => e.target.select()}
          onChange={(e) => change(e.target.value)}
        />
        <datalist id="folders">
          {projects.map((p) => (
            <option key={p.id} value={p.path}>
              {p.name}
            </option>
          ))}
        </datalist>
      </label>
      {who && (
        <ProfileEditor
          locked
          title={
            override || (id && id !== preferred)
              ? 'Session override'
              : source === 'project'
                ? 'Project default'
                : 'App default'
          }
          value={profile}
          onChange={set}
        />
      )}
      {override && (
        <button className="btn" onClick={() => set(null)}>
          Reset session options
        </button>
      )}
      <p>
        Opens an interactive session in Windows Terminal with your existing sign-in. Orbit picks it up when
        the first activity is logged.
      </p>
      {who === 'claude' && data.hook === 'off' && (
        <label className="inline capture">
          <input type="checkbox" checked={capture} onChange={(e) => setCapture(e.target.checked)} />
          Show limits with Orbit’s status line for this session
        </label>
      )}
      <button
        disabled={!data.cli.includes(who) || !dir}
        className="btn primary"
        onClick={() => launch(who, dir, null, capture, profile)}
      >
        <SquareTerminal size={16} />
        Open terminal
      </button>
    </Dialog>
  )
}
function Provider({ id }) {
  const { providers, sessions, modal, data, agents } = useApp(),
    p = providers[id]
  const rows = sessions.filter((s) => s.provider === id)
  return (
    <Dialog title={p.name} drawer>
      <div className="facts">
        <div>
          Sessions<b>{rows.length}</b>
        </div>
        <div>
          Sub-agents<b>{agents.filter((s) => s.provider === id).length}</b>
        </div>
        <div>
          Running<b>{rows.filter(running).length}</b>
        </div>
      </div>
      <Limits p={p} />
      <div className="toolbar">
        {data.cli.includes(id) && (
          <button className="btn" onClick={() => modal({ type: 'new', id })}>
            <Plus size={15} />
            New session
          </button>
        )}
      </div>
      <h3>Latest sessions</h3>
      {rows.slice(0, 18).map((s) => (
        <SessionRow key={s.id} s={s} compact />
      ))}
    </Dialog>
  )
}
function Add() {
  const { run } = useApp()
  return (
    <Dialog title="Add a provider">
      <p>
        Have another coding agent write a JSON snapshot into Orbit’s providers folder. The filename becomes
        its ID. For example, save this format as <b>local-agent.json</b>.
      </p>
      <pre>
        {JSON.stringify(
          {
            name: 'Local agent',
            sessions: [
              {
                id: 'session-1',
                title: 'Review changes',
                status: 'Completed',
                updated: new Date().toISOString(),
                dailyTokens: { [dayKey(new Date())]: 1200 },
              },
            ],
          },
          null,
          2,
        )}
      </pre>
      <p>
        Use a unique lowercase filename. Include a parent session ID in <b>parent</b> for sub-agents. Orbit
        checks for changes every six seconds. See README for the full format.
      </p>
      <button className="btn" onClick={() => run(() => api('open', { path: 'providers' }))}>
        <FolderOpen size={15} />
        Open providers folder
      </button>
    </Dialog>
  )
}
function Settings() {
  const { data, modal, run } = useApp()
  return (
    <div className="stack">
      <ProfileSettings />
      <SceneSettings />
      <section className="card inset">
        <h2>Local connections</h2>
        {data.providers.map((p) => (
          <button key={p.id} className="item" onClick={() => modal({ type: 'provider', id: p.id })}>
            <Logo id={p.id} />
            <span className="desc">
              <strong>{p.name}</strong>
              <small>
                {data.sessions.filter((s) => s.provider === p.id).length} sessions and agents ·{' '}
                {data.cli.includes(p.id) ? 'CLI available' : 'Local data'}
              </small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
        <div className="toolbar">
          <button className="btn" onClick={() => modal({ type: 'hook' })}>
            <Link2 size={15} />
            Claude Code limits
          </button>
          <WakeButton />
          <button className="btn" onClick={() => modal({ type: 'add' })}>
            <Plus size={15} />
            Add provider
          </button>
        </div>
      </section>
      <section className="card inset">
        <h2>Local index</h2>
        <p>
          {data.files - data.pending} of {data.files} files checked · {data.errors} unreadable · Updated{' '}
          {clock(data.at)}
        </p>
        <p>
          Orbit reads local Codex and Claude Code histories. Condensed activity, folder paths and token totals
          stay on this PC. Session excerpts can contain private information. Orbit does not need your API
          keys.
        </p>
        <p>
          Running and idle states use Codex turn records, Claude process status and recent log activity. An
          unconfirmed running turn goes idle after ten minutes without an update. Projects are grouped by
          folder. A session started from Home may be assigned to its most frequently edited folder.
        </p>
        <button className="btn" onClick={() => run(() => api('open', { path: data.store }))}>
          <Database size={16} />
          Open data folder
        </button>
      </section>
      <section className="card inset">
        <h2>Quit Orbit</h2>
        <p>
          Closing the window keeps Night Shift running. Finish or stop any Night Shift run before quitting
          Orbit. Your separate terminal sessions stay open.
        </p>
        <button
          className="btn"
          onClick={() =>
            run(async () => {
              await api('shutdown')
              window.chrome?.webview?.postMessage('quit')
              root.render(
                <div className="loading">
                  Orbit has stopped. Close this window and reopen Orbit from your desktop to reconnect.
                </div>,
              )
            })
          }
        >
          <Power size={15} />
          Quit Orbit
        </button>
      </section>
    </div>
  )
}
function Alerts() {
  const { all, data, openNight, prefs } = useApp()
  const rows = all.filter(
    (s) => ['Failed', 'Waiting'].includes(s.status) && Date.now() - s.updated < 7 * 86400000,
  )
  return (
    <Dialog title="Needs attention" drawer>
      <ResetReminders list />
      {data.night.runs
        .filter((r) => !r.reviewed && ['Needs review', 'Failed'].includes(r.status))
        .map((r) => (
          <button key={r.id} className="item" onClick={() => openNight({ run: r.id })}>
            Night Shift · {r.status} · {date(r.started)}
          </button>
        ))}
      {rows.map((s) => (
        <SessionRow key={s.id} s={s} compact />
      ))}
      {!rows.length &&
        !prefs.reminders?.some((k) => +k.split('/')[2] <= Date.now()) &&
        !data.night.runs.some((r) => !r.reviewed && ['Needs review', 'Failed'].includes(r.status)) && (
          <Empty title="All caught up">No failed or waiting sessions in the past week.</Empty>
        )}
    </Dialog>
  )
}
const dialogs = {
  detail: Details,
  project: Project,
  add: Add,
  provider: Provider,
  new: NewSession,
  search: SearchBox,
  hook: Hook,
  wake: WakeDialog,
  alerts: Alerts,
}
function App() {
  const [data, set] = useState(null),
    [err, error] = useState(''),
    [msg, say] = useState(''),
    [page, show] = useState('Overview'),
    [dialog, modal] = useState(null),
    [span, setSpan] = useState(7),
    [metric, setMetric] = useState(0),
    [prefs, setPrefs] = useState({ view: 'list', paused: false, pins: [] }),
    [menu, toggleMenu] = useState(false),
    [collapsed, collapse] = useState(false),
    [nightTarget, setTarget] = useState(null)
  const revision = useRef(0),
    migrated = useRef(false),
    preferenceWrite = useRef(Promise.resolve()),
    timer = useRef(),
    pending = useRef(0)
  const pins = prefs.pins
  function configure(patch) {
    setPrefs((prev) => ({ ...prev, ...patch }))
    preferenceWrite.current = preferenceWrite.current
      .then(() => api('preferences', { patch }))
      .catch((e) => toast('Could not save preferences. ' + e.message))
  }
  async function refresh() {
    const n = ++pending.current
    try {
      const v = await api('state', { revision: revision.current })
      if (n !== pending.current) return
      error(v.problem || '')
      if (!v.loading) {
        if (!migrated.current) {
          migrated.current = true
          setPrefs(v.preferences)
          let oldPins
          try {
            oldPins = JSON.parse(localStorage.getItem('pins') || '[]')
          } catch {}
          if (!v.preferences.hasPins && Array.isArray(oldPins) && oldPins.length) configure({ pins: oldPins })
        }
        revision.current = v.revision
        set((d) => ({ ...d, ...v }))
      }
    } catch (e) {
      error('Orbit is offline. Open Orbit.exe to reconnect.')
    }
  }
  function toast(t) {
    say(t)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => say(''), 4200)
  }
  async function run(fn, success) {
    try {
      await fn()
      if (success) toast(success)
    } catch (e) {
      toast(e.message)
    }
  }
  function go(name) {
    show(name)
    modal(null)
    toggleMenu(false)
    window.scrollTo(0, 0)
  }
  function dismiss() {
    modal(null)
  }
  function launch(provider, path, id, captureLimits = true, profile) {
    run(async () => {
      await api('session', { provider, path, id, captureLimits, profile })
      dismiss()
      go('Sessions')
    }, 'Terminal requested')
  }
  useEffect(() => {
    refresh()
    const id = setInterval(refresh, 4000)
    function shortcut(e) {
      if (document.querySelector('.shift dialog[open]')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        modal({ type: 'search' })
      }
      if (e.key === 'Escape') toggleMenu(false)
    }
    window.addEventListener('keydown', shortcut)
    return () => {
      clearInterval(id)
      window.removeEventListener('keydown', shortcut)
    }
  }, [])
  const model = useMemo(() => data && prepare(data, pins), [data?.sessions, pins, data?.night?.rev])
  const series = useMemo(
    () => model && stats(model.all, span, model.providers, metric),
    [model, span, metric],
  )
  if (!data)
    return (
      <div className="loading">
        <img src="/icon.png" alt="" />
        {err || 'Reading local sessions…'}
      </div>
    )
  const state = {
    data,
    ...model,
    prefs,
    configure,
    go,
    page,
    span,
    setSpan,
    metric,
    setMetric,
    series,
    modal,
    dismiss,
    refresh,
    run,
    launch,
    inspect: (s) => modal({ type: 'detail', id: s.id }),
    collapsed,
    collapse,
    menu,
    toggleMenu,
    toast,
    nightTarget,
    clearNightTarget: () => setTarget(null),
    queueFor: (path) => state.openNight({ path }),
    openNight: (target) => {
      setTarget(target)
      go('Night Shift')
    },
    pin: (p) => {
      const next = p.pinned ? pins.filter((id) => id !== p.id) : [...pins, p.id]
      configure({ pins: next })
    },
  }
  const Modal = dialogs[dialog?.type],
    list = page === 'Sessions' ? model.sessions : page === 'Projects' ? model.projects : model.agents
  const alert =
    prefs.reminders?.some((k) => +k.split('/')[2] <= Date.now()) ||
    data.night.runs.some((r) => !r.reviewed && ['Needs review', 'Failed'].includes(r.status)) ||
    model.all.some((s) => ['Failed', 'Waiting'].includes(s.status) && Date.now() - s.updated < 7 * 86400000)
  return (
    <C.Provider value={state}>
      <ResetReminders />
      <div className={collapsed ? 'shell slim' : 'shell'} data-scenes-paused={prefs.paused}>
        <Sidebar />
        <main>
          <div className="mainin">
            <header>
              <button className="icon hamb" aria-label="Open navigation" onClick={() => toggleMenu(true)}>
                <Menu size={22} />
              </button>
              <h1>{page}</h1>
              <button
                className="live"
                onClick={() => run(() => api('refresh'), 'Checking local activity…')}
                title={'Last checked ' + clock(data.at)}
              >
                <i className={'dot ' + (err ? 'gray' : '')} />
                {err
                  ? 'Offline'
                  : data.pending
                    ? 'Indexing ' + (data.files - data.pending) + '/' + data.files
                    : 'Live'}
              </button>
              <span className="grow" />
              <button
                className="icon bell"
                aria-label="Notifications"
                onClick={() => modal({ type: 'alerts' })}
              >
                <Bell size={19} />
                {alert && <i />}
              </button>
              <button className="btn primary new" onClick={() => modal({ type: 'new' })}>
                <Plus size={18} />
                <span>New session</span>
              </button>
            </header>
            {err && <p className="error">{err}</p>}
            {page === 'Overview' ? (
              <Overview />
            ) : page === 'Night Shift' ? (
              <Night />
            ) : page === 'Usage' ? (
              <Usage />
            ) : page === 'Settings' ? (
              <Settings />
            ) : (
              <Filter key={page} name={page} list={list} />
            )}
          </div>
        </main>
      </div>
      {Modal && <Modal key={dialog.type + dialog.id} {...dialog} />}
      {msg && <Toast text={msg} />}
    </C.Provider>
  )
}
function Toast({ text }) {
  const ref = useRef()
  useEffect(() => {
    ref.current?.showPopover?.()
  }, [text])
  return (
    <div className="toast" ref={ref} popover="manual" role="status">
      {text}
    </div>
  )
}
const root = createRoot(document.getElementById('root'))
root.render(<App />)
