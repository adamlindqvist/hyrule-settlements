import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, inspect } from '../src/build/planning.ts'
import { ganondorfModel } from '../src/life/ganondorfModel.ts'
import { planWave, raiderTypes } from '../src/life/waves.ts'
import { Raids, retreatDuration } from '../src/life/raids.ts'
import { routine } from '../src/life/routines.ts'
import { fortressModel } from '../src/world/fortressModel.ts'
import {
  bank,
  cameraFloor,
  focusHeight,
  fortress,
  fortressPeaks,
  height,
  lookout,
  stairs,
  stairHeight,
  desert,
  LIMIT,
} from '../src/world/field.ts'
import { target, visitFortress, zoom } from '../src/input.ts'
import { viewPose } from '../src/view.ts'
import { deckAt } from '../src/life/walking.ts'
import { readSave } from '../src/save.ts'

const village = () => ({
  ...emptyWorld(),
  buildings: Array.from({ length: 21 }, (_, i) => ({
    id: String(i),
    kind: 'cottage',
    x: -3 - (i % 5) * 5,
    z: -7 + Math.floor(i / 5) * 5,
    rotation: 0,
  })),
})

function battle(w, people = []) {
  const raids = new Raids(() => 0.5)
  assert.ok(raids.startNow(w))
  const boss = raids.boss
  assert.ok(boss)
  assert.equal(raids.phase, 'warning')
  assert.equal(boss.maxHealth, raiderTypes.ganondorf.health)
  let time = 0
  function advance(seconds) {
    for (let i = 0; i < seconds * 20; i++) {
      time += 0.05
      raids.tick(w, people, time, 0.05)
    }
  }
  return { raids, boss, advance }
}

test('Ganondorf leads every raid from 12 buildings, regardless of party size', () => {
  for (const roll of [0, 0.17, 0.18, 0.32, 0.9]) {
    assert.ok(!planWave(11, () => roll).types.includes('ganondorf'))
    for (const size of [12, 20, 21, 36]) {
      const { types } = planWave(size, () => roll)
      assert.equal(types[0], 'ganondorf')
      assert.equal(types.filter((kind) => kind === 'ganondorf').length, 1)
      if (size === 12) assert.ok(types.length <= 8)
    }
  }
})

test('manual and automatic raids count the twelfth building but exclude walls', () => {
  const w = village()
  w.buildings.length = 12
  for (const manual of [true, false]) {
    for (const kind of ['wall', 'cottage']) {
      w.buildings[0].kind = kind
      const raids = new Raids(() => 0.5)
      if (manual) assert.ok(raids.startNow(w))
      else {
        raids.remaining = 0
        raids.tick(w, [], 0, 0.05)
      }
      assert.equal(raids.phase, 'warning')
      assert.equal(!!raids.boss, kind === 'cottage')
    }
  }
})

test('dark orbs travel before impact and hit the wall protecting the village', () => {
  const w = village()
  w.buildings.push({ id: 'wall', kind: 'wall', length: 17, x: -32, z: -7, rotation: Math.PI / 2 })
  const { raids, boss, advance } = battle(w)
  raids.trolls = [boss]
  for (let i = 0; i < 600 && !raids.effects.some((e) => e.kind === 'orb'); i++) advance(0.05)
  const orb = raids.effects.find((e) => e.kind === 'orb')
  assert.equal(orb.target, 'wall')
  assert.ok(Math.abs(orb.from.x - orb.x) > 3)
  assert.equal(raids.damage.size, 0)
  advance(0.7)
  assert.equal(raids.damage.size, 1)
  assert.equal(raids.damage.get('wall'), 0.12)
  assert.ok(!raids.effects.includes(orb))
})

test('Ganondorf attacks Link at range and escapes when beaten, granting extra peace', () => {
  const w = village()
  const original = structuredClone(w)
  const link = routine('hero', 'link', [{ x: -42, y: height(-42, 8), z: 8 }], 1, 0)
  link.wait(120, 'watch', 0)
  const { raids, boss, advance } = battle(w, [link.finish()])
  raids.trolls = [boss, raids.trolls.at(-1)]
  advance(10.2)
  assert.ok(raids.effects.some((e) => e.kind === 'orb' && e.target.role === 'link'))
  advance(0.6)
  assert.ok(raids.defenders.get('hero').hp < 1)
  boss.hp = 0.001
  for (let i = 0; i < 100 && !raids.returningBoss; i++) advance(0.05)
  assert.equal(raids.phase, 'repair')
  assert.equal(raids.bossDefeated, true)
  assert.equal(raids.wins, 1)
  assert.equal(raids.returningBoss.x, boss.x)
  assert.equal(raids.boss, undefined)
  assert.ok(raids.trolls.length && raids.trolls.every((t) => t.path.length))
  advance(retreatDuration + 0.1)
  assert.equal(raids.phase, 'quiet')
  assert.equal(raids.returningBoss, undefined)
  assert.equal(raids.remaining > 749 && raids.remaining <= 750, true)
  assert.deepEqual(w, original)
})

test('timing out sends Ganondorf home without granting a victory bonus', () => {
  const { raids, advance } = battle(village())
  advance(11)
  raids.remaining = 0.01
  advance(0.1)
  assert.ok(raids.returningBoss)
  assert.equal(raids.bossDefeated, false)
  assert.equal(raids.wins, 0)
  advance(retreatDuration)
  assert.ok(raids.remaining > 449 && raids.remaining <= 450)
})

test('the return flight follows the terrain and reaches the lookout continuously', () => {
  const { raids, advance } = battle(village())
  advance(11)
  raids.remaining = 0.01
  advance(0.05)
  const runner = raids.returningBoss
  let climbed = false
  for (let i = 0; i < retreatDuration * 20 && raids.returningBoss; i++) {
    const { x, z, stride } = runner
    advance(0.05)
    assert.ok(runner.walking && runner.stride > stride)
    assert.ok(Math.hypot(runner.x - x, runner.z - z) <= runner.speed * 0.05 + 1e-8)
    if (runner.x <= stairs.foot) {
      climbed = true
      assert.equal(runner.z, lookout.z)
      assert.equal(runner.y, stairHeight(runner.x) + 0.045)
    } else {
      assert.equal(runner.y, height(runner.x, runner.z) + 0.035)
    }
  }
  assert.ok(climbed)
  assert.ok(Math.hypot(runner.x - lookout.x, runner.y - lookout.y, runner.z - lookout.z) < 1e-8)
  assert.equal(raids.returningBoss, undefined)
})

test('the fortress terrace stays clear of the desert dunes', () => {
  for (let dx = -12; dx <= 12; dx++) {
    for (let dz = -12; dz <= 12; dz++) {
      if (Math.hypot(dx, dz) > 12) continue
      assert.ok(height(fortress.x + dx, fortress.z + dz) < fortress.y)
    }
  }
})

test('the camera clears the sandstone peaks and the pass in front of Ganondorf stays open', () => {
  for (const [side, forward, radius, summit] of fortressPeaks) {
    const x = fortress.x + forward
    assert.ok(x + radius * 1.1 < -LIMIT)
    assert.ok(cameraFloor(x, fortress.z - side) > summit)
    assert.ok(cameraFloor(x, fortress.z) < lookout.y)
  }
})

test('western lookout can be visited, zoomed and saved outside the village building limit', () => {
  const world = emptyWorld()
  visitFortress()
  assert.ok(target.x < -LIMIT)
  assert.equal(desert(-126, target.z), 1)
  const view = () => viewPose(target, focusHeight(target.x, target.z), world)
  const wide = view()
  zoom(0.5)
  assert.ok(view().x < wide.x && view().x > lookout.x)
  assert.ok(view().y > lookout.y)
  const save = { version: 2, world, history: [], camera: target, snap: true }
  globalThis.window = { localStorage: { getItem: () => JSON.stringify(save) } }
  assert.deepEqual(readSave().camera, target)
  const plot = { kind: 'cottage', x: target.x, z: target.z, rotation: 0, id: 'invalid' }
  assert.ok(inspect(world, plot))
  world.buildings.push(plot)
  assert.equal(readSave(), undefined)
  delete globalThis.window
})

test('Ganondorf and his stronghold have finite geometry and vertex colours', () => {
  for (const mesh of Object.values({ ...ganondorfModel(), ...fortressModel() })) {
    for (const name of ['position', 'normal', 'color']) {
      const data = mesh.getAttribute(name).array
      assert.ok(data.length > 0 && data.every(Number.isFinite))
    }
    mesh.dispose()
  }
})

test('the escort moves down the stairs during warning and reroutes after building', () => {
  const w = village()
  const { raids, boss, advance } = battle(w)
  assert.equal(boss.x, lookout.x)
  assert.equal(boss.y, lookout.y)
  assert.ok(raids.trolls.every(t => t.x < stairs.foot))
  advance(0.6)
  assert.ok(raids.trolls.every(t => t.x > t.origin.x && t.y === stairHeight(t.x) + 0.045))
  const wall = { id: 'new', kind: 'wall', length: 28, x: -40, z: 7, rotation: Math.PI / 2 }
  const edited = { ...w, buildings: [...w.buildings, wall] }
  for (let i = 0; i < 185; i++) raids.tick(edited, [], i / 20, 0.05)
  assert.equal(raids.phase, 'warning')
  assert.equal(raids.damage.size, 0)
  assert.ok(raids.trolls.every(t => t.x > -LIMIT && t.x < wall.x && t.path.at(-1).x < wall.x))
})

test('distant villages can be reached over a bridge or by wading', () => {
  for (const bridge of [true, false]) {
    const w = village()
    w.buildings = w.buildings.slice(0, 12).map((b, i) => ({
      ...b, x: 70 + i % 3 * 5, z: -6 + Math.floor(i / 3) * 5,
    }))
    if (bridge) w.roads.push({ id: 'bridge', kind: 'road', points: [{ x: 9, z: -6 }, { x: 25, z: -6 }] })
    const { raids, boss, advance } = battle(w)
    const crossing = boss.path.filter(p => bank(p.x, p.z) < 0)
    assert.ok(crossing.length)
    assert.ok(crossing.every(p => (deckAt(w, p) !== undefined) === bridge))
    advance(10.1)
    assert.ok(boss.x > 30 && boss.path.length)
    assert.equal(raids.phase, 'battle')
    advance(16)
    assert.ok(raids.damage.size)
  }
})

test('all 26 attackers in a full column emerge from the gate before battle', () => {
  const w = village()
  w.buildings = Array.from({ length: 36 }, (_, i) => ({
    ...w.buildings[0], id: String(i), x: -3 - i % 6 * 5, z: -7 + Math.floor(i / 6) * 5,
  }))
  const raids = new Raids(() => 0.999)
  raids.wins = 8
  assert.ok(raids.startNow(w))
  assert.equal(raids.trolls.length, 26)
  assert.ok(raids.trolls.every(t => t.x <= lookout.x && t.x >= lookout.x - 4))
  assert.ok(raids.trolls.some(t => t.gateDelay > 0))
  for (let i = 0; i < 101; i++) raids.tick(w, [], i / 10, 0.1)
  assert.equal(raids.phase, 'battle')
  assert.ok(raids.trolls.every(t => !t.gateDelay && t.x > -LIMIT && t.path.length))
})

test('the approach eases in and lands without cycling the legs, independent of frame rate', () => {
  function approach(dt) {
    const w = village()
    const { raids, boss } = battle(w)
    const advance = seconds => {
      for (let i = 0; i < Math.round(seconds / dt); i++) raids.tick(w, [], i * dt, dt)
    }
    assert.equal(raids.flightLift, 0)
    advance(.5)
    const departure = boss.x - lookout.x
    assert.ok(raids.flightLift > 0 && raids.flightLift < 1)
    advance(1)
    const x = boss.x
    advance(.5)
    assert.ok(boss.x - x > departure * 2)
    assert.equal(raids.flightLift, 1)
    advance(7.5)
    assert.ok(raids.flightLift < .4)
    advance(.4)
    assert.equal(raids.flightLift, 0)
    assert.equal(boss.stride, 0)
    return boss
  }
  const fast = approach(1 / 60), slow = approach(.1)
  assert.ok(Math.hypot(fast.x - slow.x, fast.z - slow.z) < 1e-6)
})
