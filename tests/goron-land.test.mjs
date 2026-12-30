import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrival } from '../src/maps.ts'
import { emptyWorld } from '../src/build/planning.ts'
import { viewPose } from '../src/view.ts'
import { fieldEdge, LIMIT, SOUTH } from '../src/world/field.ts'
import { coneHeight, goronLandModel } from '../src/world/goronLandModel.ts'
import { bankWidth, bones, crater, hearthPlace, hollows, landHeight, landRocks, lavaGap, lavaLevel, regionAt, regions, springLevel, springs, streams } from '../src/world/goronLand.ts'

const model = goronLandModel()

test('the landscape is as large as Hyrule Field, with every region in its own place', () => {
  const box = (model.ground.computeBoundingBox(), model.ground.boundingBox)
  assert.ok(box.min.x < -LIMIT - 60 && box.max.x > LIMIT + 60 && box.min.z < -LIMIT - 60 && box.max.z > SOUTH + 60)
  for (const r of regions) {
    assert.equal(regionAt(r.x, r.z), r)
    assert.ok(fieldEdge(r.x, r.z) < 0 && lavaGap(r.x, r.z) > 8, r.name)
  }
  assert.equal(regionAt(hearthPlace.x, hearthPlace.z).name, 'Eldslätten')
  const { x, z } = arrival('goron')
  assert.ok(fieldEdge(x, z) < 0)
})

test('the lava lies in a channel below the land all the way, and never on top of it', () => {
  assert.equal(lavaLevel(0), 0)
  assert.equal(lavaLevel(-LIMIT), 0)
  assert.ok(lavaLevel(-LIMIT - 40) > 6)
  let checked = 0
  for (const line of streams) for (const p of line) {
    if (fieldEdge(p.x, p.z) > -4) continue
    assert.ok(landHeight(p.x, p.z) < lavaLevel(p.z) - 0.5, 'The bed is covered by lava')
    // Look for the closest edge of the channel in every direction.
    for (let i = 0; i < 12; i++) for (let d = 1; d < 16; d += 0.25) {
      const x = p.x + d * Math.sin(i * Math.PI / 6), z = p.z + d * Math.cos(i * Math.PI / 6), gap = lavaGap(x, z)
      if (gap < bankWidth) continue
      checked++
      assert.ok(landHeight(x, z) > lavaLevel(z) + 1.6, `${x} ${z} ${landHeight(x, z)}`)
      break
    }
  }
  assert.ok(checked > 500)
  // The sheet itself is level wherever it can be seen on the map.
  const { position, depth } = model.lava.attributes
  for (let i = 0; i < position.count; i++) if (position.getZ(i) > -LIMIT) {
    assert.equal(position.getY(i), 0)
    if (depth.getX(i) > 0.3) assert.ok(landHeight(position.getX(i), position.getZ(i)) < 0.1)
  }
})

test('the land rolls, but leaves most of the ground gentle enough for a village', () => {
  let gentle = 0, dry = 0, low = Infinity, high = -Infinity
  for (let x = -98; x < 99; x += 2) for (let z = -98; z < 149; z += 2) {
    if (lavaGap(x, z) < bankWidth) continue
    dry++
    const y = landHeight(x, z)
    assert.ok(Number.isFinite(y))
    low = Math.min(low, y)
    high = Math.max(high, y)
    if (Math.hypot(landHeight(x + 0.5, z) - y, landHeight(x, z + 0.5) - y) * 2 < 0.3) gentle++
  }
  assert.ok(gentle / dry > 0.7, gentle / dry)
  assert.ok(high - low > 8)
  for (const c of hollows) {
    // A level floor, a high wall and a way in.
    assert.ok(Math.abs(landHeight(c.x + c.radius * 0.5, c.z) - landHeight(c.x, c.z)) < 0.4)
    const wall = turn => landHeight(c.x + 1.08 * c.radius * Math.sin(turn), c.z + 1.08 * c.radius * Math.cos(turn)) - landHeight(c.x, c.z)
    assert.ok(wall(c.door + Math.PI) > 2.4 && wall(c.door) < 1.6, `${wall(c.door + Math.PI)} ${wall(c.door)}`)
  }
  for (const s of springs) assert.ok(landHeight(s.x, s.z) < springLevel - 0.5)
})

test('stones keep clear of the lava, the springs, the fire and the skeleton', () => {
  const rocks = landRocks()
  assert.deepEqual(rocks, landRocks())
  for (const kind of ['pillar', 'boulder', 'ore']) assert.ok(rocks.filter(r => r.kind === kind).length > 40)
  for (const r of rocks) {
    assert.ok(lavaGap(r.x, r.z) > 3 && fieldEdge(r.x, r.z) < 0)
    assert.ok(Math.hypot(r.x - hearthPlace.x, r.z - hearthPlace.z) > 17)
    assert.ok(Math.hypot(r.x - bones.x, r.z - bones.z) > 15)
    for (const s of springs) assert.ok(Math.hypot(r.x - s.x, r.z - s.z) > s.radius)
  }
})

test('every model is finite and the volcano stands beyond the map', () => {
  const { ground, lava, horizon, volcano, landmarks, springs: pools } = model
  for (const g of [ground, lava, horizon, ...Object.values(volcano), ...Object.values(landmarks), ...Object.values(pools)])
    for (const a of Object.values(g.attributes)) assert.ok(a.count && a.array.every(Number.isFinite))
  assert.ok(crater.z < -LIMIT - 100 && coneHeight(15) > 80)
  // Its foot never reaches the ground that can be built on.
  assert.ok(coneHeight(crater.z * -1 - LIMIT) < 0)
  horizon.computeBoundingBox()
  assert.ok(horizon.boundingBox.max.y > 30)
})

test('the camera never dips below the ground or into a stone', () => {
  const world = emptyWorld(), { surface } = model
  for (let x = -100; x <= 100; x += 20) for (let z = -100; z <= 150; z += 25) for (let i = 0; i < 6; i++) {
    const view = { x, z, distance: 30, pitch: 0.12, heading: i * Math.PI / 3, fov: 55 }
    const eye = viewPose(view, landHeight(x, z), world, surface, 'goron')
    assert.ok(eye.y > landHeight(eye.x, eye.z) + 0.6)
  }
})
