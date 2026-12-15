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

// Exercise the projected stroke with actual foreground geometry. The farm's
// fence is under the road stroke, even though its plot is south of the road.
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
  function pointer(type, x, y) {
    canvas.dispatchEvent(
      Object.assign(new Event(type), { pointerId: 1, button: 0, clientX: x, clientY: y }),
    )
  }
  const game = useGame.getState
  for (const [kind, x, y, turns] of [
    ['cottage', 628, 607, 1],
    ['well', 744, 614, 0],
    ['forge', 862, 611, -1],
    ['farm', 637, 673, 0],
  ]) {
    game().choose(kind)
    pointer('pointerdown', x, y)
    pointer('pointerup', x, y)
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
  pointer('pointerdown', 646, 628)
  pointer('pointermove', 695, 636)
  pointer('pointermove', 745, 630)
  pointer('pointermove', 816, 638)
  pointer('pointerup', 846, 632)
  assert.equal(game().action.problem, '')
  assert.equal(game().world.roads.length, 0)
  game().confirm()
  const { roads, buildings } = game().world
  assert.equal(roads.length, 1)
  // Nearby touch samples can merge into one entrance waypoint.
  const indices = buildings.slice(0, 3).map((b) =>
    roads[0].points.findIndex((p) => distance(p, entrance(b, halfPath + 0.07)) < 0.01),
  )
  assert.equal(indices[0], 0)
  assert.ok(indices[0] < indices[1] && indices[1] < indices[2])
  assert.equal(indices[2], roads[0].points.length - 1)
  unbind()
})
