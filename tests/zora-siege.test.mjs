import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, entrance, zoraLanding } from '../src/build/planning.ts'
import { readPlots } from '../src/build/zoraPlots.ts'
import { Raids } from '../src/life/raids.ts'
import { caravanRoute } from '../src/life/caravanRoute.ts'
import { readSave } from '../src/save.ts'

const buildings = Array.from({ length: 12 }, (_, i) => ({
  id: String(i), kind: i ? 'cottage' : 'market', rotation: Math.PI / 2, x: 61 - 6 * (i % 4), z: 6 * Math.floor(i / 4),
}))
const village = { ...emptyWorld(), buildings,
  roads: [{ id: 'road', kind: 'road', points: [entrance(buildings[0], 0.64), zoraLanding()] }],
  zoraPlots: readPlots(['spring', 'crystalSpire', null, null, null, null]) }

test('a siege targets defenders and buildings, keeping the trade route open', () => {
  const raids = new Raids(() => 0.5)
  raids.zora.springs = ['a']
  raids.tick(village, [], 0, 0)
  assert.ok(raids.startNow(village))
  let marched = false
  for (let i = 1; i <= 640; i++) {
    raids.tick(village, [], i * 0.05, 0.05)
    assert.ok(raids.effects.every(e => e.kind !== 'orb' || e.target != null))
    marched ||= raids.zora.warriors.some(f => f.state === 'march')
  }
  assert.ok(marched)
  assert.ok(caravanRoute(village))
})

test('old bridge damage is discarded in both the world and undo snapshots', () => {
  const damaged = { ...village, zoraBridge: true, zoraBridgeBroken: true }
  const saved = JSON.stringify({ version: 2, snap: true, world: damaged, history: [damaged] })
  globalThis.window = { localStorage: { getItem: () => saved } }
  const { world, history } = readSave()
  for (const data of [world, ...history]) {
    assert.ok(!('zoraBridgeBroken' in data))
    assert.ok(!('zoraBridge' in data))
    assert.ok(caravanRoute(data))
  }
  assert.deepEqual(world.zoraPlots, village.zoraPlots)
})
