import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { bridgeSections, goronCategories, goronModels, inspect, roadProfile, features, distance } from '../src/build/planning.ts'
import { starterVillage } from '../src/build/goronVillage.ts'
import { roadMesh } from '../src/build/roads.ts'
import { roadSurface } from '../src/build/roadSurface.ts'
import { goronResidents } from '../src/life/goronRoutines.ts'
import { route } from '../src/life/walking.ts'
import { readSave } from '../src/save.ts'
import { flushSave, onConstruction, onDemolition, siteOf, travel, useGame } from '../src/store.ts'
import { currentGround, height } from '../src/world/field.ts'
import { archway, bones, hearthPlace, landHeight, lavaGap, springs } from '../src/world/goronLand.ts'

const game = useGame.getState
let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }
beforeEach(() => {
  game().resetWorld()
  saved = undefined
  travel('goron')
})
const village = () => game().goron
function place(kind, x, z, turn = 0) {
  if (game().snap) game().toggleSnap()
  game().choose(kind)
  game().position({ x, z })
  if (turn) game().rotate(turn)
  const { problem } = game().action
  game().confirm()
  game().cancel()
  return problem ? undefined : village().buildings.at(-1)
}
const reason = (kind, x, z) => inspect({ ...village(), buildings: [], roads: [] }, { id: '', kind, x, z, rotation: 0 })
function draw(...stops) {
  game().choose('road')
  game().position({ x: stops[0][0], z: stops[0][1] })
  for (let i = 1; i < stops.length; i++) for (let t = 0.05; t < 1.001; t += 0.05)
    game().position({ x: stops[i - 1][0] + t * (stops[i][0] - stops[i - 1][0]), z: stops[i - 1][1] + t * (stops[i][1] - stops[i - 1][1]) }, true)
  game().finishStroke()
}

test('the ground follows the open map', () => {
  assert.equal(height(4, 6), landHeight(4, 6))
  travel('hyrule')
  assert.equal(currentGround(), null)
  assert.notEqual(height(4, 6), landHeight(4, 6))
  travel('goron')
  game().resetWorld()
  assert.equal(currentGround(), null)
})

test('every building goes anywhere on open ground and turns freely', () => {
  const sites = [[-20, 60], [30, 62], [2, 6], [60, 66], [-62, 86], [-40, 50], [36, 92], [70, -36], [-75, -8], [40, 120]]
  assert.equal(goronModels.length, sites.length)
  for (const [i, kind] of goronModels.entries()) {
    const [x, z] = sites[i], b = place(kind, x, z, i * 0.7)
    assert.ok(b, `${kind} ${x} ${z}: ${reason(kind, x, z)}`)
    assert.deepEqual([b.kind, b.x, b.z], [kind, x, z])
  }
  assert.equal(village().buildings.length, 2 + sites.length)
  // Nothing of it ends up in Hyrule.
  assert.deepEqual(game().world.buildings, [])
  for (const { items } of goronCategories) assert.ok(items.length)
})

test('most of the landscape is open for a home', () => {
  let open = 0, all = 0
  for (let x = -92; x < 93; x += 4) for (let z = -92; z < 143; z += 4) {
    all++
    if (!reason('rockHouse', x, z)) open++
  }
  assert.ok(open / all > 0.55, open / all)
})

test('buildings keep off the lava, the fire, the springs and the landmarks', () => {
  assert.equal(reason('rockHouse', -25, 16), 'Välj fast mark')
  assert.equal(reason('rockHouse', hearthPlace.x + 6, hearthPlace.z), 'Lämna plats kring elden')
  assert.equal(reason('hotSpring', springs[0].x, springs[0].z + 3), 'Källan är i vägen')
  assert.equal(reason('rockHouse', bones.x, bones.z), 'Skelettet är i vägen')
  assert.equal(reason('rockHouse', archway.x + 8, archway.z), 'Stenbågen är i vägen')
  assert.equal(reason('rockHouse', 99, 0), 'Utanför byggområdet')
})

test('a road over the lava becomes a bridge from rim to rim, well above it', () => {
  draw([-34, 24], [-10, 18], [2, 16])
  assert.equal(game().action.problem, '')
  game().confirm()
  const [road] = village().roads, deck = bridgeSections(village())
  assert.ok(deck.length > 20)
  for (const p of deck) {
    assert.ok(p.deck > 2.5)
    assert.ok(p.deck > height(p.x, p.z) - 0.1, 'The bridge clears the banks')
  }
  // Both ends rest on the level land above the channel.
  for (const p of [deck[0], deck.at(-1)]) assert.ok(lavaGap(p.x, p.z) > 3 && Math.abs(p.deck - height(p.x, p.z)) < 0.2)
  for (const g of [roadMesh(road.points, road.width), roadSurface(village().roads)])
    for (const a of Object.values(g.attributes)) assert.ok(a.count && a.array.every(Number.isFinite))
  // Gorons cross it on foot, and find no other way.
  const across = [{ x: -34, z: 24 }, { x: 1, z: 16 }]
  assert.ok(route(village(), ...across, false).length > 10)
  assert.equal(route({ ...village(), roads: [] }, ...across, false).length, 0)
})

test('roads end on firm ground, run under the arch and avoid the fire', () => {
  draw([-34, 24], [-24, 20])
  assert.equal(game().action.problem, 'Fortsätt till fast mark')
  game().cancel()
  draw([archway.x, archway.z - 12], [archway.x, archway.z + 12])
  assert.equal(game().action.problem, '')
  game().cancel()
  draw([hearthPlace.x - 9, hearthPlace.z + 1], [hearthPlace.x + 9, hearthPlace.z + 1])
  assert.equal(game().action.problem, 'Lämna plats kring elden')
  assert.ok(game().action.parts.some(p => p.valid))
})

test('stones make way for buildings and roads, can be taken away and come back with undo', () => {
  const all = features(village().seed), stone = all.find(f => distance(f, { x: -62, z: -74 }) < 8 && !village().removed.includes(f.id))
  assert.ok(place('stoneMine', stone.x, stone.z))
  assert.ok(village().removed.includes(stone.id))
  game().undo()
  assert.ok(!village().removed.includes(stone.id))
  game().select(stone)
  game().remove()
  assert.ok(village().removed.includes(stone.id))
  assert.deepEqual(game().world.removed, [])
  game().undo()
  assert.deepEqual(village(), starterVillage())
})

test('moving, turning, demolishing and undo work as in Hyrule, on a stack of their own', t => {
  const built = [], gone = []
  t.after(onConstruction(b => built.push(b.kind)))
  t.after(onDemolition(items => gone.push(...items.map(b => b.kind))))
  const home = place('caveHome', -20, 60)
  assert.deepEqual(built, ['caveHome'])
  game().move(home)
  game().position({ x: -20, z: 70 })
  game().confirm()
  assert.deepEqual([village().buildings.at(-1).id, village().buildings.at(-1).z], [home.id, 70])
  game().select(village().buildings.at(-1))
  assert.equal(game().turnSelected(), '')
  game().remove()
  assert.deepEqual([built, gone], [['caveHome'], ['caveHome']])
  assert.equal(village().buildings.length, 2)
  assert.equal(game().goronHistory.length, 4)
  travel('hyrule')
  game().undo()
  assert.equal(game().goronHistory.length, 4)
  travel('goron')
  for (let i = 0; i < 4; i++) game().undo()
  assert.deepEqual(village(), starterVillage())
})

test('the village is saved with its undo stack, and Hyrule keeps its own', () => {
  place('oreMill', 30, 62)
  draw([20, 70], [40, 74])
  game().confirm()
  travel('hyrule')
  game().choose('cottage')
  game().position({ x: -6, z: -10 })
  game().confirm()
  assert.equal(siteOf(game()).buildings[0].kind, 'cottage')
  flushSave()
  const save = readSave()
  assert.deepEqual(save.goron, village())
  assert.equal(save.goronHistory.length, 2)
  assert.equal(save.world.buildings.length, 1)
  assert.equal(save.history.length, 1)
  assert.equal(save.goron.roads.length, 1)
})

test('tools stay on their own map, but both villages have roads, walls, towers and gates', () => {
  for (const kind of ['cottage', 'iceTower', 'shellHouse', 'span']) {
    game().choose(kind)
    assert.equal(game().action.mode, 'explore', kind)
  }
  for (const kind of ['road', 'wall', 'tower', 'gate']) {
    game().choose(kind)
    assert.equal(game().action.mode, kind === 'road' || kind === 'wall' ? kind : 'build')
  }
  travel('hyrule')
  game().choose('rockHouse')
  assert.equal(game().action.mode, 'explore')
})

test('new homes bring residents who use the bridge', () => {
  const before = goronResidents(village()).length
  draw([-34, 24], [-10, 18], [2, 16])
  game().confirm()
  assert.ok(place('chiefHall', 3, 6))
  assert.ok(goronResidents(village()).length >= before + 2)
  const crossing = goronResidents(village()).some(r => {
    for (let t = 0; t < r.duration; t += 0.5) {
      const p = r.pose(t)
      if (lavaGap(p.x, p.z) < 0) return p.y > 2.5
    }
  })
  assert.ok(crossing)
  assert.ok(roadProfile(village().roads[0].points, 1).length)
})
