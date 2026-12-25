import { execFileSync } from 'node:child_process'
import { join, relative } from 'node:path'
import fs from 'node:fs'
import { workerData, parentPort } from 'node:worker_threads'
import { ignoreDir, privateFile, inside, info } from './common.mjs'

export function snapshot(project, dest, exclude = []) {
  const root = project.path
  if (!info(root)?.isDirectory() || inside(dest, root))
    throw Error('Source folder unavailable or contains the output directory')
  const git = (cwd, ...args) =>
    execFileSync(
      'git',
      [
        '-c',
        'core.hooksPath=NUL',
        '-c',
        'core.fsmonitor=false',
        '-c',
        'commit.gpgsign=false',
        '-c',
        'user.name=Nightshift',
        '-c',
        'user.email=local@nightshift.invalid',
        '-C',
        cwd,
        ...args,
      ],
      { timeout: 60000, windowsHide: true, maxBuffer: 10000000, encoding: 'utf8' },
    )
  const allowed = project.git
    ? new Set(git(root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z').split('\0'))
    : null
  let size = 0,
    files = 0,
    skipped = 0,
    dirs = 0
  function copy(src, to) {
    if (++dirs > 3500) throw Error('Too many folders for a snapshot. Choose a smaller project.')
    fs.mkdirSync(to, { recursive: true })
    for (const d of fs.readdirSync(src, { withFileTypes: true })) {
      const file = join(src, d.name),
        target = join(to, d.name)
      if (d.isSymbolicLink() || exclude.some((x) => inside(file, x))) continue
      if (d.isDirectory()) {
        if (
          !ignoreDir(d.name) &&
          !info(join(file, '.git')) &&
          !/^(?:secrets?|credentials?|certs?|backups?)$/i.test(d.name)
        )
          copy(file, target)
      } else if (d.isFile()) {
        if (allowed && !allowed.has(relative(root, file).replaceAll('\\', '/'))) continue
        const len = fs.lstatSync(file).size
        if (
          privateFile(d.name) ||
          len > 12e6 ||
          /\.(?:zip|7z|rar|dll|exe|bak|log|sqlitedb|msi|dmp|pdb|tar|gz|mp4|mov|iso|sql\.gz)$/i.test(d.name)
        ) {
          skipped++
          continue
        }
        if ((size += len) > 300e6 || ++files > 15000)
          throw Error('Snapshot exceeds 300 MB or 15,000 files. Exclude large folders in sweep settings.')
        fs.copyFileSync(file, target, fs.constants.COPYFILE_EXCL)
      }
    }
  }
  copy(root, dest)
  if (!files) throw Error('No eligible source files were found in ' + project.name)
  git(dest, 'init', '--quiet')
  git(dest, 'add', '--force', '--all')
  git(dest, 'commit', '--quiet', '-m', 'Nightshift starting snapshot')
  return { files, skipped, size, base: git(dest, 'rev-parse', 'HEAD').trim() }
}
if (parentPort) parentPort.postMessage(snapshot(...workerData))
