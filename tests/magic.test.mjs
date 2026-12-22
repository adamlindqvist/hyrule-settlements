import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, installBuilding } from '../src/build/planning.ts'
import { readPlots } from '../src/build/zoraPlots.ts'
import { newForest } from '../src/life/forestry.ts'
import { Raids } from '../src/life/raids.ts'
import { routine } from '../src/life/routines.ts'
import { readSave } from '../src/save.ts'
import { flushSave, useGame } from '../src/store.ts'

const game = useGame.getState
const building = (kind, x = 0, id = kind) => ({ id, kind, x, z: -7, rotation: 0 })
const enchanted = (...args) => ({ ...building(...args), enchanted: true })
const spire = readPlots(['crystalSpire', null, null, null, null, null])
let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }

for (const mode of ['free', 'resources']) {
  test(mode + ' mode requires a spire for new magic, preserves upgrades and allows undo', () => {
    const tower = building('tower')
    const house = building('cottage', 8)
    const world = { ...emptyWorld(), buildings: [tower, house], zoraBridge: true, forestry: { ...newForest(), wood: 0 } }
    useGame.setState({ world, gameMode: mode, history: [] })
    game().select(tower)
    game().enchant()
    assert.equal(game().history.length, 0)
    useGame.setState({ world: { ...world, zoraPlots: spire } })
    game().select(house)
    game().enchant()
    assert.equal(game().history.length, 0)
    game().select(tower)
    game().enchant()
    assert.equal(game().history.length, 1)
    assert.equal(game().selection.enchanted, true)
    assert.equal(game().world.forestry.wood, 0)
    game().selectPlot(spire[0].id)
    game().remove()
    assert.equal(game().world.zoraPlots.length, 0)
    flushSave()
    const save = readSave()
    assert.equal(save.world.buildings[0].enchanted, true)
    assert.equal(save.history[0].buildings[0].enchanted, undefined)
    game().undo()
    game().undo()
    assert.deepEqual(game().world.buildings, [tower, house])
  })
}

for (const kind of ['castle', 'well', 'tower', 'forge', 'wall']) {
  test(kind + ' can be turned off, saved and turned back on without another spire', () => {
    const b = { ...enchanted(kind), ...(kind === 'wall' && { length: 10 }) }
    const world = { ...emptyWorld(), buildings: [b], zoraBridge: true }
    useGame.setState({ world, selection: b, history: [] })
    game().enchant()
    assert.equal(game().selection.enchanted, false)
    flushSave()
    const saved = readSave()
    assert.equal(saved.world.buildings[0].enchanted, false)
    useGame.setState({ world: saved.world, selection: saved.world.buildings[0] })
    game().enchant()
    assert.equal(game().world.buildings[0].enchanted, true)
    game().undo()
    assert.equal(game().world.buildings[0].enchanted, false)
  })
}

test('one tap reinforces a full stroke, including sections left after cutting a gate', () => {
  const wall = { ...building('wall'), length: 14, strokeId: 'a' }
  const next = { ...wall, id: 'next', x: 14 }
  const other = { ...wall, id: 'other', x: 28, strokeId: 'b' }
  const world = { ...emptyWorld(), buildings: [wall, next, other], zoraBridge: true, zoraPlots: spire }
  useGame.setState({ world, selection: wall, history: [] })
  game().enchant()
  const { buildings } = installBuilding(game().world, building('gate'))
  assert.equal(buildings.filter(b => b.enchanted).length, 3)
  assert.ok(buildings.every(b => !!b.enchanted === (b.strokeId === 'a')))
  game().enchant()
  const cut = installBuilding(game().world, building('gate'))
  assert.equal(cut.buildings.filter(b => b.enchanted === false).length, 3)
  game().undo()
  game().undo()
  assert.deepEqual(game().world.buildings, world.buildings)
})

// Pin one raider and one defender in reach, without depending on pathfinding or wave timing.
function fight(buildings, role, damage) {
  const world = { ...emptyWorld(), buildings, damage }
  const raids = new Raids(() => 0.5)
  const people = []
  if (role) {
    const guard = routine(buildings[0].id, role, [{ x: 0, z: -7, y: 1 }], 1, 0)
    guard.wait(60, 'rest', 0)
    people.push(guard.finish())
  }
  let time = 0
  const tick = () => raids.tick(world, people, time += 0.05, 0.05, !!damage)
  tick()
  assert.ok(raids.startNow(world))
  raids.remaining = 0
  const enemy = raids.trolls[0]
  raids.trolls = [enemy]
  Object.assign(enemy, { x: 0, z: -7, path: [], cooldown: 0 })
  tick()
  return { raids, enemy, tick, world }
}

test('only enchanted towers fire double-strength magic arrows', () => {
  const { enemy, raids } = fight([enchanted('tower')], 'archer')
  assert.equal(enemy.hp, 0.5)
  assert.ok(raids.effects.some(e => e.kind === 'magic' && e.from))
  assert.equal(fight([building('tower'), enchanted('tower', 7, 'second')], 'archer').enemy.hp, 0.75)
})

test('multiple forges give a single bonus and a ruined forge gives none', () => {
  const buildings = [building('barracks'), enchanted('forge', 9), enchanted('forge', 16, 'second')]
  assert.equal(fight(buildings, 'knight').enemy.hp, 1 - 0.34 * 1.5)
  assert.equal(fight(buildings, 'knight', { forge: 1, second: 1 }).enemy.hp, 1 - 0.34)
})

test('healing pulses only reach nearby living defenders, without stacking', () => {
  for (const x of [6, 18]) {
    const { raids, tick, enemy } = fight([building('barracks'), enchanted('well', x), enchanted('well', x + 3, 'second')], 'knight')
    enemy.cooldown = 10
    const knight = raids.defenders.get('barracks')
    knight.cooldown = 10
    knight.hp = 0.5
    for (let i = 0; i < 42; i++) tick()
    assert.equal(knight.hp, x === 6 ? 0.62 : 0.5)
    knight.hp = 0
    for (let i = 0; i < 42; i++) tick()
    assert.equal(knight.hp, 0)
  }
})

test('enchanted walls take half damage', () => {
  const house = building('cottage', 10)
  assert.equal(fight([{ ...enchanted('wall'), length: 5 }, house]).raids.damage.get('wall'), 0.02)
  assert.equal(fight([{ ...building('wall'), length: 5 }, house]).raids.damage.get('wall'), 0.04)
})

test('switching off the castle barrier lets damage through without recharging it', () => {
  const { raids, world, enemy, tick } = fight([enchanted('castle')])
  assert.equal(raids.shield('castle'), 20)
  world.buildings = [{ ...building('castle'), enchanted: false }]
  enemy.cooldown = 0
  tick()
  assert.equal(raids.damage.get('castle'), 0.1)
  world.buildings = [enchanted('castle')]
  enemy.cooldown = 0
  tick()
  assert.equal(raids.shield('castle'), 10)
  assert.equal(raids.damage.get('castle'), 0.1)
})

test('castle shield absorbs three ordinary attacks, then recharges after combat', () => {
  const { raids, tick, enemy } = fight([enchanted('castle')])
  assert.equal(raids.shield('castle'), 20)
  for (let i = 0; i < 2; i++) {
    enemy.cooldown = 0
    tick()
  }
  assert.equal(raids.shield('castle'), 0)
  assert.equal(raids.damage.size, 0)
  enemy.cooldown = 0
  tick()
  assert.equal(raids.damage.get('castle'), 0.1)
  enemy.hp = 0
  tick()
  assert.equal(raids.shield('castle'), 30)
})
