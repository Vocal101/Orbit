import test from 'node:test'
import assert from 'node:assert/strict'
import { look, headBlocks } from '../ui/characters.js'

test('each sub-agent keeps the same appearance across activity and floor changes', () => {
  const ids = Array.from({ length: 64 }, (_, i) => 'desk-' + i)
  const roster = ids.map((id) => look(id))
  assert.deepEqual(
    [...ids]
      .reverse()
      .map((id) => look(id))
      .reverse(),
    roster,
  )
  assert.equal(new Set(roster.map((c) => c.style)).size, 7)
  assert.equal(new Set(roster.map((c) => c.coat)).size, 7)
})

test('portraits and animated faces share valid voxel geometry with two independent eye positions', () => {
  for (let style = 0; style < 7; style++)
    for (const glasses of [true, false])
      for (const phones of [true, false]) {
        const clothes = { ...look('sample'), style, glasses, phones }
        const blocks = headBlocks(clothes)
        assert.deepEqual(blocks, headBlocks(clothes))
        for (const { color, x, y, z, w, h, d } of blocks) {
          assert.match(color, /^#[0-9a-f]{6}$/i)
          assert([x, y, z, w, h, d].every(Number.isFinite))
          assert(w > 0 && h > 0 && d > 0)
          assert(Math.abs(y) + h / 2 <= 8 && Math.abs(z) + d / 2 <= 8)
        }
        const eyes = blocks.filter((b) => b.blink)
        assert(eyes.some((b) => b.z < 0) && eyes.some((b) => b.z > 0))
      }
})
