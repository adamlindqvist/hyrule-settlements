import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { contains, distance, inspect, installBuilding, wallBetween } from '../src/build/planning.ts'
import { starterTown } from '../src/build/zoraTown.ts'
import { lakeFolk } from '../src/life/lakeTraffic.ts'
import { afloat, raftHeight, Raids } from '../src/life/raids.ts'
import { route } from '../src/life/walking.ts'
import { readSave } from '../src/save.ts'
import { flushSave, travel, useGame } from '../src/store.ts'
import { bank, height, random } from '../src/world/field.ts'
import { stacks, zoraGround } from '../src/world/zoraLand.ts'

let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }
beforeEach(() => {
  useGame.getState().resetWorld()
  saved = undefined
  travel('zora')
})
function build(list, base = starterTown()) {
  return list.reduce((w, [kind, x, z, rotation = 0]) => {
    const b = { id: kind + x + ',' + z, kind, x, z, rotation }
    assert.equal(inspect(w, b), '', kind)
    return installBuilding(w, b)
  }, base)
}
const wave = { kinds: ['regular', 'runner', 'brute'], size: 'medium' }
const defenders = w => lakeFolk(w).filter(p => p.armed)
// Fight until the outcome is known. Look in on every step.
function fight(w, seed, choice = wave, watch = () => {}) {
  const raids = new Raids(random(seed), false, true), people = defenders(w)
  raids.tick(w, people, 0, 0.01)
  assert.ok(raids.startNow(w, choice), 'The raid finds a way in')
  for (let t = 0; t < 220 && (raids.phase === 'warning' || raids.phase === 'battle'); t += 0.05) {
    raids.tick(w, people, t, 0.05)
    watch(raids, t)
  }
  return raids
}

test('monsters come across the lake on rafts, climb over bridges and never sink or leap', () => {
  let rafted = 0, climbed = 0
  const last = new Map()
  const raids = fight(starterTown(), 5, wave, r => {
    for (const t of r.trolls) if (t.hp) {
      const before = last.get(t)
      if (before !== undefined) assert.ok(Math.abs(t.y - before) < 0.4, `${before} ${t.y}`)
      last.set(t, t.y)
      if (afloat(t)) rafted++
      if (bank(t.x, t.z) < -1) assert.ok(t.y >= raftHeight - 0.4 && t.y <= zoraGround.pier + 0.1)
      if (bank(t.x, t.z) < -1 && t.y > zoraGround.pier - 0.2) climbed++
      for (const [x, z] of stacks) assert.ok(Math.hypot(t.x - x, t.z - z) > 1.5)
    }
  })
  assert.ok(rafted > 1000 && climbed > 5, `${rafted} ${climbed}`)
  // Nobody was there to stop them.
  assert.equal(raids.phase, 'triumph')
  assert.ok(height(raids.banner.x, raids.banner.z) < raids.banner.y)
})

test('lookouts and spear warriors each turn the battle', () => {
  const towers = build([['tower', 14, 38], ['tower', -30, -8], ['tower', 30, -14]]), springs = build([['spring', 34, 18], ['spring', -34, 8]])
  for (const seed of [3, 8]) {
    assert.ok(fight(towers, seed).victory, 'towers')
    assert.ok(fight(springs, seed).victory, 'springs')
  }
  // Three warriors from one spring all take part, and they swim out to meet the rafts.
  const seen = new Set()
  let swimming = false
  fight(springs, 3, wave, r => {
    for (const [id, f] of r.defenders) seen.add(id), swimming ||= afloat(f) && f.walking
  })
  assert.equal(seen.size, 6)
  assert.ok(swimming)
})

test('a crystal spire gives the lookouts magic, and a spring heals', () => {
  const bolts = w => {
    const kinds = new Set()
    fight(w, 3, wave, r => r.effects.forEach(e => { if (e.from) kinds.add(e.kind) }))
    return [...kinds]
  }
  const guarded = build([['tower', 14, 38], ['tower', 30, -14]])
  assert.deepEqual(bolts(guarded), ['bolt'])
  assert.deepEqual(bolts(build([['crystalSpire', 40, 4]], guarded)), ['magic'])
  let healed = false
  const spa = build([['spring', 34, 18], ['spring', -34, 8]])
  for (const seed of [3, 5, 8, 11, 14]) if (!healed) fight(spa, seed, wave, r => { healed ||= r.effects.some(e => e.kind === 'heal') })
  assert.ok(healed)
})

test('a wall in the lake holds the rafts up before they reach the houses', () => {
  const home = { id: 'home', kind: 'villa', x: 38, z: 16, rotation: 0 }
  const alone = { ...starterTown(), buildings: [home], roads: [] }
  const corners = [[30, 6], [46, 6], [46, 26], [30, 26], [30, 6]].map(([x, z]) => ({ x, z }))
  const walls = corners.slice(1).map((p, i) => wallBetween(corners[i], p, 'wall' + i))
  const walled = { ...alone, buildings: [home, ...walls] }
  const falls = w => {
    let when = Infinity, first
    fight(w, 5, wave, (r, t) => {
      first ??= [...r.damage.keys()][0]
      if ((r.damage.get('home') ?? 0) > 0) when = Math.min(when, t)
    })
    return { when, first }
  }
  const open = falls(alone), closed = falls(walled)
  assert.equal(open.first, 'home')
  assert.ok(closed.first.startsWith('wall'))
  assert.ok(closed.when > open.when + 8, `${open.when} ${closed.when}`)
})

test('swimmers find a way under walls but never through a house', () => {
  const w = build([['villa', 38, 14]])
  const way = route(w, { x: 32, z: 14 }, { x: 45, z: 14 }, false, 1.15, true)
  assert.ok(way.length)
  for (const p of way) assert.ok(!contains(w.buildings.at(-1), p, 0.2))
  assert.equal(route(w, { x: 32, z: 14 }, { x: 45, z: 14 }, false).length, 0)
})

test('large monsters wade, a big raid comes from two sides, and Ganondorf stays in Hyrule', () => {
  const w = build([['tower', 14, 38], ['spring', 34, 18]])
  let giant
  const raids = fight(w, 3, { kinds: ['stone', 'hinox', 'regular'], size: 'large' }, r => {
    giant ??= r.trolls.find(t => t.kind === 'stone' && bank(t.x, t.z) < -1.5)?.y
  })
  assert.ok(raids.trolls.length <= 18)
  assert.ok(giant === undefined || giant < -0.5)
  const large = new Raids(random(9), false, true)
  const town = build([[-34, 8], [34, 18], [40, 4], [14, 38], [-8, 47], [52, 14], [84, 22], [84, 34], [-32, -14], [74, 30]].map(([x, z]) => ['shellHouse', x, z]))
  large.tick(town, [], 0, 0.01)
  assert.ok(large.startNow(town))
  assert.ok(large.trolls.some(t => t.kind === 'stone') && !large.trolls.some(t => t.kind === 'ganondorf'))
  assert.equal(large.canErupt, false)
})

test('only a town with a lookout is attacked unasked', () => {
  const wait = w => {
    const raids = new Raids(() => 0.5, false, true)
    for (let i = 0; i < 1000 && raids.phase === 'quiet'; i++) raids.tick(w, [], 0, 1)
    return raids.phase
  }
  assert.equal(wait(build([['spring', 34, 18]])), 'quiet')
  assert.notEqual(wait(build([['tower', 14, 38]])), 'quiet')
})

test('the town rises again after a defeat and the raiders go home', () => {
  const w = starterTown(), raids = fight(w, 5)
  assert.equal(raids.phase, 'triumph')
  const start = raids.trolls.map(t => t.origin)
  for (let t = 0; t < 120 && raids.phase === 'triumph' || raids.phase === 'march'; t += 0.1) raids.tick(w, [], t, 0.1)
  assert.ok(start.length)
  for (let t = 0; t < 120 && raids.phase !== 'quiet'; t += 0.1) raids.tick(w, [], t, 0.1)
  assert.equal(raids.phase, 'quiet')
  assert.equal(raids.damage.size, 0)
  for (const b of w.buildings) assert.equal(raids.buildingScale(b.id), 1)
})

test('victories in Zora are counted and saved on their own', () => {
  useGame.setState({ zoraWins: 4, goronWins: 3, raidWins: 7 })
  flushSave()
  const save = readSave()
  assert.deepEqual([save.zoraWins, save.goronWins, save.raidWins], [4, 3, 7])
  saved = saved.replace('"zoraWins":4', '"zoraWins":-2')
  assert.equal(readSave().zoraWins, 0)
  useGame.getState().resetWorld()
  assert.equal(useGame.getState().zoraWins, 0)
})

test('lookouts stay on their towers and warriors by their spring until the alarm', () => {
  const w = build([['tower', 14, 38], ['spring', 34, 18]])
  assert.deepEqual(defenders(w).map(p => p.role).sort(), ['archer', 'knight', 'knight', 'knight'])
  fight(w, 3, wave, r => {
    for (const f of r.defenders.values()) if (f.role === 'archer') assert.ok(distance(f, { x: 14, z: 38 }) < 1 && f.y > 6)
  })
})
