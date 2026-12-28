import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalog, emptyWorld, entrance, transform, distance, alreadyBuilt } from '../src/build/planning.ts'
import { modelGeometry } from '../src/build/models.ts'
import { roof } from '../src/view.ts'
import { useGame, flushSave } from '../src/store.ts'
import { readSave } from '../src/save.ts'
import { population, sample, Shelter } from '../src/life/routines.ts'
import { Raids } from '../src/life/raids.ts'

const game = useGame.getState
const home = (kind) => ({ kind, x: -4, z: -10, rotation: Math.PI / 2, id: kind })

for (const kind of ['linkHouse', 'castle']) {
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
    assert.equal(population(saved.world).length, kind === 'castle' ? 4 : 1)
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

test('old homes become cottages in the village and undo history without duplicating Zelda', t => {
  const old = home('zeldaHouse')
  const world = { ...emptyWorld(), buildings: [old, { ...home('castle'), x: 12 }] }
  const raw = JSON.stringify({ version: 2, snap: true, world, history: [{ ...world, buildings: [old] }] })
  globalThis.window = { localStorage: { getItem: () => raw } }
  t.after(() => { delete globalThis.window })
  const saved = readSave()
  for (const w of [saved.world, ...saved.history])
    assert.deepEqual(w.buildings[0], { ...old, kind: 'cottage' })
  assert.deepEqual(population(saved.world).filter(p => p.role === 'zelda').map(p => p.owner), ['castle'])
})

test('the castle fits its plot and the camera clears the tallest spire', () => {
  const model = modelGeometry('castle')
  model.computeBoundingBox()
  const { min, max } = model.boundingBox
  assert.ok(Math.max(-min.x, max.x) <= catalog.castle.width / 2)
  assert.ok(Math.max(-min.z, max.z) <= catalog.castle.depth / 2 + 0.001)
  assert.ok(Math.abs(max.z - catalog.castle.entrance.z) < 0.001)
  assert.ok(max.y > roof.manor && max.y <= roof.castle + 0.001)
  model.dispose()
})

test('Rhomam emerges from the rotated castle, greets the village and returns by the same road', () => {
  const b = home('castle')
  const points = [-9, 9].map(x => transform(entrance(b), b.rotation, x, 1))
  const world = { ...emptyWorld(), buildings: [b], roads: [{ kind: 'road', id: 'main', points }] }
  const [king] = population(world)
  assert.equal(king.role, 'rhomam')
  assert.equal(king.owner, b.id)
  const shelter = new Shelter()
  const first = shelter.pose(king, 1234, false)
  assert.ok(distance(first, king.steps[0].from) < 0.001)
  assert.equal(first.heading, b.rotation)
  assert.equal(shelter.pose(king, 1235, false).activity, 'watch')
  const stair = king.steps.find(step => distance(step.to, entrance(b)) < 0.001)
  assert.ok(stair.to.y < first.y)
  assert.ok(king.steps.some(step => points.some(p => distance(p, step.to) < 0.3)))
  assert.deepEqual(king.steps.at(-1).to, king.steps[0].from)
  const outside = 1234 + king.stroll.turn
  const before = shelter.pose(king, outside, false)
  assert.ok(distance(shelter.pose(king, outside, true), before) < 0.001)
  const safe = shelter.pose(king, outside + 10, true)
  assert.equal(safe.activity, 'inside')
  assert.ok(distance(safe, first) < 0.001)
  assert.equal(shelter.pose(king, outside + 11, false).activity, 'walk')
})

test('two knights guard the rotated gate, escort Rhomam and return to their own posts', () => {
  const b = home('castle')
  const points = [-9, 9].map(x => transform(entrance(b), b.rotation, x, 1))
  const road = { kind: 'road', id: 'main', points }
  for (const roads of [[], [road]]) {
    const [king, ...guards] = population({ ...emptyWorld(), buildings: [b], roads }).slice(0, 3)
    assert.deepEqual(guards.map(g => g.role), ['knight', 'knight'])
    const turn = king.stroll.turn
    for (const [i, guard] of guards.entries()) {
      assert.equal(guard.owner, b.id)
      const post = sample(guard, 0)
      assert.equal(post.heading, b.rotation)
      assert.ok(distance(post, transform(entrance(b), b.rotation, i ? 1.49 : -1.49, -0.92)) < 0.01)
      assert.equal(sample(guard, 2).activity, 'watch')
      assert.equal(guard.duration, king.duration)
      assert.ok(distance(post, sample(guard, king.duration - 1)) < 0.001)
      const shelter = new Shelter()
      assert.ok(distance(shelter.pose(guard, 1234, false), post) < 0.001)
      const away = shelter.pose(guard, 1234 + turn + 1, false)
      assert.equal(away.activity, 'watch')
      assert.ok(distance(post, away) > 2)
      assert.ok(distance(away, sample(king, turn + 1)) < 2.5)
      assert.ok(distance(away, sample(guard, turn + 2)) < 0.001)
      assert.ok(distance(away, shelter.pose(guard, 1234 + turn + 1, true)) < 0.001)
      const safe = shelter.pose(guard, 1234 + turn + 11, true)
      assert.equal(safe.activity, 'watch')
      assert.ok(distance(safe, post) < 0.001)
    }
    for (const t of [turn - 1, turn + 3.2]) {
      const [a, c] = guards.map(g => sample(g, t))
      assert.equal(a.activity, 'walk')
      assert.equal(c.activity, 'walk')
      assert.ok(distance(a, c) > 0.65)
      assert.ok(distance(a, sample(king, t)) < 1.25)
      assert.ok(distance(c, sample(king, t)) < 2.45)
    }
    for (let t = 0; t < king.duration; t += 0.05) {
      const [a, c] = guards.map(g => sample(g, t))
      const leader = sample(king, t)
      assert.ok(Math.min(distance(a, c), distance(a, leader), distance(c, leader)) > 0.65)
    }
  }
})

test('Rhomam and his guards stay at the castle when another building blocks the exit', () => {
  const b = home('castle')
  const neighbor = { ...home('cottage'), ...entrance(b, 2.1) }
  const [king, left, right, zelda] = population({ ...emptyWorld(), buildings: [b, neighbor] })
  assert.equal(zelda.stroll, undefined)
  assert.equal(zelda.steps.filter(s => s.activity === 'work').length, 4)
  assert.ok(king.steps.every(step => step.to.x <= entrance(b).x))
  for (const guard of [left, right]) assert.ok(guard.steps.every(step => step.activity === 'watch'))
})

test('Link patrols a road and Zelda waters four beds, goes out and shelters from every step', () => {
  for (const kind of ['linkHouse', 'castle']) {
    const b = home(kind)
    const points = [-9, 9].map((x) => transform(entrance(b), b.rotation, x, 1))
    const person = population({
      ...emptyWorld(), buildings: [b], roads: [{ kind: 'road', id: 'main', points }],
    }).at(-1)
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
  const world = { ...emptyWorld(), buildings: [home('linkHouse')] }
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
  for (const kind of ['linkHouse', 'castle']) {
    const person = population({
      ...emptyWorld(),
      buildings: [{ ...home(kind), x: kind === 'castle' ? 1 : 5, z: -6 }],
      roads: [{ kind: 'road', id: 'bridge', points }],
    }).at(-1)
    const step = person.steps.find((s) => s.to.x > 18)
    assert.ok(step.to.y > 0.5)
    if (kind === 'castle') {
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
      { ...home('castle'), rotation: 0, x: -8, z: -6 },
      { ...home('linkHouse'), rotation: 0, x: 4.2, z: -6 },
    ],
  }
  const people = population(world)
  const [zelda, link] = people.slice(-2)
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
