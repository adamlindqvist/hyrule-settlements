import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld } from '../src/build/planning.ts'
import { Raids } from '../src/life/raids.ts'
import { flushSave, useGame } from '../src/store.ts'
import { readSave } from '../src/save.ts'

const game = useGame.getState
const plot = (kind, x = -3, z = -7) => ({ kind, x, z, rotation: 0, id: kind })
const village = (...buildings) => ({ ...emptyWorld(), buildings })

test('a raid can level a cottage but the village repairs itself', t => {
  let raw
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, value) => { raw = value } } }
  t.after(() => { delete globalThis.window })
  useGame.setState({ world: village(plot('cottage')) })
  const raids = new Raids(() => 0.5)
  raids.remaining = 0
  let collapsed = false
  for (let i = 0; i < 2500; i++) {
    raids.tick(game().world, [], i / 10, 0.1)
    if (raids.buildingScale('cottage') === 0) collapsed = true
  }
  assert.equal(raids.phase, 'quiet')
  assert.ok(collapsed)
  assert.equal(raids.buildingScale('cottage'), 1)
  flushSave()
  assert.equal(readSave().world.damage, undefined)
})

test('old saves complete blueprints and restore damaged buildings in every snapshot', t => {
  const world = village(plot('sawmill'))
  world.damage = { sawmill: 1 }
  world.repairs = { sawmill: { loss: 1, remaining: 20 } }
  world.forestry = { time: 0, priority: [0], planted: [], jobs: [], wood: 10,
    plans: [{ building: plot('cottage', -12.4, 1), paid: 5, trees: [0] }] }
  const raw = JSON.stringify({ version: 2, gameMode: 'resources', snap: true, world, history: [world] })
  globalThis.window = { localStorage: { getItem: () => raw } }
  t.after(() => { delete globalThis.window })
  const save = readSave()
  assert.equal(save.gameMode, undefined)
  for (const w of [save.world, ...save.history]) {
    assert.deepEqual(w.buildings.map(b => b.kind), ['sawmill', 'cottage'])
    assert.ok(w.removed.includes(0))
    assert.equal(w.damage, undefined)
    assert.equal(w.repairs, undefined)
    assert.deepEqual(w.forestry, { time: 0, priority: [], planted: [], jobs: [], logs: 2 })
  }
})
