import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three'
import { emptyWorld } from '../src/build/planning.ts'
import { bindInput, home, pan, reset, target, visitGoron } from '../src/input.ts'
import { goronFigures } from '../src/life/goronFigures.ts'
import { goronResidents } from '../src/life/goronRoutines.ts'
import { goronBuilding } from '../src/build/goronModels.ts'
import { facing, goronKinds, goronPlacement, goronProblem, goronSpots, localPoint, readGoronPlots, starterPlots, terraceAt } from '../src/build/goronPlots.ts'
import { onConstruction, onDemolition, useGame } from '../src/store.ts'
import { arrival } from '../src/maps.ts'
import { readSave } from '../src/save.ts'
import { goron, LIMIT, northLimit } from '../src/world/field.ts'
import { bridgeZ, climb, hearth, levels } from '../src/world/goronLayout.ts'
import { goronModel } from '../src/world/goronModel.ts'

const legacy = [...Array(6).fill('rockHouse'), 'stoneMine', 'ironMine', 'lavaForge', 'mineRail']
const full = readGoronPlots(legacy)
const gorons = goronResidents(full)
const model = goronModel(),
  figures = goronFigures(),
  world = emptyWorld()
after(() => {
  for (const geo of [...Object.values(model), ...Object.values(figures)]) geo.dispose()
})

test('the pass extends the camera only at Goron and saves its view', () => {
  try {
    visitGoron(1.6)
    assert.ok(target.z < -LIMIT && Math.abs(target.x - goron.x) < 4)
    const save = { version: 2, world, history: [], camera: { ...target }, snap: true }
    globalThis.window = { localStorage: { getItem: () => JSON.stringify(save) } }
    assert.deepEqual(readSave().camera, target)
    pan(0, 1000)
    assert.equal(target.z, northLimit(target.x))
    save.camera.x = 0
    assert.deepEqual(readSave().camera, home)
    reset()
    assert.equal(target.z, save.camera.z)
    useGame.getState().resetWorld()
    assert.equal(target.z, home.z)
  } finally {
    delete globalThis.window
    Object.assign(target, home)
  }
})

test('city and figure geometry is finite and stays outside the building area', () => {
  for (const geo of [...Object.values(model), ...Object.values(figures)]) {
    for (const key of ['position', 'normal', 'color']) {
      const values = geo.getAttribute(key).array
      assert.ok(values.length && values.every(Number.isFinite))
    }
  }
  for (const geo of Object.values(model)) {
    geo.computeBoundingBox()
    assert.ok(geo.boundingBox.max.z + goron.z < -LIMIT)
  }
})

test('bridge ends, stair landings and paving by the fire have distinct surface depths', () => {
  const mesh = new Mesh(model.city, new MeshBasicMaterial({ side: DoubleSide }))
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const check = (x, z, floor) => {
    ray.ray.origin.set(x, floor + 1, z)
    const [top, below] = ray.intersectObject(mesh)
    assert.ok(top && Math.abs(top.point.y - floor) < 0.1, `Missing surface at ${x}, ${z}`)
    assert.ok(!below || below.distance - top.distance > 0.02, `Overlapping surfaces at ${x}, ${z}`)
    return top.point.y
  }
  try {
    for (const x of [17.1, 27.2]) check(x, bridgeZ - 0.1, goron.middle)
    const square = check(0.31, 14.2, goron.plaza)
    const landing = check(0.31, 16.8, square - 0.3)
    check(0.31, 17.2, landing - 0.3)
    for (const { to } of levels) {
      const [x, y, z] = climb(to - 0.06, true)
      check(x, z, y)
    }
    for (const [x, z] of [[1.61, 7.13], [-2.24, 8.8], [4.05, 5.26], [-3.9, 8.74]])
      check(x, z, goron.plaza)
  } finally {
    mesh.material.dispose()
  }
})

test('residents follow the physical stairs, ramp, plaza, homes and bridge throughout each routine', () => {
  const mesh = new Mesh(model.city, new MeshBasicMaterial({ side: DoubleSide }))
  const buildings = full.map((plot, site) => {
    const { shell, glow } = goronBuilding(plot.kind, site, terraceAt(plot) < goron.upper)
    glow?.dispose()
    const building = new Mesh(shell, mesh.material)
    building.position.set(plot.x, terraceAt(plot), plot.z)
    building.rotation.y = facing(plot)
    building.updateMatrixWorld()
    return building
  })
  const surfaces = [mesh, ...buildings]
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 1.93)
  const activities = new Set()
  for (const [i, resident] of gorons.entries()) {
    let last = resident.pose(0)
    for (let t = 0; t <= resident.duration + 0.2; t += 0.2) {
      const p = resident.pose(t)
      activities.add(p.action)
      assert.ok(Math.hypot(p.x - last.x, p.z - last.z, p.y - last.y) < 1.4)
      last = p
      if (!p.visible) continue
      const clearance = Math.hypot(p.x - hearth[0], p.z - hearth[2]) - resident.size * 0.8
      assert.ok(clearance > 1.3, 'Resident ' + i + ' touches the fire ring at ' + t)
      // Start above the torso to catch lower roofs poking through a higher path.
      ray.ray.origin.set(p.x, p.y + 1.66, p.z)
      const hits = ray.intersectObjects(surfaces, false)
      assert.ok(hits.some(hit => hit.point.y <= p.y + 0.28), 'No ground below resident ' + i + ' at ' + t)
      if (p.action !== 'home')
        assert.ok(hits[0].point.y <= p.y + 0.36, 'Obstruction on route ' + i + ' at ' + t)
    }
  }
  for (const building of buildings) building.geometry.dispose()
  mesh.material.dispose()
  for (const action of ['walk', 'run', 'roll', 'carry', 'talk', 'sit', 'smith', 'home'])
    assert.ok(activities.has(action))
})

test('residents use only the amenities that are currently built', () => {
  const actions = plots => new Set(goronResidents(plots).flatMap(resident =>
    Array.from({ length: Math.ceil(resident.duration) }, (_, t) => resident.pose(t).action)))
  const start = actions(starterPlots)
  for (const activity of ['smith', 'carry', 'bathe', 'train']) assert.ok(!start.has(activity))
  const mixed = full.with(1, { ...full[1], kind: 'guardHall' }).with(2, { ...full[2], kind: 'hotSpring' })
  const town = actions(mixed)
  for (const activity of ['home', 'smith', 'carry', 'bathe', 'train']) assert.ok(town.has(activity))
})

test('workers, runners and rolling residents have room to pass one another', () => {
  for (let t = 0; t < 360; t += 0.1) {
    const poses = gorons.map((resident) => resident.pose(t))
    for (const [i, p] of poses.entries())
      for (let j = i + 1; j < poses.length; j++) {
        const q = poses[j]
        if (!p.visible || !q.visible) continue
        const gap = Math.hypot(p.x - q.x, p.z - q.z, p.y - q.y)
        assert.ok(
          gap > (gorons[i].size + gorons[j].size) * 0.66,
          'Residents ' + i + ' and ' + j + ' overlap at ' + t,
        )
      }
  }
})

test('Gorons keep a measured pace through bends and pause between runs', () => {
  const limits = { walk: 1, carry: 0.8, run: 1.9, roll: 3 }
  for (const resident of gorons) {
    const actions = new Set()
    let last = resident.pose(0)
    for (let t = 0.1; t < resident.duration; t += 0.1) {
      const p = resident.pose(t)
      actions.add(p.action)
      if (p.action === last.action && p.action in limits) {
        const speed = 10 * Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z)
        assert.ok(speed <= limits[p.action], p.action + ' exceeded its speed on a curve')
      }
      last = p
    }
    if (actions.has('run') || actions.has('roll')) assert.ok(actions.has('rest'))
  }
})

test('gold markers offer valid, unoccupied spots and match the final drop on every terrace', () => {
  for (const kind of goronKinds) {
    const spots = goronSpots([], kind)
    assert.equal(new Set(spots.map(terraceAt)).size, 3)
    for (const spot of spots) {
      const near = { ...spot, x: spot.x + 0.4, z: spot.z - 0.15 }
      assert.deepEqual(goronPlacement([], near), { preview: spot, problem: '' })
      assert.ok(goronPlacement([spot], near).problem)
      assert.deepEqual(goronPlacement([spot], near, 0).preview, spot)
      assert.deepEqual(readGoronPlots([spot]), [spot])
    }
  }
})

test('the hot spring pool and canopy clear the rock face and rest on the selected terrace', () => {
  const mesh = new Mesh(model.city, new MeshBasicMaterial({ side: DoubleSide }))
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 3.8)
  const migrated = readGoronPlots([{ kind: 'hotSpring', x: 0.3, z: -12.56 }])
  assert.equal(migrated[0].x, 0)
  for (const spot of goronSpots([], 'hotSpring')) {
    for (let i = -4; i <= 4; i++) {
      const fraction = i / 4
      const rim = 2.22 * Math.sqrt(1 - fraction ** 2)
      for (const [x, z] of [[fraction * 2.75, -0.72], [fraction * 2.22, -0.13 - rim], [fraction * 2.22, -0.13 + rim]]) {
        const [u, y, v] = localPoint(spot, x, z)
        ray.ray.origin.set(u, y + 3.6, v)
        const floor = ray.intersectObject(mesh)[0]?.point.y
        assert.ok(Math.abs(floor - y) < 0.2, 'Obstruction or missing floor at ' + [u, y, v])
      }
    }
  }
  mesh.material.dispose()
})

test('Goron smoke fires once per build or demolition and never on previews, moves or undo', t => {
  const game = useGame.getState()
  game.resetWorld()
  const events = []
  const removals = []
  t.after(onConstruction(plot => events.push(plot)))
  t.after(onDemolition(items => removals.push(items)))
  t.after(game.resetWorld)
  for (const kind of goronKinds) {
    game.resetWorld()
    visitGoron()
    events.length = 0
    removals.length = 0
    game.choose(kind)
    game.position({ x: goron.x, z: goron.z + 4 })
    game.confirm()
    assert.equal(events.length, 0)
    game.position({ x: goron.x + full[1].x, z: goron.z + full[1].z })
    const preview = useGame.getState().action.preview
    assert.equal(events.length, 0)
    game.confirm()
    assert.equal(events[0], preview)
    assert.equal(events[0], useGame.getState().world.goronPlots[1])
    game.moveGoron(1)
    game.position({ x: goron.x + full[3].x, z: goron.z + full[3].z })
    game.confirm()
    const moved = useGame.getState().world.goronPlots[1]
    assert.notEqual(moved, preview)
    assert.equal(removals.length, 0)
    game.selectGoron(1)
    game.remove()
    assert.deepEqual(removals, [[moved]])
    game.undo()
    game.resetWorld()
    assert.equal(removals.length, 1)
    assert.equal(events.length, 1)
  }
})

test('magnetic placement preserves the preview, rejects obstacles and supports moving, removing and undo', () => {
  const game = useGame.getState()
  const current = () => useGame.getState().world.goronPlots ?? starterPlots
  game.resetWorld()
  visitGoron()
  try {
    assert.deepEqual(current().map(b => b.kind), ['rockHouse'])
    const count = goronResidents(current()).length
    game.choose('rockHouse')
    for (const [x, z] of [[0, 4], [22, bridgeZ], [1, -18], [-6.4, -4.6], [0, 32], [-13, -1.5]]) {
      game.position({ x: goron.x + x, z: goron.z + z })
      assert.ok(useGame.getState().action.problem)
      game.confirm()
      assert.equal(useGame.getState().goronHistory.length, 0)
    }
    game.position({ x: goron.x - 18.241, z: goron.z + 3.728 })
    game.confirm()
    const first = current()[1]
    assert.deepEqual(first, full[1])
    assert.equal(goronResidents(current()).length, count + 1)
    game.moveGoron(1)
    game.position({ x: goron.x + 2.718, z: goron.z - 10.37 })
    game.confirm()
    assert.deepEqual(current()[1], full[3])
    game.selectGoron(1)
    game.remove()
    assert.equal(goronResidents(current()).length, count)
    game.undo()
    assert.equal(current().length, 2)
    game.undo()
    assert.deepEqual(current()[1], first)
    game.undo()
    assert.equal(current(), starterPlots)
    game.selectGoron(0)
    game.remove()
    assert.equal(current().length, 0)
    game.resetWorld()
    assert.equal(current(), starterPlots)
  } finally { game.resetWorld() }
})

test('all six tools snap on different levels and leave the parked cart alone', () => {
  const game = useGame.getState()
  try {
    assert.equal(goronKinds.length, 6)
    assert.ok(!goronKinds.includes('mineRail'))
    game.resetWorld()
    visitGoron()
    for (const [i, kind] of goronKinds.entries()) {
      const { x, z } = full[i + 1]
      assert.equal(goronProblem([], { ...full[3], kind }), '')
      game.choose(kind)
      game.position({ x: goron.x + x, z: goron.z + z })
      game.confirm()
      assert.equal(useGame.getState().world.goronPlots[i + 1].kind, kind)
    }
    assert.deepEqual(useGame.getState().world.buildings, [])
  } finally { game.resetWorld() }
})

test('dragging a home between levels keeps the original grip and cancelling preserves the original', t => {
  globalThis.window = new EventTarget()
  const canvas = Object.assign(new EventTarget(), {
    clientWidth: 1200, clientHeight: 800, style: {}, setPointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 800 }),
  })
  const camera = new PerspectiveCamera(50, 1.5, 0.25, 640)
  camera.position.set(goron.x, 36, goron.z + 41)
  camera.lookAt(goron.x, goron.middle, goron.z)
  camera.updateMatrixWorld()
  const scene = new Scene()
  const { shell, glow } = goronBuilding('rockHouse', 0)
  const house = new Mesh(shell, new MeshBasicMaterial({ side: DoubleSide }))
  house.position.set(full[0].x, terraceAt(full[0]), full[0].z).add(new Vector3(goron.x, 0, goron.z))
  house.rotation.y = facing(full[0])
  house.userData.goronSite = 0
  scene.add(house)
  scene.updateMatrixWorld()
  const release = bindInput(canvas, camera, scene, new Set())
  t.after(() => {
    release()
    shell.dispose()
    glow?.dispose()
    house.material.dispose()
    useGame.getState().resetWorld()
    delete globalThis.window
  })
  visitGoron(1.5)
  function pointer(type, site) {
    const { x, z } = full[site], y = terraceAt(full[site])
    const p = new Vector3(x + goron.x, y + 1.4, z + goron.z).project(camera)
    canvas.dispatchEvent(Object.assign(new Event('pointer' + type), {
      pointerId: 1, pointerType: 'touch', button: 0, clientX: 600 * (1 + p.x), clientY: 400 * (1 - p.y),
    }))
  }
  for (const end of ['cancel', 'up']) {
    pointer('down', 0)
    pointer('move', 5)
    assert.equal(useGame.getState().action.problem, '')
    pointer(end, 5)
    const plots = useGame.getState().world.goronPlots ?? starterPlots
    assert.equal(plots.length, 1)
    assert.ok(Math.abs(plots[0].x - full[end === 'cancel' ? 0 : 5].x) < 0.1)
  }
  // Start at the toolbar, just like a real pointer captured by the canvas.
  const tray = { getBoundingClientRect: () => ({ left: 200, top: 710, right: 1000, bottom: 800 }) }
  window.closest = () => ({ dataset: { building: 'ironMine' }, closest: () => tray })
  const drag = (target, x, y, z) => {
    const p = new Vector3(x + goron.x, y, z + goron.z).project(camera)
    const event = (type, clientX, clientY) => Object.assign(new Event(type), {
      pointerId: 2, pointerType: 'mouse', button: 0, clientX, clientY,
    })
    window.dispatchEvent(event('pointerdown', 560, 745))
    canvas.dispatchEvent(event('pointermove', 600 * (1 + p.x), 400 * (1 - p.y)))
    assert.equal(!!useGame.getState().action.problem, target === 'blocked')
    canvas.dispatchEvent(event('pointerup', 600 * (1 + p.x), 400 * (1 - p.y)))
  }
  drag('blocked', 0, goron.plaza, 4)
  assert.equal(useGame.getState().world.goronPlots.length, 1)
  drag('valid', -8.231, goron.middle, -9.93)
  const mine = useGame.getState().world.goronPlots[1]
  assert.equal(mine.kind, 'ironMine')
  assert.deepEqual(mine, { ...full[2], kind: 'ironMine' })
})

test('all terrace models are finite and Goron saves include the plots and undo snapshots', () => {
  for (const embedded of [false, true]) {
    for (const kind of goronKinds) {
      const { shell, glow } = goronBuilding(kind, 0, embedded)
      for (const geo of [shell, glow]) {
        if (!geo) continue
        assert.ok(geo.attributes.position.count > 0)
        for (const attr of Object.values(geo.attributes)) assert.ok(attr.array.every(Number.isFinite))
        geo.dispose()
      }
    }
  }
  const save = { version: 2, world: { ...world, goronPlots: full }, history: [world, { ...world, goronPlots: starterPlots }], camera: home, snap: true }
  globalThis.window = { localStorage: { getItem: () => JSON.stringify(save) } }
  try {
    const loaded = readSave()
    assert.deepEqual(loaded.world.goronPlots, full)
    assert.deepEqual(loaded.goronHistory[1], starterPlots)
    assert.equal(loaded.goronHistory[0], null)
    save.world.goronPlots = legacy
    assert.deepEqual(readSave().world.goronPlots, full)
    save.world.goronPlots = [...full, full[0]]
    assert.equal(readSave(), undefined)
    save.world.goronPlots = [{ kind: 'ironMine', x: 0, z: 4 }]
    assert.equal(readSave(), undefined)
  } finally { delete globalThis.window }
})

test('a save from the trial version with open ground keeps the village, the lake and the houses that fit', () => {
  const lake = [{ id: 'a', kind: 'shellHouse', x: 190, z: 30, rotation: 0 }]
  const outside = ['ironMine', 'caveHome', 'rockHouse', 'hotSpring'].map((kind, i) => ({ kind, x: -30 + 12 * i, z: 70, rotation: i }))
  const trail = { id: 't', kind: 'trail', points: [{ x: 60, z: -70 }, { x: 80, z: -70 }] }
  const views = { hyrule: home, goron: { ...home, x: goron.x + 1, z: goron.z + 58 } }
  const save = { version: 3, activeMap: 'hyrule', views, camera: home, snap: true, history: [], zoraHistory: [],
    goronHistory: [null, { trails: null }, [...starterPlots, outside[0]]],
    world: { ...world, removed: [3], zoraPlots: lake, goronPlots: [...starterPlots, ...outside], goronTrails: [trail] } }
  globalThis.window = { localStorage: { getItem: () => JSON.stringify(save) } }
  try {
    const loaded = readSave()
    assert.deepEqual(loaded.world.removed, [3])
    assert.equal(loaded.world.zoraPlots.length, 1)
    assert.ok(!('goronTrails' in loaded.world))
    const plots = loaded.world.goronPlots
    assert.deepEqual(plots.map(p => p.kind), ['rockHouse', 'ironMine', 'rockHouse', 'hotSpring'])
    assert.deepEqual(plots[0], starterPlots[0])
    for (const [i, p] of plots.entries()) assert.equal(goronProblem(plots, p, i), '')
    assert.deepEqual(readGoronPlots(plots), plots)
    assert.equal(loaded.goronHistory.length, 2)
    assert.deepEqual(loaded.views.goron, arrival('goron'))
    // More houses than the town has room for never spoil the save.
    save.world.goronPlots = Array.from({ length: 30 }, (_, i) => ({ kind: 'rockHouse', x: i, z: 60, rotation: 0 }))
    assert.equal(readSave().world.goronPlots.length, 9)
  } finally { delete globalThis.window }
})
