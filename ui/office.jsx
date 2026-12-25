import { useState, useEffect, useRef } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Maximize2,
  Minimize2,
  Focus,
  Eye,
  EyeOff,
  Folder,
  Activity,
  MonitorPlay,
} from 'lucide-react'
import { api, useApp, Logo, Status, full, clock, count, tokens } from './shared'
import { look, headBlocks } from './characters'
import './office.css'

const demo = ['Mira', 'Jay', 'Nina', 'Sam', 'Akira', 'Zoe'].map((nickname, i) => ({
  id: 'preview-office-' + [0, 1, 21, 14, 4, 13][i],
  nickname,
  provider: i % 2 ? 'claude' : 'codex',
  project: 'Orbit demo',
  title: [
    'Design a new navigation bar',
    'Check the search filters',
    'Make the chart keyboard accessible',
    'Polish the project list',
    'Review the empty states',
    'Try the dark theme',
  ][i],
  status: ['Running', 'Running', 'Waiting', 'Running', 'Completed', 'Running'][i],
  tools: 5 + i,
  done: i === 4 ? 8 : 2 + i,
  steps: 8,
}))
const nameFor = (agent, number) => agent.nickname || 'Agent ' + number
const colors = {
  Running: '#61e5bf',
  Completed: '#b8adff',
  Waiting: '#ffc077',
  Failed: '#ff7b8c',
  Stopped: '#9b9bad',
  Idle: '#9bb3d4',
}
function Control({ title, icon: Icon, ...props }) {
  return (
    <button type="button" aria-label={title} title={title} {...props}>
      <Icon size={15} />
    </button>
  )
}

export function OfficeStage({
  agents = demo,
  index = -1,
  start = 0,
  select,
  mini = false,
  expanded,
  toggle,
}) {
  const { prefs } = useApp()
  const canvas = useRef(null),
    world = useRef(null),
    tags = useRef([]),
    zoom = useRef(null)
  const [error, setError] = useState(false)
  const [hide, hideTags] = useState(false)
  const latest = useRef()
  latest.current = { agents, index, select, paused: prefs.paused }
  useEffect(() => {
    let active = true
    function position(coords, amount, width, height) {
      if (zoom.current) zoom.current.textContent = Math.round(amount * 100) + '%'
      const occupied = []
      const current = latest.current.index
      const ordered = coords
        .map((p, i) => ({ ...p, i }))
        .sort((a, b) => Number(b.i === current) - Number(a.i === current) || b.y - a.y)
      for (const { x, y, i } of ordered) {
        const el = tags.current[i]
        if (!el) continue
        const w = el.offsetWidth
        const left = Math.max(w / 2 + 2, Math.min(width - w / 2 - 2, x))
        let top = y
        // Keep the active name unobstructed even at shallow camera angles.
        for (let n = 0; n < 6; n++) {
          if (!occupied.some((p) => Math.abs(p.x - left) < (w + p.w) / 2 + 3 && Math.abs(p.y - top) < 24))
            break
          top += 25
        }
        const off = x < 0 || x > width || top < 0 || top > height - 10 || top - y > 52
        el.style.visibility = off ? 'hidden' : 'visible'
        el.style.transform =
          'translate3d(' + Math.round(left - w / 2) + 'px,' + Math.round(top - 10) + 'px,0)'
        if (!off) occupied.push({ x: left, y: top, w })
      }
    }
    import('/office.js')
      .then(({ mountOffice }) => {
        if (!active) return
        world.current = mountOffice(canvas.current, mini, {
          position,
          pick: (i) => latest.current.select?.(i),
        })
        const current = latest.current
        world.current.update(current.agents, current.index, current.paused)
      })
      .catch((e) => {
        if (active) {
          console.error(e)
          setError(true)
        }
      })
    return () => {
      active = false
      world.current?.dispose()
      world.current = null
    }
  }, [mini])
  useEffect(() => {
    world.current?.update(agents, index, prefs.paused)
  }, [agents, index, prefs.paused, hide])
  const move = (action) => world.current?.controls(action)
  const keyboard = (e) => {
    const action = {
      ArrowLeft: 'left',
      ArrowRight: 'right',
      '+': 'near',
      '=': 'near',
      '-': 'far',
      0: 'reset',
    }[e.key]
    if (action) {
      e.preventDefault()
      move(action)
    }
  }
  if (error)
    return mini ? (
      <span className="office-alt">3D office</span>
    ) : (
      <div className="office-fallback">
        <p>3D rendering requires WebGL 2. Select an agent here to see their work.</p>
        {agents.map((a, i) => (
          <button key={a.id} className="btn" onClick={() => select(i)}>
            {nameFor(a, start + i + 1)}
            <Status value={a.status} />
          </button>
        ))}
      </div>
    )
  return (
    <span className={mini ? 'office-preview' : 'office-stage'}>
      <canvas
        ref={canvas}
        tabIndex={mini ? undefined : 0}
        onKeyDown={mini ? undefined : keyboard}
        aria-hidden={mini}
        aria-label={
          mini
            ? undefined
            : '3D office. Drag to rotate, Shift-drag to pan, or use the arrow keys, plus, minus and zero.'
        }
      />
      {!mini && (
        <>
          <span className={'office-labels' + (hide ? ' off' : '')}>
            {agents.map((agent, i) => (
              <button
                key={agent.id}
                ref={(node) => (tags.current[i] = node)}
                aria-pressed={index === i}
                title={agent.title}
                aria-label={
                  'Desk ' + (start + i + 1) + ', ' + nameFor(agent, start + i + 1) + ', ' + agent.status
                }
                onClick={() => select(i)}
              >
                <i style={{ background: colors[agent.status] }} />
                <span>{nameFor(agent, start + i + 1)}</span>
              </button>
            ))}
          </span>
          <span className="office-corners">
            <Control
              title={hide ? 'Show names' : 'Hide names'}
              icon={hide ? EyeOff : Eye}
              onClick={() => hideTags(!hide)}
            />
            <Control
              title={expanded ? 'Exit expanded view' : 'Expand office'}
              icon={expanded ? Minimize2 : Maximize2}
              onClick={toggle}
            />
          </span>
          <span className="office-camera">
            <Control title="Rotate left" icon={RotateCcw} onClick={() => move('left')} />
            <Control title="Rotate right" icon={RotateCw} onClick={() => move('right')} />
            <Control title="Reset camera" icon={Focus} onClick={() => move('reset')} />
            <Control title="Zoom out" icon={Minus} onClick={() => move('far')} />
            <span ref={zoom}>100%</span>
            <Control title="Zoom in" icon={Plus} onClick={() => move('near')} />
          </span>
        </>
      )}
    </span>
  )
}
export function Portrait({ id, size = 44 }) {
  const clothes = look(id)
  const blocks = headBlocks(clothes).sort((a, b) => a.x + a.w / 2 - (b.x + b.w / 2))
  return (
    <svg viewBox="-8 -8 16 16" width={size} height={size} shapeRendering="crispEdges" aria-hidden="true">
      <rect fill={clothes.coat} x={-5} y={4} width={10} height={6} />
      <rect fill={clothes.skin} x={-1.5} y={4} width={3} height={1.4} />
      {blocks.map(({ color, y, z, h, d }, i) => (
        <rect key={i} x={-z - d / 2} y={-y - h / 2} width={d} height={h} fill={color} />
      ))}
    </svg>
  )
}

function Inspector({ agent, number, preview }) {
  const { providers, inspect } = useApp()
  const [log, record] = useState(null)
  const { id, updated } = agent
  useEffect(() => {
    if (preview) return
    let active = true
    api('detail', { id })
      .then((data) => {
        if (active) record(data.events || [])
      })
      .catch(() => {
        if (active) record([])
      })
    return () => {
      active = false
    }
  }, [id, updated, preview])
  return (
    <div className="desk-inspector">
      <div className="desk-person">
        <span className="desk-icon">
          <Portrait id={id} />
        </span>
        <span>
          <b>{nameFor(agent, number)}</b>
          <span className="desk-provider">
            <Logo id={agent.provider} size={14} />
            {providers[agent.provider]?.name || agent.provider} · Desk {number}
          </span>
        </span>
      </div>
      <Status value={agent.status} />
      <div className="desk-scroll">
        <div className="desk-project">
          <Folder size={14} />
          {agent.project}
        </div>
        <div className="desk-task">{agent.title}</div>
        <div className="desk-stats">
          <span>{full(agent.tools || 0)} tool calls</span>
          {agent.steps > 0 ? (
            <span>
              {agent.done} / {agent.steps} steps
            </span>
          ) : (
            <span>{count(tokens(agent))} tokens</span>
          )}
        </div>
        <h3>
          <Activity size={15} /> Recent activity
        </h3>
        {preview ? (
          <p>These are sample workers. Choose “Live floor” to see your sub-agents and their activity.</p>
        ) : log?.length ? (
          log
            .slice(-8)
            .reverse()
            .map((e, i) => (
              <div className="desk-event" key={i}>
                <time>{e.at ? clock(e.at) : ''}</time>
                <span>
                  {e.title}
                  {e.n ? ' ×' + e.n : ''}
                </span>
              </div>
            ))
        ) : (
          <p>{agent.latest || (log ? 'No activity recorded.' : 'Reading activity…')}</p>
        )}
      </div>
      {!preview && (
        <button className="btn violet" onClick={() => inspect(agent)}>
          Full activity <ArrowUpRight size={15} />
        </button>
      )}
    </div>
  )
}
export function Office({ agents }) {
  const [liveId, chooseLive] = useState(''),
    [demoId, chooseDemo] = useState('')
  const [preview, showDemo] = useState(false),
    [expanded, expand] = useState(false)
  const selected = preview ? demoId : liveId,
    choose = preview ? chooseDemo : chooseLive
  const list = preview ? demo : agents
  const current = Math.max(
    0,
    list.findIndex((s) => s.id === selected),
  )
  const page = Math.floor(current / 6),
    start = page * 6,
    seats = list.slice(start, start + 6)
  const floors = Math.max(1, Math.ceil(list.length / 6))
  const select = (n) => choose(list[n]?.id || '')
  useEffect(() => {
    if (!expanded) return
    function close(e) {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) expand(false)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [expanded])
  const toggle = () => expand((v) => !v)
  return (
    <section className={'office-room' + (expanded ? ' expanded' : '')} aria-label="3D office">
      <div className="office-layout">
        <div className="office-view">
          <div className="office-top">
            <div className="floor-pagination">
              <Control
                title="Previous floor"
                disabled={!page}
                icon={ChevronLeft}
                onClick={() => select(start - 6)}
              />
              <span>
                Floor {page + 1} / {floors}
              </span>
              <Control
                title="Next floor"
                disabled={page + 1 >= floors}
                icon={ChevronRight}
                onClick={() => select(start + 6)}
              />
            </div>
          </div>
          <OfficeStage
            agents={seats}
            index={current - start}
            start={start}
            select={(i) => select(start + i)}
            expanded={expanded}
            toggle={toggle}
          />
          <div className="office-foot">
            <b>{preview ? 'Demo floor' : list.length + ' sub-agent' + (list.length === 1 ? '' : 's')}</b>
            <button className="office-demo" aria-pressed={preview} onClick={() => showDemo(!preview)}>
              <MonitorPlay size={14} />
              {preview ? 'Live floor' : 'Preview motion'}
            </button>
            <span>Drag to rotate · Shift-drag to pan · Select a desk</span>
          </div>
        </div>
        <div className="office-detail">
          <div className="office-detail-top">
            <h2>{preview ? 'Sample agent' : 'Agent details'}</h2>
            <Control
              title="Previous agent"
              icon={ChevronLeft}
              disabled={!current}
              onClick={() => select(current - 1)}
            />
            <Control
              title="Next agent"
              icon={ChevronRight}
              disabled={current + 1 >= list.length}
              onClick={() => select(current + 1)}
            />
          </div>
          {list.length ? (
            <Inspector key={list[current].id} agent={list[current]} number={current + 1} preview={preview} />
          ) : (
            <div className="desk-inspector">
              <h3>No matching sub-agents</h3>
              <p>Change your filters or select Preview motion to explore a sample floor.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
