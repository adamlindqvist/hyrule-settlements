import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inspect, installBuilding } from '../src/build/planning.ts'
import { eyeHeight } from '../src/build/shadowModels.ts'
import { emptyLair, starterLair } from '../src/build/shadowTown.ts'
import { advanceGate } from '../src/life/gates.ts'
import { escapes } from '../src/life/defeat.ts'
import { Raids } from '../src/life/raids.ts'
import { sample } from '../src/life/routines.ts'
import { shadowFolk } from '../src/life/shadowFolk.ts'
import { watchHeight } from '../src/life/sunMirrors.ts'
import { enlist, heroes, heroKinds, heroLeaders, heroWave, isHero, planHeroes, raiderTypes, resizeArmy, surpriseArmy } from '../src/life/waves.ts'
import { height, random, setGround } from '../src/world/field.ts'
import { maliceGap, pyre, shadowGround } from '../src/world/shadowLand.ts'

setGround(shadowGround)
const town = starterLair()
const raid = seed => new Raids(random(seed), false, false, false, false, true)
function fight(w, army, seed, each = () => {}) {
  const r = raid(seed), people = shadowFolk(w).filter(p => p.duty)
  let t = seed * 13
  r.tick(w, people, t, 0.05)
  assert.ok(r.startNow(w, army), 'no way to the town for ' + army)
  for (; r.phase === 'warning' || r.phase === 'battle'; t += 0.1) {
    r.tick(w, people, t, 0.1)
    each(r)
  }
  return { r, people, t }
}
function build(list) {
  let w = emptyLair()
  for (const [kind, x, z] of list) {
    const b = { id: kind + x, kind, x, z, rotation: 0 }
    assert.equal(inspect(w, b), '', kind)
    w = installBuilding(w, b)
  }
  return w
}

test('every monster has a home, a post and a way to walk', () => {
  const folk = shadowFolk(town)
  assert.deepEqual(new Set(folk.map(p => p.troop)), new Set(['regular', 'runner', 'brute', 'chief', 'hinox', 'ganondorf']))
  assert.equal(folk.filter(p => p.troop === 'ganondorf').length, 1)
  for (const p of folk) {
    assert.ok(p.steps.length && p.steps.every(s => s.end > s.start && Object.values(s.to).every(Number.isFinite)), p.owner)
    const { from } = p.steps[0], { to } = p.steps.at(-1)
    assert.ok(Math.hypot(from.x - to.x, from.y - to.y, from.z - to.z) < 0.01, p.owner)
    for (let t = 0; t < p.duration; t += 0.5) {
      const at = sample({ ...p, phase: 0 }, t)
      assert.ok(at.y > height(at.x, at.z) - 0.35, `${p.owner} is below the ground`)
      assert.ok(maliceGap(at.x, at.z) > 0 || at.y > 1, `${p.owner} wades in malice`)
    }
  }
  assert.ok(folk.filter(p => p.steps.some(s => s.activity === 'walk')).length > 8)
  assert.ok(folk.some(p => p.owner.startsWith('pyre') && Math.hypot(p.steps[0].to.x - pyre.x, p.steps[0].to.z - pyre.z) < pyre.radius))
  // Nobody lives in an empty land, and a second cave houses the stone giant.
  assert.deepEqual(shadowFolk(emptyLair()), [])
  const caves = shadowFolk(build([['trollCave', -60, 30], ['trollCave', -45, 30]]))
  assert.deepEqual(caves.filter(p => p.duty).map(p => p.troop), ['hinox', 'stone'])
})

test('the gate opens for the monsters of the town', () => {
  const gate = town.buildings.find(b => b.kind === 'gate'), motion = { progress: 0, hold: 0 }, y = height(gate.x, gate.z)
  const walker = { x: gate.x, y, z: gate.z, heading: 0, activity: 'walk' }
  for (let i = 0; i < 20; i++) advanceGate(motion, gate, y, [walker], 0.1)
  assert.ok(motion.progress > 0.9)
  // The sentries stand clear of it.
  const guards = shadowFolk(town).filter(p => p.owner === gate.id).map(p => ({ ...sample(p, 0), activity: 'rest' }))
  assert.equal(guards.length, 2)
  for (let i = 0; i < 30; i++) advanceGate(motion, gate, y, guards, 0.1)
  assert.equal(motion.progress, 0)
})

test('only Hyrule, Gerudo, Zora and Goron attack, more of them the larger the town', () => {
  const rand = random(8), seen = new Set()
  let last = 0
  for (const size of [1, 6, 11, 21, 36]) {
    let sum = 0
    for (let i = 0; i < 60; i++) {
      const { types } = planHeroes(size, rand)
      assert.ok(types.length && types.every(isHero))
      assert.equal(types.filter(t => t === 'captain').length, size >= 12 ? 1 : 0)
      if (size < 11) assert.equal(new Set(types).size, 1)
      for (const t of types) seen.add(t)
      sum += types.length
    }
    assert.ok(sum > last)
    last = sum
  }
  assert.deepEqual(seen, new Set([...heroKinds, 'captain']))
  assert.deepEqual(planHeroes(0, rand).types, [])
  assert.deepEqual(heroWave(['goron', 'regular', 'knight', 'captain']).types, ['captain', 'knight', 'goron'])
  // The menu follows the same rules for both sides.
  // Both leaders can come along, once each, and they stay when the army shrinks.
  assert.deepEqual(enlist(['captain'], 'captain'), ['captain'])
  const led = enlist(enlist(['zora'], 'captain'), 'link')
  assert.deepEqual(enlist(led, 'link'), led)
  assert.deepEqual(heroWave(led).types, ['link', 'captain', 'zora'])
  assert.deepEqual(new Set(resizeArmy(resizeArmy(led, 18, heroes), 3, heroes)), new Set(led))
  assert.ok(resizeArmy([], 8, heroes).every(k => k === 'knight'))
  for (let i = 0; i < 30; i++) assert.ok(surpriseArmy(rand, heroes.bosses, 8, heroes.troops).every(isHero))
  assert.ok([...heroKinds, ...heroLeaders, 'ganondorf'].every(escapes) && !escapes('regular'))
})

test('each people comes from the direction of its own land', () => {
  const start = kind => {
    const r = raid(5)
    r.tick(town, [], 0, 0.05)
    assert.ok(r.startNow(town, [kind, kind, kind]))
    return r.trolls.map(t => t.origin)
  }
  assert.ok(start('knight').every(p => p.x > pyre.x + 20))
  assert.ok(start('gerudo').every(p => p.z > pyre.z + 15))
  assert.ok(start('goron').every(p => p.x > pyre.x + 10 && p.z < pyre.z + 5))
})

test('the town turns back small raids, and the monsters fight as themselves', () => {
  for (const [i, kind] of heroKinds.entries()) {
    const troops = new Set()
    const { r } = fight(town, [kind, kind, kind], i + 2, r => { for (const f of r.defenders.values()) troops.add(f.troop) })
    assert.ok(r.victory, kind)
    assert.equal(r.wins, 1)
    assert.ok(troops.has('ganondorf') && troops.has('chief') && troops.has('runner'))
    assert.ok(r.fallen.every(f => f.to.x === f.from.x))
  }
})

test('Link joins the attack when he is picked', () => {
  let hits = 0
  const { r } = fight(town, ['link', 'knight', 'knight'], 6, r => {
    const link = r.trolls.find(t => t.kind === 'link')
    assert.ok(!link || link.power > Math.max(0, ...r.trolls.filter(t => t.kind === 'knight').map(t => t.power)))
    hits += !!link && link.swing > 0
  })
  assert.ok(hits && r.victory)
})

test('a giant army breaks the town, celebrates, and everything is repaired', () => {
  const w = { ...town, buildings: town.buildings.filter(b => b.kind !== 'warCamp' && b.kind !== 'shadowKeep' && b.kind !== 'trollCave') }
  const { r, people, t } = fight(w, ['captain', ...Array.from({ length: 17 }, (_, i) => heroKinds[i % 4])], 3)
  assert.ok(!r.victory)
  assert.equal(r.phase, 'triumph')
  assert.ok(r.banner)
  for (let u = t; r.phase !== 'quiet' && u < t + 120; u += 0.1) r.tick(w, people, u, 0.1)
  assert.equal(r.phase, 'quiet')
  assert.ok(w.buildings.every(b => r.buildingScale(b.id) === 1))
})

test('Ganondorf throws dark orbs, the stone giant slams and the eye burns its target', () => {
  assert.equal(eyeHeight, watchHeight)
  const w = build([['shadowKeep', -60, 30], ['trollCave', -48, 32], ['trollCave', -72, 32], ['eyeTower', -60, 44], ['crystalMine', -48, 44]])
  let orbs = 0, slams = 0, lit = 0, hurt = 0
  fight(w, ['captain', 'knight', 'knight', 'zora', 'zora', 'goron', 'goron', 'gerudo'], 4, r => {
    orbs += r.effects.some(e => e.kind === 'orb')
    slams += [...r.defenders.values()].some(f => f.troop === 'stone' && f.slam)
    lit += [...r.mirrors.towers.values()].some(t => t.lit)
    hurt += r.trolls.some(t => t.hp > 0 && t.hp < 1)
    // The attackers hit harder than monsters do elsewhere.
    assert.ok(r.trolls.every(t => t.power > 1 && t.maxHealth === raiderTypes[t.kind].health))
  })
  assert.ok(orbs && slams && lit && hurt, `${orbs} ${slams} ${lit} ${hurt}`)
})

test('nobody attacks unasked before the town can defend itself', () => {
  const quiet = w => {
    const r = raid(9)
    r.tick(w, [], 0, 0.1)
    const before = r.remaining
    r.tick(w, [], 1, 1)
    return r.remaining === before
  }
  assert.ok(quiet(build([['bokoHut', -60, 30]])))
  for (const kind of ['warCamp', 'eyeTower', 'tower']) assert.ok(!quiet(build([['bokoHut', -60, 30], [kind, -48, 30]])), kind)
})
