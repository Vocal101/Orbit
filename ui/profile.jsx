import { useState } from 'react'
import { Shuffle, SlidersHorizontal, Check } from 'lucide-react'
import { api, Logo, useApp } from './shared'
import {
  automatic,
  agentKey,
  profileLabel,
  claudeModels,
  effortNames,
  efforts,
  providerNames,
  modelId,
} from '../nightshift/lib/profiles.mjs'
import './profile.css'

export function ProfileLine({ profile, source }) {
  const provider = profile?.provider || 'auto'
  return (
    <span className="profile-line">
      {provider === 'auto' ? <Shuffle size={13} /> : <Logo id={provider} size={14} />}
      <span>
        {profileLabel(profile)}
        {source ? ' · ' + source : ''}
      </span>
    </span>
  )
}

export function ProfileEditor({ value, onChange, inherit, title, locked = false }) {
  const { data } = useApp()
  const provider = value?.provider
  const options = provider === 'codex' ? data.codexModels || [] : claudeModels
  const [customFor, customize] = useState('')
  const custom =
    provider && (customFor === provider || (value.model && !options.some((m) => m.id === value.model)))
  const setProvider = (name) => {
    customize('')
    onChange(name ? { ...automatic, provider: name } : null)
  }
  const setModel = (model) => {
    const levels = efforts(provider, model, data.codexModels)
    onChange({ ...value, model, effort: levels.includes(value.effort) ? value.effort : '' })
  }
  const levels = efforts(provider, value?.model, data.codexModels)
  return (
    <div className="profile-editor">
      <div className="profile-head">
        <strong>{title}</strong>
        {!locked && inherit && (
          <button type="button" disabled={!value} onClick={() => setProvider(null)}>
            Use {inherit.label}
          </button>
        )}
      </div>
      {!locked && (
        <div className="profile-agents" role="group" aria-label={title}>
          {['auto', 'codex', 'claude'].map((name) => (
            <button
              type="button"
              key={name}
              aria-pressed={name === provider}
              onClick={() => name !== provider && setProvider(name)}
            >
              {name === 'auto' ? <Shuffle size={15} /> : <Logo id={name} size={16} />}
              {providerNames[name]}
            </button>
          ))}
        </div>
      )}
      {!value ? (
        <ProfileLine profile={inherit.profile} source={inherit.label} />
      ) : provider === 'auto' ? (
        <small>Use available agents with their own model and effort defaults.</small>
      ) : (
        <>
          <div className="profile-grid">
            <label>
              Model
              <select
                value={custom ? 'custom' : value.model}
                onChange={(e) => {
                  const isCustom = e.target.value === 'custom'
                  customize(isCustom ? provider : '')
                  setModel(isCustom ? '' : e.target.value)
                }}
              >
                <option value="">CLI default</option>
                {options.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
                <option value="custom">Custom model ID…</option>
              </select>
            </label>
            <label>
              Reasoning effort
              <select
                value={value.effort}
                disabled={!levels.length}
                onChange={(e) => onChange({ ...value, effort: e.target.value })}
              >
                <option value="">Model default</option>
                {levels.map((level) => (
                  <option key={level} value={level}>
                    {effortNames[level]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {custom && (
            <label>
              Custom model ID
              <input
                value={value.model}
                onChange={(e) => setModel(e.target.value.trim())}
                maxLength={120}
                placeholder="Exact model ID from your CLI"
              />
            </label>
          )}
          {value.model && !modelId.test(value.model) ? (
            <small role="alert">Use a valid model ID without spaces or flags.</small>
          ) : (
            <small>
              {!data.cli.includes(provider)
                ? providerNames[provider] + ' CLI unavailable. Install it before starting work.'
                : provider === 'codex' && !options.length
                  ? 'Start Codex to load its model list, or enter an ID.'
                  : 'Higher effort can take longer and use more tokens. Availability depends on your account.'}
            </small>
          )}
        </>
      )}
    </div>
  )
}

export function ProfileSettings({ path }) {
  const { data, run, refresh } = useApp()
  const { night } = data
  const current = path ? night.projectAgents?.[agentKey(path)] || null : night.agentDefault || automatic
  const [draft, set] = useState(current)
  const [version, setVersion] = useState(night.version)
  const [saving, busy] = useState(false)
  const changed = version !== night.version
  async function save() {
    busy(true)
    await run(
      async () => {
        const patch = path ? { projectAgent: { path, profile: draft } } : { agentDefault: draft }
        await api('night', { op: 'settings', version, patch })
        await refresh()
        setEditing(false)
      },
      path ? 'Project agent saved' : 'Default agent saved',
    )
    busy(false)
  }
  const [editing, setEditing] = useState(false)
  return (
    <section className={path ? 'project-profile' : 'card inset app-default'}>
      <div className="profile-head">
        <h2>{path ? 'Project agent' : 'Default agent'}</h2>
        {!editing && (
          <button
            onClick={() => {
              setVersion(night.version)
              set(current)
              setEditing(true)
            }}
          >
            <SlidersHorizontal size={14} />
            {path ? 'Set project agent' : 'Change default'}
          </button>
        )}
      </div>
      {!editing ? (
        <>
          <ProfileLine
            profile={current || night.agentDefault}
            source={path && !current ? 'app default' : ''}
          />
          {!path && (
            <p>Applies to new sessions and Night Shift. Choose a different agent for any project or task.</p>
          )}
        </>
      ) : (
        <>
          <ProfileEditor
            title={path ? 'Project override' : 'Default for new work'}
            value={draft}
            onChange={set}
            inherit={path ? { label: 'app default', profile: night.agentDefault } : null}
          />
          {changed && <p role="alert">Workspace changed. Cancel and reopen this editor to refresh.</p>}
          <div className="toolbar">
            <button className="btn" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button className="btn primary" disabled={!night.available || changed || saving} onClick={save}>
              <Check size={15} />
              {path ? 'Save project agent' : 'Save default'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
