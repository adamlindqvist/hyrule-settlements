import { army } from './army.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { catalog, categories, emptyWorld, plotHeight } from '../src/build/planning.ts'
import { modelGeometry } from '../src/build/models.ts'
import { Catapults, armAngle, cup, loadScale, pivot, stonePosition } from '../src/life/catapults.ts'
import { Raids } from '../src/life/raids.ts'
import { population } from '../src/life/routines.ts'
import { flushSave, useGame } from '../src/store.ts'
import { readSave } from '../src/save.ts'

const site = { kind: 'catapult', id: 'one', x: -2, z: -6, rotation: 0 }
const monster = (x, z) => ({ x, z, y: 0, heading: 0, hp: 1, maxHealth: 1, kind: 'regular' })

test('defence menu, immediate placement, saving, removal and undo', t => {
  let raw
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, value) => { raw = value } } }
  t.after(() => { delete globalThis.window })
  assert.ok(categories.find(g => g.name === 'Försvar').items.includes(site.kind))
  const game = useGame.getState
  game().resetWorld()
  game().choose(site.kind)
  game().position(site)
  assert.equal(game().action.problem, '')
  game().confirm()
  const b = game().world.buildings[0]
  assert.equal(b.kind, 'catapult')
  assert.deepEqual(population(game().world), [])
  game().select(b)
  game().remove()
  assert.equal(game().world.buildings.length, 0)
  game().undo()
  flushSave()
  assert.deepEqual(readSave().world.buildings, [b])
})

test('loaded preview fits its plot and the rock leaves the moving cup without a jump', () => {
  const geo = modelGeometry('catapult')
  geo.computeBoundingBox()
  const { min, max } = geo.boundingBox
  assert.ok(Math.max(-min.x, max.x, -min.z, max.z) <= catalog.catapult.width / 2)
  geo.dispose()
  const control = new Catapults()
  control.sync([site])
  const target = monster(8, 8)
  for (let i = 0; i < 100 && !control.shots.length; i++)
    control.update(.01, [target], () => false, assert.fail)
  const [shot] = control.shots
  const { yaw, cycle } = control.engines.get(site.id)
  assert.equal(loadScale(cycle), 0)
  const at = new Vector3(0, cup.y, cup.z)
    .applyAxisAngle(new Vector3(1, 0, 0), armAngle(cycle - shot.age))
    .applyAxisAngle(new Vector3(0, 1, 0), yaw)
    .add(new Vector3(site.x, plotHeight(site) + pivot, site.z))
  assert.ok(at.distanceTo(new Vector3(shot.from.x, shot.from.y, shot.from.z)) < 1e-6)
  assert.ok(stonePosition(shot, shot.duration / 2).y > shot.from.y + 3)
  assert.equal(stonePosition(shot, shot.duration).x, shot.to.x)
  target.x = 50
  control.sync([])
  const hits = []
  for (let i = 0; i < 60; i++) control.update(.05, [], () => false, p => hits.push(p))
  assert.deepEqual(hits, [shot.to])
  assert.equal(hits[0].x, 8)
})

test('engines spread their fire, ignore distant enemies, reload and stop when ruined', () => {
  const control = new Catapults()
  control.sync([site, { ...site, x: -9, id: 'two' }])
  const enemies = [monster(-2, 8), monster(-2, 13), monster(-2, 60)]
  let hits = 0
  const advance = (n, broken = false) => {
    for (let i = 0; i < n; i++) control.update(.05, enemies, () => broken, () => hits++)
  }
  advance(20)
  assert.deepEqual(new Set(control.shots.map(s => s.target)), new Set(enemies.slice(0, 2)))
  advance(120)
  assert.equal(hits, 4)
  advance(100, true)
  assert.equal(hits, 4)
  enemies.splice(0, 2)
  advance(100)
  assert.equal(hits, 4)
})

test('an automatic shot hits a cluster only on landing and can end a raid', () => {
  const w = { ...emptyWorld(), buildings: [site] }
  const raids = new Raids(() => .5)
  assert.ok(raids.startNow(w, army(['regular'], 3)))
  raids.tick(w, [], 0, .1)
  assert.equal(raids.catapults.shots.length, 0)
  for (const [i, t] of raids.trolls.entries()) Object.assign(t, { x: -2 + i * .6, z: 8, path: [] })
  raids.remaining = .01
  for (let i = 0; i < 10; i++) raids.tick(w, [], i / 10, .1)
  assert.equal(raids.catapults.shots.length, 1)
  assert.equal(raids.status.alive, 3)
  for (let i = 10; i < 24; i++) raids.tick(w, [], i / 10, .1)
  assert.equal(raids.phase, 'repair')
  assert.equal(raids.wins, 1)
  assert.equal(raids.damage.size, 0)
  assert.ok(raids.effects.some(e => e.kind === 'impact'))
})
