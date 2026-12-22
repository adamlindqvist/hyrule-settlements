import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld } from '../src/build/planning.ts'
import { readPlots } from '../src/build/zoraPlots.ts'
import { flushSave, tickZora, useGame } from '../src/store.ts'
import { readSave } from '../src/save.ts'
import { commute, syncStock } from '../src/life/zoraWork.ts'
import { ringRadius } from '../src/world/zoraModel.ts'

const game = useGame.getState
const stock = () => game().world.zoraStock
let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }
const [home, pool, tower, other] = readPlots(['shellHouse', 'fishPool', null, null, 'crystalSpire', 'fishPool'])
function open(plots = [pool, tower]) {
  useGame.setState({ world: { ...emptyWorld(), zoraBridge: true, zoraPlots: plots, zoraStock: syncStock(plots) } })
}
beforeEach(() => {
  game().resetWorld()
  game().setGameMode('free')
  saved = undefined
  open()
})

test('fish and crystals are produced without housing in both modes and away from the city', () => {
  for (const mode of ['free', 'resources']) {
    open()
    game().setGameMode(mode)
    assert.equal(tickZora(9.99), undefined)
    assert.equal(stock().fish, 0)
    assert.deepEqual(tickZora(0.01), [pool])
    assert.equal(stock().fish, 1)
    assert.equal(stock().crystals, 0)
    assert.deepEqual(tickZora(20), [pool, tower])
    assert.equal(stock().fish, 3)
    assert.equal(stock().crystals, 1)
    assert.equal(game().history.length, 0)
  }
})

test('a second producer gets its own timer, houses never interrupt or accelerate output', () => {
  tickZora(6)
  game().choose('fishPool')
  game().position(other)
  game().confirm()
  const second = game().world.zoraPlots.at(-1)
  assert.deepEqual(tickZora(4), [pool])
  game().choose('shellHouse')
  game().position(home)
  game().confirm()
  assert.deepEqual(tickZora(6), [second])
  game().selectPlot(game().world.zoraPlots.at(-1).id)
  game().remove()
  assert.deepEqual(tickZora(4), [pool])
  assert.equal(stock().fish, 3)
  tickZora(60)
  assert.equal(stock().fish, 15)
  assert.equal(stock().crystals, 2)
})

test('moving keeps partial output, demolition stops it, undo restores it and reset clears it', () => {
  tickZora(3.5)
  game().movePlot(pool)
  game().position(other)
  game().confirm()
  assert.equal(stock().timers[0].progress, 3.5)
  tickZora(6.5)
  assert.equal(stock().fish, 1)
  game().selectPlot(pool.id)
  game().remove()
  tickZora(30)
  assert.equal(stock().fish, 1)
  assert.equal(stock().crystals, 1)
  game().undo()
  tickZora(10)
  assert.equal(stock().fish, 2)
  game().resetWorld()
  assert.equal(tickZora(60), undefined)
  assert.equal(stock(), undefined)
})

test('saving resumes fractional production without replaying rewards', () => {
  tickZora(40)
  tickZora(0.75)
  flushSave()
  useGame.setState({ world: readSave().world })
  assert.equal(stock().fish, 4)
  assert.equal(stock().crystals, 1)
  assert.equal(stock().timers[0].progress, 0.75)
  assert.equal(tickZora(9), undefined)
  assert.deepEqual(tickZora(0.25), [pool])
})

test('legacy saves keep completed goods and work, start unstaffed plots, and discard commute time', () => {
  open([home, pool, tower, other])
  flushSave()
  const data = JSON.parse(saved)
  delete data.world.zoraStock
  saved = JSON.stringify(data)
  assert.equal(readSave().world.zoraStock.timers.length, 3)
  data.world.zoraStock = { fish: 7, crystals: 4, jobs: [
    { home: home.id, workplace: pool.id, progress: 5.25 },
    { home: 'travel', workplace: tower.id, progress: -6 },
  ] }
  saved = JSON.stringify(data)
  const migrated = readSave().world.zoraStock
  assert.deepEqual(migrated.timers.map(t => t.progress), [5.25, 0, 0])
  assert.equal(migrated.fish, 7)
  assert.equal(migrated.crystals, 4)
  const timer = migrated.timers[0]
  for (const bad of [null, { ...migrated, fish: -1 }, { ...migrated, timers: [timer, timer] },
    { ...migrated, timers: [{ ...timer, workplace: home.id }] }, { ...migrated, timers: [{ ...timer, progress: 10 }] }]) {
    data.world.zoraStock = bad
    saved = JSON.stringify(data)
    assert.equal(readSave(), undefined)
  }
})

test('residents still visit the lake buildings using the gangways and ring bridge', () => {
  const route = commute(home, pool)
  const start = route.pose(-route.duration), end = route.pose(0)
  assert.ok(Math.abs(Math.hypot(start.x, start.z) - (28.8 - 3)) < 1e-6)
  assert.ok(Math.abs(Math.hypot(end.x, end.z) - (15.4 + 3)) < 1e-6)
  for (let t = -route.duration; t < 0; t += 0.1) {
    const { x, y, z } = route.pose(t)
    const a = Math.atan2(x, z)
    assert.ok(y > 5 && a >= -0.957 && a <= -0.499)
    if (a > -0.955 && a < -0.501) assert.ok(Math.abs(Math.hypot(x, z) - ringRadius) < 1e-6)
  }
})
