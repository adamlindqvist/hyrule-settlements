import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, entrance, zoraLanding } from '../src/build/planning.ts'
import { caravanRoute } from '../src/life/caravanRoute.ts'
import { caravanModels } from '../src/life/caravanModels.ts'
import { newForest } from '../src/life/forestry.ts'
import { crossingHeight } from '../src/world/zoraModel.ts'
import { zora } from '../src/world/field.ts'

const market = { id: 'm', kind: 'market', x: 65, z: 8, rotation: Math.PI / 2 }
const house = { id: 'h', kind: 'cottage', x: 88, z: -2.54, rotation: 0 }
const road = (id, ...points) => ({ id, kind: 'road', points })
const approach = road('a', zoraLanding(), { x: 74, z: 0 })
const branch = road('b', entrance(market, 0.6), { x: 80, z: 8 }, { x: 80, z: 0 })
const world = { ...emptyWorld(), zoraBridge: true, roads: [approach, branch], buildings: [house, market],
  forestry: { ...newForest(), wood: 12 } }

test('caravans need a restored bridge and a continuous road to a standing market', () => {
  assert.ok(caravanRoute(world))
  assert.equal(caravanRoute({ ...world, zoraBridge: false }), undefined)
  assert.equal(caravanRoute({ ...world, roads: [approach] }), undefined)
  assert.equal(caravanRoute({ ...world, buildings: [house] }), undefined)
  const damaged = { ...world, damage: { m: 1 } }
  assert.equal(caravanRoute(damaged, true), undefined)
  assert.ok(caravanRoute(damaged, false))
})

test('the convoy passes the house, takes a junction, trades at the market and returns without changing stock', () => {
  const before = structuredClone(world)
  const { half, pose } = caravanRoute(world, true)
  const first = pose(6, 0), second = pose(6, 1)
  assert.ok(first.x < second.x && second.x < 121)
  assert.ok(Math.abs(first.y - crossingHeight(zora.x - first.x) - 0.06) < 1e-6)
  assert.equal(first.wood, false)
  const arrival = pose(half, 0)
  assert.ok(arrival.x < 73 && Math.abs(arrival.z - 8) < 1)
  assert.equal(arrival.moving, false)
  assert.equal(arrival.wood, false)
  assert.ok(pose(half + 2.3, 0).load < 0.001)
  assert.equal(pose(half + 4, 0).wood, true)
  assert.equal(pose(half + 4, 0).x, arrival.x)
  assert.ok(pose(half + 6, 1).x > pose(half + 6, 0).x)
  for (const i of [0, 1]) {
    const back = pose(2 * half - 1, i)
    assert.equal(back.wood, true)
    assert.ok(Math.abs(back.x - pose(6, i).x) < 1e-6)
    assert.equal(pose(2 * half + 6, i).wood, false)
  }
  assert.deepEqual(world, before)
})

test('cart, wheels and cargo have finite geometry', () => {
  for (const mesh of Object.values(caravanModels())) {
    mesh.computeBoundingSphere()
    assert.ok(mesh.boundingSphere.radius > 0 && Number.isFinite(mesh.boundingSphere.radius))
    mesh.dispose()
  }
})

test('merchants change handles on foot while both wagons stay parked at each stop', () => {
  const { half, pose } = caravanRoute(world)
  for (const start of [half, 2 * half]) for (const i of [0, 1]) {
    const arrival = pose(start, i)
    let previous = arrival.merchant
    let beside = false
    for (let frame = 1; frame <= 100; frame++) {
      const p = pose(start + frame / 20, i)
      for (const key of ['x', 'y', 'z', 'heading', 'pitch', 'stride'])
        assert.ok(Math.abs(p[key] - arrival[key]) < 1e-6)
      const m = p.merchant
      assert.ok(Math.hypot(m.x - previous.x, m.z - previous.z) < 0.11)
      if (Math.abs(m.z) < 0.5) {
        assert.ok(Math.abs(m.x) > 1.2 && m.grip === 0)
        beside = true
      }
      previous = m
    }
    assert.ok(beside)
    assert.equal(previous.grip, 1)
    assert.equal(previous.z, -arrival.merchant.z)
    const first = pose(start + 5.1, i)
    assert.ok(Math.abs(first.stride - arrival.stride) < 0.05)
    assert.equal(Math.sign(first.stride - arrival.stride), start === half ? -1 : 1)
  }
})
