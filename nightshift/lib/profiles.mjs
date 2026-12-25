// Shared by the editor, the local API and the unattended planner.
export const automatic = { provider: 'auto', model: '', effort: '' }
export const providerNames = { auto: 'Auto', codex: 'Codex', claude: 'Claude Code' }
export const effortNames = {
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
  max: 'Max',
  ultra: 'Ultra',
  persistent: 'Persistent',
}
export const effortOptions = {
  codex: Object.keys(effortNames),
  claude: ['low', 'medium', 'high', 'xhigh', 'max'],
}
export const claudeModels = ['opus', 'sonnet', 'haiku', 'fable', 'opusplan', 'opus[1m]', 'sonnet[1m]'].map(
  (id) => ({
    id,
    name:
      { opusplan: 'Opus Plan', 'opus[1m]': 'Opus · 1M', 'sonnet[1m]': 'Sonnet · 1M' }[id] ||
      id[0].toUpperCase() + id.slice(1),
  }),
)
export const modelId = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,119}(?:\[1m\])?$/
export function efforts(provider, model, catalog) {
  if (provider === 'codex') return catalog?.find((m) => m.id === model)?.efforts ?? effortOptions.codex
  if (provider === 'claude') {
    if (/^claude-(?:haiku-4|(?:opus|sonnet)-4-[015])/.test(model)) return []
    if (/^claude-(?:opus|sonnet)-4-6/.test(model)) return ['low', 'medium', 'high', 'max']
    return effortOptions.claude
  }
  return []
}
export function checkProfile(value, catalog) {
  const { provider, model = '', effort = '' } = value || {}
  if (typeof provider !== 'string' || !Object.hasOwn(providerNames, provider))
    throw Error('Choose a valid coding agent.')
  if (typeof model !== 'string' || (model && (!modelId.test(model) || provider === 'auto')))
    throw Error('Enter a valid model ID.')
  if (typeof effort !== 'string' || (effort && !efforts(provider, model, catalog).includes(effort)))
    throw Error('Choose a supported effort level for this model.')
  return { provider, model, effort }
}
export const agentKey = (path) =>
  String(path || '')
    .toLowerCase()
    .replaceAll('/', '\\')
    .replace(/\\$/, '')
export function profileFor(settings, path, task) {
  return task?.profile ?? settings?.projectAgents?.[agentKey(path)] ?? settings?.agentDefault ?? automatic
}
export function profileLabel(profile) {
  const { provider, model, effort } = profile || automatic
  const label = claudeModels.find((m) => m.id === model)?.name
  return [
    providerNames[provider],
    model &&
      (label ||
        model
          .replace(/^gpt-/, 'GPT-')
          .replace(
            /-(astra|luna|terra|sol)$/,
            (_, family) => '-' + family[0].toUpperCase() + family.slice(1),
          )),
    effortNames[effort],
  ]
    .filter(Boolean)
    .join(' · ')
}
export function accepts(profile, agents) {
  return !profile || profile.provider === 'auto' || agents.includes(profile.provider)
}
export function profileArgs(value) {
  const { model, provider, effort } = checkProfile(value)
  const args = model ? ['--model', model] : []
  if (effort)
    args.push(...(provider === 'claude' ? ['--effort', effort] : ['-c', 'model_reasoning_effort=' + effort]))
  return args
}
