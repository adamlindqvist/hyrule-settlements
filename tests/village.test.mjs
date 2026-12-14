import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Mesh, MeshLambertMaterial, DoubleSide } from 'three'
import { home } from '../src/save.ts'
import { viewPose } from '../src/view.ts'
import { height } from '../src/world/field.ts'
import { bindInput } from '../src/input.ts'
import { useGame } from '../src/store.ts'
import { footing, entrance, distance, halfPath } from '../src/build/planning.ts'
import { modelGeometry } from '../src/build/models.ts'

// Exercise the projected tap path with actual foreground geometry. The farm's
// fence is under the second road tap, even though its plot is south of the road.
test('a road can pass behind the farm and reach three entrances in the opening view', () => {
  const width = 1440,
    heightPx = 900
  const scene = new Scene()
  const camera = new PerspectiveCamera(55, width / heightPx, 0.25, 640)
  const pose = viewPose(home, Math.max(1.7, height(home.x, home.z)), useGame.getState().world)
  camera.position.set(pose.x, pose.y, pose.z)
  camera.rotation.set(-pose.pitch, pose.heading, 0, 'YXZ')
  camera.setViewOffset(width, heightPx, 0, -pose.offset * heightPx, width, heightPx)
  camera.updateMatrixWorld()
  globalThis.window = new EventTarget()
  const canvas = Object.assign(new EventTarget(), {
    style: {},
    clientWidth: width,
    clientHeight: heightPx,
    setPointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height: heightPx }),
  })
  const unbind = bindInput(canvas, camera, scene, new Set())
  function tap(x, y) {
    for (const key of ['pointerdown', 'pointerup']) {
      canvas.dispatchEvent(
        Object.assign(new Event(key), { pointerId: 1, button: 0, clientX: x, clientY: y }),
      )
    }
  }
  const game = useGame.getState
  for (const [kind, x, y, turns] of [
    ['cottage', 628, 607, 1],
    ['well', 744, 614, 0],
    ['forge', 862, 611, -1],
    ['farm', 637, 673, 0],
  ]) {
    game().choose(kind)
    tap(x, y)
    if (turns) game().rotate((turns * Math.PI) / 8)
    assert.equal(game().action.problem, '')
    game().confirm()
  }
  assert.equal(game().world.buildings.length, 4)
  for (const item of game().world.buildings) {
    const mesh = new Mesh(modelGeometry(item.kind), new MeshLambertMaterial({ side: DoubleSide }))
    mesh.position.set(item.x, footing(item).top - 0.1, item.z)
    mesh.rotation.y = item.rotation
    mesh.userData = { item }
    scene.add(mesh)
  }
  scene.updateMatrixWorld()
  game().choose('road')
  for (const [x, y] of [
    [646, 628],
    [695, 636],
    [745, 630],
    [816, 638],
    [846, 632],
  ])
    tap(x, y)
  assert.equal(game().action.problem, '')
  assert.equal(game().world.roads.length, 0)
  game().confirm()
  const { roads, buildings } = game().world
  assert.equal(roads.length, 1)
  assert.equal(roads[0].points.length, 5)
  for (const [i, b] of buildings.slice(0, 3).entries()) {
    assert.ok(distance(roads[0].points[i * 2], entrance(b, halfPath + 0.07)) < 0.01)
  }
  unbind()
})
