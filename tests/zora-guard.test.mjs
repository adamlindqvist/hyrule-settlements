import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, entrance, zoraLanding } from '../src/build/planning.ts'
import { readPlots } from '../src/build/zoraPlots.ts'
import { Raids } from '../src/life/raids.ts'
import { zora } from '../src/world/field.ts'
import { crossingHeight, ringRadius } from '../src/world/zoraModel.ts'

function village(n = 1) {
  const buildings = Array.from({ length: n }, (_, i) => ({
    id: String(i), kind: 'cottage', rotation: Math.PI / 2, x: 61 - 6 * (i % 4), z: 6 * Math.floor(i / 4),
  }))
  const roads = [{ id: 'road', kind: 'road', points: [entrance(buildings[0], 0.64), zoraLanding()] }]
  const world = { ...emptyWorld(), buildings, roads, zoraBridge: true,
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
  advance(2.5)
  assert.ok(warriors.every(f => f.state === 'rally'))
  advance(2)
  for (const f of warriors) {
    assert.equal(f.state, 'march')
    assert.ok(f.x > 100 && f.x < 120)
    assert.ok(Math.abs(f.y - crossingHeight(zora.x - f.x) - 0.06) < 1e-5)
  }
  advance(6)
  assert.ok(warriors.every(f => raids.defenders.has(f.id)))
  advance(10)
  assert.ok(raids.victory)
  assert.ok(warriors.every(f => f.state === 'return'))
  advance(16)
  assert.ok(warriors.every(f => f.state === 'patrol' && f.hp === 1))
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
