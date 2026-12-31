import { oldOutpost } from './old-desert.mjs'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { bridgeSections, catalog, checkRoad, transform, contains, desertCategories, desertKinds, distance, features, inspect, itemName, plotHeight, roadProfile, sameWallStroke } from '../src/build/planning.ts'
import { emptyOutpost, starterOutpost } from '../src/build/desertTown.ts'
import { desertStructure, mirrorModel } from '../src/build/desertModels.ts'
import { sunGate, sunGrille, sunTower, sunWall } from '../src/build/desertFort.ts'
import { platform } from '../src/build/goronFort.ts'
import { wallGeometry } from '../src/build/models.ts'
import { roadMesh } from '../src/build/roads.ts'
import { roadSurface } from '../src/build/roadSurface.ts'
import { camelsInTrain, camelTrains, desertFolk } from '../src/life/desertFolk.ts'
import { basket, camelModel, cane, desertPeople, lookNames, looks, sunSpear } from '../src/life/desertFigures.ts'
import { advanceGate } from '../src/life/gates.ts'
import { sample } from '../src/life/routines.ts'
import { route } from '../src/life/walking.ts'
import { readSave } from '../src/save.ts'
import { flushSave, siteOf, travel, useGame } from '../src/store.ts'
import { currentGround, height } from '../src/world/field.ts'
import { dial, landHeight, mesas, oases, obelisk, relics, sandGap } from '../src/world/desertLand.ts'

const game = useGame.getState
let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }
beforeEach(() => {
  game().resetWorld()
  saved = undefined
  travel('desert')
})
const town = () => game().desert
const of = kind => town().buildings.filter(b => b.kind === kind)
function put(kind, x, z, turn = 0) {
  game().choose(kind)
  game().position({ x, z })
  if (turn) game().rotate(turn)
  const { problem } = game().action
  game().confirm()
  game().cancel()
  return problem
}
function draw(tool, ...stops) {
  game().choose(tool)
  game().position({ x: stops[0][0], z: stops[0][1] })
  for (let i = 1; i < stops.length; i++) for (let t = 0.05; t < 1.001; t += 0.05)
    game().position({ x: stops[i - 1][0] + t * (stops[i][0] - stops[i - 1][0]), z: stops[i - 1][1] + t * (stops[i][1] - stops[i - 1][1]) }, true)
  game().finishStroke()
  const { problem } = game().action
  game().confirm()
  game().cancel()
  return problem
}
const reason = (kind, x, z) => inspect({ ...emptyOutpost() }, { id: '', kind, x, z, rotation: 0 })
const finite = (...list) => { for (const g of list) if (g) for (const a of Object.values(g.attributes)) assert.ok(a.count && a.array.every(Number.isFinite)) }

test('the city wall closes at the gate and the palace is reachable through the market', () => {
  assert.deepEqual(town(), starterOutpost())
  const [gate] = of('gate'), [palace] = of('sunHall')
  assert.equal(of('bazaar').length, 2)
  assert.ok(palace.z < dial.z && gate.z > dial.z)
  for (const b of town().buildings) assert.equal(inspect(town(), b), '', b.id)
  for (const r of town().roads) assert.equal(checkRoad(town(), r.points, r.width, r.id), '', r.id)
  let joint = transform(gate, gate.rotation, catalog.gate.width / 2, 0)
  for (const wall of of('wall')) {
    assert.ok(distance(joint, transform(wall, wall.rotation, -wall.length / 2, 0)) < 0.001)
    joint = transform(wall, wall.rotation, wall.length / 2, 0)
  }
  assert.ok(distance(joint, transform(gate, gate.rotation, -catalog.gate.width / 2, 0)) < 0.001)
  const way = route(town(), { x: gate.x, z: gate.z + 6 }, { x: palace.x, z: palace.z + 5 }, false)
  assert.ok(way.some(p => distance(p, gate) < 1.2))
  flushSave()
  assert.deepEqual(readSave().desert, town())
  assert.equal(siteOf(game()), town())
  for (const b of town().buildings.filter(b => b.id.startsWith('start-'))) {
    const ahead = { x: b.x + 6 * Math.sin(b.rotation), z: b.z + 6 * Math.cos(b.rotation) }
    assert.ok(distance(ahead, dial) < distance(b, dial) - 5)
  }
  assert.equal(height(4, 6), landHeight(4, 6))
  travel('hyrule')
  assert.equal(currentGround(), null)
})

test('only untouched two-house saves gain the new city', () => {
  flushSave()
  const save = JSON.parse(saved)
  const load = (desert, desertHistory = []) => {
    saved = JSON.stringify({ ...save, desert, desertHistory })
    return readSave().desert
  }
  assert.deepEqual(load(oldOutpost()), town())
  const cleared = oldOutpost()
  cleared.removed.push(1)
  assert.deepEqual(load(cleared), cleared)
  const moved = oldOutpost()
  moved.buildings[0].x += 1
  assert.deepEqual(load(moved), moved)
  assert.deepEqual(load(oldOutpost(), [emptyOutpost()]), oldOutpost())
})

test('every building can be placed, and nothing of it ends up on another map', () => {
  game().toggleSnap()
  const sites = [[-20, 8], [30, -20], [-30, 34], [-74, 34], [70, 24], [-40, 72], [-26, 110], [60, 88], [-76, 10], [-88, 14], [60, -40], [-60, -14]]
  assert.equal(desertKinds.length, sites.length)
  for (const [i, kind] of desertKinds.entries()) assert.equal(put(kind, ...sites[i], i * 0.6), '', kind)
  assert.equal(town().buildings.length, starterOutpost().buildings.length + sites.length)
  assert.deepEqual([game().world.buildings.length, game().goron.buildings.length, game().zora.buildings.length], [0, 2, 2])
  assert.equal(desertCategories.length, 4)
  // Homes from the other maps cannot be built here.
  for (const kind of ['cottage', 'rockHouse', 'shellHouse']) {
    game().choose(kind)
    assert.equal(game().action.mode, 'explore')
  }
})

test('more than half of the land is open for a home, also on top of the mesas', () => {
  let open = 0, all = 0
  for (let x = -92; x < 93; x += 4) for (let z = -92; z < 143; z += 4) {
    all++
    if (!reason('domeHome', x, z)) open++
  }
  assert.ok(open / all > 0.55, open / all)
  for (const m of mesas) assert.equal(reason('domeHome', m.x, m.z), '')
})

test('buildings keep off the sand, the water, the sundial and the ruins', () => {
  assert.equal(reason('domeHome', 11, 14), 'Välj fast mark')
  assert.equal(reason('domeHome', oases[0].x, oases[0].z), 'Välj fast mark')
  assert.equal(reason('domeHome', dial.x + 8, dial.z), 'Lämna plats kring soluret')
  assert.equal(reason('domeHome', obelisk.x, obelisk.z + 3), 'Obelisken är i vägen')
  assert.equal(reason('domeHome', relics[0].x, relics[0].z), 'Ruinen är i vägen')
})

test('a road over the river of sand becomes a bridge that people can cross', () => {
  assert.equal(draw('road', [-10, 16], [6, 18], [28, 18]), '')
  const deck = bridgeSections(town())
  assert.ok(deck.length > 20)
  for (const p of deck) assert.ok(p.deck > 2 && p.deck > height(p.x, p.z) - 0.1)
  assert.ok(sandGap(deck[0].x, deck[0].z) > 2 && sandGap(deck.at(-1).x, deck.at(-1).z) > 2)
  finite(roadMesh(town().roads.at(-1).points, town().roads.at(-1).width), roadSurface(town().roads))
  const across = [{ x: -10, z: 16 }, { x: 28, z: 18 }]
  assert.ok(route(town(), ...across, false).length > 10)
  assert.equal(route({ ...town(), roads: [] }, ...across, false).length, 0)
  // A road also runs through the old gateway in the sunken city.
  const gate = relics.find(r => r.kind === 'gate')
  assert.equal(draw('road', [gate.x - 1.5, gate.z - 9], [gate.x + 1.5, gate.z + 9]), '')
})

test('a wall in one stroke takes towers and a gate, and survives a reload', () => {
  const original = town()
  const square = [[-46, 66], [-28, 66], [-28, 80], [-46, 80], [-46, 66]]
  assert.equal(draw('wall', ...square), '')
  const added = () => of('wall').filter(w => !original.buildings.some(b => b.id === w.id))
  const [first] = added()
  assert.ok(added().length >= 4 && added().every(w => sameWallStroke(w, first)))
  for (const [x, z] of square.slice(0, 4)) assert.equal(put('tower', x, z), '')
  assert.equal(put('gate', -37, 80), '')
  const gate = of('gate').at(-1)
  assert.ok(of('wall').every(w => !contains(w, gate, 0)))
  const way = route(town(), { x: gate.x, z: gate.z + 6 }, { x: gate.x, z: gate.z - 6 }, false)
  assert.ok(way.length && way.some(p => distance(p, gate) < 1.2))
  assert.equal(draw('road', [gate.x, gate.z + 7], [gate.x, gate.z - 6]), '')
  assert.ok(roadProfile(town().roads.at(-1).points).some(p => distance(p, gate) < 0.6))
  flushSave()
  assert.deepEqual(readSave().desert, town())
  assert.equal(readSave().activeMap, 'desert')
  // Demolishing takes the whole stroke, and undo brings it back.
  const before = town()
  game().select(added()[0])
  game().remove()
  assert.equal(added().length, 0)
  assert.deepEqual(of('wall'), original.buildings.filter(b => b.kind === 'wall'))
  game().undo()
  assert.deepEqual(town(), before)
})

test('an older save without the desert starts a new town, and damage never spoils the rest', () => {
  flushSave()
  const old = JSON.parse(saved)
  for (const key of ['desert', 'desertHistory', 'desertWins']) delete old[key]
  old.activeMap = 'goron'
  saved = JSON.stringify(old)
  const loaded = readSave()
  assert.equal(loaded.desert, undefined)
  assert.deepEqual([loaded.desertHistory, loaded.desertWins, loaded.activeMap], [[], 0, 'goron'])
  assert.equal(loaded.goron.buildings.length, 2)
  saved = JSON.stringify({ ...old, desert: { buildings: [{ kind: 'cottage' }, null, town().buildings[0]], roads: [{}] }, desertWins: -4 })
  assert.deepEqual([readSave().desert.buildings.length, readSave().desert.roads.length, readSave().desertWins], [1, 0, 0])
})

test('palms and stones have names of their own and make way for buildings', () => {
  const palm = features(town().seed).find(f => f.name === 'Palm' && !reason('wellHouse', f.x, f.z))
  assert.equal(itemName(palm), 'Palm')
  game().toggleSnap()
  assert.equal(put('wellHouse', palm.x, palm.z), '')
  assert.ok(town().removed.includes(palm.id))
  game().undo()
  assert.ok(!town().removed.includes(palm.id))
})

test('the models are finite and as large as their plots, and walls differ between the maps', () => {
  const wall = { id: 'w', kind: 'wall', x: -50, z: 70, rotation: 0.4, length: 9 }
  const parts = { wall: sunWall(wall), tower: sunTower(), gate: sunGate(), grille: { shell: sunGrille() }, mirror: mirrorModel() }
  for (const { shell, glow } of Object.values(parts)) finite(shell, glow)
  const { position } = parts.gate.shell.attributes
  // The passage is clear for someone tall.
  for (let i = 0; i < position.count; i++) if (position.getY(i) > 0 && position.getY(i) < 2.3) assert.ok(Math.abs(position.getX(i)) > 1.1)
  for (const kind of desertKinds) {
    const { shell, glow } = desertStructure(kind, 3), single = desertStructure(kind)
    finite(shell, glow, single.shell)
    assert.equal(single.glow, null)
    const { width, depth } = catalog[kind]
    shell.computeBoundingBox()
    const { min, max } = shell.boundingBox
    assert.ok(max.x < width / 2 + 0.9 && min.x > -width / 2 - 0.9 && max.z < depth / 2 + 0.9 && min.z > -depth / 2 - 0.9, `${kind} ${min.x} ${max.x} ${min.z} ${max.z}`)
    assert.ok(min.y < -3 && max.y > 2)
  }
  const armed = desertStructure('mirrorTower', 1).shell.attributes.position.count
  assert.ok(desertStructure('mirrorTower', 1, false).shell.attributes.position.count < armed)
  const own = wallGeometry(wall).attributes.position.count
  travel('goron')
  assert.notEqual(wallGeometry(wall).attributes.position.count, own)
  for (const look of lookNames) {
    const people = desertPeople(look), size = part => people[part].attributes.position.count
    finite(...Object.values(people))
    // From afar, everyone is drawn with less than half the detail, limbs included.
    const near = size('body') + 2 * (size('arm') + size('leg')), far = size('distant') + 2 * (size('distantArm') + size('distantLeg'))
    assert.ok(far < near / 2, `${look} ${far} ${near}`)
    for (const [close, distant] of [['arm', 'distantArm'], ['leg', 'distantLeg']]) {
      const [a, b] = [close, distant].map(part => (people[part].computeBoundingBox(), people[part].boundingBox))
      assert.ok(Math.abs(a.min.y - b.min.y) < 0.02 && Math.abs(a.max.y - b.max.y) < 0.02, `${look} ${distant}`)
    }
  }
  assert.ok(looks.child.tall < looks.elder.tall && looks.guard.tall > looks.herder.tall)
  finite(sunSpear(), cane(), basket(), ...Object.values(camelModel()))
})

test('people walk between their homes and the workshops, and a lookout stands on every tower', () => {
  game().toggleSnap()
  assert.equal(put('tower', -24, 0), '')
  assert.equal(put('spearHall', -76, 30), '')
  const folk = desertFolk(town()), [tower] = of('tower')
  assert.deepEqual(folk.filter(p => p.armed).map(p => p.role).sort(), ['archer', ...Array(6).fill('knight')])
  assert.ok(folk.every(p => lookNames.includes(p.look) && !!p.armed === (p.look === 'guard')))
  assert.equal(folk.filter(p => p.look === 'child').length, 2)
  assert.equal(folk.find(p => p.owner === of('bazaar')[0].id).look, 'merchant')
  const lookout = sample(folk.find(p => p.role === 'archer'), 3)
  assert.ok(Math.abs(lookout.y - plotHeight(tower) - platform) < 0.1 && distance(lookout, tower) < 1)
  const walkers = folk.filter(p => p.steps.some(s => s.activity === 'walk') && !p.owner.startsWith('dial'))
  assert.ok(walkers.length >= 3)
  for (const person of folk) for (let t = 0; t < person.duration; t += 1.5) {
    const p = sample(person, t)
    assert.ok([p.x, p.y, p.z, p.heading].every(Number.isFinite))
    if (!person.armed && !of('bazaar').some(b => contains(b, p, 0.2))) assert.ok(p.y > height(p.x, p.z) - 0.3 && sandGap(p.x, p.z) > 1)
  }
})

test('sentries flank the gate and the palace without holding the gate open', () => {
  const [gate] = of('gate'), [palace] = of('sunHall'), guards = desertFolk(town()).filter(p => p.look === 'guard')
  assert.deepEqual(guards.map(p => p.owner).sort(), [gate.id, gate.id, palace.id, palace.id].sort())
  assert.ok(guards.every(p => p.armed && p.sentry && p.role === 'knight'))
  for (const guard of guards) for (let t = 0; t < guard.duration; t += 0.25) {
    const p = sample(guard, t)
    if (guard.owner === palace.id) {
      assert.ok(contains(palace, p) && Math.abs(p.x - palace.x) > 2.1)
      continue
    }
    assert.ok(p.z > gate.z + 1 && Math.abs(p.x - gate.x) > 1.6, 'Outside, beside the road')
    assert.equal(advanceGate({ progress: 0, hold: 0 }, gate, plotHeight(gate), [p], 0.1), 0)
  }
  // A gate turned the other way is still guarded from the outside.
  const turned = { ...town(), buildings: town().buildings.map(b => b === gate ? { ...b, rotation: Math.PI } : b) }
  const posts = desertFolk(turned).filter(p => p.owner === gate.id).map(p => sample(p, 2))
  assert.ok(posts.length === 2 && posts.every(p => p.z > gate.z + 1 && Math.cos(p.heading) > 0.9))
})

test('shoppers with baskets visit every stall in both bazaars, without walking through the counters', () => {
  const markets = of('bazaar'), shoppers = desertFolk(town()).filter(p => p.basket)
  assert.equal(shoppers.length, 8)
  let close = 0, all = 0
  const local = (b, p) => transform({ x: 0, z: 0 }, -b.rotation, p.x - b.x, p.z - b.z)
  for (const person of shoppers) {
    const seen = new Set()
    for (let t = 0; t < person.duration; t += 0.25) {
      const p = sample(person, t), shop = markets.find(b => contains(b, p))
      if (!shop) continue
      const { x, z } = local(shop, p)
      assert.ok(z > 0.9, 'In front of the counter')
      if (p.activity === 'work') seen.add(shop.id + Math.round(x / 2.5))
    }
    assert.equal(seen.size, 6)
  }
  for (let t = 0; t < 600; t += 0.5) {
    const at = shoppers.map(p => sample(p, t))
    for (const [i, p] of at.entries()) for (const q of at.slice(0, i)) all++, close += distance(p, q) < 0.4 && p.activity !== 'walk' && q.activity !== 'walk'
  }
  assert.ok(all && !close, 'No two stand in the same place')
  // A lone bazaar on open ground has customers of its own.
  const lone = { ...emptyOutpost(), buildings: [{ ...markets[0], id: 'lone' }] }
  assert.equal(desertFolk(lone).filter(p => p.basket).length, 4)
})

test('camels walk in line from their yard to the bazaar and home again', () => {
  game().toggleSnap()
  assert.equal(put('camelYard', -22, 34), '')
  const [train] = camelTrains(town())
  assert.ok(train && train.length > 10)
  const start = [0, 1, 2].map(i => train.pose(0, i))
  assert.ok(distance(start[2], of('camelYard')[0]) < 7)
  let near = Infinity, before = start
  for (let t = 0; t < 400; t += 0.1) {
    const line = Array.from({ length: camelsInTrain }, (_, i) => train.pose(t, i))
    near = Math.min(near, ...of('bazaar').map(b => distance(line[0], b)))
    for (const [i, p] of line.entries()) {
      assert.ok([p.x, p.y, p.z, p.heading].every(Number.isFinite))
      assert.ok(distance(p, before[i]) < 0.5, 'No camel jumps')
      if (p.moving) {
        const step = Math.hypot(p.x - before[i].x, p.z - before[i].z)
        // They look where they are going.
        if (step > 0.08) assert.ok((Math.sin(p.heading) * (p.x - before[i].x) + Math.cos(p.heading) * (p.z - before[i].z)) / step > 0.5)
      }
    }
    before = line
  }
  assert.ok(near < 7, near)
  assert.deepEqual(camelTrains(emptyOutpost()), [])
})
