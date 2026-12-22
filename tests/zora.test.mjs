import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { checkRoad, emptyWorld, entrance, hasBridge, roadRadius, snapWaypoint, zoraLanding } from '../src/build/planning.ts'
import { flushSave, useGame } from '../src/store.ts'
import { readSave } from '../src/save.ts'
import { LIMIT, zora } from '../src/world/field.ts'
import { restoreZora, zoraHint, zoraRoute } from '../src/world/zoraRoad.ts'
import { zoraTrip } from '../src/life/zoraTrip.ts'
import { crossingHeight, gapEnd, gapStart, stoneLength, stones } from '../src/world/zoraModel.ts'

const game = useGame.getState
const point = (x, z = 0) => ({ x, z })
const house = { id: 'house', kind: 'cottage', rotation: Math.PI / 2, ...point(61) }
const door = entrance(house, 0.64)
const road = (...points) => ({ id: 'road', kind: 'road', points })
const landing = zoraLanding()
const world = (...roads) => ({ ...emptyWorld(), buildings: [house], roads })
let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }
beforeEach(() => {
  game().resetWorld()
  saved = undefined
})

test('the stone landing snaps inside the field for each width and follows preview resizing', () => {
  for (const width of [0.6, 1, 2]) {
    const p = snapWaypoint(emptyWorld(), point(LIMIT + 3, 0.7), width)
    assert.deepEqual(p, zoraLanding(width))
    assert.ok(p.x + roadRadius(width) <= LIMIT)
    assert.equal(checkRoad(emptyWorld(), [point(82), p], width), '')
  }
  game().choose('road')
  game().position(point(76))
  game().position(point(LIMIT))
  game().finishStroke()
  game().setRoadWidth(2)
  assert.match(zoraHint(game().world, game().action.draft.roads), /dörr i byn/)
  game().confirm()
  assert.deepEqual(game().world.roads[0].points.at(-1), zoraLanding(2))
  assert.ok(!game().world.zoraBridge)
})

test('a disconnected road, a wall, a blueprint or a road behind the house cannot restore the bridge', () => {
  const approach = road(landing, point(76))
  assert.ok(!zoraRoute(world(approach, road(door, point(74)))))
  assert.ok(!zoraRoute(world(road(door, point(97)))))
  assert.ok(!zoraRoute(world(road(door, point(99.4, 4)))))
  const w = world(road(door, landing))
  for (const kind of ['wall', 'gate', 'tower']) {
    assert.ok(!zoraRoute({ ...w, buildings: [{ ...house, kind }] }))
  }
  assert.ok(!zoraRoute({ ...w, buildings: [], forestry: { plans: [{ building: house }] } }))
  assert.ok(!zoraRoute({ ...w, buildings: [{ ...house, rotation: -Math.PI / 2 }] }))
})

test('junctions in either direction and overlapping edges join a continuous route to an entrance', () => {
  const w = world(road(door, point(80)), road(point(75, 12), point(75, -6)),
    road(point(74, 8), point(91, 8)), road(landing, point(89), point(89, 11)))
  const route = zoraRoute(w)
  assert.deepEqual([...new Set(route.map(p => p.road))], [...w.roads].reverse())
  assert.ok(route[0].x > 99 && route.at(-1).x < 65)
  assert.ok(restoreZora(world(road(door, point(80)), road(point(81), landing))).zoraBridge)
})

test('restoration waits for confirmation, survives saves and demolition, and undoes with the final stroke', () => {
  useGame.setState({ world: world(road(door, point(80))) })
  game().choose('road')
  game().position(point(79))
  game().position(point(102))
  game().finishStroke()
  assert.match(zoraHint(game().world, game().action.draft.roads), /gröna bocken/)
  assert.ok(!game().world.zoraBridge)
  game().confirm()
  assert.equal(game().world.zoraBridge, true)
  game().select(game().world.roads[0])
  game().remove()
  assert.equal(game().world.zoraBridge, true)
  assert.ok(!zoraTrip(game().world))
  flushSave()
  assert.equal(readSave().world.zoraBridge, true)
  game().undo()
  assert.equal(game().world.zoraBridge, true)
  game().undo()
  assert.ok(!game().world.zoraBridge)
  assert.equal(game().world.roads.length, 1)
  useGame.setState({ world: readSave().world })
  game().resetWorld()
  assert.ok(!game().world.zoraBridge)
})

test('building at an existing road and loading a connected legacy village both open the crossing', () => {
  useGame.setState({ world: { ...emptyWorld(), roads: [road(point(64), landing)] } })
  game().choose('cottage')
  game().position(point(70, -2.6))
  game().confirm()
  assert.equal(game().world.zoraBridge, true)
  flushSave()
  const legacy = JSON.parse(saved)
  delete legacy.world.zoraBridge
  saved = JSON.stringify(legacy)
  assert.equal(readSave().world.zoraBridge, true)
})

test('visitors walk across the restored stones and the timber river bridge at deck height', () => {
  const cottage = { ...house, x: -5 }
  const route = road(entrance(cottage, 0.64), landing)
  assert.ok(hasBridge(route.points))
  const trip = zoraTrip({ buildings: [cottage], roads: [route] })
  assert.ok(trip.steps.some(s => s.to.z > zora.x && Math.abs(s.to.x) < 1e-8))
  assert.ok(trip.steps.some(s => Math.abs(zora.x - s.to.z - 18) < 1 && s.to.y > 0.8))
  assert.equal(trip.steps[1].from.y, crossingHeight(24.15) + 0.06)
  assert.equal(gapStart + stoneLength * stones, gapEnd)
  assert.deepEqual(trip.steps[0].from, trip.steps.at(-1).to)
})

test('unsnapped strokes overshooting the border restore only through their connected green stretches', () => {
  for (const width of [0.6, 1, 2]) {
    game().resetWorld()
    game().toggleSnap()
    useGame.setState({ world: world() })
    game().choose('road')
    game().setRoadWidth(width)
    game().position(entrance(house, roadRadius(width) + 0.07))
    game().position(point(110))
    game().finishStroke()
    assert.ok(game().action.parts.some(part => !part.valid))
    game().confirm()
    assert.equal(game().world.zoraBridge, true)
    assert.ok(game().world.roads[0].points.at(-1).x + roadRadius(width) <= LIMIT)
  }
  game().resetWorld()
  const obstacle = { id: 'barrier', kind: 'wall', rotation: Math.PI / 2, x: 80, z: 0 }
  useGame.setState({ world: { ...world(), buildings: [house, obstacle] } })
  game().choose('road')
  game().position(door)
  game().position(landing)
  game().finishStroke()
  game().confirm()
  assert.equal(game().world.roads.length, 2)
  assert.ok(!game().world.zoraBridge)
})
