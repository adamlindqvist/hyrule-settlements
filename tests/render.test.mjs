import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Governor, levels } from '../src/render/quality.ts'
import { kinds, surfaceMaps } from '../src/render/surfaceMaps.ts'
import { Batch } from '../src/world/geometry.ts'

const run = (governor, seconds, frame) => {
  for (let t = 0; t < seconds; t += frame(governor.level)) governor.tick(frame(governor.level))
}

test('a steady 60 fps keeps full quality', () => {
  const governor = new Governor()
  run(governor, 30, () => 1 / 60)
  assert.equal(governor.level, 0)
})

test('slow frames lower quality only until the budget is met', () => {
  const governor = new Governor()
  run(governor, 40, level => [0.034, 0.026, 0.0165, 0.012][level])
  assert.equal(governor.level, 2)
})

test('a fixed 30 fps cap restores full quality instead of degrading it for nothing', () => {
  const governor = new Governor()
  run(governor, 60, () => 1 / 30)
  assert.equal(governor.level, 0)
})

test('the slowest device stops at the lowest level', () => {
  const governor = new Governor()
  run(governor, 120, level => [0.12, 0.1, 0.08, 0.06][level])
  assert.equal(governor.level, levels.length - 1)
})

test('stalls from loading or a hidden tab are ignored', () => {
  const governor = new Governor()
  for (let i = 0; i < 500; i++) governor.tick(0.5)
  assert.equal(governor.level, 0)
})

test('surface detail keeps the painted palette on average', () => {
  const { data, width, height } = surfaceMaps().image
  const size = width * height
  kinds.forEach((kind, layer) => {
    if (kind === 'noise') return
    let sum = 0
    for (let i = 0; i < size; i++) sum += data[(layer * size + i) * 4 + 3]
    const mean = sum / size / 255
    assert.ok(Math.abs(mean - 0.5) < 0.03, `${kind} averages ${mean}`)
  })
})

test('timber grain follows the long side of a beam', () => {
  const grain = (...size) => {
    const b = new Batch()
    b.box(0, 0, 0, ...size, '#805331')
    return [...b.geometry().getAttribute('grain').array.slice(0, 6)]
  }
  assert.deepEqual(grain(4, 0.2, 0.2), Array(6).fill(1))
  assert.deepEqual(grain(0.2, 4, 0.2), Array(6).fill(0))
})
