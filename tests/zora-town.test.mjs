import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { catalog, checkRoad, distance, entrance, hasBridge, inspect, overWater, pierLevel, planRoad, plotHeight, roadProfile, zoraCategories, zoraKinds } from '../src/build/planning.ts'
import { roadMesh } from '../src/build/roads.ts'
import { zoraStructure } from '../src/build/zoraModels.ts'
import { emptyTown, inZora, starterTown } from '../src/build/zoraTown.ts'
import { chart, fishers, lakeFolk, roadNet } from '../src/life/lakeTraffic.ts'
import { sample } from '../src/life/routines.ts'
import { readSave } from '../src/save.ts'
import { flushSave, travel, useGame } from '../src/store.ts'
import { height } from '../src/world/field.ts'
import { pearl, shoreGap, zoraGround } from '../src/world/zoraLand.ts'

const game = useGame.getState
let raw
beforeEach(() => {
  raw = undefined
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, data) => { raw = data } } }
  game().resetWorld()
})
const plot = (kind, x, z, rotation = 0, id = kind) => ({ id, kind, x, z, rotation })
const lake = { x: 40, z: 14 }, meadow = { x: 84, z: 22 }
// The old city: a platform `r` from the palace, at an angle from the way to Hyrule.
const old = (id, kind, a, r) => ({ id, kind, rotation: 0, x: 144 - r * Math.cos(a), z: r * Math.sin(a) })

test('every building stands on open water as well as on land', () => {
  inZora(() => {
    for (const kind of zoraKinds) for (const p of [lake, meadow]) {
      const b = plot(kind, p.x, p.z)
      assert.equal(inspect(emptyTown(), b), '', kind)
      assert.equal(overWater(b), p === lake)
      if (p === lake) assert.ok(Math.abs(plotHeight(b) - zoraGround.pier) < 1e-9)
      else assert.ok(plotHeight(b) >= height(p.x, p.z) - 0.15)
    }
    assert.ok(inspect(emptyTown(), plot('villa', pearl.x + 3, pearl.z)))
    assert.ok(inspect(emptyTown(), plot('villa', 200, 0)))
    assert.equal(inspect({ ...emptyTown(), buildings: [plot('villa', lake.x, lake.z)] }, plot('spring', lake.x + 2, lake.z)), 'En annan byggnad är i vägen')
  })
  assert.deepEqual(new Set(zoraCategories.flatMap(c => c.items)), new Set([...zoraKinds, 'wall', 'tower', 'gate', 'road']))
})

test('a road becomes a bridge over the water, may end out there and meets others at one height', () => {
  inZora(() => {
    const across = [{ x: 84, z: 20 }, { x: 62, z: 16 }, { x: 40, z: 14 }]
    assert.equal(checkRoad(emptyTown(), across, 2), '')
    assert.ok(hasBridge(across, 2))
    const line = roadProfile(across, 2)
    assert.equal(line[0].deck, null)
    assert.ok(Math.abs(line.at(-1).deck - zoraGround.pier) < 1e-9)
    for (let i = 1; i < line.length; i++) {
      const y = p => p.deck ?? height(p.x, p.z) + 0.05
      assert.ok(Math.abs(y(line[i]) - y(line[i - 1])) < 0.2, `step at ${line[i].x}`)
      if (line[i].deck !== null) assert.ok(line[i].deck > Math.max(0, height(line[i].x, line[i].z)))
    }
    // Bridges may cross and branch off anywhere.
    const town = { ...emptyTown(), roads: [{ id: 'a', kind: 'road', points: across, width: 2 }] }
    assert.equal(checkRoad(town, [{ x: 46, z: 4 }, { x: 46, z: 26 }], 1), '')
    assert.equal(pierLevel(46, 14.6), zoraGround.pier)
    assert.equal(pierLevel(84, 20), undefined)
    // A bridge reaches right up to a door, but not through the house.
    const house = plot('shellHouse', 40, 24, Math.PI)
    const door = entrance(house, 0.64), w = { ...emptyTown(), buildings: [house] }
    assert.equal(checkRoad(w, [{ x: 40, z: 12 }, door], 1), '')
    assert.ok(checkRoad(w, [{ x: 40, z: 12 }, { x: 40, z: 30 }], 1))
    const parts = planRoad(w, [{ x: 40, z: 12 }, { x: 40, z: 30 }], 1).parts
    assert.ok(parts.some(p => p.valid) && parts.some(p => !p.valid))
    const mesh = roadMesh(across, 2, () => false)
    assert.ok(mesh.attributes.position.array.every(Number.isFinite))
  })
})

test('models stay within their plots', () => {
  for (const kind of zoraKinds) for (const water of [true, false]) {
    const { array, count } = zoraStructure(kind, water).attributes.position
    for (let i = 0; i < count; i++) assert.ok(Math.hypot(array[3 * i], array[3 * i + 2]) < catalog[kind].width / 2 + 0.25, kind)
  }
})

test('a new town is small: a ring around the pearl, a way ashore and two homes', () => {
  const town = starterTown()
  assert.deepEqual(town.buildings.map(b => b.kind), ['shellHouse', 'shellHouse'])
  assert.deepEqual(town.roads.map(r => r.id), ['ring-0', 'shore-0'])
  assert.deepEqual(town, starterTown())
  inZora(() => {
    for (const b of town.buildings) assert.equal(inspect(town, b), '')
    const { x, z } = town.roads[1].points.at(-1)
    assert.ok(shoreGap(x, z) > 1)
  })
})

test('the old city moves to the new lake with its houses and bridges', () => {
  const plots = [old('a', 'shellHouse', -0.5, 28.8), old('b', 'fishPool', -0.95, 29), old('c', 'villa', 0.6, 29), old('d', 'spring', 1.4, 29),
    old('e', 'crystalSpire', 2.4, 30), old('f', 'boatHouse', 2.9, 50), old('g', 'fishMarket', -2.6, 45), old('h', 'lakeTower', 3.1, 80)]
  const point = (a, r) => { const { x, z } = old('', '', a, r); return { x, z } }
  const spans = [{ id: 's', kind: 'span', points: [point(2.6, 23), point(2.7, 40), point(2.9, 46)] }]
  const town = starterTown(plots, spans)
  assert.deepEqual(town.buildings.map(b => [b.id, b.kind]), plots.map(p => [p.id, p.kind]))
  assert.ok(town.roads.some(r => r.id.startsWith('s-')))
  inZora(() => {
    assert.ok(town.buildings.filter(overWater).length >= 6)
    for (const b of town.buildings) assert.equal(inspect(town, b), '', b.kind)
    for (const r of town.roads) assert.equal(checkRoad(town, r.points, r.width, r.id), '')
    // Those that had a gangway still have a way to the ring.
    const walk = roadNet(town), house = town.buildings[0]
    assert.ok(walk(entrance(house, 0.9), { x: pearl.x + 23, z: pearl.z }))
  })
  // A crowded city keeps every house.
  const many = Array.from({ length: 60 }, (_, i) => old('m' + i, zoraKinds[i % 8], i * 0.7, 29 + 9.5 * Math.floor(i / 9)))
    .filter(p => Math.hypot(p.x - 200, p.z) < 88)
  assert.equal(starterTown(many).buildings.length, many.length)
})

test('building, moving, tearing down and undoing work as in the other towns, and survive a reload', () => {
  travel('zora')
  const start = game().zora
  game().choose('villa')
  game().position(lake)
  game().confirm()
  const villa = game().zora.buildings.at(-1)
  assert.equal(villa.kind, 'villa')
  game().choose('road')
  assert.equal(game().action.width, 2)
  game().position({ x: 44, z: 6 })
  game().position({ x: 80, z: 16 })
  game().finishStroke()
  game().confirm()
  assert.equal(game().zora.roads.length, start.roads.length + 1)
  assert.equal(game().world.buildings.length, 0)
  game().select(villa)
  assert.equal(game().turnSelected(), '')
  game().select(game().zora.buildings.at(-1))
  game().remove()
  assert.equal(game().zora.buildings.length, start.buildings.length)
  game().undo()
  assert.equal(game().zora.buildings.length, start.buildings.length + 1)
  flushSave()
  const saved = readSave()
  assert.deepEqual(saved.zora, game().zora)
  assert.equal(saved.zoraSteps.length, game().zoraHistory.length)
  while (game().zoraHistory.length) game().undo()
  assert.deepEqual(game().zora, start)
  // Tools from elsewhere stay out.
  for (const kind of ['cottage', 'rockHouse', 'rail', 'catapult']) {
    game().choose(kind)
    assert.equal(game().action.mode, 'explore')
  }
})

test('trees give way to a house and come back when it is undone', () => {
  travel('zora')
  game().choose('shellHouse')
  game().position({ x: -87, z: 30 })
  if (game().action.problem) game().position({ x: -84, z: 34 })
  assert.equal(game().action.problem, '')
  const before = game().zora.removed.length
  game().confirm()
  assert.ok(game().zora.removed.length > before)
  game().undo()
  assert.equal(game().zora.removed.length, before)
})

test('damaged parts of the town never spoil the rest of the save, and the old city stays in it', () => {
  const plots = [old('a', 'villa', 0.6, 29)]
  useGame.setState({ world: { ...game().world, zoraPlots: plots } })
  flushSave()
  const data = JSON.parse(raw), good = plot('villa', 40, 14)
  data.zora = { ...emptyTown(), buildings: [good, null, { ...good, id: 'x', kind: 'castle' }, { ...good, id: 'y', x: 900 }], roads: [{ id: 'q' }], removed: [1, -4, 1e6] }
  data.zoraSteps = [emptyTown(), 'broken']
  raw = JSON.stringify(data)
  const saved = readSave()
  assert.deepEqual(saved.zora, { ...emptyTown(), buildings: [good], removed: [1] })
  assert.deepEqual(saved.zoraSteps, [emptyTown()])
  assert.deepEqual(saved.world.zoraPlots, plots)
  // A save from before the new landscape has no town yet.
  delete data.zora
  raw = JSON.stringify(data)
  assert.equal(readSave().zora, undefined)
})

test('residents walk on floors and bridges, swim in open water and never pass through houses', () => {
  inZora(() => {
    const town = { ...starterTown(), buildings: [...starterTown().buildings, plot('fishPool', 34, 24), plot('villa', 84, 22), plot('fishMarket', 84, 34), plot('spring', 44, 2), plot('boatHouse', 40, 38)] }
    const folk = lakeFolk(town)
    assert.ok(folk.some(p => p.swim) && folk.some(p => !p.swim))
    assert.equal(folk.filter(p => p.armed).length, 3)
    for (const person of folk) for (let t = 0; t < person.duration; t += 0.4) {
      const p = sample(person, t)
      assert.ok([p.x, p.y, p.z, p.heading].every(Number.isFinite))
      if (person.swim && p.activity === 'walk') assert.ok(shoreGap(p.x, p.z) < 0.4, `${person.owner} ${p.x} ${p.z}`)
      if (!person.swim) assert.ok(p.y > Math.max(0, height(p.x, p.z)) - 0.35, `${person.owner} ${p.x} ${p.y} ${p.z}`)
    }
    const [boat] = fishers(town)
    let far = 0
    for (let t = 0; t < boat.duration; t += 0.4) {
      const p = sample(boat, t)
      assert.ok(shoreGap(p.x, p.z) < -1)
      for (const b of town.buildings) assert.ok(distance(p, b) > 3.4)
      far = Math.max(far, distance(p, { x: 40, z: 38 }))
    }
    assert.ok(far > 9)
    // An island in the way means a detour.
    assert.ok(chart(town, 0.5).course({ x: 0, z: 34 }, { x: 0, z: -20 }).length > 2)
  })
})
