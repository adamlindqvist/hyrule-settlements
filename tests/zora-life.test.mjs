import { test } from 'node:test'
import assert from 'node:assert/strict'
import { errands, fishers, chart, isHome } from '../src/life/lakeTraffic.ts'
import { sample } from '../src/life/routines.ts'
import { lakeProblem } from '../src/build/zoraPlots.ts'
import { seaDistance, zoraSea } from '../src/world/field.ts'
import { islands, islets, ringRadius, toLake, toWorld } from '../src/world/zoraWalks.ts'

const plot = (id, kind, x, z) => ({ id, kind, rotation: 0, ...toWorld({ x, z }) })
const gap = (p, c) => Math.hypot(p.x - c.x, p.z - c.z)
const rocks = [...islands, ...islets].map(i => ({ ...i, radius: i.radius ?? 10 }))
const palace = { x: 0, z: -7.8 }

function eachPose(trip, visit) {
  for (let t = -trip.duration; t <= 0; t += 0.1) visit(trip.pose(t), t)
}

test('a house without a bridge sends its resident swimming, and a connected one walks', () => {
  const lonely = [plot('a', 'shellHouse', 55, -30), plot('b', 'fishPool', -55, -40)]
  for (const p of lonely) assert.equal(lakeProblem([], p), '')
  const [swim] = errands(lonely)
  assert.ok(swim.out.swim && swim.back.swim)
  let last, surfaced = 0
  eachPose(swim.out, p => {
    assert.ok(Object.values(p).every(Number.isFinite))
    if (last) assert.ok(gap(p, last) < 0.4)
    if (p.y > -0.3) surfaced++
    // Around the palace and the islands, never through them.
    assert.ok(gap(p, palace) > 9)
    for (const rock of rocks) assert.ok(gap(p, rock) > rock.radius * 1.2)
    last = p
  })
  assert.ok(surfaced > 100)
  // Out of sight below the platform at both ends.
  assert.ok(swim.out.pose(-swim.out.duration).y < -2 && swim.out.pose(0).y < -2 && swim.out.pose(5).y < -2)
  assert.ok(gap(swim.out.pose(0), toLake(lonely[1])) < 1)
  const near = [plot('a', 'shellHouse', 29, 6), plot('b', 'fishPool', 30, -9)]
  assert.ok(!errands(near)[0].out.swim)
})

test('every home gets life: two in a villa, and a neighbour to visit when there is no work', () => {
  assert.deepEqual(errands(undefined), [])
  assert.deepEqual(errands([plot('a', 'villa', 29, 6)]), [undefined, undefined])
  const town = [plot('a', 'villa', 29, 6), plot('b', 'lakeTower', 30, -9), plot('c', 'shellHouse', 45, -20), plot('d', 'spring', 50, -36)]
  const trips = errands(town)
  assert.equal(trips.length, 3)
  assert.ok(trips.every(Boolean))
  assert.ok(!trips[0].out.swim && trips[1].out.swim)
  assert.deepEqual(town.map(p => isHome(p.kind)), [true, false, true, false])
})

test('boats leave the boat house, fish in open water and return without touching anything', () => {
  const spans = [{ id: 's', kind: 'span', points: [toWorld({ x: 23, z: 2 }), toWorld({ x: 50, z: -20 }), toWorld({ x: 52, z: -50 })] }]
  const plots = [plot('dock', 'boatHouse', 36, -28), plot('dock2', 'boatHouse', -45, -60), plot('h', 'villa', 60, -34)]
  const boats = fishers(plots, spans)
  assert.equal(boats.length, 2)
  for (const boat of boats) {
    const home = toLake(plots.find(p => p.id === boat.owner))
    let fishing = 0, far = 0, last
    for (let t = 0; t < boat.duration; t += 0.2) {
      const p = sample(boat, t), local = toLake(p)
      if (last) assert.ok(gap(local, last) < 0.5)
      last = local
      assert.ok(seaDistance(p.x, p.z) < zoraSea.radius - 7)
      for (const rock of rocks) assert.ok(gap(local, rock) > rock.radius * 1.2)
      for (const b of plots) assert.ok(gap(local, toLake(b)) > 3)
      for (let i = 0; i < 16; i++)
        assert.ok(gap(local, { x: ringRadius * Math.sin(i * Math.PI / 8), z: ringRadius * Math.cos(i * Math.PI / 8) }) > 2)
      if (p.activity === 'work') fishing += 0.2
      far = Math.max(far, gap(local, home))
    }
    assert.ok(fishing > 8 && far > 9)
  }
  // The same lake always gives the same trips.
  assert.deepEqual(fishers(plots, spans), boats)
  assert.deepEqual(fishers([plots[2]]), [])
})

test('charting a full lake stays quick', () => {
  const kinds = ['shellHouse', 'villa', 'boatHouse', 'fishMarket'], plots = []
  for (let x = -70; x <= 70; x += 9) for (let z = -125; z <= 15; z += 9) {
    const p = plot(x + ':' + z, kinds[plots.length % 4], x, z)
    if (!lakeProblem(plots, p)) plots.push(p)
  }
  assert.ok(plots.length > 60)
  const start = performance.now()
  const trips = errands(plots), boats = fishers(plots)
  const elapsed = performance.now() - start
  assert.ok(elapsed < 1500, elapsed + ' ms')
  assert.ok(trips.filter(Boolean).length > trips.length * 0.9)
  assert.ok(boats.length > 5)
  assert.ok(chart(plots, undefined, 0.6).route({ x: 60, z: -20 }, { x: -60, z: -80 }))
})
