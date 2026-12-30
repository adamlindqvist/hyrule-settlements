import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { contains, distance, floorAt, hasBridge, inspect, overWater, plotHeight, roadProfile, sameWallStroke, zoraCategories } from '../src/build/planning.ts'
import { platform } from '../src/build/goronFort.ts'
import { wallGeometry } from '../src/build/models.ts'
import { pearlGate, pearlGrille, pearlTower, pearlWall } from '../src/build/zoraFort.ts'
import { inZora } from '../src/build/zoraTown.ts'
import { chart, lakeFolk } from '../src/life/lakeTraffic.ts'
import { advanceGate } from '../src/life/gates.ts'
import { sample } from '../src/life/routines.ts'
import { route } from '../src/life/walking.ts'
import { readSave } from '../src/save.ts'
import { flushSave, travel, useGame } from '../src/store.ts'
import { viewPose } from '../src/view.ts'
import { shoreGap, zoraGround } from '../src/world/zoraLand.ts'

const game = useGame.getState
let saved
globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, value) => saved = value } }
beforeEach(() => {
  game().resetWorld()
  saved = undefined
  travel('zora')
})
const town = () => game().zora
const of = kind => town().buildings.filter(b => b.kind === kind)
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
// The western half of this fort stands in the lake, and the eastern half on the meadow.
const yard = [[36, 6], [36, 28], [72, 28], [72, 6], [36, 6]]
function fort() {
  assert.equal(draw('wall', ...yard), '')
  for (const [x, z] of yard.slice(0, 4)) assert.equal(put('tower', x, z), '')
  assert.equal(put('gate', 36, 17), '')
  assert.equal(put('gate', 72, 16), '')
}

test('a fort can stand half in the lake and half on land, with towers and gates', () => {
  fort()
  assert.deepEqual([of('tower').length, of('gate').length], [4, 2])
  assert.ok(of('tower').some(overWater) && of('tower').some(b => !overWater(b)))
  const [water, land] = of('gate')
  assert.ok(overWater(water) && !overWater(land))
  assert.ok(of('wall').every(w => !contains(w, water, 0) && !contains(w, land, 0)))
  for (const b of town().buildings) assert.equal(inspect(town(), b), '', b.kind)
  // Floors, bridges and the wall itself share one level over the water.
  assert.ok(Math.abs(plotHeight(water) - zoraGround.pier) < 1e-9)
  assert.equal(floorAt(water.x, water.z), zoraGround.pier)
  flushSave()
  assert.deepEqual(readSave().zora, town())
})

test('an avenue leads through both gates, even when it is not drawn dead straight', () => {
  fort()
  assert.equal(draw('road', [24, 14], [36, 17.25], [60, 17], [84, 16]), '')
  const road = town().roads.at(-1)
  assert.equal(road.width, 2)
  assert.ok(hasBridge(road.points, 2))
  for (const g of of('gate')) assert.ok(roadProfile(road.points, 2).some(p => distance(p, g) < 0.6))
  // Beside the gate the wall bars the way.
  assert.ok(draw('road', [28, 23], [44, 23]))
  // Someone on foot can follow the bridge into the yard.
  const way = route(town(), { x: 32, z: 16.2 }, { x: 40, z: 17.2 }, false)
  assert.ok(way.length && way.some(p => distance(p, of('gate')[0]) < 1.3))
})

test('demolishing takes the whole stroke, and undo brings the fort back', () => {
  fort()
  const before = town(), [first] = of('wall')
  assert.ok(of('wall').every(w => sameWallStroke(w, first)))
  game().select(first)
  game().remove()
  assert.equal(of('wall').length, 0)
  assert.equal(of('tower').length, 4)
  game().undo()
  assert.deepEqual(town(), before)
})

test('walls stop at the pearl and the rocks', () => {
  assert.ok(draw('wall', [-20, 8], [20, 8]))
  for (const w of of('wall')) assert.ok(Math.hypot(w.x, w.z - 8) > 10)
  assert.ok(draw('wall', [44, -10], [58, -10]))
  assert.ok(of('wall').every(w => !contains(w, { x: 50, z: -10 }, 1)))
})

test('models are finite, fit their plots and reach down into the water', () => {
  const wall = { id: 'w', kind: 'wall', x: 40, z: 14, rotation: 0.4, length: 9 }
  inZora(() => {
    for (const water of [true, false]) for (const [make, w, d] of [[pearlTower, 3, 3], [pearlGate, 4.5, 1.8]]) {
      const { shell, glow } = make(water)
      for (const g of [shell, glow]) assert.ok(g.attributes.position.array.every(Number.isFinite))
      shell.computeBoundingBox()
      const { min, max } = shell.boundingBox
      assert.ok(max.x - min.x < w + 1 && max.z - min.z < d + 1 && max.y > 4 && min.y < (water ? -zoraGround.pier : -2.4))
    }
    const { shell } = pearlWall(wall)
    shell.computeBoundingBox()
    assert.ok(shell.boundingBox.min.y < -0.5 && shell.boundingBox.max.y > zoraGround.pier + 2.4)
    assert.equal(wallGeometry(wall).attributes.position.count, pearlWall(wall, true).shell.attributes.position.count)
  })
  assert.ok(pearlGrille().attributes.position.count > 0)
  // The passage is clear for someone tall.
  const { position } = pearlGate(false).shell.attributes
  for (let i = 0; i < position.count; i++) if (position.getY(i) > 0.05 && position.getY(i) < 2.3) assert.ok(Math.abs(position.getX(i)) > 1.05)
  assert.deepEqual(zoraCategories.find(c => c.name === 'Borg').items, ['wall', 'tower', 'gate', 'lakeTower'])
})

test('a lookout keeps watch on every tower, and gates over water open for walkers', () => {
  fort()
  const folk = lakeFolk(town())
  for (const tower of of('tower')) {
    const guard = folk.find(p => p.owner === tower.id), p = sample(guard, 3)
    assert.ok(guard.armed && Math.abs(p.y - plotHeight(tower) - platform) < 0.1 && distance(p, tower) < 1)
  }
  const [gate] = of('gate'), floor = plotHeight(gate), motion = { progress: 0, hold: 0 }
  const walker = { x: gate.x - 2.4, y: floor + 0.04, z: gate.z, heading: Math.PI / 2, activity: 'walk' }
  for (let i = 0; i < 20; i++) advanceGate(motion, gate, floor, [walker], 0.05)
  assert.equal(motion.progress, 1)
})

test('swimmers pass below a wall in the lake, but a boat goes around it', () => {
  const from = { x: 32, z: 22 }, to = { x: 42, z: 22 }
  assert.ok(shoreGap(from.x, from.z) < -2 && shoreGap(to.x, to.z) < -2)
  assert.equal(draw('wall', [37, 14], [37, 30]), '')
  assert.equal(chart(town(), 0.5).course(from, to).length, 2)
  const around = chart(town(), 1, true).course(from, to)
  assert.ok(!around || around.length > 2)
})

test('the camera clears a wall that stands in the water', () => {
  assert.equal(draw('wall', [37, 8], [37, 30]), '')
  const view = { x: 37, z: 12, distance: 6, pitch: 0.12, heading: 0, fov: 55 }
  assert.ok(viewPose(view, 1.7, town(), undefined, 'zora').y > zoraGround.pier + 3)
})
