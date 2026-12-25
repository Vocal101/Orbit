import { profileFor, accepts } from './profiles.mjs'
import fs from 'node:fs'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { launch, report, patchFile } from './runner.mjs'
import { refill } from './plan.mjs'

export function reserveHit(options, windows, now = Date.now()) {
  for (const provider of options.agents) {
    for (const w of windows?.[provider] || []) {
      if (w.reset > now && Number.isFinite(w.used) && 100 - w.used <= options.reserve) {
        return (
          (provider === 'codex' ? 'Codex' : 'Claude Code') +
          ' reached the ' +
          options.reserve +
          '% usage reserve.'
        )
      }
    }
  }
  return ''
}

// Scan only the project folders approved at review. Do not read new prompts
// from overnight sessions or expand a project into other discovered roots.
export function scanForRefill(config, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return resolve([])
    const worker = new Worker(new URL('./sweep.mjs', import.meta.url), {
      workerData: { ...config, refill: true, codex: false, claude: false },
    })
    function cancel() {
      worker.terminate()
      resolve([])
    }
    signal.addEventListener('abort', cancel, { once: true })
    worker.on('message', (msg) => {
      if (msg.result) resolve(msg.result.projects)
    })
    worker.once('error', reject)
    worker.once('exit', () => {
      signal.removeEventListener('abort', cancel)
      reject(Error('Project rescan interrupted.'))
    })
  })
}

export function stopRun(r, reason = 'Stopped by you.') {
  if (r.finished || r.stopReason) return
  r.stopReason = reason
  r.status = 'Stopping'
  const active = r.batches ? r.batches.at(-1) : r
  if (active && !active.finished && fs.existsSync(active.folder))
    fs.writeFileSync(join(active.folder, 'STOP'), 'stop')
}

export function completedItems(batch) {
  if (batch.status === 'Completed') return batch.items
  return batch.items.filter((_, i) => batch.results?.[i] === 'done')
}

// A known task-level issue can be set aside. Never restart the engine on a
// missing report, an unstarted task, a quota interruption or repeated failures.
function canRefill(batch) {
  if (batch.status === 'Completed') return true
  const results = batch.results
  return (
    batch.status === 'Needs review' &&
    results?.length === batch.items.length &&
    results.every((s) => ['done', 'waiting', 'failed', 'skipped'].includes(s)) &&
    (results.includes('done') || results.every((s) => s === 'waiting'))
  )
}

export async function runContinuous(r, { save, commit, discover, usage, execute = launch, now = Date.now }) {
  const opts = r.options
  const abort = new AbortController()
  r.batches = []
  r.done = 0
  const stopping = () => {
    if (!r.stopReason) {
      const clock = now()
      if (clock >= opts.wakeAt) stopRun(r, 'Wake-up time reached.')
      else if (clock >= opts.startAt) {
        const hit = reserveHit(opts, usage(), clock)
        if (hit) stopRun(r, hit)
      }
      if (r.stopReason) save()
    }
    if (r.stopReason) abort.abort()
    return !!r.stopReason
  }
  const guard = setInterval(stopping, 1000)
  try {
    let items = [...r.items]
    while (!stopping()) {
      const number = r.batches.length + 1
      if (number > 1) r.items.push(...items)
      const batch = {
        items,
        folder: join(r.folder, 'batch-' + number),
        exclude: r.exclude,
        boundaries: r.boundaries,
        status: 'Preparing',
        options: { ...opts, at: number === 1 ? opts.at : '' },
      }
      r.batches.push(batch)
      r.status = 'Preparing'
      save()
      await execute(
        batch,
        () => {
          r.pid = batch.pid
          if (!r.stopReason && !batch.finished) r.status = batch.status
          save()
        },
        { stop: stopping },
      )
      delete r.pid
      const completed = completedItems(batch)
      if (completed.length) {
        commit(completed)
        r.done += completed.length
      }
      if (stopping()) break
      if (!canRefill(batch)) {
        r.status = batch.status
        r.reason = 'Batch ' + number + ' needs attention. No more tasks were started.'
        return
      }
      const remaining = opts.taskLimit - r.items.length
      if (remaining <= 0) {
        r.reason = 'Task limit reached.'
        break
      }
      r.status = 'Refilling'
      save()
      items = await discover(r.items, remaining, abort.signal)
      if (stopping()) break
      if (!items.length) {
        r.reason = 'No more eligible work in the approved projects.'
        break
      }
      if (
        items.length > remaining ||
        items.some((i) => !r.allowed.includes(i.project) || r.items.some((t) => t.id === i.id))
      )
        throw Error('An unapproved or repeated task was blocked.')
    }
    r.status = r.stopReason ? 'Stopped' : r.done < r.items.length ? 'Needs review' : 'Completed'
    if (r.status === 'Needs review')
      r.reason += ' ' + (r.items.length - r.done) + ' unfinished. Check run details.'
    if (r.stopReason) r.reason = r.stopReason
  } catch (e) {
    r.status = 'Failed'
    r.reason = e.message
  } finally {
    clearInterval(guard)
    abort.abort()
    r.finished = now()
    save()
  }
}

export function runReport(r) {
  if (!r.batches) return report(r)
  const tasks = [],
    logs = [],
    reports = []
  for (const [index, batch] of r.batches.entries()) {
    const result = report(batch)
    const title = 'Batch ' + (index + 1) + ' · ' + batch.status + '\n'
    logs.push(title + result.log)
    if (result.report) reports.push(title + result.report)
    batch.items.forEach((_, i) =>
      tasks.push({ ...result.tasks[i], batch: index + 1, status: result.tasks[i]?.status || batch.status }),
    )
  }
  return { tasks, folder: r.folder, log: logs.join('\n'), report: reports.join('\n\n') }
}

export function runPatch(r, index, task, namesOnly) {
  if (!r.batches) return patchFile(r, index, task, namesOnly)
  for (const batch of r.batches) {
    if (index < batch.items.length) return patchFile(batch, index, task, namesOnly)
    index -= batch.items.length
  }
  throw Error('Snapshot unavailable.')
}

// Keep the review-time ranking and project guidance for this shift. Re-read
// the permissions, dismissals and completed IDs before admitting each batch.
export function nextBatch(settings, approved, fresh, previous, remaining, agents = ['claude', 'codex']) {
  const byId = new Map(fresh.map((p) => [p.id, p]))
  const projects = []
  for (const original of approved) {
    if (!accepts(profileFor(settings, original.path), agents)) continue
    const current = byId.get(original.id)
    if (!current || current.path !== original.path || current.stale) continue
    const findings = [...current.findings, ...original.findings.filter((f) => f.kind === 'Session')]
    if (!findings.length && (original.findings.length || previous.some((t) => t.project === original.id)))
      continue
    projects.push({ ...current, findings })
  }
  const allowed = approved.map((p) => p.id)
  const state = { settings: { ...settings, manual: true, order: allowed }, scan: { projects } }
  return refill(state, allowed, previous, remaining).map((t) => {
    const p = approved.find((p) => p.id === t.project)
    return {
      ...t,
      assignment: profileFor(settings, p.path, t),
      mode: 'autonomous',
      name: p.name,
      path: p.path,
      context: p.context,
      git: byId.get(t.project).git,
    }
  })
}

// Only include explicit pins for eligible autonomous projects. Refill any
// open seats with fresh findings, keeping the normal priority order.
export function bedtimePlan(settings, approved, fresh, limit, agents = ['claude', 'codex']) {
  const projects = new Map(approved.map((p) => [p.id, p]))
  const pins = settings.tasks
    .filter(
      (t) =>
        projects.has(t.project) && accepts(profileFor(settings, projects.get(t.project).path, t), agents),
    )
    .slice(0, limit)
    .map((t) => {
      const p = projects.get(t.project)
      return {
        ...t,
        assignment: profileFor(settings, p.path, t),
        name: p.name,
        path: p.path,
        mode: p.mode,
        context: p.context,
        git: fresh.find((f) => f.id === p.id)?.git,
      }
    })
  const free = Math.min(limit, settings.n) - pins.length
  if (free <= 0) return pins
  const rest = approved.filter((p) => !pins.some((t) => t.project === p.id))
  return pins.concat(nextBatch(settings, rest, fresh, pins, free, agents))
}
