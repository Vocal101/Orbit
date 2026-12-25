export function orderProjects(state) {
  const s = state.settings
  const manual = new Map(s.order.map((id, i) => [id, i]))
  return state.scan.projects
    .filter((p) => !s.hidden.includes(p.id))
    .map((p) => {
      const meta = s.meta[p.id] || {}
      return {
        ...p,
        name: meta.name || p.name,
        context: meta.notes || '',
        findings: p.findings.map((f) => ({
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
export function queue(state, projects = orderProjects(state)) {
  const s = state.settings,
    active = new Set(projects.map((p) => p.id))
  const items = s.tasks.filter((x) => !x.project || active.has(x.project)).map((x) => ({ ...x }))
  if (!s.autoQueue) return items
  for (const p of projects) {
    if (items.length >= s.n) break
    if (p.stale || items.some((x) => x.project === p.id)) continue
    const eligible = p.findings.filter(
      (f) => !f.dismissed && !s.skip.includes(f.id) && !f.title.includes('[redacted]'),
    )
    if (p.findings.length && !eligible.length) continue
    const finding =
      eligible.find((f) => s.edits?.[f.id] || ['Conflict', 'Fix', 'Git', 'TODO'].includes(f.kind)) ||
      eligible[0]
    const next = candidate(p, finding)
    if (finding?.kind === 'Note' && !s.edits?.[finding.id])
      next.text = 'Check local progress on “' + finding.title.slice(0, 160) + '”'
    if (!s.skip.includes(next.id)) items.push({ ...next, auto: true })
  }
  return items
}
