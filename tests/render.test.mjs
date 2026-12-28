import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Governor, levels, renderBudget } from '../src/render/quality.ts'
import { figure } from '../src/life/figures.ts'
import { buildSurfaceData, kinds, size as width } from '../src/render/surfaceData.ts'
import { Vector3 } from 'three'
import { Batch } from '../src/world/geometry.ts'
import { splitIntoTiles } from '../src/world/tiles.ts'

const run = (governor, seconds, frame) => {
  for (let t = 0; t < seconds; t += frame(governor.level)) governor.tick(frame(governor.level))
}

test('touch screens retain detail at the lowest setting and skip motion blur', () => {
  const touch = renderBudget(true), desktop = renderBudget(false)
  assert.ok(touch.dpr < desktop.dpr && touch.shadow < desktop.shadow)
  for (const level of touch.levels) {
    assert.equal(level.blur, false)
    assert.ok(touch.dpr * level.output >= 1.2)
    assert.ok(touch.pixels * level.scale ** 2 >= 750000)
  }
})

test('town characters keep their details in one bounded torso mesh', () => {
  for (const role of ['knight', 'royalGuard', 'archer', 'local', 'baker', 'merchant', 'carrier',
    'farmer', 'logger', 'fisher', 'smith', 'link', 'zelda', 'rhomam', 'dog', 'hen', 'sheep', 'muzzle']) {
    const mesh = figure(role)
    assert.equal(mesh.groups.length, 0, role)
    const hero = ['link', 'zelda', 'rhomam'].includes(role)
    assert.ok(mesh.attributes.position.count / 3 <= (hero ? 1300 : 800), role)
    for (const a of Object.values(mesh.attributes)) assert.ok(a.array.every(Number.isFinite), role)
    mesh.dispose()
  }
})

test('quality recovers after a demanding view returns to a steady 60 fps', () => {
  const governor = new Governor()
  run(governor, 9, level => level ? 1 / 60 : 1 / 30)
  assert.equal(governor.level, 1)
  run(governor, 25, () => 1 / 60)
  assert.equal(governor.level, 0)
})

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

test('occasional dropped frames that still average above 50 fps lower quality', () => {
  const governor = new Governor()
  let i = 0
  run(governor, 20, level => level === 0 && i++ % 7 === 0 ? 2 / 60 : 1 / 60)
  assert.equal(governor.level, 1)
})

test('a rare hitch does not cost quality', () => {
  const governor = new Governor()
  let i = 0
  run(governor, 30, () => i++ % 40 === 0 ? 0.06 : 1 / 60)
  assert.equal(governor.level, 0)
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
  const data = buildSurfaceData()
  const size = width * width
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

test('tiles together hold every triangle once and stay inside their bounds', () => {
  const b = new Batch()
  for (let i = 0; i < 60; i++) b.box(i * 7 - 200, i % 5, (i * 37) % 300 - 150, 3, 2, 3, '#805331')
  const whole = b.geometry()
  const tiles = splitIntoTiles(whole, 64)
  assert.ok(tiles.length > 5)
  const seen = tiles.flatMap(t => [...t.index.array])
  assert.deepEqual(seen.sort((a, b) => a - b), Array.from({ length: whole.getAttribute('position').count }, (_, i) => i))
  const p = new Vector3()
  for (const tile of tiles) for (const i of tile.index.array)
    assert.ok(tile.boundingSphere.containsPoint(p.fromBufferAttribute(whole.getAttribute('position'), i)))
})
