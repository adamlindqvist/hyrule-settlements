import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { bridgeSections, checkRoad, features, inspect, installBuilding, ritoKinds } from '../src/build/planning.ts'
import { PerspectiveCamera, Vector3 } from 'three'
import { viewPose } from '../src/view.ts'
import { roadMesh } from '../src/build/roads.ts'
import { emptyRoost, starterRoost } from '../src/build/ritoTown.ts'
import { ritoStructure, snowWall, snowTower, snowGate, snowGrille, smallRotor } from '../src/build/ritoModels.ts'
import { birdModel, glider, looks } from '../src/life/ritoFigures.ts'
import { ritoFolk } from '../src/life/ritoFolk.ts'
import { Raids } from '../src/life/raids.ts'
import { arrival } from '../src/maps.ts'
import { readSave } from '../src/save.ts'
import { flushSave, siteOf, travel, useGame, victories } from '../src/store.ts'
import { bank, height, random } from '../src/world/field.ts'
import { bell, blizzard, iceGap, landGrowth, mill, regionAt, regions } from '../src/world/ritoLand.ts'
import { hub, meadow, ritoLandModel } from '../src/world/ritoLandModel.ts'

const game = useGame.getState
let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }
beforeEach(() => {
  game().resetWorld()
  saved = undefined
  travel('rito')
})
function oldVillage() {
  return { ...emptyRoost(), buildings: [
    { id: 'nest-west', kind: 'nestHome', x: -41, z: 10, rotation: 0.88 },
    { id: 'nest-east', kind: 'loftHome', x: -20, z: 7, rotation: -0.65 },
  ] }
}
function build(list, w = oldVillage()) {
  for (const [kind, x, z] of list) {
    const b = { id: kind + x, kind, x, z, rotation: 0 }
    assert.equal(inspect(w, b), '', kind)
    w = installBuilding(w, b)
  }
  return w
}
function finite(...meshes) {
  for (const g of meshes) if (g) for (const attr of Object.values(g.attributes))
    assert.ok(attr.count && attr.array.every(Number.isFinite))
}

test('the valley, glacier, island and return pass share one seeded landscape', () => {
  const { x, z } = arrival('rito')
  assert.equal(regionAt(x, z).name, 'Kvarnvallen')
  for (const r of regions) assert.equal(regionAt(r.x, r.z), r)
  const model = ritoLandModel()
  finite(model.ice, model.ground, model.landmarks, model.horizon, model.peaks, model.sails)
  assert.deepEqual(model.growth, landGrowth())
  assert.equal(model.growth.length, features(game().rito.seed).length)
  assert.ok(height(55, 10) < 0 && bank(55, 10) < 0)
  assert.ok(bank(-1, 82) > 0 && bank(-57, -75) < 0)
  assert.ok(model.surface.top(mill.x, mill.z) > 18)
  const i = model.growth.findIndex(g => g.kind === 'fir' && g.size > 1)
  const fir = model.growth[i], top = () => model.surface.top(fir.x, fir.z), before = top()
  model.surface.hidden.add(i)
  assert.ok(top() < before)
  assert.deepEqual([0, 85, 100, 205].map(blizzard), [0, 1, 0, 1])
})

test('the meadow clears just the planted area and grows back on undo', () => {
  const flowers = meadow(), g = flowers.geometry
  finite(g)
  const total = g.attributes.position.count
  flowers.clear((x, z) => Math.hypot(x - mill.x, z - mill.z) < 14)
  assert.ok(g.drawRange.count > 0 && g.drawRange.count < total)
  flowers.clear(() => false)
  assert.equal(g.drawRange.count, total)
  assert.equal(g.index.array.at(-1), total - 1)
  g.dispose()
})

test('homes fit across the valley, but the river and landmarks stay clear', () => {
  const w = starterRoost()
  assert.deepEqual(siteOf(game()), w)
  for (const b of w.buildings) assert.equal(inspect(w, b), '')
  const problem = (x, z) => inspect(w, { id: 'candidate', kind: 'nestHome', x, z, rotation: 0 })
  let free = 0, total = 0
  for (let x = -92; x <= 92; x += 4) for (let z = -92; z < 145; z += 4) {
    total++
    if (!problem(x, z)) free++
  }
  assert.ok(free / total > 0.6)
  assert.match(problem(mill.x, mill.z), /kvarn/)
  assert.match(problem(-47, 114), /Stenport/)
  assert.equal(problem(55, 10), 'Välj fast mark')
  assert.equal(checkRoad(w, [{ x: -53, z: 103 }, { x: -53, z: 125 }]), '')
})

test('the starter town has editable streets, two linked posts, market visitors and all seven looks', () => {
  const town = starterRoost(), birds = ritoFolk(town)
  for (const r of town.roads) assert.equal(checkRoad(town, r.points, r.width, r.id), '', r.id)
  assert.ok(bridgeSections(town).some(p => iceGap(p.x, p.z) < -3))
  assert.equal(birds.filter(b => b.courier).length, 2)
  assert.equal(birds.length, 20)
  assert.deepEqual(new Set(birds.map(b => b.look)), new Set(looks))
  const visitors = birds.filter(b => b.role === 'local').flatMap(b =>
    b.steps.filter(s => s.activity === 'work' && s.to.z > mill.z + 10))
  assert.ok(visitors.length >= 8)
  assert.equal(new Set(visitors.map(s => [s.to.x, s.to.z].join())).size, visitors.length)
  flushSave()
  assert.deepEqual(readSave().rito, town)
})

test('only untouched two-house saves without undo steps receive the new town', () => {
  flushSave()
  const base = { ...JSON.parse(saved), ritoWins: 3, ritoHistory: [] }
  const load = (rito, ritoHistory = []) => {
    saved = JSON.stringify({ ...base, rito, ritoHistory })
    return readSave()
  }
  const migrated = load(oldVillage())
  assert.deepEqual(migrated.rito, starterRoost())
  assert.equal(migrated.ritoWins, 3)
  const moved = oldVillage()
  moved.buildings[1].rotation += 0.01
  for (const w of [moved, emptyRoost(), { ...oldVillage(), removed: [2] }, { ...oldVillage(), roads: [starterRoost().roads[0]] }])
    assert.deepEqual(load(w).rito, w)
  assert.deepEqual(load(oldVillage(), [moved]).rito, oldVillage())
  const damaged = oldVillage()
  damaged.buildings.push(null)
  assert.deepEqual(load(damaged).rito, oldVillage())
})

test('a drawn road bridges the ice and can be undone after returning', () => {
  useGame.setState({ rito: emptyRoost() })
  const start = { x: -9, z: 17 }
  game().choose('road')
  game().position(start)
  for (let x = -8; x <= 30; x++) game().position({ x, z: start.z }, true)
  game().finishStroke()
  game().confirm()
  const w = game().rito, deck = bridgeSections(w)
  assert.ok(deck.length > 40)
  assert.ok(deck.some(p => iceGap(p.x, p.z) < -3 && p.deck > 2))
  assert.ok(deck.every(p => p.deck > height(p.x, p.z) - 0.12))
  travel('hyrule')
  assert.deepEqual(readSave().rito, w)
  travel('rito')
  game().undo()
  assert.deepEqual(game().rito, emptyRoost())
})

test('all ten buildings have their own previews, roles and saved plots', () => {
  const sites = [[-71, 18], [-60, 18], [-49, 18], [-68, 3], [-50, 3], [-71, 35], [-60, 35], [-49, 35], [-38, 35], [-27, 35]]
  assert.equal(ritoKinds.length, sites.length)
  const w = build([...ritoKinds.map((k, i) => [k, ...sites[i]]), ['tower', -34, 6], ['gate', -23, 24]])
  for (const kind of ritoKinds) {
    const { shell, glow } = ritoStructure(kind, 2, false)
    finite(shell, glow, ritoStructure(kind).shell)
  }
  finite(snowGate().shell, snowTower().shell, snowGrille(), snowWall({ x: -50, z: 48, rotation: 0, length: 5, kind: 'wall' }).shell, smallRotor(), glider())
  for (const look of looks) finite(...Object.values(birdModel(look)))
  const people = ritoFolk(w)
  assert.equal(people.filter(p => p.role === 'archer').length, 1)
  assert.equal(people.filter(p => p.role === 'knight').length, 2)
  assert.ok(people.some(p => p.role === 'local' && p.steps.length > 4))
  assert.ok(people.some(p => p.courier && p.steps.some(s => s.to.y > 14)))
  useGame.setState({ rito: w, ritoWins: 5, desertWins: 2 })
  flushSave()
  assert.deepEqual(readSave().rito, w)
  assert.equal(victories(game()), 5)
  travel('desert')
  assert.equal(victories(game()), 2)
  game().resetWorld()
  assert.equal(game().ritoWins, 0)
})

test('old and damaged saves leave the other maps intact', () => {
  travel('goron')
  flushSave()
  const old = JSON.parse(saved)
  for (const k of ['rito', 'ritoHistory', 'ritoWins']) delete old[k]
  saved = JSON.stringify(old)
  const data = readSave()
  assert.deepEqual([data.activeMap, data.rito, data.ritoHistory, data.ritoWins], ['goron', undefined, [], 0])
  saved = JSON.stringify({ ...old, rito: { ...emptyRoost(), buildings: [null, { kind: 'cottage' }, starterRoost().buildings[0]] }, ritoWins: -1 })
  assert.equal(readSave().rito.buildings.length, 1)
  assert.deepEqual(readSave().goron, game().goron)
})

test('a mixed raid lands at the town, frost freezes attackers and sentries defend it', () => {
  const r = new Raids(random(3), false, false, false, true)
  const w = build([['tower', -34, 6], ['fletcher', -46, 23], ['wingHall', -18, 22], ['frostSpire', -26, 3]])
  const guards = ritoFolk(w).filter(p => p.role === 'archer' || p.role === 'knight')
  r.tick(w, guards, 0, 0.1)
  assert.ok(r.startNow(w, { kinds: ['regular'], size: 'small' }))
  const gliders = r.trolls.filter(t => t.gliding)
  assert.equal(gliders.length, 2)
  assert.ok(gliders.every(t => t.y > height(t.x, t.z) + 10))
  let frozen = false
  for (let t = 0; t < 190 && ['warning', 'battle'].includes(r.phase); t += 0.1) {
    r.tick(w, guards, t, 0.1)
    frozen ||= r.trolls.some(t => !!t.frozen)
  }
  assert.ok(frozen && gliders.some(t => !t.gliding))
  assert.equal(r.wins, 1)
  assert.equal(r.phase, 'repair')
})

test('the palisade opens for gates and lookouts and returns on undo', () => {
  useGame.setState({ rito: emptyRoost() })
  game().choose('wall')
  game().position({ x: -55, z: 35 })
  for (let x = -54; x <= -23; x++) game().position({ x, z: 35 }, true)
  game().finishStroke()
  game().confirm()
  game().cancel()
  const walls = () => game().rito.buildings.filter(b => b.kind === 'wall')
  assert.ok(walls().length)
  for (const [kind, x] of [['tower', -55], ['gate', -40]]) {
    game().choose(kind)
    game().position({ x, z: 35 })
    assert.equal(game().action.problem, '')
    game().confirm()
    game().cancel()
  }
  const w = game().rito
  for (const b of w.buildings) assert.equal(inspect(w, b), '', b.id)
  assert.equal(ritoFolk(w).filter(p => p.role === 'archer').length, 1)
  flushSave()
  assert.deepEqual(readSave().rito, w)
  game().select(walls()[0])
  game().remove()
  assert.equal(walls().length, 0)
  game().undo()
  assert.deepEqual(game().rito, w)
})

test('an unguarded roost rests until challenged and recovers after defeat', () => {
  const w = oldVillage(), r = new Raids(random(9), false, false, false, true)
  r.tick(w, [], 0, 0.1)
  const peace = r.remaining
  r.tick(w, [], 1, 1)
  assert.equal(r.remaining, peace)
  assert.ok(r.startNow(w, { kinds: ['regular'], size: 'small' }))
  for (let t = 0; t < 180 && r.phase !== 'quiet'; t += 0.1) r.tick(w, [], t, 0.1)
  assert.equal(r.wins, 0)
  assert.equal(r.phase, 'quiet')
  assert.ok(w.buildings.every(b => r.buildingScale(b.id) === 1))
})

test('a cedar bridge opens a walk between homes while mail crosses without one', () => {
  const pair = kind => build([[kind, -9, 0.6], [kind, 30, 0.6]], emptyRoost())
  const homes = pair('nestHome')
  assert.ok(ritoFolk(homes).every(b => b.steps.every(s => s.activity === 'rest')))
  const points = [{ x: -9, z: 4 }, { x: 30, z: 4 }]
  assert.equal(checkRoad(homes, points), '')
  finite(roadMesh(points))
  const connected = { ...homes, roads: [{ id: 'walk', kind: 'road', points }] }
  const deck = bridgeSections(connected)
  for (const bird of ritoFolk(connected)) {
    const crossing = bird.steps.filter(s => bank(s.to.x, s.to.z) < -1)
    assert.ok(crossing.length)
    for (const { to } of crossing)
      assert.ok(deck.some(p => Math.hypot(p.x - to.x, p.z - to.z) < 0.2 && Math.abs(p.deck - to.y) < 0.1))
  }
  const mail = ritoFolk(pair('postRoost'))
  assert.equal(mail.length, 2)
  for (const bird of mail)
    assert.ok(bird.courier && bird.steps.some(s => bank(s.to.x, s.to.z) < -1 && s.to.y > 10))
})

test('the opening camera keeps the homes, gate, market, hall, sails and bell clear of the controls', () => {
  const town = starterRoost(), { surface } = ritoLandModel()
  for (const [width, h] of [[1280, 720], [390, 844], [360, 800]]) {
    const v = arrival('rito', width / h)
    const p = viewPose(v, height(v.x, v.z), town, surface, 'rito')
    const camera = new PerspectiveCamera(v.fov, width / h, 0.25, 640)
    camera.position.set(p.x, p.y, p.z)
    camera.rotation.set(-p.pitch, p.heading, 0, 'YXZ')
    camera.setViewOffset(width, h, 0, -p.offset * h, width, h)
    camera.updateMatrixWorld()
    const centre = town.buildings.filter(b => ['nest-west', 'nest-east', 'wind-court', 'south-gate', 'stalls-east', 'stalls-west'].includes(b.id))
    const points = [[bell.x, bell.y, bell.z], ...centre.map(b => [b.x, 6, b.z])]
    for (const dx of [-7, 7]) points.push([hub[0] + dx, hub[1], hub[2]])
    for (const [x, y, z] of points) {
      const q = new Vector3(x, y, z).project(camera)
      assert.ok(Math.abs(q.x) < 0.9, [width, x, z, q.x].join())
      const row = (1 - q.y) * h / 2
      assert.ok(row > (width < 400 ? 230 : 115) && row < h - 120, [width, x, z, row].join())
    }
  }
})
