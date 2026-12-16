import { planWave, villageSize, raiderTypes } from '../src/life/waves.ts'
import { trollHead, trollBody } from '../src/life/trollModels.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, contains } from '../src/build/planning.ts'
import { population } from '../src/life/routines.ts'
import { Raids } from '../src/life/raids.ts'

function simulation(...kinds) {
  const world = {
    ...emptyWorld(),
    buildings: kinds.map((kind, i) => ({ kind, x: -3 + 6 * i, z: -7, rotation: 0, id: String(i) })),
  }
  const raids = new Raids(() => 0.5)
  let time = 0
  let people = population(world)
  function advance(seconds, inspect = () => {}) {
    for (let i = 0; i < seconds * 20; i++) {
      time += 0.05
      raids.tick(world, people, time, 0.05)
      inspect(raids)
    }
  }
  function edit(buildings) {
    world.buildings = buildings
    people = population(world)
    raids.tick({ ...world }, people, time, 0)
  }
  return { raids, world, advance, edit }
}

test('empty worlds stay peaceful and a new settlement gets a warning before movement', () => {
  const { raids, advance, edit } = simulation()
  advance(650)
  assert.equal(raids.phase, 'quiet')
  edit([{ id: 'home', kind: 'cottage', x: -3, z: -7, rotation: 0 }])
  advance(449)
  assert.equal(raids.phase, 'quiet')
  advance(2)
  assert.equal(raids.phase, 'warning')
  assert.equal(raids.trolls.length, 3)
  const before = structuredClone(raids.trolls)
  advance(8)
  assert.deepEqual(raids.trolls, before)
  advance(2)
  assert.equal(raids.phase, 'battle')
  assert.notDeepEqual(raids.trolls, before)
  edit([])
  assert.equal(raids.phase, 'quiet')
  assert.equal(raids.trolls.length, 0)
})

test('temporary damage repairs fully without modifying the saved village', () => {
  const { raids, world, advance } = simulation('cottage')
  const original = structuredClone(world)
  raids.remaining = 0
  for (let i = 0; i < 195 && raids.phase !== 'repair'; i++) advance(1)
  assert.ok(raids.damage.get('0') > 0)
  advance(2)
  assert.equal(raids.phase, 'repair')
  assert.ok(raids.damage.get('0') < 1)
  advance(29)
  assert.equal(raids.phase, 'quiet')
  assert.equal(raids.damage.size, 0)
  assert.ok(raids.remaining >= 300 && raids.remaining <= 600)
  assert.deepEqual(world, original)
})

for (const kind of ['tower', 'barracks']) {
  test(kind + ' automatically engages the raiders and returns to patrol', () => {
    const { raids, advance } = simulation(kind)
    raids.remaining = 0
    const effects = new Set()
    let injured = false
    advance(48, (r) => {
      for (const e of r.effects) effects.add(e.kind)
      if (r.trolls.some((t) => t.hp < 1)) injured = true
    })
    assert.ok(injured)
    assert.ok(effects.has('hit') && effects.has('smoke'))
    assert.equal(effects.has('bolt'), kind === 'tower')
    assert.equal(raids.trolls.length, 0)
    assert.equal(raids.defenders.size, 0)
    assert.equal(raids.poses.size, 0)
  })
}

test('a wall across an approach intercepts the raid when built during the warning', () => {
  const { raids, world, advance, edit } = simulation('cottage')
  raids.remaining = 0
  advance(1)
  const wall = { id: 'wall', kind: 'wall', length: 16, x: -12, z: -7, rotation: Math.PI / 2 }
  edit([...world.buildings, wall])
  advance(29, (r) => {
    for (const t of r.trolls) assert.ok(!contains(wall, t))
  })
  assert.ok(raids.damage.has('wall'))
  assert.ok(!raids.damage.has('0'))
})

test('manual raids skip only the peaceful interval and cannot overlap', () => {
  const { raids, world, advance } = simulation('cottage')
  assert.equal(raids.startNow(emptyWorld()), false)
  assert.equal(raids.startNow(world), true)
  assert.equal(raids.phase, 'warning')
  assert.equal(raids.remaining, 10)
  advance(2)
  assert.equal(raids.startNow(world), false)
  assert.ok(raids.remaining < 9)
  advance(9)
  assert.equal(raids.phase, 'battle')
  assert.equal(raids.startNow(world), false)
  advance(210)
  assert.equal(raids.phase, 'quiet')
  assert.ok(raids.remaining > 300)
  assert.equal(raids.startNow(world), true)
})

test('raid size follows the village tiers without counting roads or walls', () => {
  for (const [low, high, min, max] of [
    [1, 5, 2, 3],
    [6, 10, 3, 5],
    [11, 20, 5, 8],
    [21, 35, 8, 12],
    [36, 100, 12, 18],
  ]) {
    for (const size of [low, high]) {
      const smallest = planWave(size, () => 0)
      const largest = planWave(size, () => 0.999)
      assert.equal(smallest.types.length, min)
      assert.equal(largest.types.length, max)
      assert.equal(largest.types.includes('runner'), size >= 6)
      assert.equal(largest.types.includes('brute'), size >= 11)
    }
  }
  const { world, raids } = simulation('wall', 'wall')
  world.roads.push({
    id: 'road',
    kind: 'road',
    points: [
      { x: 0, z: 0 },
      { x: 1, z: 1 },
    ],
  })
  assert.equal(villageSize(world), 0)
  assert.equal(raids.startNow(world), false)
  assert.equal(planWave(36, () => 0).types.length, 12)
})

test('a large Ganondorf raid with a chief has two approaches and keeps its roster through edits', () => {
  const { world } = simulation('cottage')
  world.buildings = Array.from({ length: 36 }, (_, i) => ({
    ...world.buildings[0],
    id: String(i),
    x: -3 - (i % 6) * 5,
    z: -7 + Math.floor(i / 6) * 5,
  }))
  const rolls = [0.5, 0.99, 0.1, 0.1, 0.25, 0.5]
  const raids = new Raids(() => rolls.shift() ?? 0.5)
  assert.ok(raids.startNow(world))
  const roster = raids.trolls.map((t) => t.kind)
  assert.equal(roster.length, 18)
  assert.equal(roster.filter((k) => k === 'chief').length, 1)
  assert.equal(roster[0], 'ganondorf')
  assert.deepEqual(new Set(roster), new Set(Object.keys(raiderTypes)))
  const first = raids.trolls.filter((t) => t.group === 0)
  const second = raids.trolls.filter((t) => t.group === 1)
  assert.equal(first.length, 9)
  assert.equal(second.length, 9)
  assert.ok(first.every((t) => t.x < -100 && t.path.length))
  assert.ok(second.every((t) => t.x > -100 && t.path.length))
  const edited = { ...world, buildings: world.buildings.slice(0, 5) }
  raids.tick(edited, [], 1, 0.1)
  assert.deepEqual(
    raids.trolls.map((t) => t.kind),
    roster,
  )
})

test('runner, brute and chief have different pace and endurance', () => {
  const { runner, regular, brute, chief } = raiderTypes
  assert.ok(runner.speed > regular.speed && regular.speed > brute.speed)
  assert.ok(
    runner.health < regular.health && regular.health < brute.health && brute.health < chief.health,
  )
  for (const type of Object.values(raiderTypes)) {
    if (type.variant === null) continue // Ganondorf has his own articulated model.
    for (const geo of [trollHead(type.variant), trollBody(type.variant)]) {
      assert.ok(geo.getAttribute('position').array.every(Number.isFinite))
      assert.ok(geo.getAttribute('color').array.every(Number.isFinite))
      geo.dispose()
    }
  }
})

test('raiders cross ruins, destroy the next house and stay until the timer expires', () => {
  const { raids, world, advance } = simulation('cottage', 'cottage')
  const original = structuredClone(world)
  raids.startNow(world)
  const party = [...raids.trolls]
  advance(44)
  assert.equal(raids.phase, 'battle')
  assert.deepEqual(raids.trolls, party)
  for (const id of ['0', '1']) {
    assert.equal(raids.damage.get(id), 1)
    assert.equal(raids.buildingScale(id), 0)
  }
  advance(145)
  assert.equal(raids.phase, 'battle')
  assert.ok(raids.remaining > 0 && raids.remaining < 2)
  advance(2)
  assert.equal(raids.trolls.length, party.length)
  assert.ok(raids.trolls.every((t) => t.walking && t.path.length))
  assert.ok(!raids.effects.some((e) => e.kind === 'smoke'))
  assert.equal(raids.phase, 'repair')
  assert.ok(raids.buildingScale('0') > 0 && raids.buildingScale('0') < 1)
  advance(14)
  assert.ok(Math.abs(raids.buildingScale('0') - 0.5) < 0.01)
  advance(14)
  assert.equal(raids.trolls.length, 0)
  assert.ok(party.every((t) => Math.hypot(t.x - t.origin.x, t.z - t.origin.z) < 12))
  assert.equal(raids.phase, 'repair')
  advance(2)
  assert.equal(raids.buildingScale('0'), 1)
  assert.equal(raids.buildingScale('1'), 1)
  assert.equal(raids.damage.size, 0)
  assert.deepEqual(world, original)
  advance(10)
  assert.ok(raids.startNow(world))
  advance(35)
  assert.equal(raids.damage.get('0'), 1)
})

test('defeating the last troll starts repairs and removing a ruin cancels its rebuild', () => {
  const { raids, world, advance, edit } = simulation('cottage', 'cottage')
  raids.startNow(world)
  for (let i = 0; i < 900 && raids.damage.get('0') !== 1; i++) advance(0.05)
  assert.equal(raids.phase, 'battle')
  advance(0.2)
  assert.ok(raids.buildingScale('0') > 0 && raids.buildingScale('0') < 1)
  advance(1)
  assert.equal(raids.buildingScale('0'), 0)
  for (const t of raids.trolls) t.hp = 0
  advance(0.1)
  assert.equal(raids.phase, 'repair')
  assert.ok(raids.buildingScale('0') < 0.01)
  edit(world.buildings.slice(1))
  assert.equal(raids.damage.has('0'), false)
  assert.equal(raids.buildingScale('0'), 1)
  advance(16)
  assert.equal(world.buildings.length, 1)
})

test('40% damage takes 12 seconds to repair after an early victory', () => {
  const { raids, world, advance } = simulation('cottage')
  raids.startNow(world)
  advance(11)
  raids.damage.set('0', 0.4)
  for (const t of raids.trolls) t.hp = 0
  advance(0.05)
  assert.equal(raids.phase, 'repair')
  assert.equal(raids.remaining, 12)
  assert.equal(raids.trolls.length, 0)
  advance(6)
  assert.ok(Math.abs(raids.damage.get('0') - 0.2) < 0.001)
  assert.equal(raids.buildingScale('0'), 1)
  advance(5.9)
  assert.ok(raids.damage.get('0') > 0)
  advance(0.2)
  assert.equal(raids.phase, 'quiet')
  assert.equal(raids.damage.size, 0)
})

test('victories increase the roster with a tier cap and an overall limit of 26', () => {
  for (const [size, maximum] of [[1, 3], [6, 5], [12, 8], [21, 12], [36, 18]]) {
    for (const wins of [0, 1, 3, 5, 8, 100]) {
      const plan = planWave(size, () => 0.999, wins)
      assert.equal(plan.types.length, maximum + Math.min(maximum, wins, 8))
    }
  }
})

test('one win per cleared wave, never for a timeout or interrupted raid', () => {
  const { raids, world, advance } = simulation('cottage')
  assert.ok(raids.startNow(world))
  const initial = raids.trolls.length
  assert.equal(raids.startNow(world), false)
  advance(11)
  raids.trolls.forEach(t => { t.hp = 0 })
  advance(1)
  assert.equal(raids.wins, 1)
  assert.equal(raids.status.victory, true)
  advance(15)
  assert.equal(raids.wins, 1)
  assert.equal(raids.status.duration, 450)
  raids.remaining = 0
  advance(0.1)
  assert.equal(raids.trolls.length, initial + 1)
  advance(11)
  raids.remaining = 0
  advance(0.1)
  assert.equal(raids.wins, 1)
  assert.equal(raids.status.victory, false)
  raids.tick(emptyWorld(), [], 0, 0.1)
  assert.equal(raids.phase, 'quiet')
  assert.equal(raids.wins, 1)
})

test('free repairs finish independently for mixed damage after the same raid', () => {
  const { raids, world, advance } = simulation('cottage', 'cottage')
  raids.startNow(world)
  advance(11)
  raids.damage.set('0', 0.5)
  raids.damage.set('1', 1)
  for (const t of raids.trolls) t.hp = 0
  advance(0.05)
  assert.equal(raids.status.duration, 30)
  advance(15)
  assert.equal(raids.damage.has('0'), false)
  assert.ok(Math.abs(raids.damage.get('1') - 0.5) < 0.001)
  advance(15)
  assert.equal(raids.damage.size, 0)
  assert.equal(raids.phase, 'quiet')
})
