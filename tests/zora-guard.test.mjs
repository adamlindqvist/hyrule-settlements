import test from 'node:test'
import assert from 'node:assert/strict'
import { distance, emptyWorld, entrance, zoraLanding } from '../src/build/planning.ts'
import { readPlots } from '../src/build/zoraPlots.ts'
import { bridgePose } from '../src/life/zoraGuard.ts'
import { Raids } from '../src/life/raids.ts'
import { zora } from '../src/world/field.ts'
import { crossingHeight, ringRadius } from '../src/world/zoraModel.ts'

function village(n = 1) {
  const buildings = Array.from({ length: n }, (_, i) => ({
    id: String(i), kind: 'cottage', rotation: Math.PI / 2, x: 61 - 6 * (i % 4), z: 6 * Math.floor(i / 4),
  }))
  const roads = [{ id: 'road', kind: 'road', points: [entrance(buildings[0], 0.64), zoraLanding()] }]
  const world = { ...emptyWorld(), buildings, roads,
    zoraPlots: readPlots(['spring', null, null, null, null, null]) }
  const raids = new Raids(() => 0.5)
  let time = 0
  raids.tick(world, [], time, 0)
  function advance(seconds) {
    for (let i = 0; i < seconds * 20; i++) raids.tick(world, [], time += 0.05, 0.05)
  }
  return { world, raids, advance }
}

test('each spring adds three patrolling warriors and removing it releases them', () => {
  const { world, raids, advance } = village()
  const guard = raids.zora
  assert.equal(guard.warriors.length, 3)
  const first = guard.warriors[0]
  const angle = first.angle
  world.zoraPlots = readPlots(['spring', 'spring', null, null, null, null])
  advance(1)
  assert.equal(guard.warriors.length, 6)
  assert.notEqual(first.angle, angle)
  assert.ok(Math.abs(Math.hypot(first.x - zora.x, first.z - zora.z) - ringRadius) < 1e-6)
  world.zoraPlots = []
  advance(1)
  assert.equal(guard.warriors.length, 0)
})

test('warriors rally, cross on the bridge deck, save an undefended cottage and return home', () => {
  const { world, raids, advance } = village()
  const { warriors } = raids.zora
  raids.startNow(world)
  advance(1.5)
  assert.ok(warriors.every(f => f.state === 'rally'))
  advance(3.5)
  for (const f of warriors) {
    assert.equal(f.state, 'march')
    assert.ok(f.x > 100 && f.x < 120)
    assert.ok(Math.abs(f.y - crossingHeight(zora.x - f.x) - 0.06) < 1e-5)
  }
  advance(11)
  assert.ok(warriors.every(f => raids.defenders.has(f.id)))
  advance(10)
  assert.ok(raids.victory)
  assert.ok(warriors.every(f => f.state === 'return'))
  advance(24)
  assert.ok(warriors.every(f => f.state === 'patrol' && f.hp === 1))
})

test('in Hyrule the warriors stay on the stone bridge all the way, without jumps', () => {
  const { world, raids, advance } = village()
  const { warriors } = raids.zora
  advance(12)
  raids.startNow(world)
  const last = new Map(), states = new Set()
  let shown = 0
  for (let frame = 0; frame < 1600; frame++) {
    advance(0.05)
    for (const f of warriors) {
      if (!f.hp) continue
      states.add(f.state)
      const p = bridgePose(f), before = last.get(f.id)
      last.set(f.id, p)
      if (!p) continue
      shown++
      // Nobody stands over open water beside the bridge.
      if (p.x > 100) assert.ok(Math.abs(p.z) <= 1.25, f.state + ' ' + p.x + ' ' + p.z)
      assert.ok(p.x < zora.x + 14)
      if (before) assert.ok(Math.hypot(p.x - before.x, p.z - before.z) < 0.5, f.state)
    }
  }
  assert.deepEqual([...states].sort(), ['defend', 'march', 'patrol', 'rally', 'return'])
  assert.ok(shown > 1000)
})

test('cutting the road recalls the column and prevents another departure', () => {
  const { world, raids, advance } = village()
  raids.startNow(world)
  advance(5)
  world.roads = []
  advance(1)
  assert.ok(raids.zora.warriors.every(f => f.state === 'return'))
  advance(5)
  assert.equal(raids.phase, 'battle')
  assert.ok(raids.zora.warriors.every(f => f.state === 'patrol'))
  assert.equal(raids.defenders.size, 0)
})

test('Zora can damage Ganondorf and take damage from his army', () => {
  const { world, raids, advance } = village(12)
  raids.startNow(world)
  const boss = raids.boss
  assert.ok(boss)
  advance(38)
  assert.ok(boss.hp < 1)
  assert.ok(raids.zora.warriors.some(f => f.hp < 1))
})

test('two squads merge, fight and return at a bounded speed without overlapping', () => {
  const { world, raids, advance } = village()
  world.zoraPlots = readPlots(['spring', null, null, null, null, 'spring'])
  raids.startNow(world)
  advance(0.05)
  const { warriors } = raids.zora
  assert.equal(warriors.length, 6)
  const crossed = new Set()
  for (let frame = 0; frame < 1200; frame++) {
    const before = warriors.map(({ x, z }) => ({ x, z }))
    advance(0.05)
    for (const [i, f] of warriors.entries()) {
      if (!f.hp) continue
      assert.ok(distance(before[i], f) <= 4.61 * 0.05)
      if (f.state === 'march' && f.x < 110) crossed.add(f.id)
      for (const other of warriors.slice(i + 1)) {
        if (other.hp) assert.ok(distance(f, other) >= 1.24, f.state + ' at frame ' + frame)
      }
    }
  }
  assert.equal(crossed.size, 6)
  assert.ok(warriors.every(f => f.state === 'patrol'))
})

test('a longer road increases travel time instead of running speed', () => {
  for (const x of [84, -3]) {
    const { world, raids, advance } = village()
    const house = { ...world.buildings[0], x }
    world.buildings = [house]
    world.roads = [{ ...world.roads[0], points: [entrance(house, 0.64), zoraLanding()] }]
    raids.startNow(world)
    advance(7)
    const guard = raids.zora.warriors[0]
    const start = guard.x
    advance(1)
    assert.ok(Math.abs(start - guard.x - 4.6) < 0.01)
  }
})
