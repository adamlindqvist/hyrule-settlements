import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { armyMotion } from '../src/life/armyMotion.ts'
import { ActorLod } from '../src/life/actorLod.ts'
import { trollHead, trollBody, trollLimb, trollWeapon } from '../src/life/trollModels.ts'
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
  assert.equal(near(a, 12), true)  // 75 px
  assert.equal(near(a, 15), true)  // 60 px, keep the previous detail level
  assert.equal(near(b, 15), false)
  assert.equal(near(a, 18), false) // 50 px
  assert.equal(near(a, 15), false)
  assert.equal(near(b, 18, 4), true)
  lod.setView(camera.projectionMatrix, camera.matrixWorldInverse, 450)
  assert.equal(near(b, 18, 4), false)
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
  return [trollHead(v, near), trollBody(v, near), arm, arm, leg, leg,
    weapon]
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
    if (trollKinds.includes(kind)) {
      assert.ok(vertices(far) / 3 <= 500)
      assert.ok(vertices(far) < vertices(near) * .16)
    }
    assert.ok(vertices(far) < vertices(near) * .55)
  })
}

test('army visuals leave speed and health unchanged', () => {
  const values = trollKinds.map(kind => [raiderTypes[kind].speed, raiderTypes[kind].health])
  assert.deepEqual(values, [[1.7, 1], [2.55, .65], [1.32, 1.8], [1.55, 2.6]])
})

test('each troop has a distinct gait and swing that blends back to rest', () => {
  const walks = new Set(), attacks = new Set()
  for (const kind of trollKinds) {
    const v = raiderTypes[kind].variant
    const pose = (gait, swing) => armyMotion(v, .21, 0, gait, swing)
    const rest = pose(0, 0)
    const start = pose(0, .32)
    for (const key of Object.keys(rest)) assert.ok(start[key] === rest[key])
    assert.equal(rest.lift, 0)
    assert.equal(rest.leg, 0)
    for (let i=0; i<=32; i++) {
      const current = pose(0, i/100)
      assert.ok(Object.values(current).every(Number.isFinite))
      assert.equal(current.leg, 0)
    }
    walks.add(pose(1, 0).leg)
    attacks.add(pose(0, .16).lift)
  }
  assert.equal(walks.size, 4)
  assert.equal(attacks.size, 4)
})
