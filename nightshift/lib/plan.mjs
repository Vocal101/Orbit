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
    source: f.source.slice(0, 500),
    text: review
      ? 'Check for unfinished work in the ' + f.source.split(' · ')[0] + ' request'
      : git && p.changed
        ? 'Review ' + p.changed + ' local changes for bugs'
        : f.title,
    evidence: (review
      ? f.title
      : git
        ? p.changes
            .slice(0, 20)
            .map((x) => x.status + ' ' + x.file)
            .join(', ')
        : f.source + ' · ' + f.title
    ).slice(0, 1500),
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

function suggest(s, projects, items, limit, previous = [], multiple = false) {
  const skip = new Set([...s.skip, ...(s.completed || [])])
  const key = (t) => t.project + '|' + t.text.toLowerCase().trim().replace(/\s+/g, ' ')
  const seen = new Set()
  const represented = new Set(items.map((t) => t.project))
  for (const t of [...items, ...previous]) {
    skip.add(t.id)
    seen.add(key(t))
  }
  function* leads(p) {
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
      if (skip.has(next.id) || seen.has(key(next)) || next.text.includes('[redacted]')) continue
      skip.add(next.id)
      seen.add(key(next))
      yield { ...next, auto: true }
    }
  }
  // Auto-fill takes one pass. An explicit request for more work can cycle
  // through the same projects again, taking a distinct finding each time.
  let pool = projects.filter(
    (p) => !p.stale && ['approval', 'autonomous'].includes(p.mode) && (multiple || !represented.has(p.id)),
  )
  if (multiple) pool.sort((a, b) => Number(represented.has(a.id)) - Number(represented.has(b.id)))
  let sources = pool.map(leads)
  while (sources.length && items.length < limit) {
    const more = []
    for (const source of sources) {
      const { value } = source.next()
      if (!value) continue
      items.push(value)
      if (items.length >= limit) break
      if (multiple) more.push(source)
    }
    sources = more
  }
  return items
}

export function suggestions(state, plan, projects = orderProjects(state)) {
  const items = [...plan]
  return suggest(state.settings, projects, items, maxShiftTasks, [], true).slice(plan.length)
}

// Hidden and disabled projects keep their pins, even when the visible queue
// is reordered or expanded. They still count toward the stored queue cap.
export function suspendedPins(settings, plan) {
  const visible = new Set(plan.map((t) => t.id))
  return settings.tasks.filter((t) => !visible.has(t.id))
}

export function refill(state, allowed, previous, remaining) {
  const projects = orderProjects(state).filter((p) => p.mode === 'autonomous' && allowed.includes(p.id))
  // Never rediscover a pin as unassigned work when its chosen provider is
  // unavailable, even if a sweep finds the same task again.
  return suggest(state.settings, projects, [], Math.min(state.settings.n, remaining), [
    ...previous,
    ...state.settings.tasks,
  ])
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
