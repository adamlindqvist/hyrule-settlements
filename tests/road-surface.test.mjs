import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three'
import { roadSurface } from '../src/build/roadSurface.ts'
import { roadMesh } from '../src/build/roads.ts'
import { roadProfile } from '../src/build/planning.ts'
import { useGame } from '../src/store.ts'
import { bindInput } from '../src/input.ts'

const road = (id, width, ...points) => ({ id, kind: 'road', width, points })
const east = road('east', 1, { x: -7, z: -6 }, { x: 4, z: -6 })
const south = road('south', 2, { x: -2, z: -10 }, { x: -2, z: -2 })

function surface(t, roads) {
  const mesh = new Mesh(roadSurface(roads), new MeshBasicMaterial())
  t.after(() => {
    mesh.geometry.dispose()
    mesh.material.dispose()
  })
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  return (x, z) => {
    ray.ray.origin.set(x, 10, z)
    return ray.intersectObject(mesh, false)
  }
}

function checkDirt(hits) {
  assert.equal(hits.length, 1, 'one upward-facing triangle covers the sample')
  const { face, object } = hits[0]
  const colors = object.geometry.getAttribute('color')
  for (const index of [face.a, face.b, face.c]) assert.equal(colors.getX(index), 1)
}

test('junctions have no internal shoulders or stacked surfaces, even for coincident roads', (t) => {
  const hit = surface(t, [east, { ...east, id: 'copy' }, south])
  // Sample across each former edge in the interior, away from the four outer corners.
  for (const x of [-3.14, -2.01, -0.86]) checkDirt(hit(x, -6.007))
  for (const z of [-6.571, -6.007, -5.425]) checkDirt(hit(-2.01, z))
  assert.equal(hit(-5.01, -5.39).length, 0)
  assert.equal(hit(-0.81, -3.09).length, 0)
})

test('parallel strokes form a square with no lines between them, preserving nearby gaps', (t) => {
  const strips = [-7, -6, -5, -4, -2].map((z) => road(String(z), 1, { x: -7, z }, { x: 3, z }))
  const hit = surface(t, strips)
  for (const z of [-6.506, -5.501, -4.479]) checkDirt(hit(-4.017, z))
  assert.equal(hit(-4.017, -3.018).length, 0)
  const removed = surface(t, strips.filter((r) => r.id !== '-6'))
  assert.equal(removed(-4.017, -6.027).length, 0)
})

test('a bridge deck has no shared dirt surface across the river', (t) => {
  const bridge = road('crossing', 2, { x: 9, z: -6 }, { x: 25, z: -6 })
  const hit = surface(t, [bridge])
  const deck = roadProfile(bridge.points, bridge.width).filter((p) => p.deck !== null)
  assert.ok(deck.length > 10)
  assert.equal(hit(deck[Math.floor(deck.length / 2)].x, -6).length, 0)
  checkDirt(hit(10.03, -5.91))
})

test('repeated taps cycle through the individual roads in a crossing and remove just one', (t) => {
  globalThis.window = new EventTarget()
  const canvas = Object.assign(new EventTarget(), {
    clientWidth: 800, clientHeight: 800, style: {}, setPointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 800 }),
  })
  const camera = new PerspectiveCamera(55, 1, 0.25, 640)
  camera.position.set(-2, 10, -6)
  camera.rotation.x = -Math.PI / 2
  camera.updateMatrixWorld()
  const scene = new Scene()
  const game = useGame.getState
  const roads = [east, south]
  useGame.setState({ world: { ...game().world, roads } })
  for (const item of roads) {
    const mesh = new Mesh(roadMesh(item.points, item.width), [new MeshBasicMaterial({ visible: false })])
    mesh.userData.item = item
    scene.add(mesh)
    t.after(() => {
      mesh.geometry.dispose()
      mesh.material[0].dispose()
    })
  }
  const release = bindInput(canvas, camera, scene, new Set())
  t.after(() => {
    release()
    game().resetWorld()
    delete globalThis.window
  })
  function tap() {
    for (const type of ['pointerdown', 'pointerup']) {
      canvas.dispatchEvent(Object.assign(new Event(type), {
        pointerId: 1, button: 0, clientX: 400, clientY: 400,
      }))
    }
    return game().selection
  }
  const first = tap(), second = tap()
  assert.deepEqual(new Set([first, second]), new Set(roads))
  assert.equal(tap(), first)
  game().setRoadWidth(0.6)
  game().confirm()
  assert.equal(game().world.roads.find((r) => r.id === first.id).width, 0.6)
  assert.ok(game().world.roads.includes(second))
  game().undo()
  assert.equal(tap(), first)
  game().remove()
  assert.deepEqual(game().world.roads, [second])
  game().undo()
  assert.deepEqual(game().world.roads, roads)
})
