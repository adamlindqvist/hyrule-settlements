import test from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { gateLeafGeometry } from '../src/build/models.ts'
import { emptyWorld, footing, transform } from '../src/build/planning.ts'
import { advanceGate } from '../src/life/gates.ts'
import { population, sample } from '../src/life/routines.ts'

const gate = { kind: 'gate', id: 'arch', x: -2, z: -6, rotation: 0 }
const floor = footing(gate).top - 0.1
const shut = () => ({ progress: 0, hold: 0 })
const full = Math.PI / 2
const visitor = (x, z, heading = 0, activity = 'walk') => ({
  x: x + gate.x,
  z: z + gate.z,
  y: floor,
  activity,
  heading,
})

test('the leaves swing smoothly, stay open for opposing traffic, then close after the last visitor', () => {
  const state = shut()
  const step = (visitors, dt = 0.1) => advanceGate(state, gate, floor, visitors, dt)
  assert.equal(step([]), 0)
  const starting = step([visitor(0, -3)])
  assert.ok(starting > 0 && starting < full)
  assert.ok(step([visitor(0, -2.8)]) > starting)
  assert.equal(step([visitor(0, -1.5)]), full)
  assert.equal(step([visitor(0, 0, 0, 'rest')]), full)
  assert.equal(step([visitor(0, 2.4), visitor(-0.2, 2.7, Math.PI)], 0.8), full)
  assert.equal(step([visitor(0, 0, Math.PI)]), full)
  assert.equal(step([], 0.35), full)
  const closing = step([], 0.25)
  assert.ok(closing > 0 && closing < full)
  assert.equal(step([visitor(0, -1.8, Math.PI)], 1), 0)
})

test('ignore indoor, elevated, passing and stationary figures outside the opening', () => {
  const state = shut()
  assert.equal(
    advanceGate(
      state,
      gate,
      floor,
      [
        visitor(0, 0, 0, 'inside'),
        visitor(0, -2, 0, 'work'),
        visitor(0, -2.5, Math.PI / 2),
        visitor(2, -0.5),
        visitor(0, 2.5),
        { ...visitor(0, 0), y: floor + 4.5 },
      ],
      1,
    ),
    0,
  )
})

test('a rotated gate clears its passage immediately if reloaded mid-crossing', () => {
  const rot = { ...gate, rotation: 1.9 }
  const at = (z) => ({ ...visitor(0, 0), ...transform(rot, rot.rotation, 0, z), heading: rot.rotation })
  assert.equal(advanceGate(shut(), rot, floor, [at(0.1)], 0), full)
  assert.ok(advanceGate(shut(), rot, floor, [at(-2.8)], 0.1) > 0)
  assert.equal(advanceGate(shut(), rot, floor, [at(2.8)], 0.1), 0)
})

test('a resident opens the gate on the way out and back home', () => {
  const road = {
    kind: 'road',
    id: 'crossing',
    points: [
      { x: -2, z: -14 },
      { x: -2, z: 2 },
    ],
  }
  const house = { kind: 'cottage', id: 'home', x: -2, z: -16.5, rotation: 0 }
  const visitors = population({ ...emptyWorld(), buildings: [gate, house], roads: [road] })
    .filter((r) => r.role !== 'dog')
  assert.equal(visitors.length, 1)
  for (const person of visitors) {
    const motion = shut()
    const directions = new Set()
    let closed = false
    for (let i = 0; i < person.duration * 30; i++) {
      const p = sample(person, i / 30)
      const angle = advanceGate(motion, gate, floor, [p], 1 / 30)
      if (Math.abs(p.z - gate.z) < 1.4) {
        directions.add(Math.sign(Math.cos(p.heading)))
        assert.equal(angle, full)
      }
      if (Math.abs(p.z - gate.z) > 5 && angle === 0) closed = true
    }
    assert.equal(directions.size, 2)
    assert.ok(closed)
  }
})

test('hinged leaves block the centre when closed and clear the walking lanes when open', () => {
  const geometry = gateLeafGeometry()
  const mat = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster(new Vector3(0, 1.2, 4), new Vector3(0, 0, -1))
  for (const sign of [-1, 1]) {
    const leaf = new Mesh(geometry, mat)
    leaf.position.set(sign * 1.17, 0, -0.56)
    leaf.scale.x = -sign
    leaf.updateMatrixWorld()
    ray.ray.origin.x = sign * 0.26
    assert.ok(ray.intersectObject(leaf).length > 0)
    leaf.rotation.y = sign * full
    leaf.updateMatrixWorld()
    assert.equal(ray.intersectObject(leaf).length, 0)
    ray.ray.origin.x = sign * 0.85
    assert.equal(ray.intersectObject(leaf).length, 0)
  }
  geometry.dispose()
  mat.dispose()
})
