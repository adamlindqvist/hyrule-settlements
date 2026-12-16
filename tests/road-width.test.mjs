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
  assert.ok(game().action.blocked.x > -7 && game().action.blocked.x < cottage.x)
  assert.deepEqual(game().action.parts.map(p => p.valid), [true, false, true])
  assert.equal(game().action.draft.roads.length, 2)
  game().setRoadWidth(0.6)
  assert.deepEqual(game().action.parts, [{ points: line, valid: true, stroke: 0 }])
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
  assert.ok(game().action.blocked.x > -7 && game().action.blocked.x < cottage.x)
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

test('the first colour change follows road width and survives later strokes until undo', () => {
  game().toggleSnap()
  game().choose('road')
  const nearEdge = [{ x: 90, z: 0 }, { x: 99.3, z: 0 }]
  for (const p of nearEdge) game().position(p)
  assert.equal(game().action.blocked, undefined)
  game().setRoadWidth(2)
  const hit = game().action.blocked
  assert.equal(game().action.problem, 'Utanför byggområdet')
  assert.ok(hit.x + hit.radius <= 100 && hit.x + hit.radius > 99.75)
  assert.equal(hit.x, game().action.parts[0].points.at(-1).x)
  game().finishStroke()
  for (const p of line) game().position(p)
  game().finishStroke()
  assert.deepEqual(game().action.blocked, hit)
  game().undo()
  assert.deepEqual(game().action.blocked, hit)
  game().setRoadWidth(0.6)
  assert.equal(game().action.blocked, undefined)
  assert.equal(game().action.problem, '')
  game().undo()
  assert.equal(game().action.blocked, undefined)
})

test('the marker sits at the dry landing of an incomplete bridge and clears on reaching dry land', () => {
  game().toggleSnap()
  game().choose('road')
  game().position({ x: 9, z: -6 })
  game().position({ x: 18, z: -6 })
  assert.equal(game().action.problem, 'Fortsätt till fast mark')
  assert.equal(game().action.blocked.x, game().action.parts[0].points.at(-1).x)
  assert.ok(game().action.blocked.x > 9 && game().action.blocked.x < 18)
  game().position({ x: 25, z: -6 })
  assert.equal(game().action.problem, '')
  assert.equal(game().action.blocked, undefined)
})

test('confirmation builds both green stretches around a cottage and undoes them together', () => {
  const w = { ...emptyWorld(), buildings: [cottage] }
  useGame.setState({ world: w })
  game().toggleSnap()
  game().choose('road')
  for (const p of line) game().position(p)
  game().setRoadWidth(2)
  const [left, gap, right] = game().action.parts
  assert.ok(left.valid && !gap.valid && right.valid)
  assert.equal(left.points.at(-1).x, gap.points[0].x)
  assert.equal(right.points[0].x, gap.points.at(-1).x)
  game().finishStroke()
  game().confirm()
  assert.deepEqual(game().world.roads.map(r => r.points), [left.points, right.points])
  for (const r of game().world.roads) assert.equal(checkRoad(w, r.points, r.width), '')
  assert.equal(game().history.length, 1)
  game().undo()
  assert.deepEqual(game().world.roads, [])
  assert.deepEqual(game().world.removed, [])
})

test('an entirely blocked stroke cannot build, but does not prevent a later valid road', () => {
  game().toggleSnap()
  game().choose('road')
  game().position({ x: 104, z: 0 })
  game().position({ x: 115, z: 0 })
  game().finishStroke()
  game().confirm()
  assert.equal(game().action.mode, 'road')
  assert.equal(game().history.length, 0)
  assert.equal(game().action.draft.roads.length, 0)
  for (const p of line) game().position(p)
  game().confirm()
  assert.deepEqual(game().world.roads.map(r => r.points), [line])
})

test('a road starting outside the map keeps its playable end, also after loading', () => {
  game().toggleSnap()
  game().choose('road')
  game().position({ x: 112, z: 0 })
  game().position({ x: 87, z: 0 })
  assert.deepEqual(game().action.parts.map(part => part.valid), [false, true])
  const kept = game().action.parts[1].points
  game().confirm()
  assert.deepEqual(game().world.roads.map(r => r.points), [kept])
  assert.equal(checkRoad(emptyWorld(), kept), '')
  let raw
  globalThis.window = { localStorage: { setItem: (_, value) => { raw = value }, getItem: () => raw } }
  try {
    flushSave()
    assert.deepEqual(readSave().world.roads[0].points, kept)
  } finally {
    delete globalThis.window
  }
})
