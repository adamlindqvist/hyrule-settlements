import test from 'node:test'
import assert from 'node:assert/strict'
import { checkRoad, checkWall, emptyWorld } from '../src/build/planning.ts'
import { pickBuilding, target } from '../src/input.ts'
import { readSave } from '../src/save.ts'
import { flushSave, useGame } from '../src/store.ts'
import { LIMIT, SOUTH, waterDistance, waterPoint } from '../src/world/field.ts'

test('the southern meadow is buildable land and southern edits survive a reload', t => {
  const game = useGame.getState()
  Object.assign(target, { x: -14, z: SOUTH - 32, distance: 56, pitch: 0.55, fov: 55, heading: Math.PI })
  pickBuilding('cottage')
  game.confirm()
  const pond = { x: -42, z: 134 }
  game.startWater('brush', 4)
  game.waterDown(pond)
  game.waterUp()
  game.confirm()
  let raw
  const previous = globalThis.window
  t.after(() => { globalThis.window = previous })
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, s) => (raw = s) } }
  flushSave()
  const { world, camera } = readSave()
  assert.ok(camera.z > LIMIT)
  assert.ok(world.buildings.some(b => b.kind === 'cottage' && b.z > LIMIT))
  assert.ok(waterDistance(world.water)(pond.x, pond.z) < 0)
  // Water cells from the original square map retain their coordinates.
  assert.deepEqual(waterPoint(200 * 401 + 120), { x: -40, z: 0 })
})

test('roads and walls respect the extended southern edge', () => {
  const world = emptyWorld()
  const line = z => [{ x: -48, z }, { x: -34, z }]
  for (const check of [checkRoad, checkWall]) {
    assert.ok(!check(world, line(SOUTH - 2)))
    assert.ok(check(world, line(SOUTH - 0.1)))
  }
})
