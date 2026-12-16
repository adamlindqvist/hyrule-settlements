import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld } from '../src/build/planning.ts'
import { repairTotal } from '../src/life/repairs.ts'
import { advanceForestry, newForest, woodCost } from '../src/life/forestry.ts'
import { Raids } from '../src/life/raids.ts'
import { population } from '../src/life/routines.ts'
import { flushSave, tickRepairs, useGame } from '../src/store.ts'
import { readSave } from '../src/save.ts'

const game = useGame.getState
const plot = (kind, x = -3, z = -7) => ({ kind, x, z, rotation: 0, id: kind })
const village = (...buildings) => ({ ...emptyWorld(), buildings, forestry: { ...newForest(), wood: 30 } })
const knights = resources => population(game().world, resources).filter(p => p.role === 'knight').length
beforeEach(() => {
  game().resetWorld()
  game().setGameMode('resources')
  useGame.setState({ raidStatus: null })
})

test('barracks automatically provide two knights without farms and resume patrol after rebuilding', () => {
  useGame.setState({ world: village() })
  game().choose('barracks')
  game().position({ x: -3, z: -7 })
  game().confirm()
  assert.equal(knights(true), 2)
  const id = game().world.buildings[0].id
  game().recordDamage(new Map([[id, 1]]))
  assert.equal(knights(true), 0)
  assert.equal(knights(false), 2)
  game().repair(id)
  tickRepairs(29)
  assert.equal(knights(true), 0)
  tickRepairs(1)
  assert.equal(knights(true), 2)
  game().undo()
  assert.equal(knights(true), 0)
})

test('rebuilding and bulk repairs charge wood atomically and respect combat', () => {
  const world = village(plot('cottage'), plot('farm', 6))
  useGame.setState({ world: { ...world, damage: { cottage: 0.3, farm: 1 } }, raidStatus: { phase: 'battle' } })
  game().repair()
  assert.equal(repairTotal(game().world), 6)
  useGame.setState({ raidStatus: { phase: 'repair' } })
  game().repair('farm')
  assert.equal(game().world.forestry.wood, 25)
  game().repair('farm')
  assert.equal(game().world.forestry.wood, 25)
  tickRepairs(30)
  assert.deepEqual(game().world.damage, { cottage: 0.3 })
  game().undo()
  game().repair()
  assert.equal(game().world.forestry.wood, 24)
  assert.equal(game().world.repairs.cottage.remaining, 9)
  tickRepairs(9)
  assert.deepEqual(game().world.damage, { farm: 1 })
  tickRepairs(20)
  assert.equal(game().world.damage.farm, 1)
  tickRepairs(1)
  assert.deepEqual(game().world.damage, {})
  useGame.setState({ world: { ...world, forestry: newForest(), damage: { farm: 1 } } })
  game().repair()
  assert.equal(game().world.damage.farm, 1)
})

test('a destroyed mill stops deliveries and permits a free replacement', () => {
  const w = advanceForestry(village(plot('sawmill')), 0)
  const ruined = { ...w, damage: { sawmill: 1 } }
  assert.equal(advanceForestry(ruined, 100).forestry.wood, 30)
  assert.equal(advanceForestry(ruined, 100, false).forestry.wood, 40)
  assert.equal(woodCost(ruined, 'resources', 'sawmill'), 0)
  const damaged = { ...village(plot('sawmill')), damage: { sawmill: 0.5 } }
  assert.equal(advanceForestry(damaged, 0).forestry.jobs.length, 1)
})

test('raid ruins persist through retreat, saving, reloading and visiting free mode', t => {
  let raw
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, value) => { raw = value } } }
  t.after(() => { delete globalThis.window })
  useGame.setState({ world: village(plot('cottage')) })
  const raids = new Raids(() => 0.5)
  raids.remaining = 0
  for (let i = 0; i < 2200; i++) {
    raids.tick(game().world, [], i / 10, 0.1, true)
    if (raids.hits.size) game().recordDamage(raids.hits)
  }
  assert.equal(raids.phase, 'quiet')
  assert.equal(raids.buildingScale('cottage'), 0)
  assert.equal(raids.startNow(game().world), false)
  flushSave()
  const restored = readSave().world
  assert.deepEqual(restored.damage, { cottage: 1 })
  const fresh = new Raids()
  fresh.tick(restored, [], 0, 0, true)
  assert.equal(fresh.buildingScale('cottage'), 0)
  fresh.tick(restored, [], 0, 0, false)
  assert.equal(fresh.buildingScale('cottage'), 1)
  fresh.tick(restored, [], 0, 0, true)
  assert.equal(fresh.buildingScale('cottage'), 0)
  game().repair('cottage')
  tickRepairs(30)
  fresh.tick(game().world, [], 0, 0, true)
  assert.equal(fresh.buildingScale('cottage'), 1)
})

test('old barracks staffing is ignored and partial damage survives free mode', t => {
  let raw
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, value) => { raw = value } } }
  t.after(() => { delete globalThis.window })
  useGame.setState({ world: village({ ...plot('barracks'), knights: 1 }, plot('farm', 6)) })
  game().recordDamage(new Map([['farm', 0.6]]))
  game().setGameMode('free')
  game().repair()
  game().recordDamage(new Map([['farm', 1]]))
  flushSave()
  const save = readSave()
  assert.equal(save.world.damage.farm, 0.6)
  assert.equal(population(save.world, true).filter(p => p.role === 'knight').length, 2)
  const raids = new Raids()
  raids.tick(save.world, [], 0, 0)
  assert.equal(raids.damage.size, 0)
  raids.tick(save.world, [], 0, 0, true)
  assert.equal(raids.damage.get('farm'), 0.6)
  save.world.damage.farm = 1.1
  raw = JSON.stringify(save)
  assert.equal(readSave(), undefined)
})

test('paid repairs resume after reload and pause for raids without erasing new hits', t => {
  let raw
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, value) => { raw = value } } }
  t.after(() => { delete globalThis.window })
  useGame.setState({ world: { ...village(plot('farm')), damage: { farm: 0.4 } } })
  game().repair()
  tickRepairs(4.5)
  flushSave()
  const restored = readSave().world
  assert.equal(restored.repairs.farm.remaining, 7.5)
  useGame.setState({ world: restored, raidStatus: { phase: 'battle' } })
  game().recordDamage(new Map([['farm', 0.7]]))
  tickRepairs(60)
  assert.equal(game().world.repairs.farm.remaining, 7.5)
  useGame.setState({ raidStatus: { phase: 'quiet' } })
  game().setGameMode('free')
  tickRepairs(60)
  game().setGameMode('resources')
  tickRepairs(6.5)
  assert.equal(game().world.damage.farm, 0.7)
  tickRepairs(1)
  assert.equal(game().world.damage.farm, 0.3)
  assert.equal(game().world.forestry.wood, 28)
  assert.equal(game().world.repairs, undefined)
})

test('staggered repairs keep independent fractional deadlines', () => {
  const world = village(plot('cottage'), plot('farm', 6))
  useGame.setState({ world: { ...world, damage: { cottage: 0.5, farm: 0.25 } } })
  game().repair('cottage')
  tickRepairs(0.75)
  game().repair('farm')
  tickRepairs(7.49)
  assert.equal(game().world.damage.farm, 0.25)
  tickRepairs(0.01)
  assert.deepEqual(game().world.damage, { cottage: 0.5 })
  tickRepairs(6.75)
  assert.deepEqual(game().world.damage, {})
})
