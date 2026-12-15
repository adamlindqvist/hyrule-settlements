import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { useGame, flushSave, onConstruction } from '../src/store.ts'
import { readSave, target, home } from '../src/save.ts'
import {
  emptyWorld,
  inspect,
  overlap,
  entrance,
  align,
  path,
  checkRoad,
  roadClearing,
  snapWaypoint,
  features,
  distance,
  halfPath,
} from '../src/build/planning.ts'

const game = useGame.getState
const point = (x, z) => ({ x, z })
const cottage = (x, z, rotation = 0) => ({ kind: 'cottage', x, z, rotation, id: 'a' })
function place(kind, x, z) {
  game().choose(kind)
  game().position({ x, z })
  assert.equal(game().action.problem, '')
  game().confirm()
}
beforeEach(() => game().resetWorld())

test('construction feedback fires once for a new building and never on edits or restoration', (t) => {
  const built = []
  t.after(onConstruction((building) => built.push(building)))
  game().choose('cottage')
  game().position(point(9, -9))
  game().confirm()
  game().position(point(-6, -10))
  game().cancel()
  assert.deepEqual(built, [])
  place('cottage', -6, -10)
  const original = game().world.buildings[0]
  assert.deepEqual(built, [original])
  game().select(original)
  game().move()
  game().position(point(-3, -8))
  game().confirm()
  game().select(game().world.buildings[0])
  game().remove()
  game().undo()
  const saved = game().world
  game().resetWorld()
  useGame.setState({ world: saved })
  assert.deepEqual(built, [original])
  place('well', 1, -8)
  assert.deepEqual(built, [original, game().world.buildings[1]])
})

test('all five structures can share the starting meadow and require confirmation', () => {
  const locations = [
    ['cottage', -6, -10],
    ['well', -1, -9],
    ['forge', 3.3, -7],
    ['manor', -6, -16],
    ['farm', -4, -2],
  ]
  for (const [kind, x, z] of locations) {
    const before = game().world
    game().choose(kind)
    game().position({ x, z })
    assert.equal(game().world, before)
    game().cancel()
    assert.equal(game().world, before)
    place(kind, x, z)
  }
  assert.deepEqual(
    game().world.buildings.map((b) => b.kind),
    locations.map(([kind]) => kind),
  )
})
test('cottages fit along the foot of the western hill but not on its steep slope', () => {
  const w = emptyWorld()
  assert.equal(inspect(w, cottage(-24, -25)), '')
  assert.match(inspect(w, cottage(-24, -21)), /lutar/)
})
test('rejects wet, occupied and off-map plots including rotated corners', () => {
  const w = emptyWorld()
  assert.match(inspect(w, cottage(9, -9)), /fast mark/)
  assert.match(inspect(w, cottage(-11, -9)), /träd/)
  assert.match(inspect(w, cottage(-10.5, -5)), /sten/)
  assert.match(inspect(w, cottage(75.5, 0, Math.PI / 4)), /Utanför/)
  assert.equal(overlap(cottage(0, 0), cottage(4.7, 0)), false)
  assert.equal(overlap(cottage(0, 0), cottage(4.7, 0, Math.PI / 4)), true)
  place('cottage', -6, -10)
  game().choose('well')
  game().position(point(-5, -10))
  assert.match(game().action.problem, /byggnad/)
  game().confirm()
  assert.equal(game().world.buildings.length, 1)
})
test('a tree remains an obstacle until explicit removal, and undo restores it', () => {
  const tree = features(game().world.seed).find((f) => f.x === -11 && f.z === -9)
  const b = cottage(tree.x, tree.z)
  game().select(tree)
  game().remove()
  assert.equal(inspect(game().world, b), '')
  game().undo()
  assert.match(inspect(game().world, b), /träd/)
})
test('move and rotation are transactional, demolition and changes can be undone', () => {
  place('cottage', -6, -10)
  const first = game().world.buildings[0]
  game().select(first)
  game().move()
  game().position(point(-3, -8))
  game().rotate(Math.PI / 4)
  assert.equal(game().world.buildings[0], first)
  game().confirm()
  const moved = game().world.buildings[0]
  assert.deepEqual(moved, { ...first, x: -3, z: -8, rotation: Math.PI / 4 })
  game().select(moved)
  game().remove()
  assert.equal(game().world.buildings.length, 0)
  game().undo()
  assert.deepEqual(game().world.buildings, [moved])
  game().undo()
  assert.deepEqual(game().world.buildings, [first])
})
test('road previews support bends, stroke undo, connections, validation and removal', () => {
  game().choose('road')
  game().position(point(-6, -6))
  game().confirm()
  assert.equal(game().world.roads.length, 0)
  game().position(point(-2, -5))
  game().position(point(16, -6))
  assert.match(game().action.problem, /fast mark/)
  game().undo()
  assert.deepEqual(game().action.points, [])
  game().position(point(-6, -6))
  game().position(point(-2, -5))
  game().position(point(3, -7))
  const line = path(game().action.points)
  assert.ok(line.length > 30)
  assert.ok(line.some((p) => p.z > -5.05))
  game().confirm()
  const w = game().world
  assert.equal(w.roads.length, 1)
  assert.deepEqual(w.roads[0].points, [point(-6, -6), point(-2, -5), point(3, -7)])
  assert.match(inspect(w, cottage(-3, -5)), /väg/)
  assert.ok(distance(snapWaypoint(w, point(-2, -4.6)), point(-2, -5)) < 0.1)
  game().select(w.roads[0])
  game().remove()
  assert.equal(game().world.roads.length, 0)
  game().undo()
  assert.equal(game().world, w)
  const through = [point(-11, -11), point(-11, -7)]
  assert.equal(checkRoad(w, through), '')
  const cleared = roadClearing(w, through)
  assert.ok(cleared.length > 0)
  assert.equal(roadClearing({ ...w, removed: cleared }, through).length, 0)
})
test('snap aligns to road direction or adjacent entrances and can be disabled', () => {
  const w = emptyWorld()
  w.roads.push({ kind: 'road', points: [point(-7, -6), point(1, -6)], id: 'r' })
  const snapped = align(w, cottage(-3, -8.84, 0.5))
  assert.ok(Math.abs(snapped.rotation) < 0.001)
  assert.ok(Math.abs(entrance(snapped, halfPath + 0.12).z + 6) < 0.01)
  assert.equal(inspect(w, snapped), '')
  place('cottage', -6, -10)
  game().choose('cottage')
  game().position(point(0, -10.3))
  assert.equal(game().action.preview.z, -10)
  game().toggleSnap()
  assert.equal(game().action.preview.z, -10.3)
})
test('versioned local save keeps world, history and camera, excluding pending edits', () => {
  let raw
  globalThis.window = {
    localStorage: {
      getItem: () => raw,
      setItem: (_, v) => {
        raw = v
      },
    },
  }
  place('well', -2, -6)
  game().select(features(game().world.seed)[1])
  game().remove()
  game().choose('forge')
  game().position(point(-6, -12))
  target.heading = 1.5
  flushSave()
  const restored = readSave()
  assert.equal(restored.version, 2)
  assert.deepEqual(restored.world, game().world)
  assert.equal(restored.world.buildings.length, 1)
  assert.equal(restored.camera.heading, 1.5)
  assert.equal(restored.history.length, 2)
  assert.ok(!raw.includes('forge'))
  raw = '{"version":45}'
  assert.equal(readSave(), undefined)
  raw = 'invalid'
  assert.equal(readSave(), undefined)
  game().resetWorld()
  assert.deepEqual(game().world, emptyWorld())
  assert.deepEqual(target, home)
  assert.equal(game().history.length, 0)
})
test('old camera saves keep their settlement and convert the scenic view into real angles', () => {
  place('cottage', -6, -10)
  let raw = JSON.stringify({
    version: 1,
    world: game().world,
    history: game().history,
    snap: true,
    camera: { x: -2, z: -6, pitch: Math.PI / 4, distance: 18.3, heading: 1.6 },
  })
  globalThis.window = {
    localStorage: {
      getItem: () => raw,
      setItem: (_, data) => {
        raw = data
      },
    },
  }
  const saved = readSave()
  assert.equal(saved.version, 2)
  assert.equal(saved.camera.heading, 1.6)
  assert.ok(Math.abs(saved.camera.distance - home.distance) < 0.1)
  assert.ok(Math.abs(saved.camera.pitch - home.pitch) < 0.001)
  assert.deepEqual(saved.world, game().world)
  assert.deepEqual(saved.history, game().history)
  Object.assign(target, { pitch: Math.PI / 2, distance: 5, fov: 32, heading: -3.2 })
  flushSave()
  assert.deepEqual(readSave().camera, target)
  const damaged = JSON.parse(raw)
  damaged.camera.fov = 125
  raw = JSON.stringify(damaged)
  assert.deepEqual(readSave().world, game().world)
  assert.deepEqual(readSave().camera, home)
})

test('reloading keeps the last 24 edits and discards an unfinished move', () => {
  let raw
  globalThis.window = {
    localStorage: {
      getItem: () => raw,
      setItem: (_, value) => (raw = value),
    },
  }
  place('well', -2, -6)
  for (let i = 0; i < 26; i++) {
    game().select(game().world.buildings[0])
    game().move()
    game().rotate(Math.PI / 8)
    game().confirm()
  }
  const committed = game().world
  game().select(committed.buildings[0])
  game().move()
  game().position(point(-5, -12))
  flushSave()
  game().resetWorld()
  const { world, history } = readSave()
  assert.equal(history.length, 24)
  assert.deepEqual(world, committed)
  useGame.setState({ world, history })
  for (let i = 0; i < 25; i++) game().undo()
  assert.equal(game().history.length, 0)
  assert.equal(game().world.buildings[0].rotation, Math.PI / 4)
})
test('low storage keeps the current settlement and does not erase in-memory undo', () => {
  let raw
  globalThis.window = {
    localStorage: {
      getItem: () => raw,
      setItem: (_, v) => {
        if (JSON.parse(v).history.length) throw new DOMException('Full', 'QuotaExceededError')
        raw = v
      },
    },
  }
  place('manor', -4, -10)
  flushSave()
  assert.equal(readSave().world.buildings[0].kind, 'manor')
  assert.equal(game().history.length, 1)
  assert.equal(game().saveFailed, false)
  globalThis.window.localStorage.setItem = () => {
    throw new Error('Storage unavailable')
  }
  flushSave()
  assert.equal(game().saveFailed, true)
  assert.equal(game().world.buildings.length, 1)
})
