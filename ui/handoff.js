import { agentKey as key } from '../nightshift/lib/profiles.mjs'

// Only copy the condensed, locally indexed activity. The user can edit or
// remove it before saving. Keep quoted session content separate from instructions.
export function handoff(session, detail, projects, provider) {
  const cwd = key(session.cwd)
  const project = projects
    .filter((p) => !p.stale && key(p.path) && (key(p.path) === cwd || cwd.startsWith(key(p.path) + '\\')))
    .sort((a, b) => b.path.length - a.path.length)[0]
  const steps = detail.tasks.filter((t) => t.status !== 'completed').map((t) => t.title)
  const recent = detail.events
    .slice(-5)
    .map((e) => e.title)
    .filter(Boolean)
  return {
    project: project?.id || '',
    source: provider + ' session',
    text:
      'Continue the unfinished work on “' +
      session.title +
      '”. Check the current files first and verify the result.' +
      (steps.length
        ? '\nRemaining steps\n' +
          steps
            .map((step) => '- ' + step)
            .join('\n')
            .slice(0, 1450)
        : ''),
    evidence: [
      session.branch && 'Branch · ' + session.branch,
      recent.length && 'Recent activity\n' + recent.join('\n').slice(-1350),
    ]
      .filter(Boolean)
      .join('\n')
      .slice(0, 1500),
  }
}
