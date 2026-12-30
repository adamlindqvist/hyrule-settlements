import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, goronModels, inspect } from '../src/build/planning.ts'
import { readGoronPlots } from '../src/build/goronPlots.ts'
import { goronBuilding, goronStructure } from '../src/build/goronModels.ts'
import { emptyVillage, inGoron, starterVillage } from '../src/build/goronVillage.ts'
import { home, pan, target, visitGoron } from '../src/input.ts'
import { hammerPose } from '../src/life/goronCombat.ts'
import { goronFigures } from '../src/life/goronFigures.ts'
import { goronResidents } from '../src/life/goronRoutines.ts'
import { arrival } from '../src/maps.ts'
import { readSave } from '../src/save.ts'
import { useGame } from '../src/store.ts'
import { goron, height, LIMIT, SOUTH } from '../src/world/field.ts'
import { hearthPlace, lavaGap } from '../src/world/goronLand.ts'

const world = emptyWorld()
const legacy = [...Array(6).fill('rockHouse'), 'stoneMine', 'ironMine', 'lavaForge', 'mineRail']
const full = readGoronPlots(legacy)

test('the camera covers the whole landscape, and older views of the town start over by the fire', () => {
  try {
    visitGoron(1.6)
    assert.deepEqual({ ...target }, arrival('goron', 1.6))
    const save = { version: 3, activeMap: 'goron', views: {}, world, history: [], zoraHistory: [], goronHistory: [], camera: { ...target }, snap: true }
    globalThis.window = { localStorage: { getItem: () => JSON.stringify(save) } }
    assert.deepEqual(readSave().camera, target)
    pan(0, 1000)
    assert.equal(target.z, -LIMIT)
    pan(0, -1000)
    assert.equal(target.z, SOUTH)
    Object.assign(save.camera, { x: 82, z: -138 })
    assert.deepEqual(readSave().camera, arrival('goron'))
    useGame.getState().resetWorld()
    assert.equal(target.z, home.z)
  } finally {
    delete globalThis.window
    Object.assign(target, home)
  }
})

test('models and figures are finite, centred on their plots and stand on a deep plinth', () => {
  for (const kind of goronModels) for (const g of Object.values(goronBuilding(kind, 1))) g?.dispose()
  for (const geo of [...Object.values(goronFigures()), ...goronModels.flatMap(kind => Object.values(goronStructure(kind, 0)))]) {
    if (!geo) continue
    for (const a of Object.values(geo.attributes)) assert.ok(a.count && a.array.every(Number.isFinite))
  }
  for (const kind of goronModels) {
    const { shell } = goronStructure(kind)
    shell.computeBoundingBox()
    const { min, max } = shell.boundingBox
    assert.ok(min.y < -2 && max.y > 2.5, kind)
    assert.ok(Math.abs(min.x + max.x) < 1.4 && Math.abs(min.z + max.z) < 1.4, `${kind} ${min.x} ${max.x} ${min.z} ${max.z}`)
  }
})

test('every house from the old town in the volcano gets a place around the fire', () => {
  for (const old of [undefined, [], full]) {
    const village = starterVillage(old), kinds = old ? old.map(p => p.kind) : ['rockHouse', 'rockHouse']
    assert.deepEqual(village.buildings.map(b => b.kind), kinds)
    inGoron(() => {
      for (const b of village.buildings) {
        assert.equal(inspect(village, b), '')
        assert.ok(Math.hypot(b.x - hearthPlace.x, b.z - hearthPlace.z) < 40)
      }
    })
  }
  assert.deepEqual(starterVillage(), starterVillage())
  // Asking about Goron never changes the ground in Hyrule.
  const before = height(10, 10)
  starterVillage(full)
  assert.equal(height(10, 10), before)
})

test('older saves keep Hyrule, the lake and the old town, whatever the Gorons built', () => {
  const lake = [{ id: 'a', kind: 'shellHouse', x: 190, z: 30, rotation: 0 }]
  const outside = ['ironMine', 'caveHome', 'rockHouse', 'hotSpring'].map((kind, i) => ({ kind, x: -30 + 12 * i, z: 70, rotation: i }))
  const views = { hyrule: home, goron: { ...home, x: goron.x + 1, z: goron.z + 18 } }
  const save = { version: 3, activeMap: 'hyrule', views, camera: home, snap: true, history: [], zoraHistory: [],
    goronHistory: [null, { trails: null }, [outside[0]]],
    world: { ...world, removed: [3], zoraPlots: lake, goronPlots: [full[0], ...outside], goronTrails: [{ id: 't' }] } }
  globalThis.window = { localStorage: { getItem: () => JSON.stringify(save) } }
  try {
    const loaded = readSave()
    assert.deepEqual(loaded.world.removed, [3])
    assert.equal(loaded.world.zoraPlots.length, 1)
    assert.deepEqual(loaded.world.goronPlots.map(p => p.kind), ['rockHouse', 'ironMine', 'rockHouse', 'hotSpring'])
    assert.equal(loaded.goron, undefined)
    assert.deepEqual(loaded.goronHistory, [])
    assert.deepEqual(loaded.views.goron, arrival('goron'))
    // Damaged parts of the new village are skipped, and the rest stays.
    const good = { id: 'g', kind: 'oreMill', x: 60, z: 90, rotation: 1 }, road = { id: 'r', kind: 'road', points: [{ x: 0, z: 90 }, { x: 9, z: 90 }] }
    save.goron = { ...emptyVillage(), buildings: [good, null, { ...good, id: 'x', kind: 'castle' }, { ...good, id: 'y', x: 900 }],
      roads: [road, { id: 'q' }], removed: [1, -4, 'a', 1e6] }
    save.goronHistory = [emptyVillage(), 'broken']
    const { goron: village, goronHistory } = readSave()
    assert.deepEqual(village, { ...emptyVillage(), buildings: [good], roads: [road], removed: [1] })
    assert.deepEqual(goronHistory, [emptyVillage()])
  } finally { delete globalThis.window }
})

test('residents walk on the ground, stay out of the lava and find their way at an even pace', () => {
  inGoron(() => {
    const village = starterVillage(full), limits = { walk: 1, carry: 0.8, run: 1.9, roll: 3 }
    const residents = goronResidents(village)
    assert.ok(residents.length >= full.length + 3)
    const actions = new Set()
    let furthest = 0
    for (const r of residents) {
      let last = r.pose(0), start = last
      for (let t = 0.1; t < r.duration; t += 0.1) {
        const p = r.pose(t)
        actions.add(p.action)
        assert.ok(Object.values(p).every(v => typeof v === 'string' || Number.isFinite(v)))
        assert.ok(lavaGap(p.x, p.z) > 2)
        assert.ok(Math.abs(p.y - height(p.x, p.z)) < 0.6, `${p.action} ${p.y - height(p.x, p.z)}`)
        if (p.action === last.action && p.action in limits)
          assert.ok(Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) * 10 <= limits[p.action] + 0.05)
        furthest = Math.max(furthest, Math.hypot(p.x - start.x, p.z - start.z))
        last = p
      }
    }
    assert.ok(furthest > 12)
    for (const action of ['walk', 'run', 'carry', 'talk', 'sit', 'smith', 'home']) assert.ok(actions.has(action), action)
  })
})

test('residents keep their appearance when a neighbouring building disappears', () => {
  inGoron(() => {
    const village = starterVillage(full)
    const residents = goronResidents(village)
    const appearance = ({ style, width, tint, color, size }) => [style, width, tint, color, size]
    assert.ok(new Set(residents.map(r => r.style)).size >= 5)
    assert.equal(residents.filter(r => r.style === 'miner').length, 2)
    const remaining = goronResidents({ ...village, buildings: village.buildings.slice(1) })
    assert.deepEqual(remaining.slice(4).map(appearance), residents.slice(5).map(appearance))
  })
})

test('warriors draw back, strike on damage and recover to a breathing guard', () => {
  const idle = hammerPose(1, 0, { swing: 0 })
  const raised = hammerPose(1, 0, { swing: 0, contactIn: 0.15 })
  const hit = hammerPose(3, 0, { swing: 0.32 })
  assert.ok(raised.arm < idle.arm && raised.lean < 0)
  assert.ok(hit.lean > 0 && hit.handle > Math.PI / 2 && hit.dip > 0)
  assert.deepEqual(hammerPose(1, 0), hit)
  const recovered = hammerPose(3, 0, { swing: 1e-8 })
  for (const key of Object.keys(idle)) assert.ok(Math.abs(recovered[key] - idle[key]) < 1e-8)
  assert.notEqual(hammerPose(3, 1, { swing: 0 }).arm, idle.arm)
})
