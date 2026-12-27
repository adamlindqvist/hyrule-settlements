import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { flushSave, forestTime, tickForestry, useGame } from '../src/store.ts'
import { readSave } from '../src/save.ts'
import { emptyWorld, features } from '../src/build/planning.ts'
import { advanceForestry, fallTime, growthTime, loggerTrip, newForest } from '../src/life/forestry.ts'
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
})

test('build immediately on trees and add multiple mills without waiting', () => {
  place('manor', -12.4, 1)
  assert.ok(game().world.removed.includes(0))
  place('well', 5, -5)
  place('sawmill', -2, -6)
  place('sawmill', 0, 2)
  assert.equal(game().world.buildings.length, 4)
})

test('two distinct workers fell, plant and carry logs before the rack fills', () => {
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
  assert.equal(cut.forestry.logs, 0)
  assert.ok(cut.forestry.planted.some(p => p.tree === a.tree))
  const delivery = advanceForestry(cut, person.duration + 0.01)
  assert.equal(delivery.forestry.logs, 1)
  assert.ok(!delivery.forestry.jobs.some(j => j.tree === a.tree))
  const grown = advanceForestry(delivery, fall + fallTime + growthTime + 1)
  assert.ok(!grown.forestry.planted.some(p => p.tree === a.tree))
  assert.ok(!grown.removed.includes(a.tree))
  assert.equal(w.forestry.logs, 0)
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
  assert.ok(forest().logs >= 2)
})

test('clearing a sapling prevents it from growing through a house, and removing the last mill restarts for free', () => {
  place('sawmill', -2, -6)
  advance(20)
  assert.ok(forest().planted.some(p => p.tree === 0))
  place('cottage', -12.4, 1)
  assert.ok(!forest().planted.some(p => p.tree === 0))
  game().select(game().world.buildings[0])
  game().remove()
  assert.deepEqual(forest().jobs, [])
  const logs = forest().logs
  advance(100)
  assert.equal(forest().logs, logs)
  assert.ok(game().world.removed.includes(0))
  place('sawmill', -2, -6)
})

test('save and restore work in progress, clock, priorities and deliveries', t => {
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
  assert.equal(restored.world.forestry.time, forestTime)
  assert.deepEqual(restored.world.forestry.jobs, forest().jobs)
  assert.deepEqual(restored.world.forestry.priority, [10])
  const after = advanceForestry(restored.world, forestTime + 30)
  assert.ok(after.forestry.logs > forest().logs)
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
  assert.equal(forest().jobs.length, 2)
  assert.equal(forest().logs, 6)
})
