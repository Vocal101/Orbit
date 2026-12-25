import { useState } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  List,
  Pause,
  Play,
  Rocket,
  Monitor,
  PawPrint,
  ArrowRight,
} from 'lucide-react'
import { useApp, Logo, Status, ago, full, Empty } from './shared'
import { Scene } from './scenes'
import { Office, OfficeStage } from './office'
import './crew.css'

const options = [
  ['list', 'List', List, 'The original table'],
  ['pets', 'Desk pets', PawPrint, 'A sidekick for each agent'],
  ['office', '3D office', Monitor, 'A shared room with live desks'],
  ['space', 'Space fleet', Rocket, 'A ship for every mission'],
]
export function PauseScenes() {
  const { prefs, configure } = useApp()
  return (
    <button
      className="btn pause-scenes"
      aria-pressed={prefs.paused}
      onClick={() => configure({ paused: !prefs.paused })}
    >
      {prefs.paused ? <Play size={15} /> : <Pause size={15} />}
      {prefs.paused ? 'Resume motion' : 'Pause motion'}
    </button>
  )
}

export function SceneSettings() {
  const { prefs, configure, go } = useApp()
  return (
    <section className="card inset scene-settings">
      <div className="scene-bar">
        <h2>Sub-agent view</h2>
        <PauseScenes />
      </div>
      <p>Choose how your team appears. These previews show agents at work.</p>
      <div className="scene-options" role="group" aria-label="Sub-agent view">
        {options.map(([mode, title, , description]) => (
          <button
            key={mode}
            className="scene-option"
            aria-pressed={prefs.view === mode}
            onClick={() => configure({ view: mode })}
          >
            {mode === 'list' ? (
              <span className="list-preview" aria-hidden="true">
                {[1, 2, 3].map((i) => (
                  <span key={i}>
                    <Logo id={i === 2 ? 'claude' : 'codex'} size={14} />
                    <i />
                    <b />
                  </span>
                ))}
              </span>
            ) : mode === 'pets' ? (
              <span className="pet-preview">
                <Scene mode={mode} id="sparky" provider="claude" status="Running" />
                <Scene mode={mode} id="pocket" provider="codex" status="Running" />
              </span>
            ) : mode === 'office' ? (
              <OfficeStage mini />
            ) : (
              <Scene mode={mode} id={mode} provider="codex" status="Running" />
            )}
            <strong>
              {title}
              {prefs.view === mode && <Check size={17} />}
            </strong>
            <small>{description}</small>
          </button>
        ))}
      </div>
      <div className="scene-bar scene-foot">
        <span>Motion follows your device’s accessibility settings.</span>
        <button className="link" onClick={() => go('Sub-agents')}>
          Open sub-agents <ArrowRight size={14} />
        </button>
      </div>
    </section>
  )
}

export function ScenePicker() {
  const { prefs, configure } = useApp()
  return (
    <div className="scene-bar">
      <div role="group" className="scene-controls" aria-label="Sub-agent view">
        {options.map(([mode, title, Icon]) => (
          <button key={mode} aria-pressed={prefs.view === mode} onClick={() => configure({ view: mode })}>
            <Icon size={15} />
            {title}
          </button>
        ))}
      </div>
      {prefs.view !== 'list' && <PauseScenes />}
    </div>
  )
}

export function Crew({ agents }) {
  const { prefs, inspect, providers } = useApp()
  const [index, change] = useState(0)
  const size = 12
  const page = Math.min(index, Math.max(0, Math.ceil(agents.length / size) - 1))
  const start = page * size
  if (prefs.view === 'office') return <Office agents={agents} />
  if (!agents.length)
    return (
      <div className="card">
        <Empty title="No matching sub-agents">
          Try another filter or open Settings to preview these scenes.
        </Empty>
      </div>
    )
  return (
    <section className="crew">
      <div className="scene-bar crew-bar">
        <span aria-live="polite">
          {start + 1}–{Math.min(start + size, agents.length)} of {agents.length} sub-agents
        </span>
        {agents.length > size && (
          <div className="crew-pager">
            <button
              className="btn"
              aria-label="Previous agents"
              disabled={!page}
              onClick={() => change(page - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              className="btn"
              aria-label="Next agents"
              disabled={start + size >= agents.length}
              onClick={() => change(page + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
      <div className="crew-grid">
        {agents.slice(start, start + size).map((s) => (
          <button key={s.id} className="crew-member" title={s.title} onClick={() => inspect(s)}>
            <Scene mode={prefs.view} id={s.id} provider={s.provider} status={s.status} />
            <span className="crew-caption">
              <span className="crew-line">
                <span className="crew-source">
                  <Logo id={s.provider} size={15} />
                  {providers[s.provider]?.name || s.provider}
                </span>
                <Status value={s.status} />
              </span>
              <strong>{s.nickname || s.title}</strong>
              <span className="crew-task">{s.nickname ? s.title : s.latest || s.role || s.model}</span>
              <span className="crew-line crew-meta">
                <span>{s.project}</span>
                <span>{s.steps ? s.done + ' / ' + s.steps + ' steps' : full(s.tools || 0) + ' tools'}</span>
                <span>{ago(s.updated)}</span>
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
