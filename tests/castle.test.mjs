import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld } from '../src/build/planning.ts'
import { batPosition, bossMove, flightDuration, flockSize, guardDuration, guardMood, moveDuration } from '../src/life/castleFun.ts'
import { sleeper } from '../src/life/castleGuard.ts'
import { Raids, retreatDuration } from '../src/life/raids.ts'
import { bridgeOpen, bridgeSeconds, bridgeSlab } from '../src/world/bridgeSpell.ts'
import { desert, fortress, height, LIMIT, lookout, SEA, stairHeight, stairs } from '../src/world/field.ts'
import { flashAt, stormShade } from '../src/world/storm.ts'

const village = () => ({
  ...emptyWorld(),
  buildings: Array.from({ length: 21 }, (_, i) => ({
    id: String(i), kind: 'cottage', x: -3 - (i % 5) * 5, z: -7 + Math.floor(i / 5) * 5, rotation: 0,
  })),
})

test('the island floats clear of a dry crater, with room around it', () => {
  for (let a = 0; a < 2 * Math.PI; a += 0.1) for (let r = 0; r <= fortress.radius; r += 2) {
    const x = fortress.x + r * Math.cos(a), z = fortress.z + r * Math.sin(a)
    // The longest pillar reaches 18 units below the terrace.
    if (r < 8) assert.ok(height(x, z) < fortress.y - 18)
    assert.ok(height(x, z) < fortress.y - 15)
    assert.ok(height(x, z) > SEA + 0.4)
    assert.ok(desert(x, z) > 0.5)
  }
  assert.ok(fortress.x + fortress.radius < -LIMIT)
})

test('the magic bridge joins the terrace and the pass without gaps', () => {
  const slabs = Array.from({ length: stairs.count }, (_, i) => bridgeSlab(i, 1))
  assert.ok(slabs.every(s => s.grown === 1 && s.y === stairHeight(s.x)))
  for (let i = 1; i < slabs.length; i++) {
    assert.ok(Math.abs(slabs[i].x - slabs[i - 1].x - slabs[i].depth) < 1e-9)
    assert.ok(slabs[i].y < slabs[i - 1].y && slabs[i - 1].y - slabs[i].y < 0.7)
  }
  assert.ok(Array.from({ length: stairs.count }, (_, i) => bridgeSlab(i, 0)).every(s => !s.grown))
  assert.ok(lookout.x < stairs.top)
})

test('the bridge is there for everyone who crosses it, and goes out afterwards', () => {
  const w = village(), raids = new Raids(() => 0.5)
  raids.tick(w, [], 0, 0.05)
  assert.equal(bridgeOpen(raids), false)
  assert.ok(raids.startNow(w))
  let span = 0, time = 0, crossed = 0
  const step = () => {
    time += 0.05
    raids.tick(w, [], time, 0.05)
    span = Math.min(1, Math.max(0, span + (bridgeOpen(raids) ? 1 : -1) * 0.05 / bridgeSeconds))
    const walkers = [...raids.trolls.filter(t => !t.gateDelay && t.marchSpeed !== undefined), raids.returningBoss].filter(Boolean)
    for (const t of walkers) {
      if (t.x <= stairs.top || t.x >= stairs.foot) continue
      const slab = Math.floor((t.x - stairs.top) / bridgeSlab(0, 1).depth)
      assert.ok(bridgeSlab(slab, span).grown > 0.5, `no stone under a troll at ${t.x.toFixed(1)} after ${time.toFixed(2)} s`)
      crossed++
    }
  }
  for (let i = 0; i < 11 * 20; i++) step()
  raids.remaining = 0.01
  for (let i = 0; i < (retreatDuration + 2) * 20; i++) step()
  assert.ok(crossed > 50)
  assert.equal(raids.phase, 'quiet')
  assert.equal(span, 0)
})

test('lightning fades softly and never strobes', () => {
  let last = -Infinity, dark = true, before = 0
  for (let t = 0; t < 600; t += 1 / 60) {
    const { power } = flashAt(t)
    assert.ok(power >= 0 && power <= 1)
    assert.ok(Math.abs(power - before) < 0.12)
    if (dark && power > 0.05) {
      assert.ok(t - last > 3)
      last = t
      dark = false
    } else if (power === 0) dark = true
    before = power
  }
  assert.ok(last > 0)
})

test('the storm darkens the castle but never the sky over the village', () => {
  assert.equal(stormShade(0), 1)
  // Even the closest corner of the building area keeps its blue sky.
  assert.equal(stormShade(-LIMIT - lookout.x), 0)
})

test('the toys at the castle start and end at rest', () => {
  assert.deepEqual(guardMood(-1), guardMood(guardDuration))
  assert.equal(guardMood(1.5).awake, 1)
  assert.equal(guardMood(1.5).salute, 1)
  assert.ok(Math.hypot(sleeper.x, sleeper.z) < fortress.radius - 2)
  const moves = [1, 2, 3, 4].map(n => bossMove(n, 1))
  assert.ok(moves[0].stamp && moves[1].swirl && moves[2].laugh)
  assert.deepEqual(moves[3], moves[0])
  for (const n of [1, 2, 3]) for (const age of [-1, moveDuration])
    assert.deepEqual(bossMove(n, age), { stamp: 0, swirl: 0, turn: 0, laugh: 0 })
  for (let i = 0; i < flockSize; i++) {
    assert.equal(batPosition(i, 0).size, 0)
    assert.equal(batPosition(i, flightDuration).size, 0)
    assert.equal(batPosition(i, flightDuration / 2).size, 1)
  }
})
