import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { bridgeSections, checkRoad, contains, features, inspect, installBuilding, plotHeight, ritoKinds, roadProfile } from '../src/build/planning.ts'
import { PerspectiveCamera, Vector3 } from 'three'
import { roof, viewPose } from '../src/view.ts'
import { roadMesh } from '../src/build/roads.ts'
import { emptyRoost, resettle, starterRoost } from '../src/build/ritoTown.ts'
import { ritoStructure, snowWall, snowTower, snowGate, snowGrille, smallRotor } from '../src/build/ritoModels.ts'
import { birdModel, glider, looks } from '../src/life/ritoFigures.ts'
import { ritoFolk } from '../src/life/ritoFolk.ts'
import { deckAt } from '../src/life/walking.ts'
import { sample } from '../src/life/routines.ts'
import { Raids } from '../src/life/raids.ts'
import { arrival } from '../src/maps.ts'
import { readSave } from '../src/save.ts'
import { flushSave, siteOf, travel, useGame, victories } from '../src/store.ts'
import { bank, height, random } from '../src/world/field.ts'
import { blizzard, iceGap, landGrowth, ledges, mill, ramp, regionAt, regions, rim, summit } from '../src/world/ritoLand.ts'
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
  assert.equal(regionAt(x, z).name, 'Vindberget')
  for (const r of regions) assert.equal(regionAt(r.x, r.z), r)
  const model = ritoLandModel()
  finite(model.ice, model.ground, model.crags, model.landmarks, model.horizon, model.peaks, model.sails)
  assert.deepEqual(model.growth, landGrowth())
  assert.equal(model.growth.length, features(game().rito.seed).length)
  assert.ok(height(55, 10) < 0 && bank(55, 10) < 0)
  assert.ok(bank(-1, 82) > 0 && bank(-57, -75) < 0)
  assert.ok(model.surface.top(mill.x, mill.z) > 18)
  const fir = model.growth.find(g => g.kind === 'fir' && g.size > 1), top = () => model.surface.top(fir.x, fir.z), before = top()
  model.surface.hidden.add(fir.id)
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
  assert.ok(free / total > 0.55)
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
  assert.equal(birds.length, 27)
  assert.deepEqual(new Set(birds.map(b => b.look)), new Set(looks))
  const visitors = birds.filter(b => b.role === 'local').flatMap(b =>
    b.steps.filter(s => s.activity === 'work' && s.to.z > mill.z + 10))
  assert.ok(visitors.length >= 8)
  assert.equal(new Set(visitors.map(s => [s.to.x, s.to.z].join())).size, visitors.length)
  flushSave()
  assert.deepEqual(readSave().rito, town)
})

test('only untouched saves of the two earlier towns, without undo steps, receive the new one', () => {
  flushSave()
  const base = { ...JSON.parse(saved), ritoWins: 3, ritoHistory: [] }
  const load = (rito, ritoHistory = []) => {
    saved = JSON.stringify({ ...base, rito, ritoHistory })
    return readSave()
  }
  const migrated = load(oldVillage())
  assert.deepEqual(migrated.rito, starterRoost())
  assert.equal(migrated.ritoWins, 3)
  // The new town opens with the mountain in view.
  assert.deepEqual(migrated.camera, arrival('rito'))
  const second = JSON.parse(readFileSync(new URL('./old-roost.json', import.meta.url), 'utf8'))
  assert.deepEqual(load(second).rito, starterRoost())
  const edited = structuredClone(second)
  edited.buildings.pop()
  assert.deepEqual(load(edited).rito, resettle(edited))
  const moved = oldVillage()
  moved.buildings[1].rotation += 0.01
  for (const w of [moved, emptyRoost(), { ...oldVillage(), removed: [2] }, { ...oldVillage(), roads: [starterRoost().roads[1]] }])
    assert.deepEqual(load(w).rito, resettle(w))
  assert.deepEqual(load(oldVillage(), [moved]).rito, resettle(oldVillage()))
  const damaged = oldVillage()
  damaged.buildings.push(null)
  assert.deepEqual(load(damaged).rito, resettle(oldVillage()))
})

test('an edited village makes room for the mountain and keeps every home', () => {
  const before = JSON.parse(readFileSync(new URL('./old-roost.json', import.meta.url), 'utf8'))
  const after = resettle(before)
  const plots = w => w.buildings.filter(b => b.kind !== 'wall').map(b => b.id).sort()
  assert.deepEqual(plots(after), plots(before))
  for (const b of after.buildings) assert.equal(inspect(after, b), '', b.id)
  for (const road of after.roads) assert.equal(checkRoad(after, road.points, road.width, road.id), '', road.id)
  // Whatever stood on level ground stays exactly where it was.
  const mill = after.buildings.find(b => b.id === 'riverside')
  assert.deepEqual(mill, before.buildings.find(b => b.id === 'riverside'))
  assert.equal(resettle(after), after)
})

test('homes stand on seven levels, joined by hanging bridges over open air', () => {
  const w = starterRoost()
  const levels = new Set(w.buildings.filter(b => b.kind !== 'wall').map(b => Math.round(plotHeight(b))))
  for (const l of Object.values(ledges)) {
    assert.ok(Math.abs(height(l.x, l.z) - l.y) < 0.2)
    assert.ok(w.buildings.some(b => rim(l, b.x, b.z) < 0), 'nobody lives at ' + l.y)
  }
  assert.ok(levels.size >= 7 && Math.max(...levels) >= 33)
  assert.ok(height(summit.x, summit.z) > 50)
  const spans = w.roads.filter(r => roadProfile(r.points, r.width).some(p => p.rope))
  assert.equal(spans.length, 6)
  for (const r of spans) {
    const line = roadProfile(r.points, r.width).filter(p => p.rope)
    finite(roadMesh(r.points, r.width))
    assert.ok(line.every(p => p.deck > height(p.x, p.z)), r.id)
    assert.ok(Math.max(...line.map(p => p.deck - height(p.x, p.z))) > 4, r.id)
    for (let i = 1; i < line.length; i++) assert.ok(Math.abs(line[i].deck - line[i - 1].deck) < 0.3, r.id)
    // The middle hangs below the straight line between the ends.
    if (r.id !== 'north-bridge') assert.ok(line[line.length >> 1].deck < (line[0].deck + line.at(-1).deck) / 2 + 0.05, r.id)
  }
  // The bridge over the river still rests on its posts.
  assert.ok(roadProfile(w.roads.find(r => r.id === 'cedar-crossing').points).some(p => p.deck !== null && !p.rope))
})

test('cliffs refuse homes, and roads too steep for a bridge', () => {
  const w = emptyRoost(), home = (x, z) => inspect(w, { id: 'n', kind: 'nestHome', x, z, rotation: 0 })
  const { hall, stair, south, eyrie } = ledges
  assert.equal(home(hall.x, hall.z), '')
  assert.equal(home(hall.x + hall.r, hall.z), 'Välj fast mark')
  assert.match(checkRoad(w, [stair, hall].map(({ x, z }) => ({ x, z }))), /brant/)
  assert.match(checkRoad(w, [hall, eyrie].map(({ x, z }) => ({ x, z }))), /brant/)
  assert.equal(checkRoad(w, [stair, south].map(({ x, z }) => ({ x, z }))), '')
  // There is a way up on foot.
  assert.equal(checkRoad(w, [{ x: -37, z: 27 }, ramp.from, ramp.to, { x: stair.x, z: stair.z }]), '')
  assert.ok(!roadProfile([ramp.from, ramp.to]).some(p => p.deck !== null))
})

test('residents fly between the levels, clear of roofs and rock, and stroll over the bridges', () => {
  const w = starterRoost(), birds = ritoFolk(w), locals = birds.filter(b => b.role === 'local')
  assert.ok(locals.every(b => b.steps.some(s => s.activity === 'fly')))
  assert.ok(locals.some(b => b.steps.some(s => s.activity === 'walk' && deckAt(w, s.to) > 10)))
  for (const b of birds) {
    assert.ok(b.steps.every(s => s.end > s.start && Object.values(s.to).every(Number.isFinite)), b.owner)
    const { from } = b.steps[0], { to } = b.steps.at(-1)
    assert.ok(Math.hypot(from.x - to.x, from.y - to.y, from.z - to.z) < 0.01, b.owner)
    for (let t = 0; t < b.duration; t += 0.15) {
      const p = sample({ ...b, phase: 0 }, t)
      if (p.activity === 'fly') assert.ok(p.y > height(p.x, p.z) - 0.1, b.owner)
      if (p.activity !== 'fly' || b.courier) continue
      for (const house of w.buildings) if (contains(house, p, -0.3))
        assert.ok(p.y > plotHeight(house) + roof[house.kind] - 1, b.owner + ' flies into ' + house.id)
    }
  }
  // Someone flies up to another shelf.
  assert.ok(locals.some(b => {
    const flight = b.steps.filter(s => s.activity === 'fly')
    return Math.abs(flight[0].from.y - b.steps.find(s => s.activity === 'work').from.y) > 4
  }))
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

test('a road drawn between two shelves hangs in ropes, and is saved and undone like any other', () => {
  useGame.setState({ rito: emptyRoost() })
  const { stair, south } = ledges, n = 24
  game().choose('road')
  for (let i = 0; i <= n; i++)
    game().position({ x: stair.x + (south.x - stair.x) * i / n, z: stair.z + (south.z - stair.z) * i / n }, i > 0)
  assert.equal(game().action.problem, '')
  game().finishStroke()
  game().confirm()
  const w = game().rito
  assert.ok(roadProfile(w.roads[0].points).some(p => p.rope))
  flushSave()
  assert.deepEqual(readSave().rito, w)
  game().undo()
  assert.deepEqual(game().rito, emptyRoost())
})

test('all ten buildings have their own previews, roles and saved plots', () => {
  const sites = [[-88, 54], [-77, 54], [-66, 54], [-55, 54], [-44, 54], [-33, 54], [-22, 54], [-88, 65], [-77, 65], [-66, 65]]
  assert.equal(ritoKinds.length, sites.length)
  const w = build([...ritoKinds.map((k, i) => [k, ...sites[i]]), ['tower', -34, 6], ['gate', -23, 24]], emptyRoost())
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
  const w = build([['tower', -34, 6], ['fletcher', -18, 32], ['wingHall', -18, 22], ['frostSpire', -26, 3]])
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
  assert.ok(ritoFolk(homes).every(b => b.steps.some(s => s.activity === 'fly') && b.steps.every(s => s.activity !== 'walk')))
  const points = [{ x: -9, z: 4 }, { x: 30, z: 4 }]
  assert.equal(checkRoad(homes, points), '')
  finite(roadMesh(points))
  const connected = { ...homes, roads: [{ id: 'walk', kind: 'road', points }] }
  const deck = bridgeSections(connected)
  for (const bird of ritoFolk(connected)) {
    const crossing = bird.steps.filter(s => s.activity === 'walk' && bank(s.to.x, s.to.z) < -1)
    assert.ok(crossing.length)
    for (const { to } of crossing)
      assert.ok(deck.some(p => Math.hypot(p.x - to.x, p.z - to.z) < 0.2 && Math.abs(p.deck - to.y) < 0.1))
  }
  const mail = ritoFolk(pair('postRoost'))
  assert.equal(mail.length, 2)
  for (const bird of mail)
    assert.ok(bird.courier && bird.steps.some(s => bank(s.to.x, s.to.z) < -1 && s.to.y > 10))
})

test('the opening camera keeps the homes on the mountain and the mill clear of the controls', () => {
  const town = starterRoost(), { surface } = ritoLandModel()
  for (const [width, h] of [[1280, 720], [390, 844], [360, 800]]) {
    const v = arrival('rito', width / h)
    const p = viewPose(v, height(v.x, v.z), town, surface, 'rito')
    const camera = new PerspectiveCamera(v.fov, width / h, 0.25, 640)
    camera.position.set(p.x, p.y, p.z)
    camera.rotation.set(-p.pitch, p.heading, 0, 'YXZ')
    camera.setViewOffset(width, h, 0, -p.offset * h, width, h)
    camera.updateMatrixWorld()
    const centre = town.buildings.filter(b => ['south-loft', 'wind-court', 'western-post', 'herbs', 'feathers'].includes(b.id))
    const points = centre.map(b => [b.x, plotHeight(b) + 3, b.z])
    if (width > 400) for (const dx of [-7, 7]) points.push([hub[0] + dx, hub[1], hub[2]])
    for (const [x, y, z] of points) {
      const q = new Vector3(x, y, z).project(camera)
      assert.ok(Math.abs(q.x) < 0.9, [width, x, z, q.x].join())
      const row = (1 - q.y) * h / 2
      assert.ok(row > (width < 400 ? 230 : 115) && row < h - 120, [width, x, z, row].join())
    }
  }
})
