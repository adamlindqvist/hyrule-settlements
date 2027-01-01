import { LIMIT } from '../src/world/field.ts'
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { useGame, flushSave, onConstruction, onDemolition } from '../src/store.ts'
import { readSave, target, home } from '../src/save.ts'
import {
  catalog,
  goronModels, zoraKinds, desertKinds, ritoKinds, shadowKinds,
  categories,
  tools,
  emptyWorld,
  inspect,
  overlap,
  entrance,
  align,
  path,
  checkRoad,
  checkWall,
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

test('the build menu offers each building and the road exactly once', () => {
  assert.deepEqual([...tools, ...goronModels, ...zoraKinds, ...desertKinds, ...ritoKinds, ...shadowKinds].sort(), [...Object.keys(catalog), 'road'].sort())
  for (const { icon } of categories) assert.ok(tools.includes(icon))
  assert.deepEqual(categories.map(group => group.name), ['Bostäder', 'Byliv', 'Vägar & Vatten', 'Försvar'])
  assert.ok(categories[1].items.includes('sawmill'))
  assert.ok(categories[2].items.includes('harbor'))
})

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

test('demolition feedback uses the removed building or road and skips undo and reset', (t) => {
  const events = []
  t.after(onDemolition((items) => events.push(items)))
  place('cottage', -6, -10)
  const house = game().world.buildings[0]
  game().select(house)
  game().remove()
  game().undo()
  game().choose('road')
  game().position(point(-6, -6))
  game().position(point(-2, -5))
  game().confirm()
  const road = game().world.roads[0]
  assert.ok(road)
  game().select(road)
  game().remove()
  game().undo()
  game().resetWorld()
  assert.deepEqual(events, [[house], [road]])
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
test('cottages fit on the western hill but still reject steep riverbanks', () => {
  const w = emptyWorld()
  assert.equal(inspect(w, cottage(-24, -25)), '')
  assert.equal(inspect(w, cottage(-24, -21)), '')
  assert.equal(inspect(w, cottage(-33, -20)), '')
  assert.match(inspect(w, cottage(35, 1)), /lutar/)
})
test('farms fit on at least three quarters of the map including water and edges in the sample', () => {
  const w = emptyWorld()
  let plots = 0
  let buildable = 0
  for (let x = 1 - LIMIT; x < LIMIT; x += 2) {
    for (let z = 1 - LIMIT; z < LIMIT; z += 2) {
      plots++
      if (!inspect(w, { ...cottage(x, z), kind: 'farm' })) buildable++
    }
  }
  assert.ok(buildable / plots >= 0.75)
})
test('the expanded field fits plots on all four sides and checks the full road and wall widths', () => {
  const w = emptyWorld()
  for (const [x, z] of [[-94, 0], [94, 0], [-57, -95], [40, 94]]) {
    assert.equal(inspect(w, cottage(x, z)), '')
  }
  const line = (x) => [point(x, 82), point(x, 94)]
  assert.equal(checkRoad(w, line(LIMIT - 1)), '')
  assert.match(checkRoad(w, line(LIMIT - 1), 2), /Utanför/)
  assert.equal(checkWall(w, line(-LIMIT + 0.5)), '')
  assert.match(checkWall(w, line(-LIMIT + 0.4)), /Utanför/)
})
test('rejects wet, occupied and off-map plots including rotated corners', () => {
  const w = emptyWorld()
  assert.match(inspect(w, cottage(9, -9)), /fast mark/)
  assert.match(inspect(w, cottage(LIMIT - 2.5, 0, Math.PI / 4)), /Utanför/)
  assert.equal(overlap(cottage(0, 0), cottage(4.7, 0)), false)
  assert.equal(overlap(cottage(0, 0), cottage(4.7, 0, Math.PI / 4)), true)
  place('cottage', -6, -10)
  game().toggleSnap()
  game().choose('well')
  game().position(point(-5, -10))
  assert.match(game().action.problem, /byggnad/)
  game().confirm()
  assert.equal(game().world.buildings.length, 1)
})
test('building on a tree or boulder clears only that plot and undoes both changes together', () => {
  const before = game().world
  for (const [x, z] of [[-11, -9], [-10.5, -5]]) {
    const feature = features(before.seed).find((f) => f.x === x && f.z === z)
    game().choose('cottage')
    game().position(point(x, z))
    assert.equal(game().action.problem, '')
    assert.deepEqual(game().world.removed, [])
    game().cancel()
    assert.equal(game().world, before)
    place('cottage', x, z)
    assert.deepEqual(game().world.removed, [feature.id])
    game().undo()
    assert.equal(game().world, before)
  }
})
test('a move clears only its final site and ignores the building being moved', () => {
  place('cottage', -6, -10)
  const before = game().world
  game().select(before.buildings[0])
  game().move()
  game().position(point(-5.9, -10))
  assert.equal(game().action.preview.x, -5.9)
  game().position(point(-11, -9))
  game().position(point(-10.5, -5))
  game().confirm()
  const rock = features(before.seed).find((f) => f.x === -10.5 && f.z === -5)
  assert.deepEqual(game().world.removed, [rock.id])
  game().undo()
  assert.equal(game().world, before)
})
test('snap nudges an overlapping house to nearby free ground and leaves exact placement available', () => {
  place('cottage', -6, -10)
  const house = game().world.buildings[0]
  game().choose('cottage')
  const raw = point(-2, -10)
  game().position(raw)
  const { preview } = game().action
  assert.equal(game().action.problem, '')
  assert.ok(distance(raw, preview) <= 0.5)
  assert.ok(!overlap(house, preview))
  game().toggleSnap()
  assert.equal(distance(raw, game().action.preview), 0)
  assert.match(game().action.problem, /byggnad/)
  game().toggleSnap()
  game().confirm()
  assert.equal(distance(preview, game().world.buildings[1]), 0)
  assert.equal(game().world.buildings[0], house)
})
test('a crowded village keeps the preview invalid instead of jumping to a distant plot', () => {
  const world = emptyWorld()
  for (const x of [-5, 0, 5])
    for (const z of [-12, -8, -4]) world.buildings.push({ ...cottage(x, z), id: x + ':' + z })
  useGame.setState({ world })
  game().choose('cottage')
  game().position(point(0, -8))
  assert.match(game().action.problem, /byggnad/)
  game().confirm()
  assert.equal(game().world, world)
})
test('a suggested plot stays clear of existing roads and respects the selected rotation', () => {
  const world = emptyWorld()
  world.buildings.push(cottage(-2, -8))
  world.roads.push({ id: 'r', kind: 'road', width: 2, points: [point(2, -15), point(2, 0)] })
  useGame.setState({ world })
  game().choose('cottage')
  game().position(point(-2, -8))
  assert.ok(game().action.preview.x < -2)
  game().rotate(Math.PI / 4)
  const { preview } = game().action
  assert.equal(preview.rotation, Math.PI / 4)
  assert.equal(inspect(world, preview), '')
  assert.equal(game().world, world)
  game().confirm()
  assert.equal(game().world.buildings.length, 2)
  game().undo()
  assert.equal(game().world, world)
})
test('a blocked menu turn keeps the house selected without moving it or adding history', () => {
  const world = emptyWorld()
  const house = cottage(-2, -10)
  world.buildings.push(house)
  world.roads.push({ id: 'r', kind: 'road', points: [point(-6, -7.4), point(2, -7.4)] })
  assert.equal(inspect(world, house), '')
  useGame.setState({ world })
  game().select(house)
  assert.match(game().turnSelected(), /väg/)
  assert.equal(game().selection, house)
  assert.equal(game().world, world)
  assert.equal(game().history.length, 0)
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
test('slow and fast swipes near a house connect to its doorstep at each road width', () => {
  place('cottage', -2, -10)
  const house = game().world.buildings[0]
  for (const step of [0.2, 10]) {
    game().choose('road')
    const z = entrance(house, halfPath + 0.07).z + 1.5
    for (let x = -7; x < 3; x += step) game().position(point(x, z), true)
    game().position(point(3, z), true)
    game().finishStroke()
    for (const width of [1, 2, 0.6]) {
      game().setRoadWidth(width)
      const door = entrance(house, halfPath * width + 0.07)
      assert.equal(game().action.problem, '')
      assert.equal(game().action.completed[0].filter((p) => distance(p, door) < 0.01).length, 1)
    }
    game().undo()
    assert.deepEqual(game().action.points, [])
    game().cancel()
  }
  game().toggleSnap()
  game().choose('road')
  game().position(point(-7, -6))
  game().position(point(3, -6), true)
  assert.deepEqual(game().action.points, [point(-7, -6), point(3, -6)])
})
test('a fast stroke visits several entrances in travel order, regardless of build order', () => {
  place('cottage', 1, -10)
  place('cottage', -5, -10)
  game().choose('road')
  game().position(point(-9, -6))
  game().position(point(5, -6), true)
  assert.equal(game().action.problem, '')
  const points = game().action.points
  const doors = game().world.buildings.map((b) => entrance(b, halfPath + 0.07))
  const first = points.findIndex((p) => distance(p, doors[1]) < 0.01)
  const second = points.findIndex((p) => distance(p, doors[0]) < 0.01)
  assert.ok(first > 0 && second > first && second < points.length - 1)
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
  place('well', 94, -92)
  game().select(features(game().world.seed)[1])
  game().remove()
  game().choose('forge')
  game().position(point(-6, -12))
  Object.assign(target, { x: LIMIT, z: -LIMIT, heading: 1.5 })
  flushSave()
  const restored = readSave()
  assert.equal(restored.version, 3)
  assert.deepEqual(restored.world, game().world)
  assert.equal(restored.world.buildings.length, 1)
  assert.deepEqual(restored.camera, target)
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
  assert.equal(saved.version, 3)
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

for (const tool of ['road', 'wall']) {
  test(tool + ' previews separate strokes, snaps to earlier work and leaves the gap empty', () => {
    game().choose(tool)
    function stroke(a, b) {
      game().position(a)
      game().position(b, true)
      game().finishStroke()
      assert.equal(game().action.problem, '')
    }
    const first = [point(-7, -6), point(-2, -6)]
    const second = [point(2, -6), point(6, -6)]
    stroke(...first)
    stroke(...second)
    assert.deepEqual(game().action.completed, [first, second])
    assert.equal(game().world.roads.length + game().world.buildings.length, 0)
    const start = tool === 'road' ? point(-5, -6) : first[1]
    const near = point(start.x, -5.6)
    stroke(near, point(start.x, -2))
    assert.ok(distance(game().action.completed[2][0], start) < 0.001)
    game().undo()
    assert.deepEqual(game().action.completed, [first, second])
    game().toggleSnap()
    stroke(point(start.x, -5.2), point(start.x, -2))
    assert.deepEqual(game().action.completed[2][0], point(start.x, -5.2))
    game().undo()
    game().confirm()
    if (tool === 'road') assert.deepEqual(game().world.roads.map(r => r.points), [first, second])
    else {
      assert.deepEqual(game().world.buildings.map(b => b.length), [5, 4])
      game().undo()
      assert.deepEqual(game().world.buildings.map(b => b.length), [5])
    }
    game().undo()
    assert.equal(game().world.roads.length + game().world.buildings.length, 0)
  })
}

for (const tool of ['road', 'wall']) {
  test(tool + ' retraces the active preview with some sideways drift and can turn again', () => {
    game().choose(tool)
    const start = point(-7, -9)
    game().position(start)
    const drag = (x, z) => game().position(point(x, z), true)
    for (let x = -6; x <= 2; x++) drag(x, -9)
    drag(2, -3)
    drag(2.5, -6)
    assert.deepEqual(game().action.points.at(-1), point(2, -6))
    drag(2.1, -8.9)
    drag(-2, -8.5)
    assert.deepEqual(game().action.points, [start, point(-2, -9)])
    drag(-2, -4)
    assert.ok(game().action.points.every(p => p.x <= -2))
    game().finishStroke()
    assert.equal(game().action.completed.length, 1)
    game().position(point(3, -9))
    drag(6, -9)
    for (let i = 1; i <= 20; i++) drag(6 - i * 0.15, -8.5)
    assert.deepEqual(game().action.points, [point(3, -9)])
    assert.equal(game().action.completed.length, 1)
  })

  test(tool + ' can cross the start of the stroke without erasing the loop', () => {
    game().choose(tool)
    for (const p of [point(-6, -9), point(2, -9), point(2, -4), point(-6, -4), point(-6, -9)])
      game().position(p, true)
    assert.ok(game().action.points.some(p => p.x === 2 && p.z === -4))
  })

  test(tool + ' drag preserves arbitrary angles with object snapping off', () => {
    if (game().snap) game().toggleSnap()
    const start = point(-3, -7)
    for (let i = 0; i < 16; i++) {
      game().choose(tool)
      game().position(start)
      const angle = i * Math.PI / 8 + 0.1
      const x = Math.cos(angle), z = Math.sin(angle)
      for (let j = 1; j <= 20; j++) {
        game().position(point(start.x + j * x / 5, start.z + j * z / 5), true)
      }
      const points = game().action.points
      assert.equal(points.length, 2)
      const dx = points[1].x - start.x, dz = points[1].z - start.z
      assert.ok(Math.abs(dx * Math.sin(angle) - dz * Math.cos(angle)) < 1e-8)
      assert.ok(dx * Math.cos(angle) + dz * Math.sin(angle) > 3.9)
    }
  })

  test(tool + ' can retrace diagonally across bends with a wide margin', () => {
    game().choose(tool)
    const start = point(-7, -9)
    game().position(start)
    const drag = (x, z) => game().position(point(x, z), true)
    drag(0, -9)
    drag(0, -6)
    drag(3, -6)
    drag(1, -4.8)
    assert.deepEqual(game().action.points.at(-1), point(1, -6))
    drag(-2, -8)
    assert.deepEqual(game().action.points, [start, point(-2, -9)])
    drag(-7, -7.8)
    assert.deepEqual(game().action.points, [start])
  })

  test(tool + ' keeps straight runs on both sides of a free turn through confirmation', () => {
    game().choose(tool)
    const start = point(-7, -9), bend = point(2, -8.8), end = point(2.2, -3)
    game().position(start)
    game().position(bend, true)
    game().position(end, true)
    const points = game().action.points
    assert.deepEqual(points.at(-1), end)
    assert.ok(points.includes(bend))
    if (tool === 'road') {
      const offset = (p, a, b) => Math.abs((p.x - a.x) * (b.z - a.z) - (p.z - a.z) * (b.x - a.x)) / distance(a, b)
      assert.ok(path(points).every(p => Math.min(offset(p, start, bend), offset(p, bend, end)) < 0.1))
    }
    game().finishStroke()
    assert.equal(game().action.problem, '')
    game().confirm()
    if (tool === 'road') assert.deepEqual(game().world.roads[0].points, points)
    else assert.deepEqual(game().world.buildings.map(b => b.length), [distance(start, bend), distance(bend, end)])
  })
}
