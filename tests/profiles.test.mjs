import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  automatic,
  checkProfile,
  profileArgs,
  profileFor,
  agentKey,
  profileLabel,
} from '../nightshift/lib/profiles.mjs'
import { launch, report, config } from '../nightshift/lib/runner.mjs'
import { bedtimePlan, nextBatch } from '../nightshift/lib/continuous.mjs'
import { visibleModels } from '../lib/model-catalog.mjs'

const astra = { provider: 'codex', model: 'gpt-6.3-astra', effort: 'high' }
const sonnet = { provider: 'claude', model: 'sonnet', effort: 'low' }
const lighter = { provider: 'codex', model: 'gpt-6-luna', effort: 'low' }
const catalog = [{ id: astra.model, name: 'GPT-6.3-Astra', efforts: ['low', 'high'] }]
test('explicit task, folder, app and automatic defaults resolve in order', () => {
  const path = 'C:/Work/Example/'
  const settings = { agentDefault: astra, projectAgents: { [agentKey(path)]: sonnet } }
  assert.deepEqual(profileFor({}, path), automatic)
  assert.deepEqual(profileFor(settings, 'another project'), astra)
  assert.deepEqual(profileFor(settings, 'c:\\work\\EXAMPLE'), sonnet)
  assert.deepEqual(profileFor(settings, path, { profile: lighter }), lighter)
  assert.deepEqual(profileFor(settings, path, { profile: automatic }), automatic)
  assert.deepEqual(profileFor(settings, path, { profile: null }), sonnet)
  assert.match(profileLabel(astra), /Astra · High/)
  assert.deepEqual(profileArgs(automatic), [])
  assert.deepEqual(profileArgs(astra), ['--model', 'gpt-6.3-astra', '-c', 'model_reasoning_effort=high'])
  assert.deepEqual(profileArgs(sonnet), ['--model', 'sonnet', '--effort', 'low'])
})
test('only visible public fields reach the catalog, invalid switches and efforts are rejected', () => {
  const row = {
    slug: astra.model,
    display_name: 'GPT-6.3-Astra',
    visibility: 'list',
    instructions: 'private',
    supported_reasoning_levels: [{ effort: 'low' }, { effort: 'high' }, { effort: 'other' }],
  }
  assert.deepEqual(visibleModels({ models: [row, { ...row, slug: 'secret', visibility: 'hide' }] }), catalog)
  for (const profile of [
    { ...astra, model: '--help' },
    { ...astra, model: 'x;dir' },
    { ...astra, effort: 'max' },
    { ...sonnet, effort: 'ultra' },
    { ...sonnet, provider: 'auto' },
    { ...sonnet, provider: 'custom' },
  ])
    assert.throws(() => checkProfile(profile, catalog))
  assert.throws(() => config({ agents: ['codex'] }, null, [sonnet]), /not selected/)
})
test('recurring pins and refill work honor project overrides and selected providers', () => {
  const pool = ['first', 'second'].map((id) => ({
    id,
    path: id,
    mode: 'autonomous',
    name: id,
    findings: [{ id: 'lead' + id, title: 'Fix ' + id, source: 'file', kind: 'TODO' }],
    recent: [],
  }))
  const s = {
    agentDefault: astra,
    projectAgents: { first: sonnet },
    tasks: [{ id: 'pin01', project: 'first', text: 'Do it', profile: lighter }],
    permissions: { first: 'autonomous', second: 'autonomous' },
    hidden: [],
    order: [],
    edits: {},
    meta: {},
    n: 3,
    skip: [],
    dismissed: [],
  }
  const blocked = { ...s, tasks: [{ id: 'leadfirst', text: 'Fix first', project: 'first', profile: astra }] }
  assert.deepEqual(bedtimePlan(blocked, pool, pool, 10, ['claude']), [])
  const night = bedtimePlan(s, pool, pool, 10, ['codex'])
  assert.deepEqual(
    night.map((t) => t.assignment),
    [lighter, astra],
  )
  assert.deepEqual(nextBatch(s, pool, pool, night, 10, ['codex']), [])
  assert.deepEqual(
    nextBatch(s, pool, pool, night, 10, ['claude']).map((t) => t.assignment),
    [sonnet],
  )
  assert.deepEqual(
    bedtimePlan(s, pool, pool, 10, ['claude']).map((t) => t.assignment),
    [sonnet],
  )
})
test(
  'mixed-provider engine applies model and effort on each turn and does not leak them to the next task',
  { timeout: 120000 },
  async (t) => {
    const root = fs.mkdtempSync(join(tmpdir(), 'orbit-routing-'))
    t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 }))
    const dir = join(root, 'project')
    fs.mkdirSync(dir)
    fs.writeFileSync(join(dir, 'index.html'), 'example')
    const script = join(root, 'worker.cjs')
    fs.writeFileSync(
      script,
      [
        "const fs=require('fs')",
        'const [agent,prompt,...args]=process.argv.slice(2)',
        "const name=fs.existsSync('.sleepytoken/SPEC.md')?'DONE':'SPEC'",
        "fs.writeFileSync('.sleepytoken/'+name+'.md',JSON.stringify({agent,args}))",
      ].join('\n'),
    )
    const agents = ['codex', 'claude']
    const commands = Object.fromEntries(agents.map((a) => [a, [process.execPath, script, a, '{prompt}']]))
    const assignments = [sonnet, astra, lighter, { provider: 'claude', model: '', effort: '' }]
    const r = {
      folder: join(root, 'job'),
      items: assignments.map((assignment, i) => ({
        assignment,
        name: 'Example',
        id: 'item' + i,
        text: 'Example task ' + i,
        project: 'demo1',
        path: dir,
      })),
      options: { agents, minutes: 5, limit: 1, reserve: 0 },
    }
    await launch(r, () => {}, { commands })
    assert.equal(r.status, 'Completed', r.log)
    const rep = report(r)
    for (const [index, assignment] of assignments.entries()) {
      const expected = { agent: assignment.provider, args: profileArgs(assignment) }
      assert.deepEqual(JSON.parse(rep.tasks[index].spec), expected)
      assert.deepEqual(JSON.parse(rep.tasks[index].done), expected)
    }
  },
)
