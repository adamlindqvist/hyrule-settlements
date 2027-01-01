import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { bridgeSections, catalog, checkRoad, features, hasBridge, inspect, installBuilding, nearby, plotHeight, shadowCategories, shadowKinds } from '../src/build/planning.ts'
import { shadowGate, shadowGrille, shadowTower, shadowWall } from '../src/build/shadowFort.ts'
import { eyeHeight, eyeModel, shadowStructure } from '../src/build/shadowModels.ts'
import { emptyLair, starterLair } from '../src/build/shadowTown.ts'
import { roadMesh } from '../src/build/roads.ts'
import { readSave } from '../src/save.ts'
import { flushSave, siteOf, travel, useGame, victories } from '../src/store.ts'
import { roof, viewPose } from '../src/view.ts'
import { arrival } from '../src/maps.ts'
import { bank, fieldEdge, height } from '../src/world/field.ts'
import { castle, crags, guardians, landGrowth, landHeight, maliceGap, poolGap, pools, pyre, regions, streams, sword } from '../src/world/shadowLand.ts'
import { dryGrass, shadowLandModel } from '../src/world/shadowLandModel.ts'

const game = useGame.getState
let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }
beforeEach(() => {
  game().resetWorld()
  saved = undefined
  travel('shadow')
})
const finite = (...meshes) => {
  for (const g of meshes) if (g) {
    const p = g.getAttribute('position')
    assert.ok(p.count && p.array.every(Number.isFinite))
  }
}
const candidate = (x, z, kind = 'bokoHut') => inspect(emptyLair(), { id: 'candidate', kind, x, z, rotation: 0 })

test('the land, the malice and the castle share one seeded landscape', () => {
  const model = shadowLandModel()
  finite(model.ground, model.malice, model.poison, model.horizon, ...Object.values(model.castle), ...Object.values(model.landmarks))
  assert.deepEqual(model.growth, landGrowth())
  const list = features(game().shadow.seed)
  assert.equal(list.length, model.growth.length)
  assert.ok(list.every((f, i) => f.id === i && f.name))
  assert.equal(new Set(model.growth.map(g => g.kind)).size, 7)
  // The camera stays above everything tall, and sinks again once it is cleared away.
  assert.ok(model.surface.top(pyre.x, pyre.z) > 10 && model.surface.top(sword.x, sword.z) > 20)
  const tree = model.growth.find(g => g.kind === 'snag' && g.size > 1), top = () => model.surface.top(tree.x, tree.z), before = top()
  model.surface.hidden.add(tree.id ?? model.growth.indexOf(tree))
  assert.ok(top() < before)
})

test('malice runs from the crater below the castle and splits around the giant sword', () => {
  assert.ok(maliceGap(castle.x, castle.z) < -15)
  for (const line of streams) for (const p of line) assert.ok(landHeight(p.x, p.z) < 0, `dry bed at ${p.x},${p.z}`)
  const [main, , west, east] = streams
  assert.ok(Math.hypot(main[0].x - castle.x, main[0].z - castle.z) < castle.pit)
  for (const arm of [west, east]) assert.ok(Math.hypot(arm[0].x - main.at(-1).x, arm[0].z - main.at(-1).z) < 1)
  assert.ok(west.some(p => p.z > sword.z && p.x < sword.x) && east.some(p => p.z > sword.z && p.x > sword.x))
  for (const p of pools) assert.ok(poolGap(p.x, p.z) < 0 && height(p.x, p.z) < 0)
  // Nothing grows in the malice or on the landmarks.
  for (const g of landGrowth()) {
    assert.ok(maliceGap(g.x, g.z) > 2 && fieldEdge(g.x, g.z) < 0)
    for (const p of [pyre, sword, ...guardians]) assert.ok(Math.hypot(g.x - p.x, g.z - p.z) > 4)
  }
})

test('there is plenty of room to build, but the landmarks and the malice stay clear', () => {
  let free = 0, total = 0
  for (let x = -92; x <= 92; x += 4) for (let z = -92; z < 145; z += 4) {
    total++
    if (!candidate(x, z)) free++
  }
  assert.ok(free / total > 0.5, `${free} of ${total}`)
  for (const r of regions) {
    let plots = 0
    for (let u = -r.radius; u <= r.radius; u += 4) for (let v = -r.radius; v <= r.radius; v += 4) if (!candidate(r.x + u, r.z + v)) plots++
    assert.ok(plots > 20, r.name)
  }
  assert.match(candidate(pyre.x, pyre.z), /skuggelden/)
  assert.match(candidate(sword.x, sword.z), /Jättesvärdet/)
  assert.match(candidate(guardians[0].x, guardians[0].z), /Stenvakten/)
  assert.equal(candidate(14, -8), 'Välj fast mark')
  assert.equal(candidate(64, -12), 'Välj fast mark')
  // A house fits on top of every crag, and there is a way up on foot.
  for (const c of crags) {
    assert.equal(candidate(c.x, c.z), '')
    const at = r => ({ x: c.x + r * Math.sin(c.door), z: c.z + r * Math.cos(c.door) }), way = [at(0), at(c.radius), at(c.radius + 12), at(c.radius + 18)]
    assert.equal(checkRoad(emptyLair(), way), '', `${c.x},${c.z}`)
    assert.ok(!hasBridge(way))
  }
})

test('the starter town keeps every rule, and its road crosses the malice towards Hyrule', () => {
  const town = starterLair()
  assert.deepEqual(siteOf(game()), town)
  for (const b of town.buildings) assert.equal(inspect(town, b), '', b.id)
  for (const r of town.roads) {
    assert.equal(checkRoad(town, r.points, r.width, r.id), '', r.id)
    finite(roadMesh(r.points, r.width))
  }
  const deck = bridgeSections(town)
  assert.ok(deck.some(p => maliceGap(p.x, p.z) < -3))
  assert.ok(deck.every(p => p.deck > height(p.x, p.z) - 0.12))
  // Everything in the way has been cleared, and nothing else.
  const removed = new Set(town.removed)
  for (const b of town.buildings) for (const f of nearby(town, b)) assert.ok(!removed.has(f.id))
  assert.ok(removed.size < 40)
  const kinds = new Set(town.buildings.map(b => b.kind))
  for (const kind of ['shadowKeep', 'bokoHut', 'mobHouse', 'trollCave', 'nightMarket', 'warCamp', 'gate', 'tower', 'wall']) assert.ok(kinds.has(kind), kind)
  flushSave()
  assert.deepEqual(readSave().shadow, town)
})

test('all twelve buildings fit their plots, glow, and keep below the camera', () => {
  assert.equal(shadowKinds.length, 12)
  assert.deepEqual(shadowCategories.map(c => c.name), ['Hem', 'Byliv', 'Borg', 'Väg'])
  for (const kind of shadowKinds) for (const variant of [0, 3, 17]) {
    const { shell, glow } = shadowStructure(kind, variant, true), { width, depth } = catalog[kind]
    finite(shell, glow, shadowStructure(kind).shell)
    assert.ok(glow, kind)
    for (const g of [shell, glow]) {
      g.computeBoundingBox()
      const { min, max } = g.boundingBox
      assert.ok(Math.max(-min.x, max.x) < width / 2 + 0.45 && Math.max(-min.z, max.z) < depth / 2 + 0.45, kind)
      assert.ok(max.y < roof[kind], `${kind} is ${max.y} high`)
    }
    assert.ok(roof[kind] - shell.boundingBox.max.y < 2.2, kind)
  }
  // The eye moves on its own in the town, and belongs to the tower in pictures.
  const count = armed => shadowStructure('eyeTower', undefined, armed).shell.getAttribute('position').count
  assert.ok(count(true) > count(false))
  const { b, light } = eyeModel()
  finite(b.geometry(), light.geometry())
  assert.ok(eyeHeight + 1.2 < roof.eyeTower)
  for (const single of [true, false]) {
    for (const make of [shadowTower, shadowGate]) finite(make(single).shell)
    finite(shadowWall({ id: 'w', kind: 'wall', x: -50, z: 60, rotation: 0.4, length: 5 }, single).shell)
  }
  assert.equal(shadowTower(true).glow, null)
  finite(shadowGrille())
})

test('the tools of the other maps stay at home, and building here is saved and undone', () => {
  useGame.setState({ shadow: emptyLair() })
  for (const kind of ['cottage', 'nestHome', 'domeHome', 'rail', 'catapult']) {
    game().choose(kind)
    assert.equal(game().action.mode, 'explore', kind)
  }
  let w = emptyLair()
  const sites = []
  for (let z = 60; z < 140; z += 11) for (let x = -80; x < 80; x += 11) sites.push([x, z])
  for (const kind of shadowKinds) {
    // The first free plot on level ground.
    const b = sites.map(([x, z]) => ({ id: kind, kind, x, z, rotation: 0 })).find(b => !inspect(w, b))
    assert.ok(b, kind)
    w = installBuilding(w, b)
    assert.ok(Number.isFinite(plotHeight(b)))
  }
  useGame.setState({ shadow: w, shadowWins: 4, desertWins: 2 })
  game().choose('eyeTower')
  game().position({ x: -60, z: 30 })
  assert.equal(game().action.problem, '')
  game().confirm()
  assert.equal(game().shadow.buildings.length, 13)
  const grown = game().shadow
  flushSave()
  assert.deepEqual(readSave().shadow, grown)
  assert.equal(readSave().shadowHistory.length, 1)
  game().undo()
  assert.deepEqual(game().shadow, w)
  assert.equal(victories(game()), 4)
  travel('desert')
  assert.equal(victories(game()), 2)
  game().resetWorld()
  assert.deepEqual([game().shadowWins, game().shadow], [0, starterLair()])
})

test('a road drawn over the malice becomes a bridge, and walls follow the ground', () => {
  useGame.setState({ shadow: emptyLair() })
  game().choose('road')
  game().position({ x: -2, z: 18 })
  for (let x = -1; x <= 26; x++) game().position({ x, z: 18 }, true)
  game().finishStroke()
  game().confirm()
  assert.ok(bridgeSections(game().shadow).some(p => maliceGap(p.x, p.z) < -3))
  game().undo()
  game().choose('wall')
  game().position({ x: -50, z: 44 })
  for (let x = -49; x <= -30; x++) game().position({ x, z: 44 }, true)
  game().finishStroke()
  game().confirm()
  game().cancel()
  for (const kind of ['gate', 'tower']) {
    game().choose(kind)
    game().position({ x: kind === 'gate' ? -40 : -50, z: 44 })
    assert.equal(game().action.problem, '')
    game().confirm()
    game().cancel()
  }
  const w = game().shadow
  for (const b of w.buildings) assert.equal(inspect(w, b), '', b.id)
  assert.ok(w.buildings.some(b => b.kind === 'wall'))
})

test('dry grass makes way for the town and grows back', () => {
  const grass = dryGrass(), g = grass.geometry, total = g.attributes.position.count
  finite(g)
  grass.clear((x, z) => Math.hypot(x - pyre.x, z - pyre.z) < 20)
  assert.ok(g.drawRange.count > 0 && g.drawRange.count < total)
  grass.clear(() => false)
  assert.equal(g.drawRange.count, total)
  // None of it grows in the malice or the pools.
  const p = g.attributes.position
  for (let i = 0; i < p.count; i += 37) assert.ok(bank(p.getX(i), p.getZ(i)) > 0)
})

test('saves from before this world open with its starter town, and damage stays contained', () => {
  travel('goron')
  flushSave()
  const old = JSON.parse(saved)
  for (const k of ['shadow', 'shadowHistory', 'shadowWins']) delete old[k]
  saved = JSON.stringify(old)
  const data = readSave()
  assert.deepEqual([data.activeMap, data.shadow, data.shadowHistory, data.shadowWins], ['goron', undefined, [], 0])
  saved = JSON.stringify({ ...old, shadow: { ...emptyLair(), buildings: [null, { kind: 'cottage' }, starterLair().buildings[0]], removed: [3, 99999] }, shadowWins: -1 })
  const fixed = readSave()
  assert.deepEqual([fixed.shadow.buildings.length, fixed.shadow.removed, fixed.shadowWins], [1, [3], 0])
  assert.deepEqual(fixed.goron, game().goron)
})

test('the camera never enters a house, a crag or the sword on a low orbit', () => {
  const { surface } = shadowLandModel(), town = starterLair()
  for (const [x, z] of [[pyre.x, pyre.z], [sword.x, sword.z], [crags[0].x, crags[0].z], [pyre.x, pyre.z - 17]])
    for (let heading = 0; heading < 6.28; heading += 0.4) for (const distance of [6, 12, 24]) {
      const pose = viewPose({ ...arrival('shadow'), x, z, heading, distance, pitch: 0.1 }, height(x, z), town, surface, 'shadow')
      assert.ok(pose.y > height(pose.x, pose.z) + 0.8 && pose.y >= surface.top(pose.x, pose.z))
    }
})
