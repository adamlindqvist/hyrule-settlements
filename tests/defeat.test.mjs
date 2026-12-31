import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advanceFallen, bursts, fallPose, fallTiming, throwDistance } from '../src/life/defeat.ts'
import { Raids } from '../src/life/raids.ts'
import { raiderTypes } from '../src/life/waves.ts'

const kinds = Object.keys(raiderTypes)
const world = { seed: 7, buildings: [{ id: '0', kind: 'cottage', x: 6, z: 8, rotation: 0 }], roads: [], removed: [], water: [] }

// Start a real raid, then finish the first monster with lightning.
function battle(kind) {
  const raids = new Raids(() => .4)
  const advance = (seconds, each) => {
    for (let t = 0; t < seconds; t += .05) {
      raids.tick(world, [], t, .05)
      each?.()
    }
  }
  advance(.05)
  assert.ok(raids.startNow(world, [kind, 'regular']))
  advance(10.3)
  assert.equal(raids.phase, 'battle')
  return { raids, advance, victim: raids.trolls[0] }
}
function strike(raids, victim) {
  victim.hp = .01
  assert.ok(raids.cast('lightning', victim))
}

for (const kind of kinds) {
  test(kind + ' moves smoothly from the final blow to the burst', () => {
    const raider = { kind }, { land, burst, end } = fallTiming(kind)
    assert.ok(land <= burst && burst < end)
    assert.ok(bursts(kind).every(b => b.at >= 0 && b.at < end))
    let last
    for (let age = -.25; age < burst; age += 1 / 120) {
      const pose = fallPose({ raider, age })
      assert.equal(pose.visible, kind !== 'ganondorf')
      assert.ok(pose.middle > 0 && pose.swell > .7)
      if (last) {
        assert.ok(Math.abs(pose.middle - last.middle) < .2)
        assert.ok(Math.abs(pose.travel - last.travel) < .05)
      }
      last = pose
    }
    assert.equal(fallPose({ raider, age: burst }).visible, false)
    // Reduced motion still lays the body down, without the somersaults.
    if (kind !== 'ganondorf') for (const calm of [true, false]) {
      const turn = fallPose({ raider, age: burst - .3 }, calm).turn / (2 * Math.PI)
      assert.ok(Math.abs(turn - Math.floor(turn) - .25) < .02)
    }
  })
}

for (const kind of ['regular', 'stone']) test(kind + ' is thrown, bursts once and leaves the battle to the living', () => {
  const { raids, advance, victim } = battle(kind)
  const { x, z } = victim
  strike(raids, victim)
  assert.equal(raids.fallen.length, 1)
  assert.equal(raids.status.alive, 1)
  assert.ok(!raids.effects.some(e => e.kind === 'smoke'))
  advance(fallTiming(kind).burst)
  const moved = Math.hypot(victim.x - x, victim.z - z)
  assert.ok(Math.abs(moved - throwDistance(kind)) < .01, String(moved))
  assert.equal(raids.fallen.length, 1)
  advance(fallTiming(kind).end)
  assert.equal(raids.fallen.length, 0)
  assert.equal(raids.phase, 'battle')
})

test('the last monster finishes its fall after the battle is won', () => {
  const { raids, advance, victim } = battle('regular')
  raids.trolls[1].hp = 0
  strike(raids, victim)
  advance(.1)
  assert.equal(raids.phase, 'repair')
  assert.equal(raids.trolls.length, 0)
  assert.equal(raids.fallen.length, 1)
  advance(3)
  assert.equal(raids.fallen.length, 0)
})

test('Ganondorf is struck by a burst but still runs home', () => {
  const { raids, advance, victim } = battle('ganondorf')
  strike(raids, victim)
  assert.equal(fallPose(raids.fallen[0]).visible, false)
  advance(.1)
  assert.ok(raids.bossDefeated && raids.returningBoss)
})

test('a monster hit by an arrow stands until it arrives', () => {
  const raider = { kind: 'regular', x: 0, y: 0, z: 0, stride: 0 }
  const fallen = [{ raider, age: -.25, from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 2 }, push: 0 }]
  advanceFallen(fallen, .2)
  assert.equal(raider.z, 0)
  assert.equal(raider.walking, false)
  advanceFallen(fallen, .3)
  assert.ok(raider.z > 0 && raider.walking)
})
