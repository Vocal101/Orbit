import { createContext, useContext, useEffect, useRef } from 'react'
import {
  Bot,
  ChevronDown,
  ChevronRight,
  Folder,
  GitFork,
  ArrowUpRight,
  X,
  Terminal,
  Clock3,
  CircleCheck,
  Boxes,
} from 'lucide-react'
export const C = createContext(null)
export const useApp = () => useContext(C)
export const key = (p) =>
  String(p || '')
    .toLowerCase()
    .replaceAll('/', '\\')
    .replace(/\\$/, '')
export const base = (p) =>
  String(p || '')
    .split(/[\\/]/)
    .filter(Boolean)
    .pop() || 'Workspace'
export const count = (n) =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(n || 0)
export const full = (n) => (n || 0).toLocaleString('en-US')
export const total = (a, f) => a.reduce((n, s) => n + f(s), 0)
export const tokens = (s) => total(Object.values(s.days || {}), (n) => n[0])
export const date = (t, long = false) =>
  !t
    ? 'Unknown'
    : new Date(t).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        ...(long ? { hour: 'numeric', minute: '2-digit' } : {}),
      })
export const clock = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
export function duration(ms) {
  const m = Math.floor(Math.max(ms, 0) / 60000),
    h = Math.floor(m / 60)
  return h >= 24
    ? Math.floor(h / 24) + 'd ' + (h % 24) + 'h'
    : h
      ? h + 'h ' + (m % 60) + 'm'
      : m
        ? m + 'm'
        : '<1m'
}
export function ago(t) {
  const m = Math.floor((Date.now() - t) / 60000)
  return m < 1
    ? 'Just now'
    : m < 60
      ? m + 'm ago'
      : m < 1440
        ? Math.floor(m / 60) + 'h ago'
        : m < 10080
          ? Math.floor(m / 1440) + 'd ago'
          : date(t)
}
export const dayKey = (d) =>
  d.getFullYear() +
  '-' +
  String(d.getMonth() + 1).padStart(2, '0') +
  '-' +
  String(d.getDate()).padStart(2, '0')
export function days(n) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() + i + 1 - n)
    return d
  })
}
export async function api(action, args = {}) {
  const res = await fetch('/api', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-orbit': '1' },
    body: JSON.stringify({ action, ...args }),
  })
  const result = await res.json()
  if (!res.ok) throw Error(result.error || 'Request failed.')
  return result
}
// Claude Code's terminal mascot as a still provider mark.
export function ClaudeMark({ size = 19 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 16"
      fill="#e58b68"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M2 2H16V6H18V9H16V11H15V14H13V11H12V14H10V11H8V14H6V11H5V14H3V11H2V9H0V6H2ZM5 5V8H6V5ZM12 5V8H13V5Z"
      />
      <path fill="#211c21" d="M5 5H6V8H5ZM12 5H13V8H12Z" />
    </svg>
  )
}
export function Logo({ id, size = 19 }) {
  if (id === 'codex')
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path
          d="M22.28 9.82a5.99 5.99 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9 6 6 0 0 0-4.52-2 6.06 6.06 0 0 0-5.77 4.19A5.99 5.99 0 0 0 .97 7.1a6.06 6.06 0 0 0 .74 7.09 5.99 5.99 0 0 0 .52 4.9 6.05 6.05 0 0 0 6.51 2.9A6 6 0 0 0 13.26 24a6.06 6.06 0 0 0 5.78-4.2 5.99 5.99 0 0 0 3.99-2.9 6.06 6.06 0 0 0-.75-7.08zm-9.02 12.61a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.79-2.77a.78.78 0 0 0 .39-.68v-6.75l2.03 1.17a.07.07 0 0 1 .04.06v5.6a4.51 4.51 0 0 1-4.51 4.49zM3.59 18.3a4.48 4.48 0 0 1-.54-3.01l.14.08 4.8 2.77a.78.78 0 0 0 .78 0l5.86-3.38v2.34a.07.07 0 0 1-.03.06l-4.86 2.8a4.51 4.51 0 0 1-6.15-1.66zM2.33 7.88a4.49 4.49 0 0 1 2.34-1.97v5.7a.78.78 0 0 0 .39.67l5.85 3.38-2.03 1.17a.07.07 0 0 1-.07 0l-4.85-2.8a4.51 4.51 0 0 1-1.63-6.15zm16.66 3.88-5.85-3.38 2.03-1.17a.07.07 0 0 1 .07 0l4.85 2.8a4.51 4.51 0 0 1-.76 8.13v-5.71a.78.78 0 0 0-.34-.67zm2.02-3.03-.14-.08-4.79-2.77a.78.78 0 0 0-.78 0L9.44 9.26V6.92a.07.07 0 0 1 .03-.06l4.86-2.8a4.51 4.51 0 0 1 6.68 4.67zM8.34 12.92l-2.03-1.17a.07.07 0 0 1-.04-.06v-5.6A4.51 4.51 0 0 1 13.67 2.64l-.14.08-4.8 2.77a.78.78 0 0 0-.39.68v6.75zM9.44 10.96 12 9.48l2.57 1.48v2.96L12 15.4l-2.56-1.48z"
          fillRule="evenodd"
        />
      </svg>
    )
  if (id === 'claude') return <ClaudeMark size={size} />
  return <Bot size={size} />
}
export function Source({ id, small = false }) {
  const { providers } = useApp()
  return (
    <span className={'source ' + (small ? 'small' : '')} title={providers[id]?.name}>
      <Logo id={id} size={small ? 17 : 22} />
    </span>
  )
}
export function Select({ children, label, className = '', ...props }) {
  return (
    <label className={'select ' + className}>
      <select aria-label={label} {...props}>
        {children}
      </select>
      <ChevronDown size={14} />
    </label>
  )
}
export function Status({ value }) {
  return (
    <span className={'status ' + value?.split(' ')[0]}>
      <i />
      {value}
    </span>
  )
}
export function Empty({ title, children }) {
  return (
    <div className="empty">
      <Boxes size={25} />
      <b>{title}</b>
      {children}
    </div>
  )
}
export function PanelHead({ title, more, to, children, icon: Icon }) {
  const { go } = useApp()
  return (
    <div className="panelhead">
      <h2>
        {Icon && <Icon size={18} />}
        {title}
      </h2>
      {children}
      {to && (
        <button className="link" onClick={() => go(to)}>
          {more || 'View all'}
          <ChevronRight size={15} />
        </button>
      )}
    </div>
  )
}
export function Dialog({ title, children, wide, drawer, close }) {
  const { dismiss } = useApp(),
    ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={(wide ? 'wide ' : '') + (drawer ? 'drawer' : '')}
      onClick={(e) => {
        if (e.target === ref.current) (close || dismiss)()
      }}
      onCancel={(e) => {
        e.preventDefault()
        ;(close || dismiss)()
      }}
      aria-label={typeof title === 'string' ? title : 'Details'}
    >
      <div className="dialogin">
        <div className="panelhead">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close || dismiss}>
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function SessionRow({ s, agent = false, compact = false }) {
  const { inspect, children, providers } = useApp(),
    n = children[s.id]?.length
  return (
    <button
      className={'session ' + (compact ? 'compact ' : '') + (agent ? 'agent' : '')}
      onClick={() => inspect(s)}
      title={s.title}
    >
      <Source id={s.provider} />
      <span className="desc">
        <strong>
          {s.nickname && agent ? s.nickname + ' · ' : ''}
          {s.title}
        </strong>
        <span className="sub">
          {providers[s.provider]?.name}
          <i /> <span className="truncate">{s.project}</span>
          {!!n && (
            <span className="fork">
              <GitFork size={12} />
              {n}
            </span>
          )}
          {!compact && s.live && s.status === 'Idle' && <span className="openbadge">Open</span>}
        </span>
        {agent && s.latest && <span className="lastnote truncate">{s.latest}</span>}
      </span>
      {agent && (
        <span className="progressnote">
          {s.steps ? s.done + ' / ' + s.steps + ' steps' : full(s.tools) + ' tools'}
        </span>
      )}
      {!compact && !agent && <span className="usagecell">{count(tokens(s))} tokens</span>}
      <Status value={s.status} />
      <span className="age">{ago(s.updated)}</span>
      <ChevronRight className="end" size={16} />
    </button>
  )
}
export function TaskState({ s }) {
  return (
    <div className="taskstats">
      <span>
        <Terminal size={15} />
        {full(s.tools)} tool calls
      </span>
      <span>
        <Clock3 size={15} />
        {duration(s.updated - s.started)}
      </span>
      {!!s.steps && (
        <span>
          <CircleCheck size={15} />
          {s.done} of {s.steps} steps
        </span>
      )}
    </div>
  )
}
