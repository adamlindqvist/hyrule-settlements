import { goronPlacement, goronSpots, starterPlots, terraceAt } from '../src/build/goronPlots.ts'
import { goron } from '../src/world/field.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bank, random } from '../src/world/field.ts'
import { contains, emptyWorld } from '../src/build/planning.ts'
import {
  bombedLoss, bombPosition, crater, Eruption, eruptionDuration, fountain, gesture, gloom, heat, planBombs, planTownBombs, townScale, cover, quake,
} from '../src/life/eruption.ts'
import { Raids } from '../src/life/raids.ts'
import { rideEnd, ridePose, rideRelease } from '../src/spellRide.ts'
import { cameraFloor } from '../src/world/field.ts'
import { flushSave, useGame } from '../src/store.ts'
import { readSave } from '../src/save.ts'

const village = (count) => ({
  ...emptyWorld(),
  buildings: Array.from({ length: count }, (_, i) => ({
    id: String(i), kind: 'cottage', x: -3 - (i % 5) * 5, z: -7 + Math.floor(i / 5) * 5, rotation: 0,
  })),
})

function simulation(count, resources = false) {
  const world = village(count)
  const raids = new Raids(random(42))
  let time = 0
  const advance = (seconds, inspect = () => {}) => {
    for (let i = 0; i < seconds * 20; i++) {
      time += 0.05
      raids.tick(world, [], time, 0.05, resources)
      if (raids.hits.size) world.damage = { ...world.damage, ...Object.fromEntries(raids.hits) }
      inspect(raids)
    }
  }
  advance(0.05)
  return { world, raids, advance }
}

test('every effect is still while the volcano sleeps', () => {
  for (const effect of [gesture, heat, fountain, gloom, quake, cover]) {
    assert.equal(effect(0), 0)
    assert.equal(effect(eruptionDuration), 0)
  }
  assert.equal(new Eruption().stage, null)
})

test('only villages from 12 buildings are hit, and the rest of the bombs land in open woods', () => {
  for (let seed = 1; seed < 20; seed++) for (const count of [0, 1, 11, 12, 21]) {
    const w = village(count)
    const bombs = planBombs(w, () => false, random(seed))
    const hits = bombs.filter(b => b.building)
    assert.equal(hits.length, count >= 12 ? 3 : 0)
    assert.equal(new Set(hits.map(b => b.building)).size, hits.length)
    const misses = bombs.filter(b => !b.building)
    assert.ok(misses.length > 0 && bombs.length <= 6)
    for (const b of misses) {
      assert.ok(bank(b.x, b.z) >= 2.5)
      assert.ok(!w.buildings.some(o => contains(o, b, 9.9)))
    }
    for (const b of bombs) {
      const start = bombPosition(b, b.launch), end = bombPosition(b, b.lands)
      assert.deepEqual(start, crater)
      assert.ok(Math.hypot(end.x - b.x, end.y - b.y, end.z - b.z) < 1e-9)
    }
  }
})

test('ruins and walls are never targets', () => {
  const w = village(14)
  w.buildings.push({ id: 'wall', kind: 'wall', x: 20, z: 40, rotation: 0, length: 4 })
  for (let seed = 1; seed < 20; seed++) {
    const hits = planBombs(w, id => Number(id) < 12, random(seed)).filter(b => b.building)
    assert.deepEqual(hits.map(b => b.building).sort(), ['12', '13'])
  }
})

test('ordinary hits wear a building down, and a direct one levels it', () => {
  assert.equal(bombedLoss(0), 0.25)
  assert.equal(bombedLoss(0.6), 0.85)
  assert.equal(bombedLoss(0.9), 1)
  assert.equal(bombedLoss(0, true), 1)
  let hits = 0, direct = 0
  for (let seed = 1; seed <= 200; seed++) for (const b of planBombs(village(12), () => false, random(seed * 7919))) {
    if (b.building) hits++
    if (b.direct) direct++
    assert.ok(b.building || !b.direct)
  }
  assert.ok(direct / hits > 0.25 && direct / hits < 0.42, String(direct / hits))
})

for (const resources of [false, true]) {
  test(`a direct hit collapses a building in ${resources ? 'resource' : 'free'} mode`, () => {
    const { world, raids, advance } = simulation(12, resources)
    raids.erupt(world)
    const bombs = raids.eruption.bombs.filter(b => b.building)
    bombs.forEach((b, i) => { b.direct = !i })
    const { building, lands } = bombs[0]
    advance(lands + 1)
    assert.equal(raids.damage.get(building), 1)
    assert.equal(raids.buildingScale(building), 0)
    advance(eruptionDuration - lands)
    assert.equal(raids.startNow(world), resources)
    if (resources) return assert.equal(world.damage[building], 1)
    advance(16)
    assert.equal(raids.buildingScale(building), 1)
    assert.equal(raids.damage.size, 0)
    assert.equal(raids.phase, 'quiet')
    assert.ok(raids.startNow(world))
  })
}

test('free villages mend by themselves once the last bomb has landed', () => {
  const { world, raids, advance } = simulation(12)
  const original = structuredClone(world)
  assert.ok(raids.erupt(world))
  for (const b of raids.eruption.bombs) b.direct = false
  assert.ok(!raids.erupt(world))
  assert.ok(!raids.startNow(world))
  let worst = 0
  advance(eruptionDuration + 1, r => { worst = Math.max(worst, r.damage.size) })
  assert.equal(worst, 3)
  assert.equal(raids.damage.size, 0)
  assert.equal(raids.phase, 'quiet')
  assert.ok(!raids.eruption.active)
  assert.ok(raids.startNow(world))
  assert.deepEqual(world, original)
})

test('resource villages keep the damage until it is repaired', () => {
  const { world, raids, advance } = simulation(12, true)
  assert.ok(raids.erupt(world))
  for (const b of raids.eruption.bombs) b.direct = false
  advance(eruptionDuration + 20)
  assert.deepEqual(Object.values(world.damage), [0.25, 0.25, 0.25])
})

test('a building demolished under a falling bomb takes no damage', () => {
  const { world, raids, advance } = simulation(12)
  raids.erupt(world)
  const hit = raids.eruption.bombs.filter(b => b.building).map(b => b.building)
  advance(5)
  world.buildings = world.buildings.filter(b => !hit.includes(b.id))
  advance(25, r => assert.equal(r.damage.size, 0))
})

test('eruptions come halfway through every other peace, and never overlap a raid', () => {
  const { raids, advance } = simulation(3)
  const eruptions = []
  let peace = 0, phase = 'quiet', active = false
  advance(4 * 3600, (r) => {
    if (r.phase === 'quiet' && phase !== 'quiet') peace++
    if (r.eruption.active) assert.equal(r.phase, 'quiet')
    if (r.eruption.active && !active) {
      assert.ok(Math.abs(r.remaining - r.peaceDuration / 2) < 0.2)
      eruptions.push(peace)
    }
    phase = r.phase
    active = r.eruption.active
  })
  assert.ok(eruptions.length >= 4)
  eruptions.forEach((n, i) => assert.equal(n, 1 + i * 2))
  assert.ok(raids.wins >= 0)
})

test('the volcano cannot be woken right before or during a raid, but an empty meadow may', () => {
  const { world, raids, advance } = simulation(3)
  raids.remaining = 59
  assert.ok(!raids.erupt(world))
  raids.remaining = 0
  advance(1)
  assert.equal(raids.phase, 'warning')
  assert.ok(!raids.erupt(world))
  const empty = simulation(0)
  assert.ok(empty.raids.erupt(empty.world))
  empty.advance(eruptionDuration + 1)
  assert.ok(!empty.raids.eruption.active)
})

test('the wait for the next eruption survives saves and resets with the world', () => {
  let raw
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, value) => { raw = value } } }
  try {
    useGame.setState({ volcanoRest: 2 })
    flushSave()
    assert.equal(readSave().volcanoRest, 2)
    const legacy = JSON.parse(raw)
    delete legacy.volcanoRest
    raw = JSON.stringify(legacy)
    assert.equal(readSave().volcanoRest, 1)
    raw = JSON.stringify({ ...legacy, volcanoRest: -3 })
    assert.equal(readSave().volcanoRest, 1)
    useGame.getState().resetWorld()
    assert.equal(useGame.getState().volcanoRest, 1)
  } finally {
    delete globalThis.window
  }
})

test('the camera ride stays above the ground, keeps the spell ahead and moves without jumps', () => {
  let before
  for (let age = 0; age <= rideEnd; age += 1 / 60) {
    const { eye, look } = ridePose(age)
    assert.ok(eye.y > cameraFloor(eye.x, eye.z), `below ground at ${age}`)
    assert.ok(Math.hypot(look.x - eye.x, look.y - eye.y, look.z - eye.z) > 5)
    if (before) assert.ok(Math.hypot(eye.x - before.x, eye.y - before.y, eye.z - before.z) < 3)
    before = eye
  }
  assert.equal(rideRelease(0), 0)
  assert.equal(rideRelease(rideEnd), 1)
})

test('bombs level at most two buildings in Goron, which stand again when it is over', () => {
  const plots = [...starterPlots]
  for (let next; (next = goronSpots(plots, 'stoneMine')[0]);) plots.push(goronPlacement(plots, next).preview)
  for (const town of [[], starterPlots, plots]) for (let seed = 1; seed < 15; seed++) {
    const bombs = planTownBombs(town, random(seed * 7919))
    const hits = bombs.filter(b => b.plot)
    assert.equal(hits.length, Math.min(2, town.length))
    assert.ok(bombs.length <= 5)
    for (const b of bombs) {
      assert.ok(b.town && b.lands < 27)
      if (b.plot) assert.equal(b.y, terraceAt(b.plot))
      else assert.ok(town.every(p => terraceAt(p) !== b.y || Math.hypot(goron.x + p.x - b.x, goron.z + p.z - b.z) > 5))
    }
    for (const plot of town) {
      const hit = hits.find(b => b.plot === plot)
      assert.equal(townScale(bombs, plot, 0), 1)
      assert.equal(townScale(bombs, plot, 28), hit ? 0 : 1)
      assert.equal(townScale(bombs, plot, eruptionDuration), 1)
    }
  }
})
