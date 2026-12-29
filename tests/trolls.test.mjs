import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { contains, distance, emptyWorld, path, walkable } from '../src/build/planning.ts'
import { camps, clearBuiltCamps } from '../src/world/camps.ts'
import { LIMIT, SOUTH } from '../src/world/field.ts'
import { forestLife, buffer } from '../src/life/trolls.ts'
import { raiderTypes } from '../src/life/waves.ts'
import { sample } from '../src/life/routines.ts'
import { useGame, flushSave } from '../src/store.ts'
import { readSave } from '../src/save.ts'

const game = useGame.getState
beforeEach(() => game().resetWorld())

test('forest groups stay together on repeatable, dry, unobstructed routes', () => {
  const w = emptyWorld()
  const life = forestLife(w)
  assert.deepEqual(life, forestLife(JSON.parse(JSON.stringify(w))))
  assert.equal(life.sites.length, 2)
  assert.equal(life.occupied.length, 2)
  const groups = Object.groupBy(life.people, (p) => p.owner)
  assert.deepEqual(
    Object.values(groups)
      .map((party) => party.length)
      .sort(),
    [2, 3, 3, 3, 4],
  )
  for (const [id, party] of Object.entries(groups)) {
    const camp = life.sites.find((c) => c.id === id)
    if (camp) {
      const tasks = new Set(party.flatMap((p) => p.steps.map((s) => s.activity)))
      for (const activity of ['walk', 'watch', 'warm', 'eat', 'nap']) assert.ok(tasks.has(activity))
    }
    for (const p of party) {
      assert.equal(p.variant, raiderTypes.regular.variant)
      assert.deepEqual(p.steps[0].from, p.steps.at(-1).to)
      for (let t = 0; t < p.duration; t += 0.1) {
        const pos = sample(p, t)
        assert.ok(walkable(w, pos, ''))
        assert.ok(distance(pos, { x: -2, z: -6 }) > buffer)
        if (!camp) assert.ok(distance(pos, sample(party[0], t)) < 3.2)
      }
    }
  }
})

test('expansion empties the nearby camp and reroutes its residents without moving the tents', () => {
  const [west, east] = camps(game().world)
  game().choose('cottage')
  game().position({ x: west.x, z: west.z + 7 })
  assert.equal(game().action.problem, '')
  game().confirm()
  const w = game().world
  const { people, sites, occupied } = forestLife(w)
  assert.deepEqual(sites, [west, east])
  assert.deepEqual(occupied, [east])
  assert.equal(people.length, 15)
  assert.ok(people.every(p => p.variant === raiderTypes.regular.variant))
  for (const p of people)
    for (let t = 0; t < p.duration; t += 0.2)
      assert.ok(!contains(w.buildings[0], sample(p, t), buffer))
  game().undo()
  assert.deepEqual(forestLife(game().world).occupied, [west, east])
})

test('only confirmed construction clears a camp, including across reload, demolition and undo', (t) => {
  const [west, east] = camps(game().world)
  game().choose('cottage')
  game().position(west)
  assert.equal(game().action.problem, '')
  assert.deepEqual(camps(game().world), [west, east])
  game().cancel()
  assert.deepEqual(camps(game().world), [west, east])
  game().choose('cottage')
  game().position(west)
  game().confirm()
  assert.deepEqual(camps(game().world), [east])
  game().select(game().world.buildings[0])
  game().remove()
  let raw
  globalThis.window = { localStorage: { setItem: (_, v) => (raw = v), getItem: () => raw } }
  t.after(() => {
    delete globalThis.window
  })
  flushSave()
  const { world, history } = readSave()
  assert.deepEqual(camps(world), [east])
  useGame.setState({ world, history })
  game().undo()
  assert.deepEqual(camps(game().world), [east])
  game().undo()
  assert.deepEqual(camps(game().world), [west, east])
  // A village saved before camps existed can already cover their location.
  const legacy = JSON.parse(raw)
  legacy.world = legacy.history.at(-1)
  delete legacy.world.clearedCamps
  raw = JSON.stringify(legacy)
  assert.deepEqual(camps(readSave().world), [east])
})

for (const kind of ['road', 'wall']) {
  test(kind + ' built through a camp clears it and can be undone', () => {
    const [west, east] = camps(game().world)
    game().choose(kind)
    for (const dx of [-3, 3]) game().position({ x: west.x + dx, z: west.z })
    game().finishStroke()
    assert.equal(game().action.problem, '')
    assert.deepEqual(camps(game().world), [west, east])
    game().confirm()
    assert.deepEqual(camps(game().world), [east])
    game().undo()
    assert.deepEqual(camps(game().world), [west, east])
  })
}

test('patrol clearance includes wall ends and the full curve of a road', () => {
  const wall = { kind: 'wall', id: 'w', rotation: 0.6, length: 55, x: -21, z: 17 }
  const road = {
    kind: 'road',
    id: 'r',
    points: [
      { x: 14, z: 4 },
      { x: 51, z: 25 },
      { x: 30, z: 39 },
    ],
  }
  const world = clearBuiltCamps({ ...emptyWorld(), buildings: [wall], roads: [road] })
  const { people } = forestLife(world)
  assert.ok(people.length)
  const line = path(road.points)
  for (const p of people)
    for (let t = 0; t < p.duration; t += 0.5) {
      const pos = sample(p, t)
      assert.ok(!contains(wall, pos, buffer))
      assert.ok(line.every((q) => distance(pos, q) > buffer))
    }
})

test('moving an existing building onto a site clears it only when confirmed', () => {
  const [west, east] = camps(game().world)
  game().choose('cottage')
  game().position({ x: -6, z: -10 })
  game().confirm()
  game().select(game().world.buildings[0])
  game().move()
  game().position(east)
  assert.equal(game().action.problem, '')
  assert.deepEqual(camps(game().world), [west, east])
  game().confirm()
  assert.deepEqual(camps(game().world), [west])
  assert.equal(forestLife(game().world).people.length, 15)
  game().undo()
  assert.deepEqual(camps(game().world), [west, east])
})

test('when the village covers every forest route no party moves into town', () => {
  const w = emptyWorld()
  for (const z of [-70, 0, 70, SOUTH - 17]) {
    w.roads.push({
      id: String(z),
      kind: 'road',
      points: [
        { x: -LIMIT + 2, z },
        { x: LIMIT - 2, z },
      ],
    })
  }
  const { people, sites } = forestLife(clearBuiltCamps(w))
  assert.equal(people.length, 0)
  assert.equal(sites.length, 2)
})
