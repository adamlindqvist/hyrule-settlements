import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyVillage, starterVillage } from '../src/build/goronVillage.ts'
import { cannonball, cannonModel, goronStructure } from '../src/build/goronModels.ts'
import { inspect, installBuilding } from '../src/build/planning.ts'
import { barrel, muzzle, recoil } from '../src/life/catapults.ts'
import { goronResidents } from '../src/life/goronRoutines.ts'
import { Raids } from '../src/life/raids.ts'
import { readSave } from '../src/save.ts'
import { flushSave, siteOf, travel, useGame } from '../src/store.ts'
import { random } from '../src/world/field.ts'
import { lavaGap } from '../src/world/goronLand.ts'

let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }
beforeEach(() => {
  useGame.getState().resetWorld()
  saved = undefined
  travel('goron')
})
function build(list, base = starterVillage()) {
  return list.reduce((w, [kind, x, z, rotation = 0]) => {
    const b = { id: kind + x, kind, x, z, rotation }
    assert.equal(inspect(w, b), '', kind)
    return installBuilding(w, b)
  }, base)
}
const wave = { kinds: ['regular', 'runner', 'brute'], size: 'medium' }
// Fight until the outcome is known. Look in on every step.
function fight(w, seed, choice = wave, watch = () => {}) {
  const raids = new Raids(random(seed), true), people = goronResidents(w).flatMap(r => r.person ?? [])
  raids.tick(w, people, 0, 0.01)
  assert.ok(raids.startNow(w, choice), 'The raid finds a way in')
  for (let t = 0; t < 220 && (raids.phase === 'warning' || raids.phase === 'battle'); t += 0.05) {
    raids.tick(w, people, t, 0.05)
    watch(raids)
  }
  return raids
}
const guarded = () => build([['guardHall', -34, 44], ['tower', -58, 44]])

test('raiders walk to the village over firm ground, and an undefended one falls', () => {
  let steps = 0
  const raids = fight(starterVillage(), 5, wave, r => {
    for (const t of r.trolls) if (t.hp) steps++, assert.ok(lavaGap(t.x, t.z) > 2)
  })
  assert.ok(steps > 1000)
  assert.equal(raids.phase, 'triumph')
  assert.equal(raids.wins, 0)
})

test('warriors, lookouts and cannons each turn the battle', () => {
  for (const [name, list] of [['warriors', [['guardHall', -34, 44], ['guardHall', -58, 44]]], ['cannons', [['cannonTower', -30, 40], ['cannonTower', -62, 36]]]])
    for (const seed of [3, 8]) assert.ok(fight(build(list), seed).victory, name)
  // A lookout alone cannot win, but always takes some of them down.
  const shots = new Set()
  fight(build([['tower', -58, 44]]), 3, wave, r => r.effects.forEach(e => { if (e.kind === 'bolt') shots.add(e) }))
  assert.ok(shots.size > 3)
})

test('the gun of a cannon tower follows its target and fires from the end of the barrel', () => {
  const w = build([['cannonTower', -30, 40]])
  let fired, turned = false
  fight(w, 3, wave, r => {
    const [engine] = r.catapults.engines.values()
    turned ||= Math.abs(engine.yaw - engine.site.rotation) > 0.2
    fired ??= r.catapults.shots[0] && { ...r.catapults.shots[0].from }
  })
  assert.ok(turned && fired)
  const [tower] = w.buildings.slice(-1)
  assert.ok(Math.abs(Math.hypot(fired.x - tower.x, fired.z - tower.z) - barrel.z) < 0.01)
  assert.ok(Math.abs(muzzle(tower, 0, 0).z - tower.z - barrel.z) < 1e-9)
  assert.ok(recoil(0.3) === 0 && recoil(0.45) > 0.9 && recoil(2) === 0)
})

test('warriors are tougher than knights, hit harder with a forge and heal by a spring', () => {
  const first = w => {
    let f
    const raids = fight(w, 3, wave, r => f ??= [...r.defenders.values()].find(d => d.role === 'knight'))
    return { f, raids }
  }
  const { f, raids } = first(guarded())
  assert.equal(f.maxHealth, 1.8)
  assert.equal(raids.magicWeapons, false)
  assert.equal(first(build([['lavaForge', -46, 54]], guarded())).raids.magicWeapons, true)
  let healed = false
  const spa = build([['hotSpring', -44, 53]], guarded())
  for (const seed of [3, 5, 8, 11, 14]) if (!healed) fight(spa, seed, wave, r => { healed ||= r.effects.some(e => e.kind === 'heal') })
  assert.ok(healed)
})

test('raiders cut off by the lava give up instead of standing still', () => {
  // One house on the island and one outside, with no bridge between them.
  const w = build([['rockHouse', 0, 14], ['rockHouse', -20, 62]], emptyVillage())
  let time = 0
  const raids = fight(w, 4, { kinds: ['regular'], size: 'small' }, () => { time += 0.05 })
  assert.ok(raids.phase === 'repair' || raids.phase === 'triumph')
  assert.ok(time < 150, String(time))
})

test('only a village with defences is attacked unasked, and Ganondorf stays in Hyrule', () => {
  const quiet = new Raids(() => 0.5, true), home = starterVillage()
  for (let i = 0; i < 1000; i++) quiet.tick(home, [], 0, 1)
  assert.equal(quiet.phase, 'quiet')
  const raids = new Raids(() => 0.5, true), w = guarded()
  for (let i = 0; i < 1000 && raids.phase === 'quiet'; i++) raids.tick(w, [], 0, 1)
  assert.notEqual(raids.phase, 'quiet')
  assert.equal(quiet.canErupt, false)
  // A large village meets a stone giant instead.
  const large = build([[-20, 60], [-34, 58], [30, 70], [44, 60], [-66, 62], [-30, 84], [50, 86], [-74, 6], [-76, -10], [30, 90], [60, 70]].map(([x, z]) => ['rockHouse', x, z]), guarded())
  const big = new Raids(random(9), true)
  big.tick(large, [], 0, 0.01)
  assert.ok(big.startNow(large))
  assert.ok(big.trolls.some(t => t.kind === 'stone') && !big.trolls.some(t => t.kind === 'ganondorf'))
})

test('the village rises again after a defeat and the raiders march home', () => {
  const w = starterVillage(), raids = fight(w, 5)
  assert.equal(raids.phase, 'triumph')
  for (let t = 0; t < 120 && raids.phase !== 'quiet'; t += 0.1) raids.tick(w, [], t, 0.1)
  assert.equal(raids.phase, 'quiet')
  assert.equal(raids.damage.size, 0)
  for (const b of w.buildings) assert.equal(raids.buildingScale(b.id), 1)
})

test('victories in Goron are counted and saved apart from those in Hyrule', () => {
  useGame.setState({ goronWins: 3, raidWins: 7 })
  flushSave()
  const save = readSave()
  assert.deepEqual([save.goronWins, save.raidWins], [3, 7])
  assert.equal(siteOf(useGame.getState()), useGame.getState().goron)
  saved = saved.replace('"goronWins":3', '"goronWins":-2')
  assert.equal(readSave().goronWins, 0)
  useGame.getState().resetWorld()
  assert.equal(useGame.getState().goronWins, 0)
})

test('defenders have a post at their building, and the gun is a model of its own', () => {
  const w = guarded(), posts = goronResidents(w).filter(r => r.person)
  assert.deepEqual(posts.map(r => r.person.role).sort(), ['archer', 'knight', 'knight'])
  for (const { owner, person } of posts) assert.equal(person.owner, owner)
  const full = goronStructure('cannonTower', 1).shell.attributes.position.count
  assert.ok(goronStructure('cannonTower', 1, false).shell.attributes.position.count < full)
  for (const g of [cannonModel(), cannonball()]) for (const a of Object.values(g.attributes)) assert.ok(a.count && a.array.every(Number.isFinite))
})
