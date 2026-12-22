import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, entrance, zoraLanding } from '../src/build/planning.ts'
import { readPlots } from '../src/build/zoraPlots.ts'
import { Raids } from '../src/life/raids.ts'
import { caravanRoute } from '../src/life/caravanRoute.ts'
import { useGame, flushSave } from '../src/store.ts'
import { readSave } from '../src/save.ts'

const buildings = Array.from({ length: 12 }, (_, i) => ({
  id: String(i), kind: i ? 'cottage' : 'market', rotation: Math.PI / 2, x: 61 - 6 * (i % 4), z: 6 * Math.floor(i / 4),
}))
const village = { ...emptyWorld(), buildings, zoraBridge: true,
  roads: [{ id: 'road', kind: 'road', points: [entrance(buildings[0], 0.64), zoraLanding()] }],
  zoraPlots: readPlots(['spring', 'crystalSpire', null, null, null, null]) }

function attack(world) {
  const raids = new Raids(() => 0.5)
  let time = 0, falls = 0
  raids.tick(world, [], 0, 0)
  assert.ok(raids.startNow(world))
  function advance(seconds) {
    for (let i = 0; i < seconds * 20; i++) {
      raids.tick(world, [], time += 0.05, 0.05)
      if (raids.bridgeFell) {
        world.zoraBridgeBroken = true
        falls++
      }
    }
    return falls
  }
  return { raids, advance }
}

test('three spells break the bridge once, without recalling troops already defending the village', () => {
  const world = { ...village }
  const { raids, advance } = attack(world)
  assert.equal(advance(17), 0)
  assert.equal(raids.status.bridgeHits, 1)
  assert.equal(advance(6), 0)
  assert.equal(raids.status.bridgeHits, 2)
  assert.equal(advance(6), 1)
  assert.equal(caravanRoute(world), undefined)
  assert.ok(raids.zora.warriors.some(f => f.state === 'defend' && f.hp))
  assert.equal(advance(8), 1)
  raids.boss.hp = 0
  advance(1)
  assert.ok(raids.zora.warriors.every(f => f.state === 'patrol' && f.hp === 1))
  const next = attack(world)
  assert.equal(next.advance(32), 0)
  assert.ok(next.raids.zora.warriors.every(f => f.state === 'patrol'))
})

test('defeating the boss before the last impact saves the bridge', () => {
  const world = { ...village }
  const { raids, advance } = attack(world)
  advance(28.3)
  assert.ok(raids.effects.some(e => e.kind === 'orb' && e.target === null))
  raids.boss.hp = 0
  assert.equal(advance(2), 0)
  assert.equal(raids.status.bridgeHits, 0)
  assert.ok(caravanRoute(world))
})

test('a siege cannot destroy a bridge that has never been built', () => {
  const { advance } = attack({ ...village, zoraBridge: false, zoraPlots: undefined, roads: [] })
  assert.equal(advance(32), 0)
})

for (const gameMode of ['free', 'resources']) {
  test(gameMode + ' preserves Zora, bridge damage and free repairs across saves and undo', () => {
    let saved
    globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, data) => saved = data } }
    const game = useGame.getState
    useGame.setState({ gameMode, world: village, history: [village, village] })
    game().syncBridge({ phase: 'battle', bridgeFell: true })
    game().syncBridge({ phase: 'battle', bridgeFell: false })
    game().undo()
    flushSave()
    const { world } = readSave()
    assert.equal(world.zoraBridgeBroken, true)
    assert.equal(world.zoraBridge, true)
    assert.deepEqual(world.zoraPlots, village.zoraPlots)
    game().syncBridge({ phase: 'repair', bridgeFell: false })
    game().undo()
    flushSave()
    assert.ok(caravanRoute(readSave().world))
    // Loading a mid-battle save starts in peace, with no raid to finish.
    useGame.setState({ world })
    game().syncBridge({ phase: 'quiet', bridgeFell: false })
    assert.ok(caravanRoute(game().world))
    const { raids, advance } = attack(game().world)
    advance(6)
    assert.ok(raids.zora.warriors.some(f => f.state === 'march'))
  })
}
