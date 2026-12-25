import { dirname, join } from 'node:path'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { gitBytes } from './runner.mjs'
import { runPatch, runReport } from './continuous.mjs'
import { inside, norm, info, privateFile } from './common.mjs'
import { permission } from './plan.mjs'

export function testsReported(task) {
  const text = [task?.done, task?.notes, task?.note].filter(Boolean).join('\n')
  const lines = text.split(/\r?\n/).filter((l) => /\b(tests?|testing|pytest|vitest|jest|specs?)\b/i.test(l))
  const failed = lines.find((l) =>
    /\b(failed|failing|failures?|errors?)\b/i.test(
      l.replace(/\b(?:0|no) (?:(?:failed|failing) tests?|failed|failures?|errors?)\b/gi, ''),
    ),
  )
  if (failed) return 'Failures reported'
  // Instructions like "expect PASS" and references to old passing fixtures
  // aren't evidence that this attempt actually ran the tests.
  if (
    /\b(could not run anything|never executed|no tests (?:were )?run)\b/i.test(text) ||
    lines.some((l) =>
      /\b(not run|didn.t run|could not run|skipped|unable to run|not tested|not executed|did not run|not (?:actually )?been run)\b/i.test(
        l,
      ),
    )
  )
    return 'Skipped or incomplete'
  if (
    lines.some(
      (l) =>
        !/\b(expect(?:ed)?|should|would|previously)\b/i.test(l) &&
        /\b(?:tests?|specs?|pytest|vitest|jest)\b.{0,50}\b(?:passed|succeeded|successful)\b|\bpassed (?:all )?(?:\d+ )?tests\b/i.test(
          l,
        ),
    )
  )
    return 'Passed'
  return 'Unknown'
}

// Cache the overview, but recheck file ownership during bulk review and apply.
const indexes = new WeakMap()
async function indexRun(run) {
  const tasks = runReport(run).tasks
  const rows = run.items.map((item, i) => ({
    status: tasks[i]?.status || run.results?.[i] || 'unavailable',
    tests: testsReported(tasks[i]),
    files: [],
    overlaps: [],
  }))
  const owners = new Map()
  let next = 0
  async function inspect() {
    while (next < rows.length) {
      const i = next++,
        row = rows[i],
        item = run.items[i]
      if (!item.project || !tasks[i]?.dir) continue
      try {
        const bytes = await runPatch(run, i, tasks[i], true)
        row.files = bytes.toString().split('\0').filter(Boolean)
        for (const file of row.files) {
          const key = norm(join(item.path, file))
          if (!owners.has(key)) owners.set(key, [])
          owners.get(key).push(i)
        }
      } catch {
        row.unavailable = true
      }
    }
  }
  await Promise.all([inspect(), inspect(), inspect()])
  function overlap(indices, others) {
    for (const i of indices)
      for (const j of others) {
        if (i === j) continue
        if (!rows[i].overlaps.includes(j)) rows[i].overlaps.push(j)
        if (!rows[j].overlaps.includes(i)) rows[j].overlaps.push(i)
      }
  }
  for (const [file, indices] of owners) {
    if (indices.length > 1) overlap(indices, indices)
    // A new file and a new directory under the same name also conflict.
    for (let dir = dirname(file); dir !== dirname(dir); dir = dirname(dir)) {
      if (owners.has(dir)) overlap(indices, owners.get(dir))
    }
  }
  return rows
}

export async function inspectRun(run, refresh = false) {
  if (refresh || !indexes.has(run)) indexes.set(run, indexRun(run))
  const rows = (await indexes.get(run)).map((row, i) => ({
    ...row,
    decision: run.decisions?.[i],
    answered: !!run.answers?.[i],
  }))
  const count = (status) => rows.filter((row) => row.status === status).length
  return {
    rows,
    projects: new Set(run.items.map((i) => i.project).filter(Boolean)).size,
    done: count('done'),
    waiting: rows.filter((row) => row.status === 'waiting' && !row.answered).length,
    failed: count('failed'),
    other: rows.length - count('done') - count('waiting') - count('failed'),
    patches: rows.filter((row) => row.files.length && !row.decision).length,
    unavailable: rows.filter((row) => row.unavailable).length,
  }
}

export function checkProject(state, item) {
  const { settings: s } = state
  const project = state.scan.projects.find((p) => p.id === item.project && p.path === item.path)
  if (
    !project ||
    project.stale ||
    s.hidden.includes(project.id) ||
    permission(s, project.id) === 'disabled' ||
    !s.roots.some((dir) => inside(project.path, dir)) ||
    s.exclude.some((dir) => inside(project.path, dir)) ||
    !info(project.path)?.isDirectory()
  )
    throw Error('Project unavailable. Check folder permissions and run a new sweep.')
}

function validateTarget(state, item, files) {
  checkProject(state, item)
  const root = item.path
  if (norm(fs.realpathSync.native(root)) !== norm(root)) throw Error('The project folder is redirected.')
  const other = state.scan.projects.filter((p) => p.path !== root && inside(p.path, root))
  const seen = new Set()
  for (const file of files) {
    const parts = file.name.split('/')
    const target = join(root, file.name)
    if (
      !inside(target, root) ||
      parts.some(
        (p) =>
          !p ||
          /[\\:\x00-\x1f]|[ .]$|^(?:\.git|\.sleepytoken|git~\d|con|prn|aux|nul|com\d|lpt\d)(?:$|\.)/i.test(p),
      ) ||
      privateFile(parts.at(-1)) ||
      seen.has(norm(target)) ||
      state.settings.exclude.some((dir) => inside(target, dir)) ||
      other.some((p) => inside(target, p.path))
    )
      throw Error('Protected or ambiguous path. Review the export manually.')
    seen.add(norm(target))
    let p = root
    for (const part of parts) {
      p = join(p, part)
      const stat = fs.lstatSync(p, { throwIfNoEntry: false })
      if (
        stat &&
        (stat.isSymbolicLink() ||
          (p === target ? !stat.isFile() : !stat.isDirectory() || info(join(p, '.git'))))
      )
        throw Error('File type, link or nested project prevents applying ' + file.name)
    }
  }
}

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const applyArgs = ['apply', '--whitespace=nowarn', '--check']

// Never accept a file path or diff from the browser. The hash binds approval
// to the complete diff the user saw, including all new and deleted files.
async function preparePatch(state, run, i, approval, task) {
  const item = run.items[i]
  const bytes = await runPatch(run, i, task)
  const hash = digest(bytes)
  if (approval !== undefined && hash !== approval) throw Error('Results changed. Review this patch again.')
  const stats = await gitBytes(run.folder, ['apply', '--numstat', '-z', '-'], bytes)
  const files = stats
    .toString()
    .split('\0')
    .filter(Boolean)
    .map((line) => {
      const [add, del, ...name] = line.split('\t')
      return { name: name.join('\t'), add, del }
    })
  const text = bytes.toString()
  const large = bytes.length > 750000 || text.split('\n', 15001).length > 15000
  let issue = ''
  try {
    if (large) throw Error('Too large for inline review. Inspect the exported patch.')
    if (
      !files.length ||
      files.some((f) => f.add === '-') ||
      !Buffer.from(text).equals(bytes) ||
      /^(?:new file mode|deleted file mode|new mode|old mode) (?:120000|160000)/m.test(text)
    )
      throw Error('Binary, link or unsupported file. Inspect the exported patch.')
    validateTarget(state, item, files)
    if (approval !== undefined && run.decisions?.[i]) throw Error('Patch already reviewed.')
    await gitBytes(item.path, [...applyArgs, '-'], bytes)
  } catch (e) {
    issue = e.stderr ? 'Cannot apply cleanly. ' + e.stderr.toString().trim().slice(0, 300) : e.message
    if (approval !== undefined) throw Error(issue)
  }
  return {
    bytes,
    hash,
    files,
    issue,
    diff: large
      ? ''
      : text.replace(/^GIT binary patch\n[\s\S]*?(?=^diff --git |(?![\s\S]))/gm, 'Binary content omitted\n'),
  }
}

export async function previewPatch(state, run, i, approval) {
  const { bytes, ...preview } = await preparePatch(state, run, i, approval)
  if (approval === undefined) return preview
  validateTarget(state, run.items[i], preview.files)
  await gitBytes(run.items[i].path, [...applyArgs, '--apply', '-'], bytes)
}

function individualReason(run, rows, index) {
  const row = rows[index]
  if (run.decisions?.[index]) return 'Already reviewed.'
  if (row.unavailable || !row.files.length) return 'No available patch.'
  if (row.status !== 'done') return 'Unfinished task. Review partial work individually.'
  const shared = row.overlaps.filter((i) => !run.decisions?.[i])
  if (shared.length)
    return 'Shares files with ' + shared.map((i) => 'task ' + (i + 1)).join(', ') + '. Review individually.'
  return ''
}

export async function previewAll(state, run) {
  const { rows } = await inspectRun(run, true)
  const tasks = runReport(run).tasks
  const patches = []
  for (const [index, row] of rows.entries()) {
    if (run.decisions?.[index] || (!row.files.length && !row.unavailable)) continue
    const entry = { index, tests: row.tests, issue: individualReason(run, rows, index) }
    patches.push(entry)
    if (entry.issue) continue
    try {
      const { hash, files, diff, issue } = await preparePatch(state, run, index, undefined, tasks[index])
      if (issue) entry.issue = issue
      else Object.assign(entry, { hash, files, diff })
    } catch (e) {
      entry.issue = e.message
    }
  }
  return patches
}

// Rebuild every selected patch and check every destination before writing.
// Git applies a single combined patch per folder. Persist each folder's
// decisions immediately so a later I/O error never loses earlier results.
export async function applySelected(state, run, selection, save) {
  const { rows } = await inspectRun(run, true)
  const tasks = runReport(run).tasks
  const groups = new Map()
  for (const { index, hash } of selection) {
    const item = run.items[index]
    try {
      const reason = individualReason(run, rows, index)
      if (reason) throw Error(reason)
      const { bytes, files } = await preparePatch(state, run, index, hash, tasks[index])
      const key = norm(item.path)
      if (!groups.has(key)) groups.set(key, { item, indices: [], files: [], parts: [] })
      const group = groups.get(key)
      group.indices.push(index)
      group.files.push(...files)
      group.parts.push(bytes)
    } catch (e) {
      throw Error('Task ' + (index + 1) + ' · ' + e.message)
    }
  }
  for (const group of groups.values()) {
    validateTarget(state, group.item, group.files)
    group.bytes = Buffer.concat(group.parts)
    await gitBytes(group.item.path, [...applyArgs, '-'], group.bytes)
  }
  const applied = []
  for (const { item, indices, files, bytes } of groups.values()) {
    try {
      validateTarget(state, item, files)
      await gitBytes(item.path, [...applyArgs, '--apply', '-'], bytes)
      run.decisions ||= {}
      for (const index of indices) run.decisions[index] = 'Applied'
      applied.push(...indices)
      save()
    } catch (e) {
      return { applied, error: item.name + ' · ' + (e.stderr?.toString().trim() || e.message).slice(0, 300) }
    }
  }
  return { applied }
}
