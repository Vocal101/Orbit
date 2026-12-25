import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
export const day = 86400000
export const idFor = (s) => createHash('sha256').update(s).digest('hex').slice(0, 18)
export const norm = (s) =>
  path
    .resolve(s)
    .replace(/^\\\\\?\\/, '')
    .toLowerCase()
export const inside = (s, dir) => norm(s) === norm(dir) || norm(s).startsWith(norm(dir) + path.sep)
export function entries(p) {
  try {
    return fs.readdirSync(p, { withFileTypes: true })
  } catch {
    return []
  }
}
export function info(p) {
  try {
    return fs.lstatSync(p)
  } catch {
    return null
  }
}
export function read(p, max = 400000) {
  try {
    const stat = info(p)
    if (stat?.isFile() && stat.size <= max) return fs.readFileSync(p, 'utf8')
  } catch {}
  return ''
}
export const ignoreDir = (s) =>
  s.startsWith('.') ||
  /^(?:node_modules|bower_components|packages-cache|vendor|__pycache__|env|venv|build|cache|coverage|dist|out|target|archive[s]?|temp|tmp|generated|staging|backups?|logs?|tools-cache|library-cache|obj|appdata|\$recycle.bin|system volume information|program files.*|windows|programdata)$/i.test(
    s,
  )
export const privateFile = (s) =>
  /(^\.env|\.pem$|\.key$|\.pfx$|\.p12$|\.sqlite\d*$|\.db$|^\.npmrc|^\.pypirc|^id_rsa|^id_ed25519|^\.git$|^\.gitmodules|^\.gitattributes|^wp-config\.php|(?:^|[._-])(?:credentials?|tokens?|secrets?|private|passwords?|auth|service[-_]?account)(?:[._-]|$))/i.test(
    s,
  )
export function clean(text, n = 420) {
  return String(text)
    .slice(0, 6000)
    .replace(
      /(?:[a-z0-9_.+-]+@[a-z0-9_.-]+\.[a-z]{2,}|https?:\/\/\S+|[a-zA-Z0-9_=-]{36,}|\b(?:sk-|ghp_|github_pat_|xox[baprs]-|AKIA|eyJ)[\w.-]{9,})/gi,
      '[redacted]',
    )
    .replace(
      /\b(?:[\w-]*(?:token|key|secret|passw(?:or)?d)|authorization|bearer)\s*[:= ]\s*["']?[^\s'"]+/gi,
      '[redacted]',
    )
    .replace(/[\u0000-\u001F\s]+/g, ' ')
    .trim()
    .slice(0, n)
}

// Windows may briefly hold either file open during rapid dashboard updates.
// Keep the old file intact until the replacement can be renamed into place.
export function saveJson(file, data) {
  const text = JSON.stringify(data),
    tmp = file + '.tmp'
  for (let attempt = 0; ; attempt++) {
    try {
      fs.writeFileSync(tmp, text)
      fs.renameSync(tmp, file)
      return
    } catch (e) {
      if (attempt >= 4 || !['EBUSY', 'EPERM', 'EACCES'].includes(e.code)) throw e
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20 * 2 ** attempt)
    }
  }
}
