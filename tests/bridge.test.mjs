import test from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { checkRoad, roadClearing, emptyWorld, hasBridge, itemName, roadProfile } from '../src/build/planning.ts'
import { roadMesh } from '../src/build/roads.ts'
import { population } from '../src/life/routines.ts'
import { bank } from '../src/world/field.ts'
import { useGame, flushSave } from '../src/store.ts'
import { readSave } from '../src/save.ts'
import { viewPose, home, degree } from '../src/view.ts'

const west = { x: 9, z: -6 },
  middle = { x: 18, z: -4 },
  east = { x: 25, z: -6 }
const crossing = [west, middle, east]
test('water waypoints need a dry start and finish, and a dry path stays dirt', () => {
  const world = emptyWorld()
  assert.match(checkRoad(world, [middle, east]), /Börja på fast mark/)
  assert.match(checkRoad(world, [west, middle]), /Fortsätt till fast mark/)
  assert.equal(checkRoad(world, crossing), '')
  assert.equal(checkRoad(world, [west, east]), '')
  assert.equal(hasBridge([west, east]), true)
  assert.equal(hasBridge([{ x: 0, z: -6 }, west]), false)
  const rocky = [
    { x: 3, z: -13 },
    { x: 19, z: -13 },
  ]
  assert.equal(checkRoad(world, rocky), '')
  assert.ok(roadClearing(world, rocky).length > 0)
  assert.match(
    checkRoad({ ...world, roads: [{ kind: 'road', id: 'r', points: crossing }] }, crossing),
    /bro/,
  )
})
test('a curved bridge has landings and an arched, pickable walking surface above water', () => {
  const line = roadProfile(crossing)
  const deck = line.filter((p) => p.deck !== null)
  assert.equal(line[0].deck, null)
  assert.equal(line.at(-1).deck, null)
  for (const p of [deck[0], deck.at(-1)]) assert.ok(bank(p.x, p.z) > 0)
  assert.ok(deck[Math.floor(deck.length / 2)].deck > deck[0].deck + 0.6)
  assert.ok(line.every((p) => bank(p.x, p.z) > 0 || p.deck > 0.3))
  const mesh = new Mesh(roadMesh(crossing), new MeshBasicMaterial({ side: DoubleSide }))
  const ray = new Raycaster(new Vector3(0, 8, 0), new Vector3(0, -1, 0))
  const people = population({
    ...emptyWorld(),
    buildings: [{ kind: 'cottage', id: 'home', x: 6.5, z: -6, rotation: Math.PI / 2 }],
    roads: [{ kind: 'road', id: 'crossing', points: crossing }],
  }).filter((r) => r.role !== 'dog')
  assert.equal(people.length, 1)
  for (const r of people) {
    const steps = r.steps.filter((s) => bank(s.to.x, s.to.z) < -1)
    assert.ok(steps.length > 12)
    for (const { to } of steps.slice(0, 12)) {
      ray.ray.origin.set(to.x, 8, to.z)
      const hit = ray.intersectObject(mesh, false)[0]
      assert.ok(hit)
      assert.ok(to.y > 0.5)
      assert.ok(Math.abs(hit.point.y - to.y) < 0.075)
    }
  }
  mesh.geometry.dispose()
  mesh.material.dispose()
})
test('a low camera clears the railings without changing pitch', () => {
  const p = roadProfile(crossing).find((s) => s.x >= 18)
  const view = { ...home, x: p.x, z: p.z - 5 * Math.cos(5 * degree), pitch: 5 * degree, distance: 5 }
  const pose = viewPose(view, 1.7, {
    ...emptyWorld(),
    roads: [{ id: 'one', kind: 'road', points: crossing }],
  })
  assert.ok(pose.y > p.deck + 1.6)
  assert.equal(pose.pitch, view.pitch)
})
test('bridge confirmation, removal, undo and save restore use one road object', () => {
  const game = useGame.getState
  game().resetWorld()
  game().choose('road')
  game().position(west)
  game().position(middle)
  assert.deepEqual(game().action.parts.map(p => p.valid), [true, false])
  assert.equal(game().world.roads.length, 0)
  game().position(east)
  assert.equal(game().action.problem, '')
  assert.equal(game().world.roads.length, 0)
  game().confirm()
  const road = game().world.roads[0]
  assert.equal(itemName(road), 'Väg och bro')
  assert.equal(game().history.length, 1)
  game().select(road)
  game().remove()
  assert.deepEqual(population(game().world), [])
  game().undo()
  assert.equal(game().world.roads[0], road)
  let raw
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, s) => (raw = s) } }
  flushSave()
  const restored = readSave().world.roads[0]
  assert.deepEqual(restored.points, crossing)
  assert.deepEqual(roadProfile(restored.points), roadProfile(road.points))
  assert.ok(!raw.includes('deck'))
})

test('confirming an incomplete crossing builds only the road on dry land', () => {
  const game = useGame.getState
  game().resetWorld()
  game().choose('road')
  game().position(west)
  game().position(middle)
  const [land, water] = game().action.parts
  assert.ok(land.valid && !water.valid)
  game().confirm()
  assert.deepEqual(game().world.roads.map(r => r.points), [land.points])
  assert.ok(!hasBridge(land.points))
  assert.equal(checkRoad(emptyWorld(), land.points), '')
})
