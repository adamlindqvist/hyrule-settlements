import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrival } from '../src/maps.ts'
import { emptyWorld } from '../src/build/planning.ts'
import { viewPose } from '../src/view.ts'
import { fieldEdge, LIMIT, SOUTH } from '../src/world/field.ts'
import { desertLandModel, amberModel, boulderModel, cactusModel, glassModel, palmModel, shrubModel, spireModel } from '../src/world/desertLandModel.ts'
import { bankWidth, dial, drift, landFeatures, landGrowth, landHeight, mesas, oases, poolGap, regionAt, regions, relics, sandGap, streams, sunRing } from '../src/world/desertLand.ts'

const model = desertLandModel()

test('the desert is as large as Hyrule Field, with every region in its own place', () => {
  const box = (model.ground.computeBoundingBox(), model.ground.boundingBox)
  assert.ok(box.min.x < -LIMIT - 60 && box.max.x > LIMIT + 60 && box.min.z < -LIMIT - 60 && box.max.z > SOUTH + 60)
  for (const r of regions) {
    assert.equal(regionAt(r.x, r.z).name, r.name)
    assert.ok(fieldEdge(r.x, r.z) < 0 && sandGap(r.x, r.z) > 8, r.name)
  }
  assert.equal(regionAt(dial.x, dial.z).name, 'Soluret')
  const { x, z } = arrival('desert')
  assert.ok(fieldEdge(x, z) < 0)
})

test('the river of sand lies in a channel below the land, and flows along its bed', () => {
  let checked = 0
  for (const line of streams) for (const [n, p] of line.entries()) {
    if (fieldEdge(p.x, p.z) > -4) continue
    assert.ok(landHeight(p.x, p.z) < -0.5, 'The bed is covered by sand')
    const next = line[n + 1]
    if (next && n % 5 === 2) {
      const d = drift(p.x, p.z), length = Math.hypot(next.x - p.x, next.z - p.z)
      assert.ok((d.x * (next.x - p.x) + d.z * (next.z - p.z)) / length > 0.2, `${p.x} ${p.z}`)
    }
    // Look for the closest rim in every direction.
    for (let i = 0; i < 12; i++) for (let d = 1; d < 16; d += 0.25) {
      const x = p.x + d * Math.sin(i * Math.PI / 6), z = p.z + d * Math.cos(i * Math.PI / 6)
      if (sandGap(x, z) < bankWidth) continue
      checked++
      assert.ok(landHeight(x, z) > 1.5, `${x} ${z} ${landHeight(x, z)}`)
      break
    }
  }
  assert.ok(checked > 500)
})

test('the oases hold water, away from the sand', () => {
  for (const p of oases) {
    assert.ok(poolGap(p.x, p.z) < -2 && landHeight(p.x, p.z) < -0.8)
    assert.ok(sandGap(p.x, p.z) > bankWidth + 5)
    // The shore slopes gently.
    for (let i = 0; i < 8; i++) {
      const x = p.x + (p.rx + 7) * Math.sin(i * Math.PI / 4), z = p.z + (p.rz + 7) * Math.cos(i * Math.PI / 4)
      if (poolGap(x, z) > 4) assert.ok(landHeight(x, z) > 1 && landHeight(x, z) < 9, `${x} ${z} ${landHeight(x, z)}`)
    }
  }
})

test('the land rolls, but leaves most of the ground gentle enough for a town', () => {
  let gentle = 0, dry = 0, low = Infinity, high = -Infinity
  for (let x = -98; x < 99; x += 2) for (let z = -98; z < 149; z += 2) {
    if (sandGap(x, z) < bankWidth || poolGap(x, z) < 0) continue
    dry++
    const y = landHeight(x, z)
    assert.ok(Number.isFinite(y))
    low = Math.min(low, y)
    high = Math.max(high, y)
    if (Math.hypot(landHeight(x + 0.5, z) - y, landHeight(x, z + 0.5) - y) * 2 < 0.3) gentle++
  }
  assert.ok(gentle / dry > 0.7, gentle / dry)
  assert.ok(high - low > 9)
  for (const m of mesas) {
    // A level top, a cliff at the back and a ramp up to the door.
    const at = (turn, r) => landHeight(m.x + r * Math.sin(turn), m.z + r * Math.cos(turn))
    assert.ok(Math.abs(at(m.door, m.radius * 0.6) - m.top) < 0.4)
    assert.ok(at(m.door, m.radius + 6) > at(m.door + Math.PI, m.radius + 6) + 1, `${m.x} ${m.z}`)
  }
})

test('palms and stones keep clear of the sand, the sundial and the ruins', () => {
  const growth = landGrowth()
  assert.deepEqual(growth, landGrowth())
  for (const [kind, least] of Object.entries({ palm: 90, cactus: 50, spire: 40, amber: 40, glass: 25, boulder: 150, shrub: 150 }))
    assert.ok(growth.filter(g => g.kind === kind).length > least, kind)
  for (const g of growth) {
    assert.ok(sandGap(g.x, g.z) > bankWidth - 0.1 && poolGap(g.x, g.z) > 0 && fieldEdge(g.x, g.z) < 0)
    assert.ok(Math.hypot(g.x - dial.x, g.z - dial.z) > dial.radius + 3)
    for (const r of relics) assert.ok(Math.hypot(g.x - r.x, g.z - r.z) > 1)
  }
  assert.deepEqual([...new Set(landFeatures().map(f => f.name))].sort(), ['Buske', 'Bärnsten', 'Kaktus', 'Klippnål', 'Palm', 'Sten', 'Ökenglas'].sort())
})

test('every model is finite and the ring stands beyond the map', () => {
  const { ground, water, river, sandfall, horizon, ring, landmarks, reeds } = model
  const plants = [...[0, 1, 2].flatMap(v => [palmModel(v), cactusModel(v), spireModel(v)]), shrubModel(), boulderModel(0), boulderModel(1), ...Object.values(amberModel()), ...Object.values(glassModel())]
  for (const g of [ground, water, river, sandfall, horizon, reeds, ...Object.values(ring), ...Object.values(landmarks), ...plants])
    for (const a of Object.values(g.attributes)) assert.ok(a.count && a.array.every(Number.isFinite))
  ring.stone.computeBoundingBox()
  assert.ok(ring.stone.boundingBox.max.z < -LIMIT && ring.stone.boundingBox.max.y > sunRing.y + sunRing.radius)
})

test('the camera never dips below the ground or into a palm', () => {
  const world = emptyWorld(), { surface } = model
  for (let x = -100; x <= 100; x += 20) for (let z = -100; z <= 150; z += 25) for (let i = 0; i < 6; i++) {
    const view = { x, z, distance: 30, pitch: 0.12, heading: i * Math.PI / 3, fov: 55 }
    const eye = viewPose(view, landHeight(x, z), world, surface, 'desert')
    assert.ok(eye.y > landHeight(eye.x, eye.z) + 0.6)
  }
})
