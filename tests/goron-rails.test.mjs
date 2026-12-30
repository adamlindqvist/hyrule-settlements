import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { distance, hasBridge, inspect, itemName, roadProfile } from '../src/build/planning.ts'
import { docks, isMine, joined, railMesh, railsOf } from '../src/build/goronRails.ts'
import { modelGeometry } from '../src/build/models.ts'
import { cartModel } from '../src/life/cartModel.ts'
import { cartRoutes } from '../src/life/cartRoutes.ts'
import { readSave } from '../src/save.ts'
import { flushSave, travel, useGame } from '../src/store.ts'
import { height } from '../src/world/field.ts'
import { lavaGap } from '../src/world/goronLand.ts'

const game = useGame.getState
let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }
beforeEach(() => {
  game().resetWorld()
  saved = undefined
  travel('goron')
})
const village = () => game().goron
function put(kind, x, z, rotation = 0) {
  useGame.setState({ goron: { ...village(), buildings: [...village().buildings, { id: kind + x, kind, x, z, rotation }] } })
  const b = village().buildings.at(-1)
  assert.equal(inspect({ ...village(), buildings: village().buildings.slice(0, -1) }, b), '')
  return b
}
function stroke(...stops) {
  if (game().action.mode !== 'road') game().choose('rail')
  game().position({ x: stops[0][0], z: stops[0][1] })
  for (let i = 1; i < stops.length; i++) for (let t = 0.05; t < 1.001; t += 0.05)
    game().position({ x: stops[i - 1][0] + t * (stops[i][0] - stops[i - 1][0]), z: stops[i - 1][1] + t * (stops[i][1] - stops[i - 1][1]) }, true)
  game().finishStroke()
  return game().action.problem
}

test('a stroke from a mine to a forge finds both doors and sets a cart rolling', () => {
  const mine = put('ironMine', -40, 54), forge = put('lavaForge', -18, 56)
  // Begin and end on the buildings themselves.
  assert.equal(stroke([mine.x, mine.z], [-40, 66], [-18, 67], [forge.x, forge.z]), '')
  game().confirm()
  const [rail] = village().roads, stops = docks(village())
  assert.equal(rail.rail, true)
  assert.equal(itemName(rail), 'Räls')
  assert.ok(distance(rail.points[0], stops[0]) < 0.01 && distance(rail.points.at(-1), stops[1]) < 0.01)
  const [cart] = cartRoutes(village())
  assert.equal(cart.ore, 'iron')
  let last, full = 0, empty = 0
  for (let t = 0; t < cart.duration; t += 0.05) {
    const p = cart.pose(t)
    assert.ok(Object.values(p).every(v => typeof v === 'boolean' || Number.isFinite(v)))
    if (last) assert.ok(Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) < 0.25)
    assert.ok(Math.abs(p.y - height(p.x, p.z)) < 0.6)
    if (p.moving) p.cargo > 0.95 ? full++ : p.cargo < 0.05 ? empty++ : assert.fail('half a load on the move')
    last = p
  }
  assert.ok(full > 50 && empty > 50)
  assert.ok(distance(cart.pose(0), stops[0]) < 0.3 && distance(cart.pose(cart.duration / 2 - 0.01), stops[1]) < 0.3)
  // The forge has to be there, and an ordinary road will not do.
  assert.deepEqual(cartRoutes({ ...village(), buildings: [mine] }), [])
  assert.deepEqual(cartRoutes({ ...village(), roads: [{ ...rail, rail: undefined }] }), [])
})

test('rails cross the lava on a bridge, with the cart high above it', () => {
  put('stoneMine', -42, 36, 1.9)
  put('oreMill', 6, 22, -1.4)
  const [a, b] = docks(village())
  assert.equal(stroke([a.x, a.z], [-33, 32], [-9, 20], [b.x, b.z]), '')
  game().confirm()
  const [rail] = village().roads
  assert.ok(hasBridge(rail.points))
  assert.equal(itemName(rail), 'Räls och bro')
  const [cart] = cartRoutes(village())
  let over = 0
  for (let t = 0; t < cart.duration; t += 0.1) {
    const p = cart.pose(t)
    if (lavaGap(p.x, p.z) < 0) over++, assert.ok(p.y > 2.5)
  }
  assert.ok(over > 10)
  const mesh = railMesh(rail.points)
  for (const attribute of Object.values(mesh.attributes)) assert.ok(attribute.count && attribute.array.every(Number.isFinite))
})

test('several stretches make one railway, and undo takes them away one by one', () => {
  const mine = put('stoneMine', -40, 54)
  put('oreMill', -14, 56)
  assert.equal(stroke([mine.x, mine.z], [-40, 68]), '')
  assert.equal(stroke([-39.4, 68.6], [-26, 70], [-14, 56]), '')
  assert.equal(game().action.completed.length, 2)
  game().confirm()
  const rails = railsOf(village())
  assert.equal(rails.length, 2)
  assert.deepEqual(joined(rails, rails[0].points), [false, true])
  assert.deepEqual(joined(rails, rails[1].points), [true, false])
  const [cart] = cartRoutes(village())
  assert.ok(cart && Math.abs(cart.length - rails.reduce((sum, r) => sum + roadProfile(r.points).slice(1).reduce((s, p, i) => s + distance(p, roadProfile(r.points)[i]), 0), 0)) < 2)
  flushSave()
  assert.deepEqual(readSave().goron, village())
  game().select(rails[0])
  game().remove()
  assert.deepEqual(cartRoutes(village()), [])
  game().undo()
  assert.equal(cartRoutes(village()).length, 1)
  game().undo()
  assert.deepEqual(village().roads, [])
  // A stroke can also be taken back while drawing, and stays a railway.
  stroke([-30, 60], [-20, 60])
  stroke([-30, 64], [-20, 64])
  game().undo()
  assert.equal(game().action.completed.length, 1)
  assert.equal(game().action.rail, true)
})

test('the track bends gently, even where the stroke turned sharply', () => {
  assert.equal(stroke([-40, 54], [-40, 68], [-22, 68]), '')
  game().confirm()
  const line = roadProfile(village().roads[0].points)
  let sharpest = 0
  for (let i = 4; i < line.length; i += 4) {
    const turn = Math.abs(line[i].nx * line[i - 4].nz - line[i].nz * line[i - 4].nx)
    sharpest = Math.max(sharpest, turn)
  }
  // Never more than some 35 degrees over the length of a cart.
  assert.ok(sharpest < 0.6, String(sharpest))
})

test('rails keep one gauge, stay out of Hyrule and leave roads and houses alone', () => {
  stroke([-34, 60], [-18, 60])
  game().setRoadWidth(2)
  assert.equal(game().action.width, 1)
  game().confirm()
  const [rail] = village().roads
  game().select(rail)
  game().setRoadWidth(2)
  assert.equal(game().action.mode, 'explore')
  game().cancel()
  // A road crosses the tracks where it was drawn, instead of sticking to them.
  game().choose('road')
  game().position({ x: -26, z: 54 })
  game().position({ x: -26, z: 60.5 }, true)
  assert.ok(Math.abs(game().action.points.at(-1).z - 60.5) < 0.01)
  game().cancel()
  assert.equal(inspect(village(), { id: '', kind: 'rockHouse', x: -26, z: 60, rotation: 0 }), 'Håll vägen fri')
  travel('hyrule')
  game().choose('rail')
  assert.equal(game().action.mode, 'explore')
})

test('every mine gets a cart of its own, and loops of rails never trap the search', () => {
  const a = put('stoneMine', -44, 54), b = put('ironMine', -34, 54)
  put('lavaForge', -14, 56)
  for (const mine of [a, b]) stroke([mine.x, mine.z], [mine.x, 64], [-28, 68])
  stroke([-28, 68], [-20, 70], [-14, 56])
  game().confirm()
  const routes = cartRoutes(village())
  assert.deepEqual(routes.map(r => r.ore).sort(), ['iron', 'stone'])
  assert.equal(new Set(routes.map(r => r.key)).size, 2)
  assert.ok(village().buildings.filter(isMine).length === 2)
})

test('the cart and the picture in the menu are finite', () => {
  for (const g of [...Object.values(cartModel()), modelGeometry('rail')])
    for (const a of Object.values(g.attributes)) assert.ok(a.count && a.array.every(Number.isFinite))
})
