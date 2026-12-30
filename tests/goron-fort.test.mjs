import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { contains, plotHeight, roadProfile, sameWallStroke } from '../src/build/planning.ts'
import { fortGate, fortGrille, fortTower, fortWall, platform } from '../src/build/goronFort.ts'
import { wallGeometry } from '../src/build/models.ts'
import { goronResidents } from '../src/life/goronRoutines.ts'
import { advanceGate } from '../src/life/gates.ts'
import { route } from '../src/life/walking.ts'
import { readSave } from '../src/save.ts'
import { flushSave, travel, useGame } from '../src/store.ts'
import { height } from '../src/world/field.ts'
import { lavaGap } from '../src/world/goronLand.ts'

const game = useGame.getState
let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }
beforeEach(() => {
  game().resetWorld()
  saved = undefined
  travel('goron')
})
const village = () => game().goron
const of = kind => village().buildings.filter(b => b.kind === kind)
function draw(tool, ...stops) {
  game().choose(tool)
  game().position({ x: stops[0][0], z: stops[0][1] })
  for (let i = 1; i < stops.length; i++) for (let t = 0.05; t < 1.001; t += 0.05)
    game().position({ x: stops[i - 1][0] + t * (stops[i][0] - stops[i - 1][0]), z: stops[i - 1][1] + t * (stops[i][1] - stops[i - 1][1]) }, true)
  game().finishStroke()
  const { problem } = game().action
  game().confirm()
  game().cancel()
  return problem
}
function put(kind, x, z) {
  game().choose(kind)
  game().position({ x, z })
  const { problem } = game().action
  game().confirm()
  game().cancel()
  return problem
}
// A square around the southern plain.
const square = [[-30, 52], [-12, 52], [-12, 68], [-30, 68], [-30, 52]]

test('a wall drawn in one stroke closes a yard, and takes towers and a gate', () => {
  assert.equal(draw('wall', ...square), '')
  const [first] = of('wall')
  assert.ok(of('wall').length >= 4 && of('wall').every(w => sameWallStroke(w, first)))
  assert.equal(game().goronHistory.length, 1)
  for (const [x, z] of square.slice(0, 4)) assert.equal(put('tower', x, z), '')
  assert.equal(put('gate', -21, 68), '')
  assert.deepEqual([of('tower').length, of('gate').length], [4, 1])
  const [gate] = of('gate')
  // The opening lies in line with the wall, and the wall no longer covers it.
  assert.ok(Math.abs(gate.z - 68) < 0.6)
  assert.ok(of('wall').every(w => !contains(w, gate, 0)))
  // The only way in leads through the gate.
  const [outside, inside] = [{ x: gate.x, z: gate.z + 6 }, { x: gate.x, z: gate.z - 6 }]
  const way = route(village(), outside, inside, false)
  assert.ok(way.length && way.some(p => Math.hypot(p.x - gate.x, p.z - gate.z) < 1.2))
  assert.equal(draw('road', [gate.x, gate.z + 8], [gate.x, gate.z - 7]), '')
  assert.ok(roadProfile(village().roads[0].points).some(p => Math.hypot(p.x - gate.x, p.z - gate.z) < 0.6))
  flushSave()
  assert.deepEqual(readSave().goron, village())
  assert.deepEqual(game().world.buildings, [])
})

test('demolishing takes the whole stroke, and undo brings the fort back', () => {
  draw('wall', ...square)
  put('gate', -21, 68)
  const before = village()
  game().select(of('wall')[0])
  game().remove()
  assert.equal(of('wall').length, 0)
  assert.equal(of('gate').length, 1)
  game().undo()
  assert.deepEqual(village(), before)
})

test('walls stop at the lava and climb the ore hills', () => {
  assert.ok(draw('wall', [-38, 40], [-10, 26]))
  for (const w of of('wall')) assert.ok(lavaGap(w.x, w.z) > 2)
  const count = of('wall').length
  assert.equal(draw('wall', [54, -40], [70, -44]), '')
  const hill = of('wall').slice(count)
  const ends = hill.flatMap(w => [-1, 1].map(s => height(w.x + s * w.length / 2 * Math.cos(w.rotation), w.z - s * w.length / 2 * Math.sin(w.rotation))))
  assert.ok(Math.max(...ends) - Math.min(...ends) > 1)
})

test('the models are finite and as large as their plots, and look different from Hyrule', () => {
  const wall = { id: 'w', kind: 'wall', x: 58, z: -42, rotation: 0.4, length: 9 }
  const parts = { wall: fortWall(wall), tower: fortTower(), gate: fortGate(), grille: { shell: fortGrille() } }
  for (const { shell, glow } of Object.values(parts)) for (const g of [shell, glow]) if (g)
    for (const a of Object.values(g.attributes)) assert.ok(a.count && a.array.every(Number.isFinite))
  for (const [kind, w, d] of [['tower', 3, 3], ['gate', 4.5, 1.8]]) {
    const { shell } = parts[kind]
    shell.computeBoundingBox()
    const { min, max } = shell.boundingBox
    assert.ok(max.x - min.x < w + 1.2 && max.z - min.z < d + 1.4 && min.y < -2.4 && max.y > 4)
  }
  const goron = wallGeometry(wall).attributes.position.count
  // The passage is clear for someone tall.
  const { position } = parts.gate.shell.attributes
  for (let i = 0; i < position.count; i++) if (position.getY(i) > 0 && position.getY(i) < 2.3) assert.ok(Math.abs(position.getX(i)) > 1.1)
  travel('hyrule')
  assert.notEqual(wallGeometry({ ...wall, x: 0, z: -8 }).attributes.position.count, goron)
})

test('a lookout stands on every tower and the bars rise for those who walk through', () => {
  assert.equal(put('tower', -20, 60), '')
  const [tower] = of('tower'), poses = goronResidents(village()).map(r => r.pose(3))
  const top = plotHeight(tower) + platform
  assert.ok(poses.some(p => Math.abs(p.y - top) < 0.1 && Math.hypot(p.x - tower.x, p.z - tower.z) < 1))
  const gate = { id: 'g', kind: 'gate', x: 0, z: 0, rotation: 0 }, motion = { progress: 0, hold: 0 }
  const walker = { x: 0, y: 0, z: 2.5, heading: Math.PI, activity: 'walk' }
  for (let i = 0; i < 20; i++) advanceGate(motion, gate, 0, [walker], 0.05)
  assert.equal(motion.progress, 1)
  for (let i = 0; i < 40; i++) advanceGate(motion, gate, 0, [], 0.05)
  assert.equal(motion.progress, 0)
})
