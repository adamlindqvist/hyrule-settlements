import { army } from './army.mjs'
import { hinoxHead, hinoxParts } from '../src/life/hinox.ts'
import { chosenWave, enlist, isHero, planWave, resizeArmy, surpriseArmy, villageSize, raiderTypes } from '../src/life/waves.ts'
import { giantContact, giantPose, contactTime, recoveryEnd, giantPortrait, giantParts } from '../src/life/stoneGiant.ts'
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
  assert.ok(raids.remaining >= 600 && raids.remaining <= 900)
  assert.deepEqual(world, original)
})

for (const kind of ['tower', 'barracks']) {
  test(kind + ' automatically engages the raiders and returns to patrol', () => {
    const { raids, advance } = simulation(kind)
    raids.remaining = 0
    const effects = new Set()
    let injured = false, fell = false
    advance(48, (r) => {
      for (const e of r.effects) effects.add(e.kind)
      if (r.fallen.length) fell = true
      if (r.trolls.some((t) => t.hp < 1)) injured = true
    })
    assert.ok(injured)
    assert.ok(effects.has('hit') && fell)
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
  assert.deepEqual(new Set(roster), new Set(['regular', 'runner', 'brute', 'chief', 'ganondorf']))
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
    if (type.variant === null) continue // These bosses use dedicated models.
    for (const geo of [trollHead(type.variant), trollBody(type.variant)]) {
      assert.ok(geo.getAttribute('position').array.every(Number.isFinite))
      assert.ok(geo.getAttribute('color').array.every(Number.isFinite))
      geo.dispose()
    }
  }
})

test('a size fills the line with its own troops and lets the copies go first', () => {
  assert.deepEqual(resizeArmy([], 3), ['regular', 'regular', 'regular'])
  assert.deepEqual(resizeArmy(['hinox'], 3), ['hinox', 'regular', 'regular'])
  const big = resizeArmy(['runner', 'ganondorf', 'brute'], 18)
  assert.equal(big.length, 18)
  assert.deepEqual(big.slice(0, 5), ['runner', 'ganondorf', 'brute', 'runner', 'brute'])
  assert.equal(big.filter(k => k === 'ganondorf').length, 1)
  assert.deepEqual(resizeArmy(big, 3), ['runner', 'ganondorf', 'brute'])
  assert.deepEqual(resizeArmy(['chief', 'stone', 'hinox', 'brute'], 3), ['chief', 'stone', 'hinox'])
  assert.equal(surpriseArmy(Math.random, ['stone'], 18).length, 18)
})

for (const kinds of [null, ['ganondorf', 'regular']]) {
  test(`last ruin triggers celebration, castle march and rebuilding with ${kinds ?? 'forest raiders'}`, () => {
    const { raids, world, advance } = simulation('cottage', 'cottage')
    const original = structuredClone(world)
    raids.startNow(world, kinds && army(kinds, 3))
    for (let i = 0; i < 1800 && raids.phase !== 'triumph'; i++) advance(.05)
    assert.equal(raids.phase, 'triumph')
    assert.equal(raids.remaining, 4.5)
    assert.equal(raids.wins, 0)
    assert.equal(raids.victory, false)
    assert.ok(raids.banner)
    const party = [...raids.trolls]
    advance(4)
    for (const id of ['0', '1']) assert.equal(raids.buildingScale(id), 0)
    assert.ok(party.every(t => !t.walking && !t.swing && !t.frozen))
    advance(1)
    assert.equal(raids.phase, 'march')
    assert.ok(party.every(t => t.walking && t.path.length))
    const gate = party[0].path.at(-1)
    assert.ok(party.every(t => t.path.at(-1) === gate))
    advance(14)
    assert.equal(raids.buildingScale('0'), 0)
    assert.ok(raids.banner)
    advance(1)
    assert.equal(raids.phase, 'repair')
    assert.ok(party.every(t => Math.hypot(t.x - gate.x, t.z - gate.z) < .01))
    assert.equal(raids.trolls.length, 0)
    advance(14.5)
    assert.ok(Math.abs(raids.buildingScale('0') - .5) < .01)
    assert.ok(raids.banner)
    advance(15)
    assert.equal(raids.phase, 'quiet')
    assert.equal(raids.banner, undefined)
    assert.equal(raids.remaining, 750)
    assert.equal(raids.damage.size, 0)
    assert.deepEqual(world, original)
    assert.ok(raids.startNow(world))
  })
}

test('clearing the village during a victory march clears the army and banner', () => {
  const { raids, world, advance, edit } = simulation('cottage')
  raids.startNow(world)
  for (let i = 0; i < 80 && raids.phase !== 'march'; i++) advance(1)
  assert.equal(raids.phase, 'march')
  assert.equal(raids.canRaid, false)
  assert.equal(raids.cast('fireball', raids.trolls[0]), false)
  edit([])
  assert.equal(raids.phase, 'quiet')
  assert.equal(raids.banner, undefined)
  assert.equal(raids.trolls.length, 0)
  assert.equal(raids.damage.size, 0)
  assert.equal(raids.status.bonus, false)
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

test('manual raids use exactly the chosen army even at high wins in a tiny village', () => {
  for (const count of [1, 3, 8, 18]) {
    const { world, raids, advance } = simulation('cottage')
    raids.wins = 50
    advance(0.1)
    const chosen = army(['runner', 'brute'], count)
    assert.ok(raids.startNow(world, chosen))
    assert.deepEqual(raids.trolls.map(t => t.kind), chosen)
    assert.equal(raids.startNow(world, ['chief']), false)
  }
})

test('an army holds one of each boss, puts them first and has room for eighteen', () => {
  assert.deepEqual(enlist(['regular'], 'ganondorf'), ['regular', 'ganondorf'])
  const full = Array(18).fill('regular'), alone = ['ganondorf']
  assert.equal(enlist(alone, 'ganondorf'), alone)
  assert.equal(enlist(full, 'regular'), full)
  assert.deepEqual(enlist(full, 'hinox'), [...full.slice(1), 'hinox'])
  // With a chosen size, newcomers take over from the most common kind and bosses last.
  assert.deepEqual(enlist(['regular', 'hinox', 'regular'], 'runner', 3), ['regular', 'hinox', 'runner'])
  assert.deepEqual(enlist(['regular', 'hinox', 'runner'], 'runner', 3), ['runner', 'hinox', 'runner'])
  assert.deepEqual(enlist(['runner', 'hinox', 'runner'], 'runner', 3), ['runner', 'runner', 'runner'])
  assert.deepEqual(chosenWave(['regular', 'hinox', 'chief', 'ganondorf', 'hinox']).types, ['ganondorf', 'hinox', 'regular', 'chief'])
  for (const roll of [0, 0.3, 0.5, 0.999]) {
    const surprise = surpriseArmy(() => roll, ['stone', 'hinox'])
    assert.ok(surprise.length >= 3 && surprise.length <= 10 && !surprise.includes('ganondorf'))
    assert.deepEqual(chosenWave(surprise).types, surprise)
  }
})

test('custom raids support a lone boss, a mixed party and every individual troll', () => {
  for (const [kinds, count] of [
    [['stone'], 1],
    [['hinox'], 1],
    [['stone', 'hinox'], 2],
    [['stone', 'hinox', 'regular'], 18],
    [Object.keys(raiderTypes).filter(kind => !isHero(kind)), 7],
    [['ganondorf'], 1],
    [['ganondorf'], 8],
    [['regular', 'runner', 'chief', 'brute', 'ganondorf'], 5],
    [['brute', 'ganondorf'], 18],
    ...['chief', 'regular', 'runner', 'brute'].map(kind => [[kind], 18]),
  ]) {
    const { world, raids, advance } = simulation('cottage')
    advance(0.1)
    assert.equal(raids.startNow(world, []), false)
    assert.ok(raids.startNow(world, army(kinds, count)))
    assert.equal(raids.status.alive, count)
    const party = raids.trolls.map(t => t.kind)
    for (const boss of ['stone', 'hinox', 'ganondorf'])
      assert.equal(party.filter(k => k === boss).length, Number(kinds.includes(boss)))
    for (const k of kinds) assert.ok(party.includes(k))
    assert.ok(party.every(k => kinds.includes(k) || (k === 'regular' && kinds.length === 1 && kinds[0] === 'ganondorf')))
  }
})

test('stone giant has a broad silhouette and a complete set of rock meshes', () => {
  const portrait = giantPortrait()
  const { trunk, arm, leg } = giantParts()
  const vertices = geo => geo.getAttribute('position').count
  assert.equal(vertices(portrait), vertices(trunk) + 2 * vertices(arm) + 2 * vertices(leg))
  for (const attr of Object.values(portrait.attributes)) assert.ok(attr.array.every(Number.isFinite))
  portrait.computeBoundingBox()
  const { min, max } = portrait.boundingBox
  assert.ok(max.x - min.x > 1.5 * (max.y - min.y))
  assert.ok(Math.abs(min.y) < .06)
  for (const geo of [portrait, trunk, arm, leg]) geo.dispose()
})

test('giant winds up overhead, lands at ground level and returns to rest', () => {
  for (const hand of [-1, 1]) {
    const raised = giantPose(0, { age: .65, hand })
    assert.ok(raised.arm(hand).pitch < -2.8)
    assert.ok(Math.abs(raised.arm(-hand).pitch) < .5)
    const impact = giantContact(hand)
    assert.ok(impact.z > 1 && Math.abs(impact.x) < .2)
    assert.ok(Math.abs(impact.y - .33) < .05)
    assert.ok(giantPose(0, { age: contactTime, hand }).yaw * hand < -1)
    const rest = giantPose(0, { age: recoveryEnd, hand }).arm(hand)
    assert.equal(Math.abs(rest.pitch), 0)
    assert.equal(rest.roll, giantPose(0).arm(hand).roll)
  }
})

test('stone giant takes a long swing between triple hits and ice stops the next hit', () => {
  const { world, raids, advance } = simulation('cottage')
  advance(.1)
  assert.ok(raids.startNow(world, ['stone']))
  const giant = raids.trolls[0]
  Object.assign(giant, { x: -3, z: -2.25, path: [{ x: -3, z: -5 }], cooldown: 0 })
  raids.remaining = .01
  advance(.9)
  assert.equal(raids.damage.size, 0)
  assert.equal(giant.strike.hand, 1)
  assert.equal(giant.z, -2.25)
  assert.ok(!raids.effects.some(e => e.kind === 'impact'))
  advance(.1)
  assert.equal(raids.damage.get('0'), .3)
  assert.equal(raids.effects.filter(e => e.kind === 'impact').length, 1)
  advance(2)
  assert.equal(giant.strike.hand, -1)
  giant.frozen = 1
  advance(1)
  assert.equal(raids.damage.get('0'), .3)
  advance(.5)
  assert.equal(raids.damage.get('0'), .6)
})

test('Hinox portrait and animated parts have valid vertex data', () => {
  for (const mesh of [hinoxHead(), ...Object.values(hinoxParts())]) {
    const positions = mesh.getAttribute('position')
    assert.ok(positions.count > 0)
    for (const attribute of ['position', 'color', 'normal']) {
      const data = mesh.getAttribute(attribute)
      assert.equal(data.count, positions.count)
      assert.ok(data.array.every(Number.isFinite))
    }
    mesh.dispose()
  }
})

test('hinox heals nearby living allies only, pauses in ice and waits between pulses', () => {
  const { world, raids, advance } = simulation('cottage')
  advance(.1)
  assert.ok(raids.startNow(world, army(['hinox'], 8)))
  const [hinox, near, far, dead] = raids.trolls
  for (const t of raids.trolls) Object.assign(t, { x: 0, z: 8, path: [] })
  hinox.hp = near.hp = far.hp = .5
  far.x = 16
  dead.hp = 0
  hinox.frozen = .5
  raids.remaining = .01
  advance(.25)
  assert.equal(near.hp, .5)
  advance(1)
  assert.equal(near.hp, .85)
  assert.equal(hinox.hp, .5)
  assert.equal(far.hp, .5)
  assert.equal(dead.hp, 0)
  advance(5.5)
  assert.equal(near.hp, 1)
})

test('lightning targets one raider and fireballs land once without hurting the village', () => {
  const { world, raids, advance } = simulation('cottage')
  advance(0.1)
  raids.startNow(world, army(['brute'], 8))
  const [a, b, c, far] = raids.trolls
  assert.equal(raids.cast('lightning', a), false)
  raids.remaining = .01
  advance(.05)
  assert.ok(raids.cast('lightning', a))
  assert.equal(a.hp, 0)
  assert.equal(b.hp, 1)
  assert.equal(raids.cast('lightning', b), false)
  assert.ok(raids.cast('fireball', b))
  Object.assign(c, { x: b.x, z: b.z })
  Object.assign(far, { x: b.x + 12, z: b.z })
  advance(.4)
  assert.equal(b.hp, 1)
  advance(.1)
  assert.ok(b.hp > 0 && b.hp < 1)
  assert.equal(c.hp, b.hp)
  assert.equal(far.hp, 1)
  assert.equal(raids.damage.size, 0)
  const hp = b.hp
  advance(1.5)
  assert.equal(b.hp, hp)
  assert.equal(raids.cast('fireball', b), false)
  assert.ok(raids.cast('lightning', b))
  advance(2)
  assert.ok(raids.cast('fireball', far))
})

test('magic can win a boss raid and never works during retreat', () => {
  const { world, raids, advance } = simulation('cottage')
  advance(.1)
  raids.startNow(world, ['ganondorf'])
  const boss = raids.boss
  advance(10.1)
  assert.ok(raids.cast('lightning', boss))
  assert.ok(raids.cast('fireball', boss))
  advance(2)
  assert.ok(raids.cast('lightning', boss))
  advance(.1)
  assert.equal(raids.phase, 'repair')
  assert.equal(raids.wins, 1)
  assert.equal(raids.status.bonus, true)
  assert.equal(raids.cast('fireball', boss), false)
})

test('a finger can miss a runner by 60 pixels but never target dead or hidden monsters', async () => {
  const { PerspectiveCamera } = await import('three')
  const { pickMonster } = await import('../src/life/powers.ts')
  const camera = new PerspectiveCamera(60, 1, .1, 100)
  const runner = { kind: 'runner', x: 0, y: 0, z: -16, hp: 1 }
  const pick = (x, y) => pickMonster([runner], camera, 600, 600, x, y)
  assert.equal(pick(360, 270), runner)
  assert.equal(pick(400, 270), undefined)
  runner.hp = 0
  assert.equal(pick(300, 270), undefined)
  runner.hp = 1
  runner.z = 16
  assert.equal(pick(300, 270), undefined)
})
