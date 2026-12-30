import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { arrival } from '../src/maps.ts'
import { emptyWorld } from '../src/build/planning.ts'
import { travel, useGame } from '../src/store.ts'
import { viewPose } from '../src/view.ts'
import { currentGround, fieldEdge, height, LIMIT, SOUTH } from '../src/world/field.ts'
import { zoraLandModel } from '../src/world/zoraLandModel.ts'
import { arch, basin, bluffs, columns, isles, landGrowth, landHeight, lowerFall, palace, pearl, regionAt, regions, shoreGap, streams, terraces, zoraGround } from '../src/world/zoraLand.ts'

const model = zoraLandModel()

test('the land of lakes is as large as Hyrule Field, with every region in its own place', () => {
  model.ground.computeBoundingBox()
  const box = model.ground.boundingBox
  assert.ok(box.min.x < -LIMIT - 60 && box.max.x > LIMIT + 60 && box.min.z < -LIMIT - 60 && box.max.z > SOUTH + 60)
  for (const r of regions) {
    assert.equal(regionAt(r.x, r.z).name, r.name)
    assert.ok(fieldEdge(r.x, r.z) < 0)
  }
  assert.equal(regionAt(-22, 14).name, 'Stora sjön')
})

test('water covers about a third of the map, level and below the land around it', () => {
  let wet = 0, all = 0, gentle = 0, high = 0
  for (let x = -98; x < 99; x += 2) for (let z = -98; z < 149; z += 2) {
    const gap = shoreGap(x, z), y = landHeight(x, z)
    all++
    assert.ok(Number.isFinite(y))
    if (gap < 0) {
      wet++
      assert.ok(y <= 0.01, `${x} ${z} ${y}`)
      continue
    }
    high = Math.max(high, y)
    if (gap > 3) assert.ok(y > 0.9, `${x} ${z} ${y}`)
    if (Math.hypot(landHeight(x + 0.5, z) - y, landHeight(x, z + 0.5) - y) * 2 < 0.4) gentle++
  }
  assert.ok(wet / all > 0.27 && wet / all < 0.42, wet / all)
  // Hills and cliffs to build around, but room for a town as well.
  assert.ok(high > 10)
  assert.ok(gentle / (all - wet) > 0.6, gentle / (all - wet))
  const { position } = model.water.attributes
  for (let i = 0; i < position.count; i++) assert.equal(position.getY(i), 0)
})

test('the river runs unbroken from the fall through the lake and on to the south', () => {
  for (const line of streams) for (const p of line)
    if (fieldEdge(p.x, p.z) < -2 && isles.every(i => Math.hypot(i.x - p.x, i.z - p.z) > i.radius + 3)) assert.ok(shoreGap(p.x, p.z) < -0.5, `${p.x} ${p.z}`)
  // Follow open water from the pool below the fall.
  const seen = new Set(), queue = [[0, -100]]
  while (queue.length) {
    const [x, z] = queue.pop(), key = x + ',' + z
    if (seen.has(key) || fieldEdge(x, z) > 0 || shoreGap(x, z) > -0.4) continue
    seen.add(key)
    queue.push([x + 2, z], [x - 2, z], [x, z + 2], [x, z - 2])
  }
  for (const [x, z] of [[-22, 14], [-66, -40], [0, 146], [-66, 112], [46, 90]]) {
    assert.ok(seen.has(x + ',' + z), `${x} ${z}`)
  }
})

test('islands, cliffs and pools keep their shape', () => {
  for (const i of isles) assert.ok(shoreGap(i.x, i.z) > 1.5 && landHeight(i.x, i.z) > 0.5, `${i.x} ${i.z}`)
  for (const c of bluffs) assert.ok(landHeight(c.x, c.z) > c.top - 1)
  for (const t of terraces) {
    assert.ok(landHeight(t.x, t.z) < t.level - 0.5)
    for (let i = 0; i < 12; i++) assert.ok(landHeight(t.x + (t.radius + 0.9) * Math.sin(i * Math.PI / 6), t.z + (t.radius + 0.9) * Math.cos(i * Math.PI / 6)) > t.level)
  }
  for (const c of columns) assert.ok(shoreGap(c.x, c.z) < 0)
  // The arch has a foot on either bank and open water below.
  assert.ok(shoreGap(arch.x, arch.z) < -3 && shoreGap(arch.x - arch.half, arch.z) > 0 && shoreGap(arch.x + arch.half, arch.z) > 0)
})

test('trees and stones keep clear of the water and the landmarks', () => {
  const growth = landGrowth()
  assert.deepEqual(growth, landGrowth())
  for (const [kind, least] of [['rain', 50], ['pine', 60], ['oak', 60], ['willow', 12], ['crystal', 35], ['boulder', 80]])
    assert.ok(growth.filter(g => g.kind === kind).length > least, kind)
  for (const g of growth) {
    assert.ok(shoreGap(g.x, g.z) > 0.7 && fieldEdge(g.x, g.z) < 0)
    assert.ok(Math.hypot(g.x - pearl.x, g.z - pearl.z) > 10.5)
    for (const t of terraces) assert.ok(Math.hypot(g.x - t.x, g.z - t.z) > t.radius)
  }
})

test('every model is finite and the palace stands beyond the map', () => {
  const { ground, water, horizon, palace: city, cliffs, landmarks, plants, flowers, terraces: pools } = model
  const parts = [city, cliffs, landmarks, pools, plants].flatMap(Object.values).filter(g => g.isBufferGeometry)
  for (const g of [ground, water, horizon, flowers, ...parts])
    for (const a of Object.values(g.attributes)) assert.ok(a.count && a.array.every(Number.isFinite))
  city.city.computeBoundingBox()
  assert.ok(city.city.boundingBox.max.z < -LIMIT - 20)
  assert.ok(lowerFall.foot < -LIMIT && palace.z > basin.z - basin.radius)
})

test('the arrival shows the pearl, the fall and the palace on phones and desktop', () => {
  for (const [width, height] of [[1440, 900], [430, 932], [1024, 768]]) {
    const view = arrival('zora', width / height)
    const pose = viewPose(view, Math.max(1, landHeight(view.x, view.z)), emptyWorld(), model.surface, 'zora')
    const camera = new PerspectiveCamera(view.fov, width / height)
    camera.position.set(pose.x, pose.y, pose.z)
    camera.rotation.set(-pose.pitch, view.heading, 0, 'YXZ')
    camera.setViewOffset(width, height, 0, -pose.offset * height, width, height)
    camera.updateMatrixWorld()
    for (const [x, y, z] of [[pearl.x, 5, pearl.z], [lowerFall.x, 6, lowerFall.foot], [palace.x, 30, palace.z]]) {
      const p = new Vector3(x, y, z).project(camera)
      assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1, `${width} ${x} ${z} ${p.x} ${p.y}`)
    }
  }
})

test('the camera never dips below the ground or into a tree', () => {
  const world = emptyWorld(), { surface } = model
  for (let x = -100; x <= 100; x += 20) for (let z = -100; z <= 150; z += 25) for (let i = 0; i < 6; i++) {
    const view = { x, z, distance: 30, pitch: 0.12, heading: i * Math.PI / 3, fov: 55 }
    const eye = viewPose(view, Math.max(1, landHeight(x, z)), world, surface, 'zora')
    assert.ok(eye.y > Math.max(0, landHeight(eye.x, eye.z)) + 0.6)
  }
})

test('visiting Zora leaves the old city in the save untouched, and Hyrule its own ground', () => {
  const plots = [{ id: 'a', kind: 'villa', x: 180, z: 20, rotation: 0 }]
  const before = height(-2, -6)
  useGame.setState({ world: { ...emptyWorld(), zoraPlots: plots } })
  travel('zora')
  assert.equal(currentGround(), zoraGround)
  assert.equal(height(pearl.x, pearl.z), landHeight(pearl.x, pearl.z))
  travel('hyrule')
  assert.equal(currentGround(), null)
  assert.equal(height(-2, -6), before)
  assert.equal(useGame.getState().world.zoraPlots, plots)
})
