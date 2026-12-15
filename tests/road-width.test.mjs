import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  align, checkRoad, emptyWorld, entrance, halfPath, inspect, itemName, roadProfile, snapWaypoint,
} from '../src/build/planning.ts'
import { roadMesh } from '../src/build/roads.ts'
import { useGame, flushSave } from '../src/store.ts'
import { readSave } from '../src/save.ts'

const game = useGame.getState
const line = [{ x: -7, z: -6 }, { x: 1, z: -6 }]
const road = { id: 'legacy', kind: 'road', points: line }
const cottage = { id: 'c', kind: 'cottage', rotation: 0, x: -3, z: -8.6 }
beforeEach(() => game().resetWorld())

test('changing width while drawing keeps the route and rechecks the whole preview', () => {
  useGame.setState({ world: { ...emptyWorld(), buildings: [cottage] } })
  game().toggleSnap()
  game().choose('road')
  game().setRoadWidth(0.6)
  for (const p of line) game().position(p)
  game().finishStroke()
  game().setRoadWidth(2)
  assert.match(game().action.problem, /byggnad/)
  game().confirm()
  assert.equal(game().world.roads.length, 0)
  game().setRoadWidth(0.6)
  game().position({ x: 1, z: -6 })
  game().position({ x: 2, z: -6 })
  game().finishStroke()
  game().undo()
  assert.deepEqual(game().action.completed, [line])
  game().confirm()
  assert.equal(game().world.roads[0].width, 0.6)
  assert.equal(itemName(game().world.roads[0]), 'Stig')
})

test('a building blocks widening from both directions without changing saved roads', () => {
  const world = { ...emptyWorld(), buildings: [cottage], roads: [road] }
  useGame.setState({ world })
  game().select(road)
  game().setRoadWidth(2)
  assert.match(game().action.problem, /byggnad/)
  game().confirm()
  assert.equal(game().world, world)
  game().setRoadWidth(1)
  assert.equal(game().action.mode, 'explore')
  assert.equal(game().history.length, 0)
  game().setRoadWidth(0.6)
  game().cancel()
  assert.equal(game().world, world)
  const wide = { ...emptyWorld(), roads: [{ ...road, width: 2 }] }
  assert.match(inspect(wide, cottage), /väg/)
  const aligned = align(wide, cottage)
  assert.ok(Math.abs(entrance(aligned, halfPath * 2 + 0.12).z + 6) < 0.001)
  assert.equal(inspect(wide, aligned), '')
  assert.deepEqual(snapWaypoint(world, cottage, 2), entrance(cottage, 2 * halfPath + 0.07))
})

test('widening only clears newly covered obstacles on confirmation and undo restores them', () => {
  const trail = { ...road, id: 'trail', width: 0.6, points: [{ x: -10, z: -11 }, { x: -10, z: -7 }] }
  const world = { ...emptyWorld(), roads: [trail, road] }
  useGame.setState({ world })
  game().select(trail)
  game().setRoadWidth(2)
  assert.equal(game().world, world)
  game().confirm()
  const [wide, other] = game().world.roads
  assert.equal(other, road)
  assert.equal(wide.id, trail.id)
  assert.equal(wide.points, trail.points)
  assert.equal(itemName(wide), 'Landsväg')
  assert.ok(game().world.removed.length > 0)
  game().undo()
  assert.equal(game().world, world)
})

test('the bridge deck, rails and road ends follow the chosen width on the same centreline', () => {
  const crossing = [{ x: 9, z: -6 }, { x: 25, z: -6 }]
  const bridge = { ...road, points: crossing }
  const world = { ...emptyWorld(), roads: [bridge] }
  useGame.setState({ world })
  game().select(bridge)
  game().setRoadWidth(2)
  assert.equal(game().action.problem, '')
  game().confirm()
  assert.equal(game().world.roads[0].width, 2)
  assert.match(checkRoad(game().world, crossing, 0.6), /bro/)
  for (const width of [0.6, 1, 2]) {
    const radius = width * halfPath
    const deck = roadProfile(crossing, width).find((p) => p.deck !== null)
    assert.equal(deck.radius, radius + 0.37)
    const mesh = roadMesh(crossing, width)
    mesh.computeBoundingBox()
    assert.ok(Math.abs(mesh.boundingBox.min.x - (9 - radius)) < 0.001)
    assert.ok(Math.abs(mesh.boundingBox.max.z - (-6 + deck.radius + 0.11)) < 0.001)
    mesh.dispose()
  }
})

test('saves support a mix of old roads, new widths and undo history', (t) => {
  let raw
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, s) => (raw = s) } }
  t.after(() => { delete globalThis.window })
  useGame.setState({ world: { ...emptyWorld(), roads: [road] } })
  assert.equal(roadProfile(line)[0].radius, halfPath)
  game().select(road)
  game().setRoadWidth(2)
  game().confirm()
  flushSave()
  const save = readSave()
  assert.deepEqual(save.world, game().world)
  assert.deepEqual(save.history[0].roads[0], road)
  save.world.roads[0].width = -1
  raw = JSON.stringify(save)
  assert.equal(readSave(), undefined)
})
