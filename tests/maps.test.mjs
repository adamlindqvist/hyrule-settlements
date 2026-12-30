import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld } from '../src/build/planning.ts'
import { starterPlots } from '../src/build/goronPlots.ts'
import { starterVillage } from '../src/build/goronVillage.ts'
import { pan, pickBuilding, target, zoom } from '../src/input.ts'
import { arrival, focusOnMap, maps } from '../src/maps.ts'
import { readSave } from '../src/save.ts'
import { flushSave, travel, useGame } from '../src/store.ts'
import { LIMIT, SOUTH } from '../src/world/field.ts'
import { prepareWorld } from '../src/world/prepare.ts'

const game = useGame.getState
let raw
beforeEach(() => {
  game().resetWorld()
  raw = undefined
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, data) => { raw = data } } }
})

test('only the destination generates its playable terrain and buildings', () => {
  const field = prepareWorld('hyrule')
  assert.ok(field.keep && field.skyline)
  assert.ok(!field.domain && !field.city && !field.skyline.water)
  const lake = prepareWorld('zora')
  assert.ok(lake.domain.water && lake.terrain && !lake.keep && !lake.city && !lake.landmarks)
  assert.ok(lake.domain.city.attributes.position.count > field.skyline.city.attributes.position.count)
  const mountain = prepareWorld('goron')
  assert.ok(mountain.land.lava && mountain.land.volcano && !mountain.keep && !mountain.domain)
  for (const { map, surface } of [lake, mountain]) {
    const { x, z } = arrival(map)
    assert.ok(Number.isFinite(surface.top(x, z)))
  }
})

test('each map saves its own view and undo stack across a full round trip and reload', () => {
  const views = {}
  for (const [map, kind] of [['hyrule', 'cottage'], ['zora', 'shellHouse'], ['goron', 'rockHouse']]) {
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
  assert.equal(saved.activeMap, 'goron')
  const { camera, ...data } = saved
  useGame.setState(data)
  Object.assign(target, camera)
  const { world } = game()
  assert.equal(game().goron.buildings.length, 3)
  assert.equal(world.zoraPlots.length, 1)
  assert.equal(world.buildings.length, 1)
  for (const map of maps) {
    travel(map)
    assert.deepEqual(target, views[map])
    assert.equal(readSave().activeMap, map)
    game().undo()
    if (map === 'hyrule') assert.equal(game().world.zoraPlots.length, 1)
    if (map !== 'goron') assert.equal(game().goron.buildings.length, 3)
  }
  assert.equal(game().world.buildings.length, 0)
  assert.deepEqual(game().goron, starterVillage())
  assert.equal(game().world.zoraPlots, undefined)
})

test('travel cancels unfinished work and confines gestures and tools to one map', () => {
  game().choose('road')
  game().position({ x: 1, z: 1 })
  travel('zora')
  assert.equal(game().action.mode, 'explore')
  assert.deepEqual(readSave().world, emptyWorld())
  for (const map of maps) {
    travel(map)
    for (const kind of ['cottage', 'shellHouse', 'rockHouse']) {
      game().choose(kind)
      const local = { hyrule: 'cottage', zora: 'shellHouse', goron: 'rockHouse' }[map]
      assert.equal(game().action.mode === 'explore', kind !== local)
      game().cancel()
    }
    for (const side of [-999, 999]) {
      pan(side, 999)
      const { x, z } = target
      assert.deepEqual(focusOnMap(map, x, z), { x, z })
      assert.ok(map === 'zora' ? x > LIMIT : Math.abs(x) <= LIMIT && z >= -LIMIT && z <= SOUTH || map === 'hyrule')
    }
  }
})

test('mixed legacy history splits into local edits without dropping the other towns', () => {
  const field = emptyWorld()
  const village = { ...field, buildings: [{ id: 'm', kind: 'market', x: 6, z: 4, rotation: 0 }] }
  const lake = { ...village, zoraPlots: ['spring', null, null, null, null, null], zoraBridge: true }
  raw = JSON.stringify({ version: 2, snap: true, camera: arrival('zora'),
    world: { ...lake, goronPlots: starterPlots }, history: [field, village, lake] })
  const saved = readSave()
  assert.equal(saved.activeMap, 'zora')
  assert.deepEqual(saved.zoraHistory, [null])
  assert.deepEqual(saved.goronHistory, [])
  assert.deepEqual(saved.history, [field])
  assert.equal(saved.world.zoraPlots[0].kind, 'spring')
  assert.deepEqual(saved.world.goronPlots, starterPlots)
})
