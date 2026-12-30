import { test } from 'node:test'
import assert from 'node:assert/strict'
import { figure, distantFigure } from '../src/life/figures.ts'
import { residents } from '../src/life/zoraFigures.ts'

function compare(name, near, far) {
  assert.ok(far, name)
  assert.ok(far.attributes.position.count < near.attributes.position.count, name)
  for (const attr of Object.values(far.attributes)) {
    assert.equal(attr.count, far.attributes.position.count, name)
    assert.ok(attr.array.every(Number.isFinite), name)
  }
  // Keep the pivot and outer silhouette through a change in detail.
  near.computeBoundingBox()
  far.computeBoundingBox()
  for (const edge of ['min', 'max'])
    for (const axis of ['x', 'y', 'z'])
      assert.ok(Math.abs(near.boundingBox[edge][axis] - far.boundingBox[edge][axis]) < .28,
        name + ' ' + edge + ' ' + axis)
}

test('all town bodies and detailed moving parts have lighter distance models', () => {
  for (const name of ['local', 'baker', 'merchant', 'carrier', 'farmer', 'fisher', 'logger', 'smith',
    'knight', 'royalGuard', 'archer', 'rhomam', 'link', 'zelda', 'dog', 'hen', 'sheep', 'muzzle',
    'arm', 'boot', 'linkArm', 'zeldaArm', 'royalSleeve', 'skirt', 'linkBoot']) {
    const near = figure(name), far = distantFigure(name)
    compare(name, near, far)
    near.dispose()
    far.dispose()
  }
})

test('Zora visitors and defenders keep the same pivots at a distance', () => {
  for (const armed of [false, true]) {
    const model = residents(armed)
    compare(armed ? 'defender' : 'visitor', model.body, model.distant)
    compare('Zora arm', model.arm, model.distantArm)
    compare('Zora leg', model.leg, model.distantLeg)
    for (const mesh of Object.values(model)) mesh.dispose()
  }
})

test('small accessories can stay in a shared batch', () => {
  for (const part of ['paw', 'hoof', 'claw', 'axe', 'hammer', 'drop']) assert.equal(distantFigure(part), null)
})
