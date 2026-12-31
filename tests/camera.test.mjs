import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, DoubleSide, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from 'three'
import { modelGeometry } from '../src/build/models.ts'
import { emptyWorld, footing, overlap, overWater } from '../src/build/planning.ts'
import { bindInput, home, orbit, pan, reset, target, toggleOverhead, villageCentre, visitZora, zoom } from '../src/input.ts'
import { beacon, cameraFloor, northBluff, height, LIMIT, landscape, WORLD_SEED } from '../src/world/field.ts'
import { readSave } from '../src/save.ts'
import { useGame } from '../src/store.ts'
import { degree, limits, viewPose } from '../src/view.ts'

globalThis.window = new EventTarget()
const canvas = Object.assign(new EventTarget(), {
  clientWidth: 1180,
  clientHeight: 820,
  style: {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 1180, height: 820 }),
  setPointerCapture() {},
})
const camera = new PerspectiveCamera(55, 1180 / 820, 0.25, 640)
camera.position.set(-2, 14, 24)
camera.rotation.x = -0.4
camera.updateMatrixWorld()
const scene = new Scene()
const release = bindInput(canvas, camera, scene, new Set())
function pointer(type, id, x, y, button = 0, pointerType = 'mouse') {
  canvas.dispatchEvent(
    Object.assign(new Event('pointer' + type), { pointerId: id, clientX: x, clientY: y, button, pointerType }),
  )
}
function pair() {
  pointer('down', 1, 390, 400)
  pointer('down', 2, 790, 400)
}
afterEach(() => {
  window.dispatchEvent(new Event('blur'))
  useGame.getState().resetWorld()
  Object.assign(target, home)
})
test('pinch zooms with no residual rotation or tilt', () => {
  pair()
  pointer('move', 1, 290, 397)
  pointer('move', 2, 890, 404)
  assert.ok(target.distance < home.distance * 0.75)
  assert.equal(target.pitch, home.pitch)
  assert.equal(target.heading, home.heading)
})
test('twist rotates in place', () => {
  pair()
  pointer('move', 1, 590, 200)
  pointer('move', 2, 590, 600)
  assert.ok(Math.abs(target.heading - Math.PI / 2) < 0.05)
  assert.equal(target.pitch, home.pitch)
  assert.equal(target.distance, home.distance)
})
test('spreading two fingers with a little upward drift zooms without tilting', () => {
  pair()
  pointer('move', 1, 295, 377)
  pointer('move', 2, 885, 377)
  assert.ok(target.distance < home.distance * 0.75)
  assert.equal(target.pitch, home.pitch)
})
test('two fingers tilt without panning and can return smoothly to one finger', () => {
  pair()
  pointer('move', 1, 390, 260)
  pointer('move', 2, 790, 260)
  assert.ok(target.pitch > home.pitch)
  assert.equal(target.heading, home.heading)
  assert.equal(target.distance, home.distance)
  assert.equal(target.x, home.x)
  pointer('up', 2, 790, 260)
  pointer('move', 1, 510, 260)
  assert.ok(target.x < home.x)
  pointer('up', 1, 510, 260)
})
test('camera stays inside its limits and reset takes the short route to north', () => {
  pan(5000, 5000)
  zoom(200)
  orbit(2 * Math.PI + 0.2, 10)
  assert.equal(target.x, LIMIT)
  assert.equal(target.z, -LIMIT)
  assert.equal(target.pitch, Math.PI / 2)
  assert.equal(target.distance, limits.distance[1])
  reset()
  assert.deepEqual(target, { ...home, heading: Math.PI * 2 })
})
test('home finds the busiest part of the village and the bird button looks down and back', () => {
  assert.equal(villageCentre([]), undefined)
  const { x, z } = villageCentre([{ x: -80, z: 0 }, { x: 40, z: 40 }, { x: 50, z: 40 }])
  assert.deepEqual([x, z], [45, 40])
  const { pitch } = target
  toggleOverhead()
  assert.ok(target.pitch > 1.2)
  toggleOverhead()
  assert.equal(target.pitch, pitch)
})
test('going home keeps a road that is being drawn', () => {
  const game = useGame.getState
  game().choose('road')
  reset()
  assert.equal(game().action.mode, 'road')
  game().cancel()
})
for (const input of ['mouse', 'touch']) {
  test(`a ${input} tap closes the build menu while panning keeps it open`, () => {
    useGame.getState().setPaletteOpen(true)
    pointer('down', 1, 390, 400, 0, input)
    pointer('move', 1, 460, 400, 0, input)
    pointer('up', 1, 460, 400, 0, input)
    assert.equal(useGame.getState().paletteOpen, true)
    pointer('down', 2, 460, 400, 0, input)
    pointer('up', 2, 460, 400, 0, input)
    assert.equal(useGame.getState().paletteOpen, false)
  })
}
test('Escape closes the build menu and cancels any active tool', () => {
  globalThis.HTMLInputElement = class {}
  const game = useGame.getState
  for (const tool of [null, 'cottage', 'road', 'wall']) {
    game().setPaletteOpen(true)
    if (tool) game().choose(tool)
    window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Escape' }))
    assert.equal(game().paletteOpen, false)
    assert.equal(game().action.mode, 'explore')
  }
})
test('ending a gesture preserves selection, tapping empty ground clears it', () => {
  const tree = { id: 1, x: 2, z: 3, scale: 1, kind: 'Oak' }
  useGame.getState().select(tree)
  pair()
  pointer('up', 1, 390, 400)
  pointer('up', 2, 790, 400)
  assert.equal(useGame.getState().selection, tree)
  pointer('down', 1, 390, 400)
  pointer('up', 1, 390, 400)
  assert.equal(useGame.getState().selection, null)
})
test('camera stays clear of tall landmarks and hills', () => {
  const bluff = cameraFloor(northBluff.x, northBluff.z)
  assert.ok(bluff > 16 && bluff < 23)
  assert.ok(cameraFloor(beacon.x, beacon.z) > 27)
  assert.ok(cameraFloor(beacon.x, -LIMIT) < 4)
  for (let x = -140; x <= 140; x += 8) {
    for (let z = -140; z <= 140; z += 8) {
      assert.ok(cameraFloor(x, z) > Math.max(0, height(x, z)) + 0.89)
    }
  }
})
test('zoom across the full range keeps the manually chosen lens angle and framing', () => {
  const world = useGame.getState().world
  for (const degrees of [5, 15, 22.5, 45, 72, 90]) {
    const pitch = degrees * degree
    Object.assign(target, { pitch, heading: 1.32, fov: 43 })
    const original = viewPose(target, 1.7, world)
    for (const factor of [0.01, 2, 2, 2, 2, 2, 0.5, 0.4, 0.25]) {
      zoom(factor)
      const pose = viewPose(target, 1.7, world)
      assert.equal(pose.pitch, pitch)
      assert.equal(pose.heading, 1.32)
      assert.equal(target.fov, 43)
      assert.equal(pose.offset, original.offset)
      assert.ok(pose.y >= cameraFloor(pose.x, pose.z))
    }
  }
})
test('the eye clears a building and trees without tilting down', () => {
  const world = useGame.getState().world
  const v = { ...home, pitch: 5 * degree, distance: 5 }
  const z = v.z + 5 * Math.cos(v.pitch)
  const b = { id: 'home', kind: 'manor', x: v.x, z, rotation: 0 }
  const aboveHouse = viewPose(v, 1.7, { ...world, buildings: [b] })
  assert.ok(aboveHouse.y > footing(b).top + 6.4)
  assert.equal(aboveHouse.pitch, v.pitch)
  const tree = { x: -11, z: -9 }
  const aboveTree = viewPose({ ...v, x: tree.x, z: tree.z - 5 * Math.cos(v.pitch) }, 1.7, world)
  assert.ok(aboveTree.y > height(tree.x, tree.z) + 5)
  assert.equal(aboveTree.pitch, v.pitch)
})
test('a close orbit clears the castle spire and drops back down over the gatehouse', () => {
  const b = { id: 'keep', kind: 'castle', x: -6, z: -10, rotation: Math.PI / 2 }
  const world = { ...useGame.getState().world, buildings: [b] }
  const pitch = 5 * degree
  const above = (offset, elevation) => viewPose({
    ...home, pitch, distance: 5, x: b.x + offset, z: b.z - 5 * Math.cos(pitch),
  }, elevation, world).y
  const floor = footing(b).top
  assert.ok(above(-2.82, floor + 12) > floor + 15)
  const gate = above(5.1, floor)
  assert.ok(gate > floor + 4.2 && gate < floor + 6)
})
test('an asymmetric pinch cannot drag the tilt with it', () => {
  pair()
  pointer('move', 1, 270, 240)
  pointer('move', 2, 805, 378)
  assert.ok(target.distance < home.distance)
  assert.equal(target.pitch, home.pitch)
})
test('forest and rocks are repeatable for the same seed', () => {
  const scene = landscape(WORLD_SEED)
  assert.ok(scene.length > 100)
  assert.deepEqual(scene, landscape(WORLD_SEED))
  assert.notDeepEqual(scene, landscape(WORLD_SEED + 1))
})
function previewCottage(t) {
  const game = useGame.getState
  game().choose('cottage')
  game().position(home)
  const start = game().action.preview
  const model = new Mesh(modelGeometry(start.kind), new MeshBasicMaterial({ side: DoubleSide }))
  model.name = 'placement'
  model.position.set(start.x, footing(start).top - 0.1, start.z)
  scene.add(model)
  model.updateMatrixWorld()
  t.after(() => {
    scene.remove(model)
    model.geometry.dispose()
    model.material.dispose()
  })
  return start
}
test('a terrain tap leaves the preview in place and a terrain drag pans across the model', (t) => {
  const start = previewCottage(t)
  pointer('down', 1, 330, 365)
  pointer('up', 1, 330, 365)
  assert.equal(useGame.getState().action.preview, start)
  assert.deepEqual(target, home)
  pointer('down', 1, 450, 365)
  pointer('move', 1, 590, 365)
  pointer('move', 1, 635, 365)
  pointer('up', 1, 635, 365)
  assert.ok(target.x < home.x)
  assert.equal(useGame.getState().action.preview, start)
})
test('dragging scenery in front of the preview pans instead of grabbing through it', (t) => {
  const start = previewCottage(t)
  const obstacle = new Mesh(new BoxGeometry(4, 6, 4))
  obstacle.position.set(-2, 6, 3)
  obstacle.userData.item = { kind: 'Oak' }
  scene.add(obstacle)
  obstacle.updateMatrixWorld()
  t.after(() => {
    scene.remove(obstacle)
    obstacle.geometry.dispose()
    obstacle.material.dispose()
  })
  pointer('down', 1, 590, 365)
  pointer('move', 1, 680, 365)
  pointer('up', 1, 680, 365)
  assert.ok(target.x < home.x)
  assert.equal(useGame.getState().action.preview, start)
})
test('dragging a free preview builds on release and later pinches leave it in place', (t) => {
  const game = useGame.getState
  const start = previewCottage(t)
  pointer('down', 1, 590, 365)
  pointer('move', 1, 625, 365)
  pointer('move', 1, 680, 365)
  const dragged = game().action.preview
  assert.ok(dragged.x > start.x + 3)
  assert.equal(game().world.buildings.length, 0)
  pointer('up', 1, 680, 365)
  assert.equal(game().action.mode, 'explore')
  assert.equal(game().world.buildings[0].x, dragged.x)
  assert.deepEqual(target, home)
  pair()
  pointer('move', 1, 340, 390)
  pointer('move', 2, 840, 410)
  pointer('up', 1, 340, 390)
  pointer('move', 2, 845, 413)
  pointer('up', 2, 845, 413)
  assert.ok(target.distance < home.distance)
  assert.equal(game().world.buildings[0].x, dragged.x)
  assert.equal(game().world.buildings.length, 1)
})

function builtCottage(t) {
  previewCottage(t)
  const game = useGame.getState
  game().confirm()
  const house = game().world.buildings[0]
  const model = scene.getObjectByName('placement')
  model.name = 'house'
  model.userData.item = house
  return house
}

test('drag a built house directly, show a preview, then commit a single undoable move', (t) => {
  const game = useGame.getState
  const house = builtCottage(t)
  pointer('down', 1, 590, 365)
  pointer('move', 1, 680, 365)
  assert.equal(game().action.moving, house.id)
  assert.equal(game().action.dragging, true)
  assert.ok(game().action.preview.x > house.x + 3)
  assert.equal(game().world.buildings[0], house)
  pointer('up', 1, 690, 365)
  assert.equal(game().action.mode, 'explore')
  assert.equal(game().world.buildings.length, 1)
  assert.equal(game().world.buildings[0].id, house.id)
  assert.ok(game().world.buildings[0].x > house.x + 3)
  assert.equal(game().history.length, 2)
  assert.deepEqual(target, home)
  game().undo()
  assert.equal(game().world.buildings[0], house)
})
test('a wobbly tap selects the house and the menu turns it in place in quarter turns', (t) => {
  const game = useGame.getState
  const house = builtCottage(t)
  pointer('down', 1, 590, 365, 0, 'touch')
  pointer('move', 1, 596, 365, 0, 'touch')
  pointer('up', 1, 596, 365, 0, 'touch')
  assert.equal(game().selection, house)
  assert.equal(game().history.length, 1)
  for (let i = 1; i <= 2; i++) {
    assert.equal(game().turnSelected(), '')
    assert.deepEqual(game().selection, { ...house, rotation: house.rotation + i * Math.PI / 2 })
    assert.equal(game().selection, game().world.buildings[0])
  }
  game().undo()
  assert.equal(game().world.buildings[0].rotation, house.rotation + Math.PI / 2)
})
test('an interrupted or invalid move always restores the original house', (t) => {
  const game = useGame.getState
  const house = builtCottage(t)
  for (const reason of ['cancel', 'pinch', 'blur', 'sky', 'outside', 'water']) {
    pointer('down', 1, 590, 365)
    pointer('move', 1, 680, 365)
    assert.equal(game().action.moving, house.id)
    if (reason === 'cancel') pointer('cancel', 1, 680, 365)
    if (reason === 'pinch') {
      pointer('down', 2, 790, 410)
      pointer('up', 2, 790, 410)
    }
    if (reason === 'blur') window.dispatchEvent(new Event('blur'))
    if (reason === 'sky') pointer('up', 1, 680, 0)
    if (reason === 'outside') pointer('up', 1, -1, 365)
    if (reason === 'water') {
      pointer('move', 1, 1080, 365)
      assert.match(game().action.problem, /fast mark/)
      pointer('up', 1, 1080, 365)
    }
    pointer('up', 1, 680, 365)
    assert.equal(game().world.buildings[0], house)
    assert.equal(game().history.length, 1)
    assert.equal(game().action.mode, 'explore')
  }
})
// Simulate a pointerdown bubbling from a toolbar thumbnail. The canvas
// captures that same pointer for the remainder of the gesture.
function grabThumbnail(kind) {
  const tray = {
    getBoundingClientRect: () => ({ left: 220, right: 960, top: 690, bottom: 800 }),
  }
  const button = { dataset: { building: kind }, closest: () => tray }
  const event = Object.assign(new Event('pointerdown'), {
    button: 0,
    pointerId: 1,
    clientX: 350,
    clientY: 750,
  })
  Object.defineProperty(event, 'target', { value: { closest: () => button } })
  window.dispatchEvent(event)
}
test('drag from a thumbnail previews while held and builds on release', () => {
  const game = useGame.getState
  grabThumbnail('cottage')
  pointer('move', 1, 565, 410)
  const start = game().action.preview
  assert.equal(start.kind, 'cottage')
  assert.equal(game().world.buildings.length, 0)
  pointer('move', 1, 610, 410)
  assert.ok(game().action.preview.x > start.x)
  pointer('up', 1, 620, 410)
  assert.deepEqual(target, home)
  assert.equal(game().action.mode, 'explore')
  assert.equal(game().history.length, 1)
  assert.equal(game().world.buildings.length, 1)
  grabThumbnail('well')
  pointer('move', 1, 620, 410)
  assert.equal(game().action.problem, '')
  const well = game().action.preview
  assert.ok(!overlap(well, game().world.buildings[0]))
  pointer('up', 1, 620, 410)
  assert.equal(game().world.buildings.length, 2)
  assert.deepEqual(game().world.buildings[1], { ...well, id: game().world.buildings[1].id })
})
test('houses in Zora are dragged out over the water, moved and dropped like those in the village', () => {
  const game = useGame.getState
  const original = camera.clone()
  const house = new Mesh(new BoxGeometry(4, 4, 4), new MeshBasicMaterial())
  visitZora()
  camera.position.set(36, 40, 18)
  camera.rotation.set(-Math.PI / 2, 0, 0)
  camera.updateMatrixWorld()
  const before = game().zora.buildings.length
  try {
    grabThumbnail('shellHouse')
    pointer('move', 1, 590, 410)
    assert.equal(game().action.preview.kind, 'shellHouse')
    assert.equal(game().action.problem, '')
    assert.ok(overWater(game().action.preview))
    pointer('up', 1, 590, 410)
    assert.equal(game().zora.buildings.length, before + 1)
    assert.equal(game().action.mode, 'explore')
    grabThumbnail('fishPool')
    pointer('move', 1, 590, 410)
    pointer('cancel', 1, 590, 320)
    assert.equal(game().action.mode, 'explore')
    assert.equal(game().zoraHistory.length, 1)
    const built = game().zora.buildings.at(-1)
    house.userData.item = built
    house.position.set(built.x, 3.7, built.z)
    house.updateMatrixWorld()
    scene.add(house)
    pointer('down', 1, 590, 410)
    pointer('move', 1, 700, 410)
    assert.equal(game().action.moving, built.id)
    pointer('up', 1, 700, 410)
    assert.equal(game().zora.buildings.length, before + 1)
    assert.ok(game().zora.buildings.at(-1).x > built.x + 2)
  } finally {
    scene.remove(house)
    house.geometry.dispose()
    house.material.dispose()
    camera.copy(original)
    useGame.getState().resetWorld()
  }
})

test('dropping on the palette, in the sky or losing touch cancels the draft', () => {
  const game = useGame.getState
  for (const [event, y] of [
    ['up', 730],
    ['up', 0],
    ['cancel', 410],
  ]) {
    grabThumbnail('farm')
    pointer('move', 1, 590, 410)
    assert.ok(game().action.preview)
    pointer(event, 1, 590, y)
    assert.equal(game().action.mode, 'explore')
    assert.equal(game().history.length, 0)
  }
})
test('a second tap on the cottage thumbnail puts the preview beside the first house', () => {
  const game = useGame.getState
  grabThumbnail('cottage')
  pointer('up', 1, 350, 750)
  game().confirm()
  const first = game().world.buildings[0]
  grabThumbnail('cottage')
  pointer('up', 1, 350, 750)
  const { preview, problem } = game().action
  assert.equal(problem, '')
  assert.equal(preview.z, first.z)
  assert.ok(!overlap(first, preview))
  assert.equal(game().world.buildings.length, 1)
  game().cancel()
  assert.deepEqual(game().world.buildings, [first])
})
test('a short tap previews at focus and pinching during a drag cancels the drop', () => {
  const game = useGame.getState
  grabThumbnail('well')
  pointer('up', 1, 350, 750)
  assert.deepEqual(game().action.raw, { x: target.x, z: target.z })
  grabThumbnail('forge')
  pointer('move', 1, 590, 410)
  assert.ok(game().action.preview)
  pointer('down', 2, 790, 410)
  pointer('move', 1, 440, 410)
  pointer('up', 2, 790, 410)
  pointer('up', 1, 440, 410)
  assert.ok(target.distance < home.distance)
  assert.equal(game().action.mode, 'explore')
  assert.equal(game().history.length, 0)
})
test('roads follow a continuous drag, ignore taps and snap to the last release', () => {
  const game = useGame.getState
  game().choose('road')
  pointer('down', 1, 500, 400)
  pointer('up', 1, 500, 400)
  assert.deepEqual(game().action.points, [])
  pointer('down', 1, 500, 400)
  for (let x = 501; x <= 680; x++) pointer('move', 1, x, 400 + 40 * Math.sin((x - 500) / 57))
  const points = game().action.points
  assert.ok(points.length > 3 && points.length < 30)
  assert.ok(points.some((p) => p.z > points[0].z + 1))
  pointer('up', 1, 700, 400)
  assert.ok(game().action.completed[0].at(-1).x > points.at(-1).x)
  const first = game().action.completed[0]
  pointer('down', 1, 700, 400)
  pointer('move', 1, 750, 400)
  pointer('up', 1, 750, 400)
  const [original, next] = game().action.completed
  assert.equal(original, first)
  assert.ok(Math.hypot(next[0].x - first.at(-1).x, next[0].z - first.at(-1).z) < 0.001)
  assert.ok(next.length >= 2)
  assert.deepEqual(target, home)
  assert.equal(game().world.roads.length, 0)
})

test('interrupted road strokes restore the previous preview', () => {
  const game = useGame.getState
  game().choose('road')
  pointer('down', 1, 500, 400)
  pointer('move', 1, 600, 400)
  pointer('up', 1, 600, 400)
  const preview = game().action
  for (const reason of ['cancel', 'pinch', 'blur']) {
    pointer('down', 1, 550, 420)
    pointer('move', 1, 680, 440)
    assert.notEqual(game().action, preview)
    if (reason === 'cancel') pointer('cancel', 1, 680, 440)
    if (reason === 'blur') window.dispatchEvent(new Event('blur'))
    if (reason === 'pinch') {
      pointer('down', 2, 790, 410)
      pointer('up', 2, 790, 410)
      pointer('up', 1, 680, 440)
    }
    assert.equal(game().action, preview)
  }
})

for (const tool of ['wall', 'road']) {
  test(tool + ' pans with two fingers without tilting or editing the stroke', () => {
    const game = useGame.getState
    game().choose(tool)
    pointer('down', 1, 500, 400)
    pointer('move', 1, 590, 400)
    pointer('up', 1, 590, 400)
    const preview = game().action
    pair()
    for (let d = 10; d <= 100; d += 10) {
      pointer('move', 1, 390 + d, 400 - d)
      pointer('move', 2, 790 + d, 400 - d)
    }
    assert.ok(target.x < home.x)
    assert.ok(target.z > home.z)
    assert.equal(target.pitch, home.pitch)
    assert.equal(target.distance, home.distance)
    assert.equal(target.heading, home.heading)
    const view = { ...target }
    pointer('up', 1, 490, 300)
    pointer('move', 2, 905, 280)
    pointer('up', 2, 905, 280)
    assert.deepEqual(target, view)
    assert.equal(game().action, preview)
  })

  test(tool + ' keeps pinch and twist separate from panning', () => {
    useGame.getState().choose(tool)
    pair()
    pointer('move', 1, 290, 350)
    pointer('move', 2, 890, 450)
    assert.ok(target.distance < home.distance)
    assert.ok(Math.abs(target.heading) > 0.1)
    assert.equal(target.pitch, home.pitch)
    assert.equal(target.x, home.x)
    assert.equal(target.z, home.z)
    assert.deepEqual(useGame.getState().action.points, [])
  })

  test(tool + ' keeps each release as an undo step and can branch after undo', () => {
    const game = useGame.getState
    game().choose(tool)
    function stroke(x, end) {
      pointer('down', 1, x, 400)
      for (let i = x + 5; i < end; i += 5) pointer('move', 1, i, 400)
      pointer('up', 1, end, 400)
      return game().action.completed
    }
    function undo() {
      window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyZ', ctrlKey: true }))
    }
    globalThis.HTMLInputElement = class {}
    const first = stroke(490, 550)
    const second = stroke(650, 710)
    const third = stroke(710, 770)
    assert.ok(second[1][0].x > first[0].at(-1).x + 1)
    assert.ok(Math.abs(third[2][0].x - second[1].at(-1).x) < 0.001)
    assert.ok(third.length > second.length && second.length > first.length)
    assert.deepEqual(third.slice(0, second.length), second)
    undo()
    assert.deepEqual(game().action.completed, second)
    undo()
    assert.deepEqual(game().action.completed, first)
    const revised = stroke(550, 580)
    assert.notDeepEqual(revised, second)
    undo()
    assert.deepEqual(game().action.completed, first)
    undo()
    assert.deepEqual(game().action.completed, [])
    assert.equal(game().action.mode, tool)
    assert.equal(game().history.length, 0)
  })
}

test('aiming casts only on a tap, never on a drag, pinch or interrupted touch', t => {
  const casts = []
  useGame.setState({ aimPower: 'lightning', castPower: (...args) => casts.push(args) })
  t.after(() => useGame.setState({ aimPower: null, castPower: null }))
  pointer('down', 1, 200, 300)
  pointer('move', 1, 400, 300)
  pointer('up', 1, 400, 300)
  assert.notEqual(target.x, home.x)
  pair()
  pointer('move', 2, 900, 400)
  pointer('up', 1, 390, 400)
  pointer('up', 2, 900, 400)
  pointer('down', 1, 200, 300)
  pointer('cancel', 1, 200, 300)
  assert.deepEqual(casts, [])
  pointer('down', 1, 200, 300, 0, 'touch')
  pointer('up', 1, 201, 301, 0, 'touch')
  assert.deepEqual(casts, [['lightning', 201, 301]])
})

test('cleanup detaches wheel handlers', () => {
  release()
  canvas.dispatchEvent(Object.assign(new Event('wheel'), { deltaY: 127 }))
  assert.deepEqual(target, home)
})

test('Zora Domain is reachable and saved in both orientations without expanding village plots', () => {
  const world = emptyWorld()
  try {
    for (const aspect of [430 / 932, 1440 / 900]) {
      visitZora(aspect)
      assert.ok(Math.abs(target.x) < LIMIT && Math.abs(target.z) < LIMIT)
      const save = { version: 3, activeMap: 'zora', world, history: [], camera: target, snap: true }
      window.localStorage = { getItem: () => JSON.stringify(save) }
      assert.deepEqual(readSave().camera, target)
      // A view of the old lake, east of the meadow, opens the new landscape instead.
      const old = { ...save, version: 2, camera: { ...target, x: 126, z: 0 } }
      window.localStorage = { getItem: () => JSON.stringify(old) }
      assert.equal(readSave().activeMap, 'zora')
      assert.ok(Math.abs(readSave().camera.x) < LIMIT)
      useGame.getState().resetWorld()
      assert.equal(target.x, home.x)
      assert.equal(target.z, home.z)
      assert.equal(Math.cos(target.heading), 1)
    }
  } finally {
    delete window.localStorage
  }
})
