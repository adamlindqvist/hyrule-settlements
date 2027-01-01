import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Color } from 'three'
import { desert, fortress, height, LIMIT, maliceLevel, SEA, stairs, westMalice } from '../src/world/field.ts'
import { groundColor } from '../src/world/landscapeGeometry.ts'
import { desertView, ritoView } from '../src/world/travel.ts'
import { westPassModel } from '../src/world/westPassModel.ts'

const model = westPassModel()
const points = g => {
  const p = g.getAttribute('position')
  return Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)])
}

test('the malice runs from under the castle and out between the peaks', () => {
  for (let x = fortress.x; x <= -113; x += 0.5) {
    let wet = false
    for (let z = fortress.z - 6; z <= fortress.z + 6; z += 0.5) wet ||= westMalice(x, z) < -1.5 && height(x, z) < maliceLevel - 0.3
    assert.ok(wet, `dry at ${x}`)
  }
  // It ends before the foot of the bridge, and no water shows through.
  for (let z = -60; z < 80; z += 2) assert.ok(westMalice(stairs.foot, z) > 1)
  for (const [x, y, z] of points(model.malice)) {
    assert.ok(Math.abs(y - maliceLevel) < 1e-6)
    assert.ok(height(x, z) > SEA + 0.4)
    assert.ok(x < stairs.foot)
  }
})

test('the land of Ganondorf stays outside the meadow and keeps the way to the castle open', () => {
  for (const g of Object.values(model)) for (const at of points(g)) assert.ok(at.every(Number.isFinite))
  for (const g of [model.stone, model.glow, model.peaks]) for (const [x, y, z] of points(g)) {
    assert.ok(x < -LIMIT, `${x} ${z}`)
    if (x > stairs.foot - 12) assert.ok(Math.abs(z - fortress.z) > 2.6, `blocks the bridge at ${x} ${z}`)
    // Nothing reaches the castle's terrace.
    if (Math.hypot(x - fortress.x, z - fortress.z) < fortress.radius) assert.ok(y < fortress.y - 15)
  }
  // The neighbours to the north and south keep their views.
  for (const [x, , z] of points(model.peaks)) for (const view of [desertView, ritoView])
    assert.ok(Math.hypot(x - view.x, z - view.z) > 40)
})

test('the grass fades to violet ash in the west, and nowhere else', () => {
  const shade = (x, z) => groundColor(new Color(), x, z, height(x, z), 20)
  const near = shade(-60, 10), far = shade(-112, -4)
  assert.ok(near.g > near.b * 2)
  assert.ok(far.b > far.g)
  for (const [x, z] of [[-112, 120], [0, 0], [60, 40]]) {
    assert.equal(desert(x, z), 0)
    const c = shade(x, z)
    assert.ok(c.g > c.b)
  }
})
