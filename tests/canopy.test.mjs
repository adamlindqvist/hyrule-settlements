import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, PerspectiveCamera } from 'three'
import { CanopySightlines } from '../src/world/canopy.ts'
import { Raids } from '../src/life/raids.ts'

function scene() {
  const view = new CanopySightlines()
  const camera = new PerspectiveCamera(55, 1, .1, 200)
  const raids = new Raids()
  raids.phase = 'battle'
  const actor = { x: 0, y: 0, z: 0, hp: 1 }
  function look(x, z) {
    camera.position.set(x, 6, z)
    camera.lookAt(0, 1, 0)
    camera.updateMatrixWorld()
    view.update(camera, raids)
  }
  function blocks(x, z, pine = false, y = 0, scale = 1) {
    const matrix = new Matrix4().makeScale(scale, scale, scale).setPosition(x, y, z)
    return view.blocks(matrix.elements, 0, pine, false)
  }
  return { raids, actor, look, blocks }
}

test('overlapping crowns follow the camera and clear at the end of battle', () => {
  const { raids, actor, look, blocks } = scene()
  raids.trolls.push({ ...actor, kind: 'regular' })
  look(0, 10)
  assert.ok(blocks(0, 5))
  assert.ok(blocks(0, 6, true))
  assert.ok(!blocks(0, -6))
  assert.ok(!blocks(0, 14))
  assert.ok(!blocks(0, 5, false, -500))
  assert.ok(!blocks(0, 5, false, 0, .16))
  look(10, 0)
  assert.ok(!blocks(0, 5))
  assert.ok(blocks(5, 0))
  for (const phase of ['repair', 'quiet', 'warning']) {
    raids.phase = phase
    look(10, 0)
    assert.ok(!blocks(5, 0))
  }
})

test('living defenders and advancing Zora clear their sightlines', () => {
  const { raids, actor, look, blocks } = scene()
  for (const role of ['knight', 'link', 'archer']) {
    raids.defenders.set('guard', { ...actor, role })
    look(0, 10)
    assert.ok(blocks(0, 5))
    raids.defenders.get('guard').hp = 0
    look(0, 10)
    assert.ok(!blocks(0, 5))
  }
  const zora = { ...actor, role: 'zora', state: 'march' }
  raids.zora.warriors.push(zora)
  look(0, 10)
  assert.ok(blocks(0, 5, true))
  zora.state = 'patrol'
  look(0, 10)
  assert.ok(!blocks(0, 5, true))
})

test('dead, delayed and offscreen attackers do not affect the forest', () => {
  const { raids, actor, look, blocks } = scene()
  raids.trolls.push({ ...actor, kind: 'chief', hp: 0 }, { ...actor, kind: 'runner', gateDelay: 1 },
    { ...actor, kind: 'brute', x: 24 })
  look(0, 10)
  assert.ok(!blocks(0, 5))
  assert.ok(!blocks(12, 5))
})
