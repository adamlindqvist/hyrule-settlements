import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, inspect } from '../src/build/planning.ts'
import { deckHeight, deckRadius, lakeProblem, lakeStart, radial, readPlots, zoraCatalog, zoraKinds } from '../src/build/zoraPlots.ts'
import { zoraBuilding } from '../src/build/zoraModels.ts'
import { commute } from '../src/life/zoraTrip.ts'
import { along, nearestWalkway, promenade, promenadeLength, ringRadius, walkwayRoute, walkways } from '../src/world/zoraWalks.ts'
import { newForest } from '../src/life/forestry.ts'
import { LIMIT, zora } from '../src/world/field.ts'
import { home, viewPose } from '../src/view.ts'
import { flushSave, travel, onConstruction, onDemolition, useGame } from '../src/store.ts'
import { readSave } from '../src/save.ts'
import { pickBuilding, visitZora, target } from '../src/input.ts'
import { focusHeight } from '../src/world/field.ts'
import { PerspectiveCamera, Vector3 } from 'three'

const game = useGame.getState
let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }
beforeEach(() => {
  game().resetWorld()
  saved = undefined
})

const point = (angle, r = 29) => ({ x: zora.x - Math.cos(angle) * r, z: Math.sin(angle) * r })
function open() {
  visitZora()
}
function place(p, kind = 'shellHouse') {
  game().choose(kind)
  game().position(p)
  game().confirm()
}

test('undoing a road keeps the open Zora map and its independent building history', () => {
  game().choose('spring')
  assert.equal(game().action.mode, 'explore')
  game().choose('cottage')
  game().position({ x: 84, z: -2.54 })
  game().confirm()
  game().choose('road')
  game().position({ x: 84, z: 0 })
  game().position({ x: LIMIT, z: 0 })
  game().finishStroke()
  game().confirm()
  visitZora()
  place(point(0.47))
  travel('hyrule')
  game().select(game().world.roads[0])
  game().remove()
  assert.equal(game().world.zoraPlots[0].kind, 'shellHouse')
  game().undo()
  game().undo()
  assert.equal(game().world.roads.length, 0)
  visitZora()
  assert.equal(game().world.zoraPlots.length, 1)
  game().undo()
  assert.equal(game().world.zoraPlots, undefined)
})

test('free placement extends beyond six platforms and keeps village construction separate', () => {
  open()
  game().toggleSnap()
  const points = [-1.04,-0.77,-0.5,-0.23,0.23,0.5,0.77,1.04].map(a => point(a, 29.26))
  points.forEach((p,i) => place(p, zoraKinds[i % 4]))
  assert.deepEqual(game().world.zoraPlots.map(({ x,z }) => ({ x,z })), points)
  assert.equal(game().world.buildings.length, 0)
  assert.ok(inspect(game().world, { ...points[0], kind:'cottage', rotation:0, id:'outside' }))
  flushSave()
  assert.deepEqual(readSave().world.zoraPlots, game().world.zoraPlots)
  assert.equal(readSave().zoraHistory.at(-1).length, 7)
  game().resetWorld()
  assert.equal(game().world.zoraPlots, undefined)
})

test('snap follows the ring continuously, and blocked drops leave the world intact', () => {
  open()
  place(point(0.613, 28.5))
  const world = game().world
  assert.ok(Math.abs(radial(world.zoraPlots[0]).radius - 29) < 1e-6)
  for (const p of [point(0.61), point(0), point(1,23), point(0,10), point(3,14), point(0.5,42), home]) {
    place(p)
    assert.ok(game().action.problem)
    assert.equal(game().world, world)
    game().cancel()
  }
})

test('tapping previews open water, allows rotation, moving, demolition and undo', () => {
  open()
  pickBuilding('fishPool')
  assert.equal(game().action.problem, '')
  assert.ok(game().action.preview)
  assert.equal(game().world.zoraPlots, undefined)
  game().rotate(Math.PI / 2)
  game().confirm()
  const plot = game().world.zoraPlots[0]
  assert.equal(plot.rotation, Math.PI / 2)
  game().movePlot(plot)
  game().position(point(0.8))
  game().confirm()
  assert.equal(game().world.zoraPlots[0].id, plot.id)
  assert.notEqual(game().world.zoraPlots[0].x, plot.x)
  game().selectPlot(plot.id)
  game().turnSelected()
  assert.equal(game().world.zoraPlots[0].rotation, Math.PI)
  game().remove()
  assert.equal(game().world.zoraPlots.length, 0)
  game().undo()
  game().undo()
  game().undo()
  assert.deepEqual(game().world.zoraPlots, [plot])
})

test('all four lake buildings are available without a sawmill', () => {
  open()
  const positions = [-0.88, -0.33, 0.33, 0.88]
  zoraKinds.forEach((kind, i) => place(point(positions[i]), kind))
  assert.deepEqual(game().world.zoraPlots.map(b => b.kind), zoraKinds)
  assert.equal(game().world.forestry, undefined)
  assert.equal('zoraStock' in game().world, false)
  assert.equal(game().zoraHistory.length, 4)
})

test('building, moving, removing and undoing Zora plots leave sawmill logs intact', () => {
  useGame.setState({ world: { ...emptyWorld(), forestry: { ...newForest(), logs: 6 } } })
  visitZora()
  place(point(0.33), 'spring')
  const plot = game().world.zoraPlots[0]
  assert.equal(game().world.forestry.logs, 6)
  game().movePlot(plot)
  game().position(point(-0.88))
  game().confirm()
  assert.ok(game().world.zoraPlots[0].z < 0)
  assert.equal(game().world.forestry.logs, 6)
  game().selectPlot(plot.id)
  game().remove()
  assert.equal(game().world.forestry.logs, 6)
  game().undo()
  assert.equal(game().world.forestry.logs, 6)
})

test('retired production data is dropped without losing buildings, sawmill logs or undo history', () => {
  useGame.setState({ world: { ...emptyWorld(), forestry: { ...newForest(), logs: 2 } } })
  visitZora()
  place(point(-0.5), 'fishPool')
  place(point(0.5), 'crystalSpire')
  flushSave()
  const old = JSON.parse(saved)
  old.version = 2
  old.history = old.zoraHistory.map(plots => ({ ...old.world, zoraPlots: plots ?? undefined }))
  old.world.zoraStock = { fish: 12, crystals: 7, timers: [{ workplace: old.world.zoraPlots[0].id, progress: 5 }] }
  old.history[1].zoraStock = { fish: 4, crystals: 0, jobs: [] }
  saved = JSON.stringify(old)
  const next = readSave()
  assert.deepEqual(next.world.zoraPlots, old.world.zoraPlots)
  assert.equal(next.world.forestry.logs, 2)
  assert.equal(next.zoraHistory.length, 2)
  for (const world of [next.world, ...next.history]) assert.equal('zoraStock' in world, false)
  useGame.setState({ world: next.world, zoraHistory: next.zoraHistory })
  game().undo()
  assert.deepEqual(game().world.zoraPlots, old.world.zoraPlots.slice(0, 1))
  flushSave()
  assert.ok(!saved.includes('zoraStock'))
})

test('legacy saves migrate occupied sites and undo snapshots without retaining empty decks', () => {
  open()
  place(point(-0.52))
  flushSave()
  const data = JSON.parse(saved)
  data.world.zoraPlots = [...zoraKinds,'spring','fishPool']
  data.version = 2
  data.history = [{ ...data.world, zoraPlots: [null,null,null,null,null,'fishPool'] }]
  saved = JSON.stringify(data)
  const next = readSave()
  assert.equal(next.zoraHistory[0].length,1)
  assert.deepEqual(readPlots(next.world.zoraPlots),next.world.zoraPlots)
  for (const bad of [[null], ['cottage'], {}, [{ ...next.world.zoraPlots[0], x: 0 }]]) {
    data.world.zoraPlots = bad
    saved = JSON.stringify(data)
    assert.equal(readSave(),undefined)
  }
})

test('models fit their decks and the low camera clears the tallest building', () => {
  open()
  for (const kind of zoraKinds) {
    const mesh = zoraBuilding(kind)
    const pos = mesh.getAttribute('position')
    for (let i=0; i<pos.count; i++) {
      assert.ok(Math.hypot(pos.getX(i),pos.getZ(i)) < deckRadius)
      assert.ok(pos.getY(i) <= zoraCatalog[kind].height)
    }
    mesh.dispose()
  }
  const p = point(-0.54)
  place(p,'crystalSpire')
  const view = { ...home, pitch:0.1, distance:5, x:p.x, z:p.z - 5*Math.cos(0.1) }
  assert.ok(viewPose(view,1.7,game().world).y > deckHeight + zoraCatalog.crystalSpire.height)
})

test('the overview frames the buildable lake on phones and desktop', () => {
  open()
  for (const [width, height] of [[1440,900],[430,932],[375,812]]) {
    game().resetWorld()
    visitZora(width / height)
    const pose = viewPose(target, focusHeight(target.x, target.z), game().world)
    const camera = new PerspectiveCamera(target.fov, width / height)
    camera.position.set(pose.x, pose.y, pose.z)
    camera.rotation.set(-pose.pitch, target.heading, 0, 'YXZ')
    camera.setViewOffset(width, height, 0, -pose.offset * height, width, height)
    camera.updateMatrixWorld()
    for (let i=-90;i<=90;i++) {
      const p=point(i*0.02)
      if (lakeProblem([],p)) continue
      const screen = new Vector3(p.x,deckHeight,p.z).project(camera)
      assert.ok(Math.abs(screen.x)<1 && Math.abs(screen.y)<1)
    }
  }
})

test('residents still visit the lake buildings using the gangways and ring bridge', () => {
  const [house, pool] = readPlots(['shellHouse', 'fishPool', null, null, null, null])
  const route = commute(house, pool)
  const start = route.pose(-route.duration), end = route.pose(0)
  assert.ok(Math.abs(Math.hypot(start.x, start.z) - (28.8 - 3)) < 1e-6)
  assert.ok(Math.abs(Math.hypot(end.x, end.z) - (15.4 + 3)) < 1e-6)
  for (let t = -route.duration; t < 0; t += 0.1) {
    const { x, y, z } = route.pose(t)
    const a = Math.atan2(x, z)
    assert.ok(y > 5 && a >= -0.957 && a <= -0.499)
    if (a > -0.955 && a < -0.501) assert.ok(Math.abs(Math.hypot(x, z) - ringRadius) < 1e-6)
  }
})

test('construction and demolition effects fire once, but not for moves, rotations or undo', t => {
  open()
  const built = [], removed = []
  t.after(onConstruction(b => built.push(b)))
  t.after(onDemolition(items => removed.push(...items)))
  place(point(0.5))
  const [plot] = game().world.zoraPlots
  assert.deepEqual(built, [plot])
  game().movePlot(plot)
  game().position(point(0.8))
  game().confirm()
  game().selectPlot(plot.id)
  game().turnSelected()
  const last = game().world.zoraPlots[0]
  game().remove()
  assert.deepEqual(removed, [last])
  game().undo()
  place(point(0))
  game().cancel()
  assert.equal(built.length, 1)
  assert.equal(removed.length, 1)
})

test('the crescent makes room for at least 45 platforms that survive a save', () => {
  open()
  const plots = []
  while (plots.length < 80) {
    const p = lakeStart(plots, zora)
    if (lakeProblem(plots, p)) break
    plots.push({ ...p, id: 'p' + plots.length, kind: zoraKinds[plots.length % 4], rotation: 0 })
  }
  assert.ok(plots.length >= 45)
  assert.ok(plots.some(p => p.x > zora.x + 50))
  assert.deepEqual(readPlots(plots), plots)
})

test('every site and tightly packed city from the smaller lake stays valid with its original entrance', () => {
  let seed = 7
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const sites = []
  while (sites.length < 1500) {
    const x = rand() * 62 - 31, z = rand() * 62 - 31, r = Math.hypot(x, z)
    if (r > 30.46 || (r > ringRadius && z < 12) || Math.abs(r - ringRadius) < 5.2 || (z > 17 && Math.abs(x) < 5.8) ||
      (r < ringRadius && (z < -2 || Math.hypot(x, z - 10.5) < 12 || Math.hypot(x, z + 7.8) < 12))) continue
    const p = { x: zora.x - z, z: x }
    const facing = Math.atan2(x, z) + (r > ringRadius ? Math.PI : 0)
    assert.equal(lakeProblem([], p), '')
    assert.ok(Math.cos(radial(p).facing - facing) > 1 - 1e-9)
    sites.push(p)
  }
  for (let city = 0; city < 300; city++) {
    const plots = []
    for (let i = 0; i < 60; i++) {
      const p = sites[Math.floor(rand() * sites.length)]
      if (plots.some(b => Math.hypot(b.x - p.x, b.z - p.z) < 2 * deckRadius + 0.3)) continue
      assert.equal(lakeProblem(plots, p), '')
      plots.push({ ...p, id: String(i) })
    }
  }
})

test('routes and the promenade stay continuous across every junction', () => {
  const places = walkways.flatMap((length, edge) => [0.1, 0.5, 0.9].map(t => ({ edge, s: t * length })))
  for (const a of places) for (const b of places) {
    const { legs, length } = walkwayRoute(a, b)
    assert.ok(Math.abs(length - walkwayRoute(b, a).length) < 1e-6)
    let last = along(a.edge, a.s)
    for (const { edge, from, to } of legs) {
      const start = along(edge, from)
      assert.ok(Math.hypot(start.x - last.x, start.z - last.z) < 1e-6)
      last = along(edge, to)
    }
    const end = along(b.edge, b.s)
    assert.ok(Math.hypot(end.x - last.x, end.z - last.z) < 1e-6)
  }
  for (let d = -5; d < promenadeLength + 5; d += 0.5) {
    const p = promenade(d), q = promenade(d + 0.5)
    assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.501)
    assert.ok(nearestWalkway(p.x, p.z).distance < 1e-6)
  }
})
