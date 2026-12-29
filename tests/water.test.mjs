import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, footing, hasBridge } from '../src/build/planning.ts'
import { previewWater } from '../src/build/water.ts'
import { bank, height, landscape, LIMIT, setWater, waterDistance } from '../src/world/field.ts'
import { useGame, flushSave } from '../src/store.ts'
import { readSave } from '../src/save.ts'
import { ground, editGround, terrainMargin, terrainStride } from '../src/world/landscapeGeometry.ts'

const center = { x: -40, z: 0 }
const across = [{ x: -55, z: 0 }, { x: -25, z: 0 }]
const house = { ...center, id: 'house', kind: 'cottage', rotation: Math.PI / 4 }

test('a continuous drag skips rotated foundations, roads and other buildings', t => {
  t.after(() => setWater())
  const world = emptyWorld()
  world.buildings.push(house)
  world.roads.push({ id: 'road', kind: 'road', points: [{ x: -30, z: -10 }, { x: -30, z: 10 }] })
  world.buildings.push({ ...house, id: 'second', x: -50 })
  const ground = footing(house)
  const road = height(-30, 0)
  const draft = previewWater(world, across, 7, 'brush')
  assert.ok(draft.blocked.length)
  setWater(draft.water)
  assert.deepEqual(footing(house), ground)
  assert.equal(height(-30, 0), road)
  assert.ok(height(-50, 0) > 0)
  assert.ok(height(-60, 0) < 0 && height(-22, 0) < 0)
})

test('brush strokes follow intermediate samples and allow roads to span painted water', t => {
  t.after(() => setWater())
  const w = emptyWorld()
  const trees = landscape(w.seed)
  assert.equal(hasBridge(across), false)
  const stroke = previewWater(w, [{ x: -45, z: -9 }, center, { x: -45, z: 9 }], 2, 'brush')
  setWater(stroke.water)
  assert.ok(bank(-40, 0) < 0 && bank(-55, 0) > 0)
  assert.ok(hasBridge(across))
  assert.deepEqual(landscape(w.seed), trees)
  const bridge = { id: 'bridge', kind: 'road', points: across }
  const erased = previewWater({ ...w, water: stroke.water, roads: [bridge] }, [center], 7, 'erase')
  assert.ok(waterDistance(erased.water)(-40, 0) < 0)
})

test('live painting lowers the mesh without changing the saved world and cancel restores it', () => {
  const game = useGame.getState()
  const terrain = ground()
  const { position, color, normal } = terrain.attributes
  const original = [position, color, normal].map(a => a.array.slice())
  game.startWater('brush', 4)
  game.waterDown(center)
  game.waterMove({ x: -37, z: 0 })
  const { preview } = useGame.getState().action
  const restore = editGround(terrain, preview.allowed, waterDistance(preview.water))
  const origin = terrainMargin + LIMIT * 2
  assert.ok(position.getY((origin + center.z * 2) * terrainStride + origin + center.x * 2) < 0)
  assert.equal(useGame.getState().world, game.world)
  game.cancel()
  restore()
  assert.deepEqual([position.array, color.array, normal.array], original)
  assert.equal(useGame.getState().world, game.world)
  terrain.dispose()
})

test('erasing a saved pond restores flooded trees but not trees cut before painting', t => {
  const game = useGame.getState()
  const previous = globalThis.window
  t.after(() => {
    useGame.setState(game)
    globalThis.window = previous
  })
  const world = emptyWorld()
  const trees = landscape(world.seed).filter(f => f.kind !== 'Boulder' && Math.hypot(f.x + 24, f.z + 13) < 6)
  const [cut, standing] = trees
  world.removed.push(cut.id)
  useGame.setState({ world, history: [] })
  const pond = { x: -24, z: -13 }
  game.startWater('brush', 7)
  game.waterDown(pond)
  game.waterUp()
  game.confirm()
  let raw
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, s) => (raw = s) } }
  flushSave()
  const saved = readSave()
  assert.ok(saved.world.removed.includes(standing.id))
  assert.ok(saved.world.floodedTrees.includes(standing.id))
  assert.ok(!saved.world.floodedTrees.includes(cut.id))
  delete saved.world.floodedTrees
  raw = JSON.stringify(saved)
  useGame.setState({ world: readSave().world })
  game.startWater('erase', 7)
  game.waterDown(pond)
  game.waterUp()
  game.confirm()
  assert.ok(!useGame.getState().world.removed.includes(standing.id))
  assert.ok(useGame.getState().world.removed.includes(cut.id))
  game.undo()
  assert.ok(useGame.getState().world.removed.includes(standing.id))
})

test('paint, erase, cancel, save and undo preserve the original terrain', () => {
  const game = useGame.getState()
  const original = height(-40, 0)
  game.startWater('brush', 4)
  game.waterDown(center)
  game.waterUp()
  assert.equal(height(-40, 0), original)
  game.confirm()
  assert.ok(height(-40, 0) < 0)
  let raw
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, s) => (raw = s) } }
  flushSave()
  assert.deepEqual(readSave().world.water, useGame.getState().world.water)
  game.startWater('erase', 7)
  game.waterDown(center)
  game.waterUp()
  game.cancel()
  assert.ok(height(-40, 0) < 0)
  game.startWater('erase', 7)
  game.waterDown(center)
  game.waterUp()
  game.confirm()
  assert.equal(height(-40, 0), original)
  game.undo()
  assert.ok(height(-40, 0) < 0)
  game.undo()
  assert.equal(height(-40, 0), original)
})
