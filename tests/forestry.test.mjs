import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { flushSave, forestTime, onConstruction, tickForestry, useGame } from '../src/store.ts'
import { readSave } from '../src/save.ts'
import { emptyWorld, features } from '../src/build/planning.ts'
import { advanceForestry, fallTime, growthTime, loggerTrip, newForest, woodCost } from '../src/life/forestry.ts'
import { sample } from '../src/life/routines.ts'

const game = useGame.getState
const forest = () => game().world.forestry
const tree = id => features(game().world.seed).find(t => t.id === id)
function preview(kind, x, z) {
  game().choose(kind)
  game().position({ x, z })
  return game().action.problem
}
function place(kind, x, z) {
  assert.equal(preview(kind, x, z), '')
  game().confirm()
  assert.equal(game().action.mode, 'explore')
}
function advance(seconds) {
  for (let i = 0; i < seconds * 5; i++) tickForestry(0.2)
}
beforeEach(() => {
  game().resetWorld()
  game().toggleSnap()
  game().setGameMode('resources')
})

test('switch modes in the same village, with free legacy construction and prices only on selected plots', () => {
  assert.match(preview('cottage', -2, -6), /5 trä/)
  game().confirm()
  assert.equal(game().world.buildings.length, 0)
  game().setGameMode('free')
  place('manor', -12.4, 1)
  assert.ok(game().world.removed.includes(0))
  const village = game().world
  game().setGameMode('resources')
  assert.equal(game().world, village)
  place('well', 5, -5)
  place('sawmill', -2, -6)
  assert.match(preview('sawmill', 0, 2), /20 trä/)
  assert.equal(woodCost(game().world, 'resources', 'farm'), 10)
  assert.equal(woodCost(game().world, 'resources', 'manor'), 15)
  assert.equal(woodCost(game().world, 'free', 'sawmill'), 0)
})

test('two distinct workers fell, plant and carry logs before the shared stock changes', () => {
  place('sawmill', -2, -6)
  tickForestry(0)
  const w = game().world
  const [a, b] = forest().jobs
  assert.notEqual(a.tree, b.tree)
  const { person, fall } = loggerTrip(a, w.seed)
  assert.equal(sample(person, fall - 1).activity, 'work')
  assert.equal(sample(person, fall + 0.1).activity, 'watch')
  assert.equal(sample(person, fall + fallTime + 1.1).cargo, 'log')
  const cut = advanceForestry(w, fall + fallTime + 0.01)
  assert.equal(cut.forestry.wood, 0)
  assert.ok(cut.forestry.planted.some(p => p.tree === a.tree))
  const delivery = advanceForestry(cut, person.duration + 0.01)
  assert.equal(delivery.forestry.wood, 5)
  assert.ok(!delivery.forestry.jobs.some(j => j.tree === a.tree))
  const grown = advanceForestry(delivery, fall + fallTime + growthTime + 1)
  assert.ok(!grown.forestry.planted.some(p => p.tree === a.tree))
  assert.ok(!grown.removed.includes(a.tree))
  assert.equal(w.forestry.wood, 0)
})

test('a tree priority can be toggled and a long trip takes longer than a local one', () => {
  place('sawmill', -2, -6)
  for (const expected of [[10], [], [10]]) {
    game().select(tree(10))
    game().prioritize()
    assert.deepEqual(forest().priority, expected)
  }
  tickForestry(0)
  const [far, near] = forest().jobs
  assert.equal(far.tree, 10)
  const duration = job => loggerTrip(job, game().world.seed).person.duration
  assert.ok(duration(far) > duration(near))
  advance(40)
  assert.deepEqual(forest().priority, [])
  assert.ok(forest().wood >= 10)
})

test('a first sawmill can clear its own site, then workers deliver the wood', t => {
  const built = []
  t.after(onConstruction(b => built.push(b.kind)))
  place('sawmill', -7, -23)
  assert.deepEqual(built, [])
  assert.equal(game().world.buildings.length, 0)
  assert.equal(forest().plans[0].trees.length, 2)
  assert.equal(woodCost(game().world, 'resources', 'sawmill'), 20)
  advance(15)
  assert.deepEqual(built, ['sawmill'])
  assert.equal(forest().plans.length, 0)
  assert.equal(game().world.buildings.length, 1)
  assert.ok([3, 4].every(id => game().world.removed.includes(id)))
  assert.ok(forest().wood >= 10)
  assert.equal(game().history.length, 1)
  game().undo()
  assert.deepEqual(game().world, emptyWorld())
})

test('a delivery enables the current preview, and moving, rotating and undoing preserve the price', () => {
  place('sawmill', -2, -6)
  assert.match(preview('cottage', 5, -5), /5 trä/)
  advance(20)
  assert.equal(game().action.problem, '')
  assert.equal(forest().wood, 10)
  game().confirm()
  assert.equal(forest().wood, 5)
  game().select(game().world.buildings.at(-1))
  assert.equal(game().turnSelected(), '')
  game().move()
  game().position({ x: 0, z: 2 })
  game().confirm()
  assert.equal(forest().wood, 5)
  for (let i = 0; i < 3; i++) game().undo()
  assert.equal(forest().wood, 10)
  assert.equal(game().world.buildings.length, 1)
})

test('blueprints reserve the plot, refund cancellation and complete only after clearing', () => {
  place('sawmill', -2, -6)
  advance(20)
  const stock = forest().wood
  place('cottage', -7, -23)
  const [plan] = forest().plans
  assert.equal(forest().wood, stock - 5)
  assert.ok(!game().world.removed.includes(3))
  assert.match(preview('well', -7, -23), /byggnad/)
  game().cancel()
  game().select(tree(3))
  assert.equal(game().selection.id, plan.building.id)
  game().remove()
  assert.equal(forest().wood, stock)
  assert.deepEqual(forest().plans, [])
  game().undo()
  assert.equal(forest().wood, stock - 5)
  advance(50)
  assert.ok(game().world.buildings.some(b => b.id === plan.building.id))
  assert.ok(game().world.removed.includes(3))
  assert.ok(!forest().planted.some(p => p.tree === 3))
  assert.equal(forest().plans.length, 0)
})

test('clearing a sapling prevents it from growing through a house, and removing the last mill restarts for free', () => {
  place('sawmill', -2, -6)
  advance(20)
  assert.ok(forest().planted.some(p => p.tree === 0))
  place('cottage', -12.4, 1)
  assert.equal(forest().plans.length, 0)
  assert.ok(!forest().planted.some(p => p.tree === 0))
  game().select(game().world.buildings[0])
  game().remove()
  assert.deepEqual(forest().jobs, [])
  advance(100)
  assert.equal(forest().wood, 5)
  assert.ok(game().world.removed.includes(0))
  place('sawmill', -2, -6)
})

test('save and restore work in progress, clock, game mode, wood, priorities and plans', t => {
  let raw
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, value) => { raw = value } } }
  t.after(() => { delete globalThis.window })
  place('sawmill', -2, -6)
  advance(20)
  place('cottage', -7, -23)
  game().select(tree(10))
  game().prioritize()
  advance(2)
  flushSave()
  const restored = readSave()
  assert.equal(restored.gameMode, 'resources')
  assert.equal(restored.world.forestry.time, forestTime)
  assert.deepEqual(restored.world.forestry.jobs, forest().jobs)
  assert.deepEqual(restored.world.forestry.plans, forest().plans)
  assert.deepEqual(restored.world.forestry.priority, [10])
  const after = advanceForestry(restored.world, forestTime + 30)
  assert.ok(after.forestry.wood > forest().wood)
  restored.world.forestry.wood = -1
  raw = JSON.stringify(restored)
  assert.equal(readSave(), undefined)
  game().resetWorld()
  assert.deepEqual(game().world, emptyWorld())
  assert.equal(forestTime, 0)
  assert.equal(game().gameMode, 'resources')
})

test('multiple sawmills never dispatch two people to the same tree', () => {
  const world = { ...emptyWorld(), forestry: newForest(),
    buildings: [-2, 5].map(x => ({ id: String(x), kind: 'sawmill', x, z: -6, rotation: 0 })) }
  const { jobs } = advanceForestry(world, 0).forestry
  assert.equal(jobs.length, 4)
  assert.equal(new Set(jobs.map(j => j.tree)).size, 4)
})

test('both workers find an exit even when the main entrance opens into a pocket of trees', () => {
  const { x, z } = tree(279)
  place('sawmill', x, z)
  advance(60)
  assert.equal(forest().plans.length, 0)
  assert.equal(forest().jobs.length, 2)
  assert.ok(forest().wood >= 30)
})

test('queued sites precede player priorities, which precede automatic work', () => {
  place('sawmill', -2, -6)
  game().select(tree(1))
  game().prioritize()
  place('well', -7, -23)
  tickForestry(0)
  assert.deepEqual(forest().jobs.map(j => j.tree), [3, 1])
  assert.equal(forest().plans.length, 1)
  advance(40)
  assert.equal(forest().plans.length, 0)
  assert.ok(!forest().priority.length)
  assert.ok(forest().jobs.every(j => ![1, 3].includes(j.tree)))
})

test('a blueprint waits for a sawmill and remains reserved when switching mode', () => {
  place('well', -12.4, 1)
  advance(30)
  assert.equal(forest().plans.length, 1)
  assert.equal(game().world.buildings.length, 0)
  game().setGameMode('free')
  assert.match(preview('cottage', -12.4, 1), /byggnad/)
  game().cancel()
  place('sawmill', -2, -6)
  advance(30)
  assert.equal(forest().plans.length, 0)
  assert.ok(game().world.buildings.some(b => b.kind === 'well'))
  assert.ok(game().world.removed.includes(0))
})
