import { army } from './army.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld } from '../src/build/planning.ts'
import { IceTowers, freezeTime } from '../src/life/iceTowers.ts'
import { Raids } from '../src/life/raids.ts'

const site = { kind: 'iceTower', x: -2, z: -6, id: 'one', rotation: 0 }

test('ice towers spread shots across nearby targets and skip ruins', () => {
  const ice = new IceTowers()
  ice.sync([site, { ...site, x: -7, id: 'two' }, { ...site, x: 4, id: 'three' }])
  const enemies = [5, 6, 8, 60].map(z => ({ x: -2, z, hp: 1 }))
  const ruins = new Map([['three', 10]])
  ice.update(.05, enemies, ruins, assert.fail)
  assert.deepEqual(ice.shots.map(s => s.target), enemies.slice(0, 2))
  ice.sync([])
  ice.update(1, enemies, ruins, () => {})
  assert.equal(enemies[0].frozen, freezeTime)
  ice.update(freezeTime, enemies, ruins, assert.fail)
  assert.equal(enemies[0].frozen, 0)
  ice.sync([site])
  ice.update(.05, enemies.slice(-1), ruins, assert.fail)
  assert.equal(ice.shots.length, 0)
})

test('ice pauses movement and attack cooldown on impact, then the monster resumes', () => {
  const world = { ...emptyWorld(), buildings: [site] }
  const raids = new Raids(() => .5)
  let time = 0
  function advance(frames) {
    for (let i = 0; i < frames; i++) raids.tick(world, [], time += .05, .05)
  }
  raids.startNow(world, army(['regular'], 3))
  advance(2)
  assert.equal(raids.ice.shots.length, 0)
  const t = raids.trolls[0]
  raids.trolls = [t]
  Object.assign(t, { x: -2, z: 5, path: [{ x: -2, z: -5 }] })
  raids.remaining = .01
  advance(1)
  assert.equal(raids.ice.shots.length, 1)
  assert.ok(!t.frozen)
  advance(16)
  assert.ok(t.frozen > 0 && t.hp < t.maxHealth)
  const { z, cooldown } = t
  advance(40)
  assert.equal(t.z, z)
  assert.equal(t.cooldown, cooldown)
  advance(12)
  assert.equal(t.frozen, 0)
  assert.ok(t.z < z)
})
