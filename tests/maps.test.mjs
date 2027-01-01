import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, features } from '../src/build/planning.ts'
import { starterPlots } from '../src/build/goronPlots.ts'
import { starterVillage } from '../src/build/goronVillage.ts'
import { starterTown } from '../src/build/zoraTown.ts'
import { starterRoost } from '../src/build/ritoTown.ts'
import { starterLair } from '../src/build/shadowTown.ts'
import { starterOutpost } from '../src/build/desertTown.ts'
import { pan, pickBuilding, target, zoom } from '../src/input.ts'
import { arrival, focusOnMap, maps } from '../src/maps.ts'
import { readSave } from '../src/save.ts'
import { flushSave, travel, useGame } from '../src/store.ts'
import { beacon, channel, fortress, LIMIT, SOUTH } from '../src/world/field.ts'
import { Mesh, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { destinations, toField, travelLabel } from '../src/world/travel.ts'
import { prepareWorld } from '../src/world/prepare.ts'
import { fieldMiniature } from '../src/world/miniatureModels.ts'
import { miniatureSurface } from '../src/world/surface.ts'

const game = useGame.getState
let raw
beforeEach(() => {
  game().resetWorld()
  raw = undefined
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, data) => { raw = data } } }
})

test('only the destination generates its playable terrain and buildings', () => {
  const field = prepareWorld('hyrule', game())
  assert.ok(field.keep && field.skyline)
  assert.ok(!field.domain && !field.city && !field.skyline.water)
  const saves = { ...game(), world: { ...emptyWorld(), buildings: [{ id: 'keep', kind: 'castle', x: 0, z: 0, rotation: 0 }] } }
  const lake = prepareWorld('zora', saves)
  assert.ok(lake.lakes.water && lake.lakes.ground && !lake.keep && !lake.landmarks && !lake.land)
  assert.ok(lake.lakes.palace.city.attributes.position.count > field.skyline.city.attributes.position.count)
  const mountain = prepareWorld('goron', saves)
  assert.ok(mountain.land.lava && mountain.land.volcano && !mountain.keep && !mountain.domain)
  const rito = prepareWorld('rito', saves)
  assert.ok(rito.snow.ice && rito.snow.peaks && !rito.sands && !rito.lakes && !rito.land)
  const sands = prepareWorld('desert', saves)
  assert.ok(sands.sands.river && sands.sands.ring && !sands.land && !sands.lakes && !sands.keep)
  const shadow = prepareWorld('shadow', saves)
  assert.ok(shadow.dark.malice && shadow.dark.castle && !shadow.snow && !shadow.land && !shadow.keep)
  for (const { parts } of [field, lake, mountain, sands, rito, shadow]) for (const { geometry } of parts) {
    const pos = geometry.getAttribute('position')
    assert.ok(pos.count && pos.array.every(Number.isFinite))
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i)
      assert.ok(Math.abs(x) > LIMIT || z < -LIMIT || z > SOUTH)
    }
  }
  assert.ok(field.parts.some(p => p.material === 'falls'))
  assert.ok(field.parts.some(p => p.material === 'lava'))
  assert.ok(field.landmarks.flood.getAttribute('position').array.every(Number.isFinite))
  for (const { map, surface, lakes, land, sands: desert, snow, dark } of [lake, mountain, sands, rito, shadow]) {
    const project = toField(map)
    const [u, terrace, v] = project(fortress.x, fortress.y, fortress.z)
    // Both valleys continue under the keep. Its terrace meets the local ground.
    const terrain = new Mesh((lakes ?? land ?? desert ?? snow ?? dark).ground)
    const ray = new Raycaster(new Vector3(u, 100, v), new Vector3(0, -1, 0))
    assert.ok(Math.abs(ray.intersectObject(terrain)[0]?.point.y - terrace) < 0.5)
    // In Ganondorf's own land the castle hangs overhead, and not in the valley.
    assert.equal(surface.top(u, v) > terrace + 5, map !== 'shadow')
    // The return label centres on the field. The keep is out to one side.
    const [mx, marker, mz] = { zora: destinations.fromZora, goron: destinations.fromGoron, desert: destinations.fromDesert, rito: destinations.fromRito, shadow: destinations.fromShadow }[map]
    assert.ok(Math.hypot(u - mx, v - mz) > 20)
    assert.ok(marker > surface.top(mx, mz))
    const [bx, hill, bz] = project(beacon.x, 0, beacon.z)
    assert.ok(surface.top(bx, bz) > hill + 9)
    // Follow two bends of the real river across the continuous valley mesh.
    const { position, color } = terrain.geometry.attributes
    for (const z of [0, 60]) {
      const [rx, , rz] = project(channel(z), 0, z)
      let i = 0
      while (i < position.count && (Math.abs(position.getX(i) - rx) >= 0.3 || Math.abs(position.getZ(i) - rz) >= 0.3)) i++
      assert.ok(i < position.count && color.getZ(i) > color.getY(i) && color.getY(i) > color.getX(i))
    }
    // A castle built in the meadow appears on every route back home.
    const [cx, ground, cz] = toField(map)(0, 0, 0)
    assert.ok(surface.top(cx, cz) > ground + 7)
    const { x, z } = arrival(map)
    assert.ok(Number.isFinite(surface.top(x, z)))
  }
})

test('the distant meadow reflects a tree replaced by a cottage in the saved village', () => {
  const world = emptyWorld()
  const { x, z, id } = features(world.seed)[0]
  for (const map of ['zora', 'goron', 'desert', 'rito', 'shadow']) {
    const [u, ground, v] = toField(map)(x, 0, z)
    const top = changes => miniatureSurface(fieldMiniature(map, { ...world, ...changes }))(u, v)
    assert.ok(top({}) > ground + 3)
    assert.equal(top({ removed: [id] }), -Infinity)
    assert.ok(top({ removed: [id], buildings: [{ id: 'home', kind: 'cottage', x, z, rotation: 0 }] }) > ground + 1)
  }
})

test('travel buttons follow the landmark and disappear outside the camera on every route', () => {
  for (const [width, height] of [[1280, 720], [390, 844]]) {
    const camera = new PerspectiveCamera(55, width / height, 0.25, 640)
    for (const point of Object.values(destinations)) {
      const anchor = new Vector3(...point)
      const label = () => travelLabel(anchor.clone().project(camera), width, height, 92)
      camera.lookAt(anchor)
      camera.updateMatrixWorld()
      assert.ok(Math.abs(label().left - width / 2) < 1e-6)
      for (const angle of [1.4, -1.4, Math.PI]) {
        camera.lookAt(anchor)
        camera.rotateY(angle)
        camera.updateMatrixWorld()
        assert.equal(label(), undefined)
      }
    }
  }
  const raid = { left: 544, right: 736, bottom: 112 }
  const label = travelLabel(new Vector3(0, 0.68, 0), 1280, 720, 114, raid)
  assert.ok(label.left + 100 < raid.left)
  const mobile = travelLabel(new Vector3(0, 0.65, 0), 390, 844, 114, { left: 99, right: 291, bottom: 230 })
  assert.ok(mobile.cy - 22 > 230)
  for (const y of [-1.01, 1.01, NaN]) assert.equal(travelLabel(new Vector3(0, y, 0), 800, 600, 92), undefined)
})

test('each map saves its own view and undo stack across a full round trip and reload', () => {
  const views = {}
  for (const [map, kind] of [['hyrule', 'cottage'], ['zora', 'shellHouse'], ['goron', 'rockHouse'], ['desert', 'domeHome'], ['rito', 'nestHome'], ['shadow', 'bokoHut']]) {
    travel(map)
    pickBuilding(kind)
    game().confirm()
    assert.equal(game().action.mode, 'explore')
    pan(2, 1)
    zoom(0.9)
    views[map] = { ...target }
  }
  flushSave()
  game().resetWorld()
  const saved = readSave()
  assert.equal(saved.activeMap, 'shadow')
  const { camera, ...data } = saved
  useGame.setState({ ...data, zoraHistory: data.zoraSteps })
  Object.assign(target, camera)
  const { world } = game()
  assert.equal(game().goron.buildings.length, 3)
  assert.equal(game().zora.buildings.length, 3)
  assert.equal(game().desert.buildings.length, starterOutpost().buildings.length + 1)
  assert.equal(world.buildings.length, 1)
  for (const map of maps) {
    travel(map)
    assert.deepEqual(target, views[map])
    assert.equal(readSave().activeMap, map)
    game().undo()
    if (map === 'hyrule') assert.equal(game().zora.buildings.length, 3)
    if (map === 'hyrule' || map === 'zora') assert.equal(game().goron.buildings.length, 3)
    if (map !== 'desert' && map !== 'rito' && map !== 'shadow') assert.equal(game().desert.buildings.length, starterOutpost().buildings.length + 1)
    if (map !== 'rito' && map !== 'shadow') assert.equal(game().rito.buildings.length, starterRoost().buildings.length + 1)
    if (map !== 'shadow') assert.equal(game().shadow.buildings.length, starterLair().buildings.length + 1)
  }
  assert.equal(game().world.buildings.length, 0)
  assert.deepEqual(game().goron, starterVillage())
  assert.deepEqual(game().zora, starterTown())
  assert.deepEqual(game().desert, starterOutpost())
  assert.deepEqual(game().rito, starterRoost())
  assert.deepEqual(game().shadow, starterLair())
})

test('travel cancels unfinished work and confines gestures and tools to one map', () => {
  game().choose('road')
  game().position({ x: 1, z: 1 })
  travel('zora')
  assert.equal(game().action.mode, 'explore')
  assert.deepEqual(readSave().world, emptyWorld())
  for (const map of maps) {
    travel(map)
    for (const kind of ['cottage', 'shellHouse', 'rockHouse', 'domeHome', 'nestHome', 'bokoHut']) {
      game().choose(kind)
      const local = { hyrule: 'cottage', zora: 'shellHouse', goron: 'rockHouse', desert: 'domeHome', rito: 'nestHome', shadow: 'bokoHut' }[map]
      assert.equal(game().action.mode === 'explore', kind !== local)
      game().cancel()
    }
    for (const side of [-999, 999]) {
      pan(side, 999)
      const { x, z } = target
      assert.deepEqual(focusOnMap(map, x, z), { x, z })
      assert.ok(Math.abs(x) <= LIMIT && z >= -LIMIT && z <= SOUTH || map === 'hyrule')
    }
  }
})

test('mixed legacy history splits into local edits without dropping the other towns', () => {
  const field = emptyWorld()
  const village = { ...field, buildings: [{ id: 'm', kind: 'market', x: 6, z: 4, rotation: 0 }] }
  const lake = { ...village, zoraPlots: ['spring', null, null, null, null, null], zoraBridge: true }
  raw = JSON.stringify({ version: 2, snap: true, camera: { ...arrival('zora'), x: 126, z: 0 },
    world: { ...lake, goronPlots: starterPlots }, history: [field, village, lake] })
  const saved = readSave()
  assert.equal(saved.activeMap, 'zora')
  assert.deepEqual(saved.zoraSteps, [])
  assert.deepEqual(saved.goronHistory, [])
  assert.deepEqual(saved.history, [field])
  assert.equal(saved.world.zoraPlots[0].kind, 'spring')
  assert.deepEqual(saved.world.goronPlots, starterPlots)
})
