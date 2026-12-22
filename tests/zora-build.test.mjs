import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, inspect } from '../src/build/planning.ts'
import { deckHeight, deckRadius, lakeProblem, radial, readPlots, zoraCatalog, zoraKinds } from '../src/build/zoraPlots.ts'
import { zoraBuilding } from '../src/build/zoraModels.ts'
import { newForest } from '../src/life/forestry.ts'
import { LIMIT, zora } from '../src/world/field.ts'
import { home, viewPose } from '../src/view.ts'
import { flushSave, useGame } from '../src/store.ts'
import { readSave } from '../src/save.ts'
import { pickBuilding, visitZora, target } from '../src/input.ts'
import { focusHeight } from '../src/world/field.ts'
import { PerspectiveCamera, Vector3 } from 'three'

const game = useGame.getState
let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }
beforeEach(() => {
  game().resetWorld()
  game().setGameMode('free')
  saved = undefined
})

const point = (angle, r = 29) => ({ x: zora.x - Math.cos(angle) * r, z: Math.sin(angle) * r })
function open() {
  useGame.setState({ world: { ...emptyWorld(), zoraBridge: true } })
  visitZora()
}
function place(p, kind = 'shellHouse') {
  game().choose(kind)
  game().position(p)
  game().confirm()
}

test('the road must restore the bridge before building and undo locks it again', () => {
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
  place(point(0.47))
  game().select(game().world.roads[0])
  game().remove()
  assert.equal(game().world.zoraPlots[0].kind, 'shellHouse')
  game().undo()
  game().undo()
  assert.equal(game().world.zoraPlots, undefined)
  game().undo()
  assert.ok(!game().world.zoraBridge)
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
  assert.equal(readSave().history.at(-1).zoraPlots.length, 7)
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

test('resources are charged once on confirmation, never for a move', () => {
  game().setGameMode('resources')
  useGame.setState({ world: { ...emptyWorld(), zoraBridge:true, forestry: { ...newForest(), wood:5 } } })
  place(point(0.33), 'spring')
  assert.equal(game().history.length, 0)
  place(point(0.33))
  assert.equal(game().world.forestry.wood, 0)
  game().movePlot(game().world.zoraPlots[0])
  game().position(point(-0.88))
  game().confirm()
  assert.equal(game().world.zoraPlots[0].z < 0, true)
  game().undo()
  game().undo()
  assert.equal(game().world.forestry.wood, 5)
})

test('legacy saves migrate occupied sites and undo snapshots without retaining empty decks', () => {
  open()
  place(point(-0.52))
  flushSave()
  const data = JSON.parse(saved)
  data.world.zoraPlots = [...zoraKinds,'spring','fishPool']
  data.history[0].zoraPlots = [null,null,null,null,null,'fishPool']
  saved = JSON.stringify(data)
  const next = readSave()
  assert.equal(next.history[0].zoraPlots.length,1)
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
