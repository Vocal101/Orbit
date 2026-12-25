export const permissions = {
  approval: 'Approval required',
  autonomous: 'Autonomous',
  manual: 'Manual only',
  disabled: 'Disabled',
}
export function permission(settings, id) {
  const mode = settings.permissions?.[id]
  if (mode === undefined) return 'approval'
  return Object.hasOwn(permissions, mode) ? mode : 'disabled'
}
export const maxShiftTasks = 50
export function shiftWindow(at, until, now = Date.now()) {
  function next(value, after) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw Error('Choose a valid local time.')
    const [hour, minute] = value.split(':').map(Number)
    const d = new Date(after)
    d.setHours(hour, minute, 0, 0)
    if (d.getTime() <= after) d.setDate(d.getDate() + 1)
    if (d.getHours() !== hour || d.getMinutes() !== minute)
      throw Error('That time does not exist on this date.')
    return d.getTime()
  }
  if (at && at === new Date(now).toTimeString().slice(0, 5)) throw Error('Choose Now or a later start time.')
  if (at && at === until) throw Error('Choose different start and wake times.')
  const startAt = at ? next(at, now) : now
  const wakeAt = next(until, startAt)
  if (wakeAt - startAt < 60000) throw Error('Allow at least one minute before wake-up.')
  return { startAt, wakeAt, minutes: Math.ceil((wakeAt - startAt) / 60000) }
}
export function orderProjects(state) {
  const s = state.settings
  const manual = new Map(s.order.map((id, i) => [id, i]))
  return state.scan.projects
    .filter((p) => !s.hidden.includes(p.id))
    .map((p) => {
      const meta = s.meta[p.id] || {}
      const mode = permission(s, p.id)
      return {
        ...p,
        mode,
        name: meta.name || p.name,
        context: meta.notes || '',
        findings:
          mode === 'disabled'
            ? []
            : p.findings.map((f) => ({
                ...f,
                title: s.edits[f.id] || f.title,
                dismissed: s.dismissed.includes(f.id),
              })),
      }
    })
    .sort(
      (a, b) =>
        (s.manual ? (manual.get(a.id) ?? 1e6) - (manual.get(b.id) ?? 1e6) : 0) ||
        b.score - a.score ||
        b.last - a.last ||
        a.name.localeCompare(b.name),
    )
}
export function candidate(p, f) {
  if (!f)
    return {
      id: 'review' + p.id,
      project: p.id,
      text: 'Review ' + (p.recent[0]?.file || p.name) + ' for unfinished work and suggest the next step',
      source: 'Recent files',
    }
  const review = f.kind === 'Session'
  const git = f.kind === 'Git'
  return {
    id: f.id,
    project: p.id,
    source: f.source,
    text: review
      ? 'Check for unfinished work in the ' + f.source.split(' · ')[0] + ' request'
      : git && p.changed
        ? 'Review ' + p.changed + ' local changes for bugs'
        : f.title,
    evidence: review
      ? f.title
      : git
        ? p.changes
            .slice(0, 20)
            .map((x) => x.status + ' ' + x.file)
            .join(', ')
        : f.source + ' · ' + f.title,
  }
}
// Pinned tasks are explicit instructions. Suggestions are only used in the
// reviewed queue or, for autonomous projects, in a continuous refill.
export function queue(state, projects = orderProjects(state)) {
  const s = state.settings
  const enabled = new Set(projects.filter((p) => p.mode !== 'disabled').map((p) => p.id))
  const items = s.tasks.filter((t) => !t.project || enabled.has(t.project)).map((t) => ({ ...t }))
  if (!s.autoQueue) return items
  return suggest(s, projects, items, s.n)
}

function suggest(s, projects, items, limit, previous = []) {
  const skip = new Set([...s.skip, ...(s.completed || []), ...previous.map((i) => i.id)])
  const key = (t) => t.project + '|' + t.text.toLowerCase().trim()
  const seen = new Set(previous.map(key))
  for (const p of projects) {
    if (items.length >= limit) break
    if (p.stale || p.mode === 'manual' || p.mode === 'disabled' || items.some((i) => i.project === p.id))
      continue
    const eligible = p.findings.filter(
      (f) => !f.dismissed && !skip.has(f.id) && !f.title.includes('[redacted]'),
    )
    const first = eligible.find((f) => s.edits?.[f.id] || ['Conflict', 'Fix', 'Git', 'TODO'].includes(f.kind))
    if (first && first !== eligible[0]) {
      eligible.splice(eligible.indexOf(first), 1)
      eligible.unshift(first)
    }
    if (!p.findings.length) eligible.push(null)
    for (const f of eligible) {
      const next = candidate(p, f)
      if (f?.kind === 'Note' && !s.edits?.[f.id])
        next.text = 'Check local progress on “' + f.title.slice(0, 160) + '”'
      if (skip.has(next.id) || seen.has(key(next))) continue
      items.push({ ...next, auto: true })
      break
    }
  }
  return items
}

export function refill(state, allowed, previous, remaining) {
  const projects = orderProjects(state).filter((p) => p.mode === 'autonomous' && allowed.includes(p.id))
  return suggest(state.settings, projects, [], Math.min(state.settings.n, remaining), previous)
}

export function initialPlan(state, continuous) {
  const projects = orderProjects(state)
  const plan = queue(state, projects)
  if (plan.length || !continuous) return plan
  return refill(
    state,
    projects.map((p) => p.id),
    [],
    state.settings.n,
  )
}
