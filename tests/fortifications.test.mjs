import { bindInput, home } from '../src/input.ts'
import { viewPose } from '../src/view.ts'
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { useGame, flushSave } from '../src/store.ts'
import { readSave } from '../src/save.ts'
import {
  checkRoad,
  checkWall,
  walkable,
  emptyWorld,
  snapWall,
  wallBetween,
  footprint,
  inspect,
  transform,
} from '../src/build/planning.ts'
import { modelGeometry, wallGeometry } from '../src/build/models.ts'
import { population, sample } from '../src/life/routines.ts'

const game = useGame.getState
const point = (x, z) => ({ x, z })
const left = point(-9, -6),
  right = point(7, -6),
  center = point(-1, -6)
const road = [point(-1, -13), point(-1, 3)]
function build(tool, ...points) {
  game().choose(tool)
  for (const p of points) game().position(p)
  assert.equal(game().action.problem, '')
  game().confirm()
  assert.equal(game().action.mode, 'explore')
}
beforeEach(() => game().resetWorld())

test('an ice tower fits into a wall without adding an archer', () => {
  build('wall', left, right)
  const original = game().world.buildings
  build('iceTower', center)
  assert.deepEqual(game().world.buildings.map(b => b.kind), ['wall', 'wall', 'iceTower'])
  assert.deepEqual(population(game().world), [])
  game().undo()
  assert.deepEqual(game().world.buildings, original)
})

test('draw a closed perimeter, undo and redraw, move a run and undo the whole build', () => {
  game().choose('wall')
  const corners = [point(-6, -9), point(3, -9), point(3, -3), point(-6, -3)]
  for (const p of corners) game().position(p, true)
  game().position(point(-5.6, -8.7), true)
  assert.deepEqual(game().action.points.at(-1), corners[0])
  assert.equal(game().action.problem, '')
  game().undo()
  assert.deepEqual(game().action.points, [])
  for (const p of [...corners.slice(0, 3), point(-5, -4)]) game().position(p, true)
  assert.equal(game().action.points.length, 4)
  assert.equal(game().world.buildings.length, 0)
  game().confirm()
  const original = game().world.buildings[0]
  assert.equal(game().world.buildings.length, 3)
  game().select(original)
  game().move()
  game().position(point(-2, -13))
  game().rotate(Math.PI / 8)
  assert.equal(game().action.preview.length, original.length)
  assert.equal(game().action.problem, '')
  game().confirm()
  game().undo()
  assert.equal(game().world.buildings[0], original)
  game().undo()
  assert.equal(game().world.buildings.length, 0)
})
test('inserting a gate cuts the wall only on confirmation and can be undone in one step', () => {
  build('wall', left, right)
  const wall = game().world.buildings[0]
  assert.match(checkRoad(game().world, road), /byggnaden/)
  game().choose('gate')
  game().position(point(-1, -5.7))
  assert.equal(game().action.snapped, true)
  assert.equal(game().action.preview.z, -6)
  assert.deepEqual(game().world.buildings, [wall])
  game().cancel()
  build('gate', center)
  assert.deepEqual(
    game().world.buildings.map((b) => b.kind),
    ['wall', 'wall', 'gate'],
  )
  assert.equal(
    game().world.buildings.reduce((n, b) => n + footprint(b).width, 0),
    16,
  )
  assert.equal(walkable(game().world, center, 'visitor'), true)
  assert.equal(walkable(game().world, point(0.7, -6), 'visitor'), false)
  assert.equal(checkRoad(game().world, road), '')
  assert.match(
    checkRoad(
      game().world,
      road.map((p) => ({ ...p, x: 0.6 })),
    ),
    /byggnaden/,
  )
  game().undo()
  assert.deepEqual(game().world.buildings, [wall])
})
test('gates align across existing roads, with room for traffic but no walls through them', () => {
  build('road', point(-7, -6), point(5, -6))
  build('gate', point(-1, -5.6))
  const gate = game().world.buildings[0]
  assert.ok(Math.abs(gate.rotation - Math.PI / 2) < 0.001)
  assert.ok(Math.abs(gate.z + 6) < 0.001)
  const end = transform(gate, gate.rotation, 2.25, 0)
  assert.deepEqual(snapWall(game().world, point(-1.3, -8.5), []), end)
  assert.equal(checkWall(game().world, [end, point(-1, -11)]), '')
  assert.ok(checkWall({ ...emptyWorld(), buildings: [gate] }, [point(-1, -11), point(-1, -2)]))
})
test('long walls clear trees and rocks at both ends in a single undoable edit', () => {
  const before = game().world
  build('wall', point(-12.4, 1), point(6, 1))
  assert.equal(game().world.removed.length, 2)
  game().undo()
  assert.equal(game().world, before)
})
test('walls reject water, occupied sites, crossings and doubled-back segments', () => {
  const w = emptyWorld()
  assert.match(checkWall(w, [point(9, -6), point(25, -6)]), /fast mark/)
  assert.ok(checkWall(w, [point(-5, -8), point(2, -3), point(-5, -3), point(2, -8)]))
  assert.ok(checkWall(w, [left, right, left]))
  build('wall', left, right)
  assert.match(inspect(game().world, { ...center, id: 'c', kind: 'cottage', rotation: 0 }), /byggnad/)
})
test('the tower archer stays on the deck and the gate has an open passage', () => {
  build('wall', left, right)
  build('gate', center)
  build('tower', point(-7, -6))
  build('tower', point(5, -6))
  build('road', ...road)
  const people = population(game().world)
  assert.deepEqual(
    people.map((p) => p.role),
    ['archer', 'archer'],
  )
  for (const archer of people) {
    const tower = game().world.buildings.find((b) => b.id === archer.owner)
    const stops = archer.steps.filter((step) => step.activity === 'watch')
    assert.equal(new Set(stops.map(({ from }) => [from.x, from.z].join())).size, 4)
    for (const stop of stops) {
      const dx = stop.from.x - tower.x
      const dz = stop.from.z - tower.z
      assert.ok(dx * Math.sin(stop.heading) + dz * Math.cos(stop.heading) > 0)
    }
    assert.deepEqual(archer.steps.at(-1).to, archer.steps[0].from)
    for (let i = 0; i < archer.duration; i += 0.1) {
      const p = sample(archer, i)
      assert.ok(Math.abs(tower.x - p.x) < 1 && Math.abs(tower.z - p.z) < 1 && p.y > 5)
    }
  }
  const geo = modelGeometry('gate')
  const mesh = new Mesh(geo, new MeshBasicMaterial({ side: DoubleSide }))
  const ray = new Raycaster(new Vector3(0, 1.8, 5), new Vector3(0, 0, -1))
  assert.equal(ray.intersectObject(mesh).length, 0)
  ray.ray.origin.x = 1.7
  assert.ok(ray.intersectObject(mesh).length)
  geo.dispose()
  mesh.material.dispose()
  const wall = wallGeometry(wallBetween(left, right, 'wall'))
  wall.computeBoundingBox()
  assert.equal(wall.boundingBox.max.x, 8)
  wall.dispose()
  let raw
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, s) => (raw = s) } }
  flushSave()
  assert.deepEqual(readSave().world, game().world)
  game().select(game().world.buildings.find((b) => b.kind === 'tower'))
  game().remove()
  assert.equal(population(game().world).filter((r) => r.role === 'archer').length, 1)
  game().undo()
  assert.equal(population(game().world).filter((r) => r.role === 'archer').length, 2)
})
test('one corner tower joins the two neighboring runs and undo restores the exact corner', () => {
  const corner = point(3, -8)
  build('wall', point(-6, -8), corner, point(3, -2))
  const original = game().world.buildings
  build('tower', point(3.1, -7.95))
  const [a, b, tower] = game().world.buildings
  assert.equal(tower.x, 3)
  assert.equal(tower.z, -8)
  assert.ok(Math.abs(a.length - 7.5) < 0.001)
  assert.ok(Math.abs(b.length - 4.5) < 0.001)
  game().undo()
  assert.deepEqual(game().world.buildings, original)
})
test('a single drag draws a wall, then a drop above its foot snaps a gate into it', () => {
  const canvas = Object.assign(new EventTarget(), {
    style: {},
    clientWidth: 1440,
    clientHeight: 900,
    setPointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 900 }),
  })
  globalThis.window = new EventTarget()
  const camera = new PerspectiveCamera(55, 1440 / 900, 0.25, 640)
  const pose = viewPose(home, 1.7, game().world)
  camera.position.set(pose.x, pose.y, pose.z)
  camera.rotation.set(-pose.pitch, pose.heading, 0, 'YXZ')
  camera.setViewOffset(1440, 900, 0, -pose.offset * 900, 1440, 900)
  camera.updateMatrixWorld()
  const unbind = bindInput(canvas, camera, new Scene(), new Set())
  function pointer(type, x, y) {
    canvas.dispatchEvent(
      Object.assign(new Event('pointer' + type), { pointerId: 1, button: 0, clientX: x, clientY: y }),
    )
  }
  game().choose('wall')
  pointer('down', 600, 610)
  pointer('up', 600, 610)
  assert.deepEqual(game().action.points, [])
  pointer('down', 600, 610)
  pointer('move', 760, 610)
  pointer('move', 760, 690)
  pointer('up', 850, 690)
  assert.equal(game().action.completed[0].length, 4)
  assert.equal(game().world.buildings.length, 0)
  game().undo()
  pointer('down', 542, 643)
  for (let x = 550; x < 950; x += 5) pointer('move', x, 643 - (x - 550) / 100)
  pointer('move', 950, 639)
  pointer('up', 950, 639)
  assert.equal(game().action.completed[0].length, 2)
  assert.equal(game().action.problem, '')
  game().confirm()
  game().choose('gate')
  pointer('down', 746, 599)
  pointer('up', 746, 599)
  assert.equal(game().action.snapped, true)
  assert.ok(Math.abs(game().action.preview.z - game().world.buildings[0].z) < 0.2)
  assert.equal(game().action.problem, '')
  unbind()
})

test('demolition and undo follow each drag across bends and touching walls after reload', (t) => {
  const corner = point(3, -8)
  const joint = point(3, -2)
  game().choose('wall')
  for (const p of [point(-6, -8), corner, joint]) game().position(p, true)
  game().finishStroke()
  game().position(joint)
  game().position(point(-5, -2), true)
  game().finishStroke()
  game().confirm()
  assert.equal(game().history.length, 2)
  assert.equal(game().world.buildings.length, 3)

  const previous = globalThis.window
  t.after(() => { globalThis.window = previous })
  let raw
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, s) => (raw = s) } }
  flushSave()
  const { world, history } = readSave()
  useGame.setState({ world, history })
  game().select(world.buildings[1])
  game().remove()
  assert.deepEqual(game().world.buildings, [world.buildings[2]])
  game().undo()
  assert.deepEqual(game().world, world)
  game().undo()
  assert.deepEqual(game().world.buildings, world.buildings.slice(0, 2))
  game().undo()
  assert.deepEqual(game().world, emptyWorld())
})

test('demolition includes both sides of a gate and leaves the gate standing', () => {
  build('wall', left, right)
  build('gate', center)
  const before = game().world
  assert.equal(before.buildings.length, 3)
  game().select(before.buildings[1])
  game().remove()
  assert.deepEqual(game().world.buildings.map(b => b.kind), ['gate'])
  game().undo()
  assert.deepEqual(game().world, before)
})

test('legacy walls without stroke IDs are removed individually', () => {
  const a = wallBetween(left, center, 'a')
  const b = wallBetween(center, right, 'b')
  useGame.setState({ world: { ...emptyWorld(), buildings: [a, b] } })
  game().select(b)
  game().remove()
  assert.deepEqual(game().world.buildings, [a])
})

test('a road interrupts a wall without blocking either side, with one undo per drag', () => {
  build('road', ...road)
  const before = game().world
  game().choose('wall')
  game().position(left)
  game().position(right)
  const { parts, blocked } = game().action
  assert.deepEqual(parts.map(p => p.valid), [true, false, true])
  assert.deepEqual(blocked, parts[0].points[1])
  assert.equal(parts[0].points[1], parts[1].points[0])
  assert.equal(parts[1].points[1], parts[2].points[0])
  game().finishStroke()
  assert.equal(game().action.draft.buildings.length, 2)
  game().confirm()
  const walls = game().world.buildings
  assert.equal(walls.length, 2)
  assert.equal(walls[0].strokeId, walls[1].strokeId)
  assert.equal(checkRoad(game().world, road), '')
  assert.ok(walls.every(wall => !inspect(before, wall)))
  game().select(walls[0])
  game().remove()
  assert.deepEqual(game().world.buildings, [])
  game().undo()
  assert.deepEqual(game().world.buildings, walls)
  game().undo()
  assert.deepEqual(game().world, before)
})

test('wall previews keep dry stretches on both banks and skip fully invalid drags', () => {
  game().choose('wall')
  game().position(point(14, -6))
  game().position(point(20, -6))
  game().finishStroke()
  assert.ok(game().action.parts.every(p => !p.valid))
  game().confirm()
  assert.equal(game().history.length, 0)
  assert.equal(game().action.mode, 'wall')
  assert.equal(game().action.draft.buildings.length, 0)
  game().position(point(9, -6))
  game().position(point(25, -6))
  assert.deepEqual(game().action.parts.map(p => p.valid), [false, true, false, true])
  game().confirm()
  assert.equal(game().history.length, 1)
  assert.equal(game().world.buildings.length, 2)
  assert.ok(game().world.buildings.every(wall => !inspect(emptyWorld(), wall)))
})

test('a wall crossing the build limit stays long enough to accept a gate', () => {
  game().choose('wall')
  game().position(point(80, 0))
  game().position(point(116, 0))
  const { parts, blocked } = game().action
  assert.deepEqual(parts.map(p => p.valid), [true, false])
  assert.ok(blocked.x > 99.85 && blocked.x <= 100)
  game().confirm()
  assert.equal(game().world.buildings.length, 1)
  assert.equal(game().world.buildings[0].length, blocked.x - 80)
  build('gate', point(90, 0))
  assert.deepEqual(game().world.buildings.map(b => b.kind), ['wall', 'wall', 'gate'])
})

test('a house splits a drawn wall and undoing a later drag preserves the gap', () => {
  build('cottage', center)
  game().choose('wall')
  for (const p of [left, right]) game().position(p)
  game().finishStroke()
  assert.deepEqual(game().action.parts.map(p => p.valid), [true, false, true])
  game().position(right)
  game().position(point(7, -12))
  game().finishStroke()
  game().confirm()
  assert.equal(game().world.buildings.length, 4)
  game().undo()
  assert.deepEqual(game().world.buildings.map(b => b.kind), ['cottage', 'wall', 'wall'])
  for (const b of game().world.buildings) assert.equal(inspect(game().world, b), '')
})

test('short wall fragments and retraced spans do not create extra buildings', () => {
  game().choose('wall')
  game().position(left)
  game().position(point(left.x + 0.3, left.z))
  assert.ok(!game().action.parts[0].valid)
  game().undo()
  for (const p of [left, right, left]) game().position(p)
  assert.deepEqual(game().action.parts.map(p => p.valid), [true, false])
  game().confirm()
  assert.equal(game().world.buildings.length, 1)
})
