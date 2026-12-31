import { oldOutpost } from './old-desert.mjs'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyOutpost, starterOutpost } from '../src/build/desertTown.ts'
import { distance, inspect, installBuilding } from '../src/build/planning.ts'
import { desertFolk } from '../src/life/desertFolk.ts'
import { Raids } from '../src/life/raids.ts'
import { beam, mirrorRange } from '../src/life/sunMirrors.ts'
import { readSave } from '../src/save.ts'
import { flushSave, travel, useGame, victories } from '../src/store.ts'
import { random } from '../src/world/field.ts'
import { poolGap, sandGap } from '../src/world/desertLand.ts'

let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }
beforeEach(() => {
  useGame.getState().resetWorld()
  saved = undefined
  travel('desert')
})
function build(list, base = oldOutpost()) {
  return list.reduce((w, [kind, x, z, rotation = 0]) => {
    const b = { id: kind + x + ',' + z, kind, x, z, rotation }
    assert.equal(inspect(w, b), '', kind)
    return installBuilding(w, b)
  }, base)
}
const wave = { kinds: ['regular', 'runner', 'brute'], size: 'medium' }
// Fight until the outcome is known. Look in on every step.
function fight(w, seed, choice = wave, watch = () => {}) {
  const raids = new Raids(random(seed), false, false, true), people = desertFolk(w).filter(p => p.armed)
  raids.tick(w, people, 0, 0.01)
  assert.ok(raids.startNow(w, choice), 'The raid finds a way in')
  for (let t = 0; t < 220 && (raids.phase === 'warning' || raids.phase === 'battle'); t += 0.05) {
    raids.tick(w, people, t, 0.05)
    watch(raids)
  }
  return raids
}

test('raiders come over firm ground, and a town with only its sentries falls and rises again', () => {
  let steps = 0
  const w = starterOutpost(), raids = fight(w, 5, wave, r => {
    for (const t of r.trolls) if (t.hp) steps++, assert.ok(sandGap(t.x, t.z) > 2 && poolGap(t.x, t.z) > 0)
  })
  assert.ok(steps > 1000)
  assert.equal(raids.phase, 'triumph')
  assert.equal(raids.wins, 0)
  for (let t = 0; t < 120 && raids.phase !== 'quiet'; t += 0.1) raids.tick(w, [], t, 0.1)
  assert.equal(raids.phase, 'quiet')
  for (const b of w.buildings) assert.equal(raids.buildingScale(b.id), 1)
})

test('the four sentries fight, and turn back a small band but not a larger one', () => {
  const w = starterOutpost(), seeds = [1, 2, 3, 4, 5, 6], small = { ...wave, size: 'small' }
  const wins = size => seeds.filter(seed => fight(w, seed, size).victory).length
  let struck = 0
  fight(w, 1, small, r => {
    if (r.phase !== 'battle') return
    assert.equal(r.poses.size, 4)
    for (const f of r.poses.values()) {
      assert.equal(f.maxHealth, 1)
      if (f.swing) struck++
    }
  })
  assert.ok(struck > 10)
  assert.ok(wins(small) >= 4 && wins(wave) <= 2)
})

test('sentries and spear bearers leave the terraces they guard and run out to fight', () => {
  // Nothing walls them in here.
  const w = build([['sunHall', -34, 36], ['spearHall', -70, 40]], emptyOutpost()), from = new Map(), away = new Set()
  for (const seed of [1, 2, 3]) {
    from.clear()
    fight(w, seed, { ...wave, size: 'small' }, r => {
      for (const [person, f] of r.poses) {
        if (!from.has(person)) from.set(person, { x: f.x, z: f.z })
        if (distance(f, from.get(person)) > 3) away.add(person.owner + person.sentry)
      }
    })
  }
  assert.equal(away.size, 2)
})

test('mirrors and spear bearers each turn the battle', () => {
  const mirrors = [['mirrorTower', -28, 24], ['mirrorTower', -74, 22]], spears = [['spearHall', -34, 36], ['spearHall', -74, 30]]
  const small = { ...wave, size: 'small' }
  for (const seed of [3, 8]) {
    assert.ok(fight(build(mirrors), seed).victory, `mirrors ${seed}`)
    assert.ok(fight(build(spears), seed, small).victory, `spears ${seed}`)
  }
  // One mirror is not enough to be safe from a larger band every time.
  const alone = build(mirrors.slice(0, 1)), wins = [1, 2, 3, 4, 5, 6, 7, 8].filter(seed => fight(alone, seed).victory).length
  assert.ok(wins > 0 && wins < 8, String(wins))
})

test('a beam only strikes within reach, after the mirror has turned towards its target', () => {
  const w = build([['mirrorTower', -28, 24]])
  let lit = 0, turned = false
  const raids = fight(w, 3, wave, r => {
    const [tower] = r.mirrors.towers.values()
    turned ||= Math.abs(tower.yaw - tower.site.rotation) > 0.3
    if (!tower.lit) return
    lit++
    const { from, to } = beam(tower)
    assert.ok(distance(tower.site, tower.target) <= mirrorRange + 0.3)
    assert.ok(from.y > to.y && [from.x, from.z, to.x, to.z].every(Number.isFinite))
  })
  assert.ok(turned && lit > 40)
  // The light goes out when the battle is over.
  for (const tower of raids.mirrors.towers.values()) assert.equal(tower.lit, false)
})

test('a glassworks makes the mirrors stronger, and a well house heals the spear bearers', () => {
  const lone = [['mirrorTower', -28, 24]], first = w => {
    let struck, least
    fight(w, 3, wave, r => {
      const [tower] = r.mirrors.towers.values()
      if (least || !tower.lit) return
      struck ??= { t: tower.target, hp: tower.target.hp }
      if (struck.t.hp < struck.hp) least = (struck.hp - struck.t.hp) * struck.t.maxHealth
    })
    return least
  }
  const plain = first(build(lone)), polished = first(build([['glassHouse', -34, 44], ...lone]))
  assert.ok(polished > plain * 1.4, `${plain} ${polished}`)
  let healed = false
  const spa = build([['spearHall', -34, 36], ['wellHouse', -42, 42]])
  for (const seed of [3, 5, 8, 11, 14, 17]) if (!healed) fight(spa, seed, wave, r => { healed ||= r.effects.some(e => e.kind === 'heal') })
  assert.ok(healed)
})

test('raiders cut off by the sand give up instead of standing still', () => {
  const w = build([['domeHome', -30, 20], ['domeHome', 34, -20]], emptyOutpost())
  let time = 0
  const raids = fight(w, 4, { kinds: ['regular'], size: 'small' }, () => { time += 0.05 })
  assert.ok(raids.phase === 'repair' || raids.phase === 'triumph')
  assert.ok(time < 150, String(time))
})

test('only a town with defences is attacked unasked, and Ganondorf stays in Hyrule', () => {
  const quiet = new Raids(() => 0.5, false, false, true), home = starterOutpost()
  for (let i = 0; i < 1000; i++) quiet.tick(home, [], 0, 1)
  assert.equal(quiet.phase, 'quiet')
  assert.equal(quiet.canErupt, false)
  const raids = new Raids(() => 0.5, false, false, true), w = build([['mirrorTower', -28, 24]])
  for (let i = 0; i < 1000 && raids.phase === 'quiet'; i++) raids.tick(w, [], 0, 1)
  assert.notEqual(raids.phase, 'quiet')
  const large = build([[-30, 36], [-22, 42], [-76, 30], [-70, 44], [-22, 10], [-80, 6], [-40, 70], [-56, 74], [-32, 76], [-70, 62], [-74, 74]].map(([x, z]) => ['domeHome', x, z]))
  const big = new Raids(random(9), false, false, true)
  big.tick(large, [], 0, 0.01)
  assert.ok(big.startNow(large))
  assert.ok(big.trolls.some(t => t.kind === 'stone') && !big.trolls.some(t => t.kind === 'ganondorf'))
})

test('victories in the desert are counted and saved on their own', () => {
  useGame.setState({ desertWins: 4, raidWins: 7, goronWins: 2 })
  assert.equal(victories(useGame.getState()), 4)
  flushSave()
  const save = readSave()
  assert.deepEqual([save.desertWins, save.raidWins, save.goronWins], [4, 7, 2])
  useGame.getState().resetWorld()
  assert.equal(useGame.getState().desertWins, 0)
})
