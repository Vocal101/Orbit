import { join } from 'node:path'
import { homedir } from 'node:os'
import { read, info } from '../nightshift/lib/common.mjs'
import { modelId, effortOptions } from '../nightshift/lib/profiles.mjs'

// Use the CLI's own account-specific list. Never forward prompts, metadata
// or hidden services from the cache to the browser.
export function visibleModels(cache) {
  const models = new Map()
  for (const m of cache?.models || []) {
    if (m?.visibility !== 'list' || typeof m.slug !== 'string' || !modelId.test(m.slug)) continue
    const efforts = m.supported_reasoning_levels
      ?.map((row) => row.effort)
      .filter((level) => effortOptions.codex.includes(level))
    models.set(m.slug, { id: m.slug, name: String(m.display_name || m.slug).slice(0, 90), efforts })
  }
  return [...models.values()]
}
let stamp,
  catalog = []
export function modelCatalog() {
  const home = process.env.CODEX_HOME || join(homedir(), '.codex')
  const files = ['models_cache.codex_work_desktop.json', 'models_cache.json'].map((f) => join(home, f))
  const current = files.map((f) => info(f)?.mtimeMs).join(':')
  if (current !== stamp) {
    const merged = new Map()
    for (const file of files) {
      try {
        for (const row of visibleModels(JSON.parse(read(file, 16000000)))) merged.set(row.id, row)
      } catch {}
    }
    catalog = [...merged.values()]
    stamp = current
  }
  return catalog
}
