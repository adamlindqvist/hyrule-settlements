import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { ActorLod } from '../src/life/actorLod.ts'
import { trollHead, trollBody, trollLimb, trollWeapon, trollEyes } from '../src/life/trollModels.ts'
import { giantPortrait } from '../src/life/stoneGiant.ts'
import { hinoxHead, hinoxParts } from '../src/life/hinox.ts'
import { ganondorfModel } from '../src/life/ganondorfModel.ts'
import { trollKinds, raiderTypes } from '../src/life/waves.ts'

test('LOD follows projected height with separate hysteresis for each fighter', () => {
  const camera = new PerspectiveCamera(90, 2, .1, 200)
  camera.position.set(30, 2, 0)
  camera.lookAt(0, 2, 0)
  camera.updateMatrixWorld()
  const lod = new ActorLod(), a = {}, b = {}
  lod.setView(camera.projectionMatrix, camera.matrixWorldInverse, 900)
  const near = (actor, depth, height = 2) => lod.detailed(actor, 30-depth, 2, 0, height)
  assert.equal(near(a, 10), true)
  assert.equal(near(a, 12), true)
  assert.equal(near(b, 12), false)
  assert.equal(near(a, 15), false)
  assert.equal(near(a, 12), false)
  assert.equal(near(b, 15, 4), true)
  lod.setView(camera.projectionMatrix, camera.matrixWorldInverse, 450)
  assert.equal(near(b, 15, 4), false)
})

function parts(kind, near) {
  if (kind === 'stone') return [giantPortrait(near)]
  if (kind === 'hinox') {
    const { body, arm, leg } = hinoxParts(near)
    return [hinoxHead(near), body, arm, arm, leg, leg]
  }
  if (kind === 'ganondorf') {
    const model = ganondorfModel(near)
    return [...Object.values(model), model.sleeve, model.leg]
  }
  const v = raiderTypes[kind].variant
  const arm = trollLimb('arm', v, near), leg = trollLimb('leg', v, near)
  const weapon = trollWeapon(v, near)
  return [trollHead(v, near), trollBody(v, near), trollEyes(), arm, arm, leg, leg,
    weapon, ...(kind === 'runner' ? [weapon] : [])]
}

for (const kind of [...trollKinds, 'stone', 'hinox', 'ganondorf']) {
  test(kind + ' keeps the rig and reduces triangles at a distance', () => {
    const near = parts(kind, true), far = parts(kind, false)
    assert.equal(near.length, far.length)
    for (const mesh of new Set([...near, ...far])) {
      const count = mesh.attributes.position.count
      assert.ok(count > 0 && count % 3 === 0)
      for (const attr of Object.values(mesh.attributes)) {
        assert.equal(attr.count, count)
        assert.ok(attr.array.every(Number.isFinite))
      }
      mesh.dispose()
    }
    const vertices = meshes => meshes.reduce((n, m) => n + m.attributes.position.count, 0)
    assert.ok(vertices(far) < vertices(near) * .55)
  })
}
