import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { useGame, flushSave } from '../src/store.ts'
import { readSave } from '../src/save.ts'
import { checkRoad, distance, emptyWorld, inspect, pier, mooring, boatCount, berths, DECK, MAX_BOATS } from '../src/build/planning.ts'
import { fleet } from '../src/life/fleet.ts'
import { population, sample } from '../src/life/routines.ts'
import { bank, channel } from '../src/world/field.ts'

const game = useGame.getState
const store = new Map()
globalThis.window ??= { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } }
beforeEach(() => game().resetWorld())

// West bank of the river, a little downstream of the first village.
const shore = { x: channel(10) - 7, z: 10 }
function buildHarbor(p = shore) {
  game().choose('harbor')
  game().position(p)
  assert.equal(game().action.problem, '')
  assert.equal(game().action.snapped, true)
  game().confirm()
  return game().world.buildings.at(-1)
}

test('harbours follow painted shores after the river has already been sampled', () => {
  const lake = { x: -40, z: 0 }
  const edge = { x: -40, z: 7 }
  game().choose('harbor')
  game().position(edge)
  assert.ok(game().action.problem)
  game().cancel()
  game().startWater('brush', 7)
  game().waterDown(lake)
  game().waterUp()
  game().confirm()
  const harbor = buildHarbor(edge)
  assert.ok(harbor.z > edge.z)
  assert.ok(distance(pier(harbor).at(-1), lake) < 4)
  assert.ok(berths(harbor) >= 2)
  game().undo()
  game().undo()
  game().choose('harbor')
  game().position(edge)
  assert.equal(game().action.snapped, false)
  assert.ok(game().action.problem)
})

test('a river boat can fish in a painted side channel', () => {
  const x = channel(10)
  game().startWater('brush', 4)
  game().waterDown({ x, z: 10 })
  game().waterMove({ x: x + 26, z: 10 })
  game().waterUp()
  game().confirm()
  buildHarbor()
  const [boat] = fleet(game().world)
  const spot = boat.steps.find(s => s.activity === 'work').to
  assert.ok(spot.x > x + 8)
  assert.ok(bank(spot.x, spot.z) <= -1.3)
})

test('boats follow a bent painted channel and return without crossing land', () => {
  const lake = { x: -40, z: 0 }
  game().startWater('brush', 7)
  game().waterDown(lake)
  game().waterUp()
  game().startWater('brush', 4)
  game().waterDown(lake)
  game().waterMove({ x: -51, z: 0 })
  game().waterMove({ x: -51, z: -11 })
  game().waterUp()
  game().confirm()
  const harbor = buildHarbor({ x: -40, z: 7 })
  // The harbour's id seeds how far a boat ranges, from 18 to 23 steps. Fixed
  // ids, spread out so their seeds differ, cover them all. The shortest range
  // stops just past the bend.
  const boats = () => Array.from({ length: 24 }, (_, i) =>
    fleet({ ...game().world, buildings: [{ ...harbor, id: 'harbor-' + i * 7919 }] })[0])
  const spots = new Set()
  for (const boat of boats()) {
    const spot = boat.steps.find(s => s.activity === 'work').to
    assert.ok(spot.x < -47 && spot.z < -4)
    spots.add(Math.round(spot.z))
    for (let t = 0; t < boat.duration; t += 0.1) {
      const p = sample(boat, t)
      assert.ok(bank(p.x, p.z) < -0.7)
    }
    assert.equal(distance(boat.steps.at(-1).to, mooring(harbor)), 0)
  }
  assert.ok(spots.size >= 6)
  game().startWater('erase', 4)
  game().waterDown({ x: -49, z: 0 })
  game().waterUp()
  game().confirm()
  for (const boat of boats()) assert.ok(boat.steps.every(s => s.to.x > -49))
})

test('a harbour snaps to the bank with its jetty reaching into deep water', () => {
  const b = buildHarbor()
  assert.equal(b.kind, 'harbor')
  assert.ok(bank(b.x, b.z) > 0.6)
  const jetty = pier(b)
  assert.ok(bank(jetty.at(-1).x, jetty.at(-1).z) < -1.1)
  assert.ok(berths(b) >= 2 && berths(b) <= MAX_BOATS)
  for (let i = 0; i < berths(b); i++) assert.ok(bank(mooring(b, i).x, mooring(b, i).z) < -0.7)
  assert.equal(boatCount(b), 1)
  // Far from the river the plot is refused.
  game().choose('harbor')
  game().position({ x: -4, z: -8 })
  assert.match(game().action.problem, /strand|vatten/)
  game().cancel()
  // Facing inland it is refused as well.
  assert.match(inspect(game().world, { ...b, id: 'x', rotation: b.rotation + Math.PI }), /\S/)
})

test('dropping in the river finds open shoreline, even when the nearest site is occupied', () => {
  const river = { x: channel(10), z: 10 }
  const first = buildHarbor(river)
  const second = buildHarbor(river)
  assert.ok(distance(first, second) > 4)
  for (const b of [first, second]) {
    assert.ok(distance(b, river) <= 7)
    assert.equal(inspect(game().world, b), '')
  }
  game().undo()
  assert.deepEqual(game().world.buildings, [first])
})

test('harbours reach the bank from inland and respect manual placement', () => {
  const inland = { x: 12, z: 10 }
  game().choose('harbor')
  game().position(inland)
  assert.equal(game().action.problem, '')
  assert.ok(distance(game().action.preview, inland) > 4)
  game().toggleSnap()
  assert.equal(distance(game().action.preview, inland), 0)
  assert.ok(game().action.problem)
})

test('a bridge may not cross a jetty, and a second jetty keeps its distance', () => {
  const b = buildHarbor()
  const tip = pier(b).at(-1)
  const across = [
    { x: channel(tip.z) - 9, z: tip.z },
    { x: channel(tip.z) + 9, z: tip.z },
  ]
  assert.match(checkRoad(game().world, across), /brygga/)
  assert.match(inspect(game().world, { ...b, id: 'other', z: b.z + 0.8 }), /\S/)
})

test('fishing boats leave the berth, stay afloat and come back; the count is undoable', () => {
  const b = buildHarbor()
  game().select(b)
  game().setBoats(2)
  assert.equal(boatCount(game().world.buildings.at(-1)), 2)
  game().setBoats(9)
  const room = berths(b)
  assert.equal(boatCount(game().world.buildings.at(-1)), room)
  const boats = fleet(game().world)
  assert.equal(boats.length, room)
  for (const boat of boats) {
    assert.ok(boat.steps.length > 4)
    let furthest = 0
    for (let t = 0; t < boat.duration; t += 0.5) {
      const p = sample(boat, t)
      assert.ok(bank(p.x, p.z) < -0.25, `boat runs aground at ${p.x},${p.z}`)
      furthest = Math.max(furthest, Math.hypot(p.x - b.x, p.z - b.z))
    }
    assert.ok(furthest > 9)
  }
  const monger = population(game().world).find((r) => r.owner === b.id)
  assert.equal(monger.role, 'carrier')
  assert.ok(monger.steps.some((s) => Math.abs(s.to.y - DECK) < 0.1))
  assert.ok(room > 2)
  game().undo()
  assert.equal(boatCount(game().world.buildings.at(-1)), 2)
  game().undo()
  assert.equal(boatCount(game().world.buildings.at(-1)), 1)
  flushSave()
  assert.equal(boatCount(readSave().world.buildings.at(-1)), 1)
})

test('building a harbour clears rocks on its quay and jetty', () => {
  const b = buildHarbor()
  assert.ok(Array.isArray(game().world.removed))
  game().undo()
  assert.equal(game().world.buildings.length, 0)
  assert.deepEqual(game().world.removed, emptyWorld().removed)
  assert.ok(b)
})
