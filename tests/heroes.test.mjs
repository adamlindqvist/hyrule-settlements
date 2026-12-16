import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, entrance, transform, distance, alreadyBuilt } from '../src/build/planning.ts'
import { useGame, flushSave } from '../src/store.ts'
import { readSave } from '../src/save.ts'
import { population, sample, Shelter } from '../src/life/routines.ts'
import { Raids } from '../src/life/raids.ts'

const game = useGame.getState
const home = (kind) => ({ kind, x: -4, z: -10, rotation: Math.PI / 2, id: kind })

for (const kind of ['linkHouse', 'zeldaHouse']) {
  test(kind + ' stays unique through edits, saves, removal and undo', (t) => {
    game().resetWorld()
    game().toggleSnap()
    const build = () => {
      game().choose(kind)
      game().position({ x: -5, z: -10 })
      game().confirm()
    }
    build()
    const original = game().world.buildings[0]
    assert.equal(original.kind, kind)
    game().choose(kind)
    game().position({ x: 4, z: -10 })
    assert.match(game().action.problem, /finns redan/)
    game().confirm()
    assert.equal(game().world.buildings.length, 1)
    game().cancel()
    game().move(original)
    game().position({ x: -4, z: -9 })
    game().confirm()
    game().select(game().world.buildings[0])
    assert.equal(game().turnSelected(), '')
    let raw
    globalThis.window = { localStorage: { setItem: (_, v) => (raw = v), getItem: () => raw } }
    t.after(() => { delete globalThis.window })
    flushSave()
    const saved = readSave()
    assert.deepEqual(saved.world.buildings, [{ ...original, x: -4, z: -9, rotation: Math.PI / 2 }])
    assert.ok(alreadyBuilt(saved.world, kind))
    assert.equal(population(saved.world).length, 1)
    game().remove()
    assert.equal(population(game().world).length, 0)
    assert.ok(!alreadyBuilt(game().world, kind))
    build()
    assert.notEqual(game().world.buildings[0].id, original.id)
    game().undo()
    game().undo()
    assert.deepEqual(game().world, saved.world)
  })
}

test('Link patrols a road and Zelda waters four beds, goes out and shelters from every step', () => {
  for (const kind of ['linkHouse', 'zeldaHouse']) {
    const b = home(kind)
    const points = [-9, 9].map((x) => transform(entrance(b), b.rotation, x, 1))
    const [person] = population({
      ...emptyWorld(), buildings: [b], roads: [{ kind: 'road', id: 'main', points }],
    })
    assert.ok(person.steps.some((step) => points.some((p) => distance(p, step.to) < 0.3)))
    assert.deepEqual(person.steps[0].from, person.steps.at(-1).to)
    if (kind === 'linkHouse') {
      assert.equal(person.role, 'link')
      assert.ok(person.steps.some((step) => step.activity === 'watch'))
      continue
    }
    assert.equal(person.role, 'zelda')
    const work = person.steps.filter((step) => step.activity === 'work')
    assert.equal(new Set(work.map((step) => JSON.stringify(step.to))).size, 4)
    for (const step of person.steps) {
      const time = person.duration - person.phase + (step.start + step.end) / 2
      const shelter = new Shelter()
      const start = shelter.pose(person, time, true)
      assert.ok(distance(start, sample(person, time)) < 0.001)
      const safe = shelter.pose(person, time + 10, true)
      assert.equal(safe.activity, 'inside')
      assert.ok(distance(safe, person.steps[0].from) < 0.001)
      assert.equal(shelter.pose(person, time + 100, true).activity, 'inside')
      assert.equal(shelter.pose(person, time + 101, false).activity, 'walk')
    }
  }
})

test('Link joins a raid, deals double damage, can fall and recovers for the next raid', () => {
  const world = { ...emptyWorld(), buildings: [home('linkHouse'), { ...home('zeldaHouse'), x: 4 }] }
  const people = population(world)
  const raids = new Raids(() => 0.5)
  raids.tick(world, people, 0, 0)
  assert.ok(raids.startNow(world))
  raids.remaining = 0
  const p = sample(people[0], 1)
  const troll = raids.trolls[0]
  Object.assign(troll, { x: p.x, z: p.z + 0.8 })
  raids.tick(world, people, 1, 0.05)
  assert.equal(raids.defenders.size, 1)
  const link = raids.defenders.get('linkHouse')
  assert.equal(link.role, 'link')
  assert.equal(link.maxHealth, 2)
  assert.ok(Math.abs(troll.hp - 0.32) < 1e-6)
  assert.equal(link.hp, 0.94)
  link.hp = 0.01
  troll.cooldown = 0
  raids.tick(world, people, 1.05, 0.05)
  assert.equal(link.hp, 0)
  raids.remaining = 0
  raids.tick(world, people, 1.1, 0.05)
  assert.equal(raids.phase, 'repair')
  raids.tick(world, people, 17, 16)
  assert.equal(raids.poses.size, 0)
  assert.ok(raids.startNow(world))
  raids.remaining = 0
  raids.tick(world, people, 18, 0.05)
  assert.equal(raids.defenders.get('linkHouse').hp, 1)
})

test('Link responds from 45 units away and moves at 3.6 units per second', () => {
  const world = { ...emptyWorld(), buildings: [home('linkHouse')] }
  const people = population(world)
  const raids = new Raids(() => 0.5)
  raids.tick(world, people, 0, 0)
  assert.ok(raids.startNow(world))
  raids.remaining = 0
  const p = sample(people[0], 1)
  const troll = raids.trolls[0]
  raids.trolls = [troll]
  Object.assign(troll, { x: p.x, z: p.z + 45.1, path: [] })
  raids.tick(world, people, 1, 0.05)
  const link = raids.defenders.get('linkHouse')
  assert.equal(link.walking, false)
  troll.z = p.z + 45
  raids.tick(world, people, 1.05, 0.05)
  assert.equal(link.walking, true)
  assert.ok(Math.abs(distance(p, link) - 3.6 * 0.05) < 1e-6)
})

test('both residents use the bridge deck and Zelda retraces it on the way home', () => {
  const points = [{ x: 9, z: -6 }, { x: 18, z: -4 }, { x: 25, z: -6 }]
  for (const kind of ['linkHouse', 'zeldaHouse']) {
    const [person] = population({
      ...emptyWorld(),
      buildings: [{ ...home(kind), x: 5, z: -6 }],
      roads: [{ kind: 'road', id: 'bridge', points }],
    })
    const step = person.steps.find((s) => s.to.x > 18)
    assert.ok(step.to.y > 0.5)
    if (kind === 'zeldaHouse') {
      const shelter = new Shelter()
      const t = person.duration - person.phase + step.end
      shelter.pose(person, t, true)
      const retreat = shelter.pose(person, t + 0.2, true)
      assert.ok(retreat.x < step.to.x && retreat.y > 0.5)
      assert.equal(shelter.pose(person, t + 10, true).activity, 'inside')
    }
  }
})

test('a warning sends Zelda inside before combat and both residents resume after victory', () => {
  const world = {
    ...emptyWorld(),
    buildings: [
      { ...home('zeldaHouse'), rotation: 0, x: -2, z: -6 },
      { ...home('linkHouse'), rotation: 0, x: 4.2, z: -6 },
    ],
  }
  const people = population(world)
  const [zelda, link] = people
  const raids = new Raids(() => 0.25)
  const shelter = new Shelter()
  raids.tick(world, people, 0, 0)
  assert.ok(raids.startNow(world))
  let fought = false
  for (let frame = 1; frame <= 1200; frame++) {
    const time = frame / 20
    raids.tick(world, people, time, 0.05)
    const danger = raids.phase === 'warning' || raids.phase === 'battle'
    const pose = shelter.pose(zelda, time, danger)
    if (raids.phase === 'battle') {
      assert.equal(pose.activity, 'inside')
      assert.ok(!raids.poses.has(zelda))
      if (raids.poses.get(link)?.swing > 0) fought = true
    }
    if (raids.phase === 'repair') {
      assert.equal(pose.activity, 'walk')
      assert.equal(raids.trolls.length, 0)
      raids.tick(world, people, time + 0.05, 0.05)
      assert.ok(!raids.poses.has(link))
      break
    }
  }
  assert.ok(fought)
  assert.equal(raids.phase, 'repair')
})
