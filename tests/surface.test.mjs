import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, features } from '../src/build/planning.ts'
import { degree, home, limits, viewPose } from '../src/view.ts'
import { cameraFloor, focusHeight, goron, height, LIMIT, SOUTH, fieldEdge, northBluff, zora } from '../src/world/field.ts'
import { fortressModel } from '../src/world/fortressModel.ts'
import { goronModel } from '../src/world/goronModel.ts'
import { ground, landscapeArt } from '../src/world/landscapeGeometry.ts'
import { ringHeight, ringRadius, zoraModel } from '../src/world/zoraModel.ts'
import { zoraLake } from '../src/world/zoraLake.ts'
import { landscapeSurface } from '../src/world/surface.ts'

const terrain = ground()
const landmarks = landscapeArt()
const keep = fortressModel()
const domain = { ...zoraModel(), ...zoraLake() }
const city = goronModel()
const surface = landscapeSurface(terrain, landmarks, keep.rock, domain, city)
const world = emptyWorld()
after(() => {
  for (const mesh of [terrain, ...Object.values(landmarks), ...Object.values(keep), ...Object.values(domain), ...Object.values(city)]) mesh.dispose()
})

test('the northern bluff has an open summit below the camera', () => {
  const { x, z } = northBluff
  const summit = surface.top(x, z)
  assert.ok(summit > 15 && summit < 18)
  assert.ok(cameraFloor(x, z) > summit + 0.9)
})

test('a low orbit lifts above the southern ridge without changing zoom', () => {
  const view = { ...home, x: 10.42, z: 71.656 + SOUTH - LIMIT, pitch: 5 * degree, heading: 0.45, distance: 96 }
  const focus = focusHeight(view.x, view.z)
  const radius = view.distance * Math.cos(view.pitch)
  const x = view.x + Math.sin(view.heading) * radius
  const z = view.z + Math.cos(view.heading) * radius
  assert.ok(surface.top(x, z) > height(x, z) + 6)
  const pose = viewPose(view, focus, world, surface)
  assert.equal(pose.x, x)
  assert.equal(pose.z, z)
  assert.ok(pose.y >= surface.top(pose.x, pose.z) + 0.89)
  assert.equal(pose.pitch, view.pitch)
  assert.equal(pose.heading, view.heading)
  const clear = viewPose({ ...view, x: 0, z: 0 }, 1.7, world, surface)
  assert.ok(Math.abs(Math.hypot(clear.x, clear.z) - radius) < 1e-6)
  assert.equal(view.distance, 96)
})

test('small forward steps towards the fortress move the eye by the same amount', () => {
  for (const distance of [34, 96]) {
    const view = { ...home, heading: 1.2, pitch: 15 * degree, distance }
    let previous
    for (let d = -30; d <= 8; d += 0.25) {
      const x = -131 - d * Math.sin(view.heading)
      const z = 12.5 - d * Math.cos(view.heading)
      const pose = viewPose({ ...view, x, z }, focusHeight(x, z), world, surface)
      if (previous) {
        const step = Math.hypot(previous.x - pose.x, previous.z - pose.z)
        assert.ok(Math.abs(step - 0.25) < 1e-6, 'jump at x=' + x)
      }
      previous = pose
    }
  }
})

test('wide orbits stay above the rendered ground, volcano and outer cliffs', () => {
  for (const [x, z] of [[100, SOUTH], [-100, SOUTH], [100, 100], [-100, 100], [zora.x, zora.z], [88, -90], [-57, -100], [-131, 10]]) {
    for (const pitch of [5, 10, 22.5, 45, 90]) {
      for (let angle = 0; angle < 360; angle += 10) {
        const view = { ...home, x, z, pitch: pitch * degree, heading: angle * degree, distance: limits.distance[1] }
        const pose = viewPose(view, focusHeight(x, z), world, surface)
        if (Math.max(Math.abs(pose.x), Math.abs(pose.z)) <= LIMIT) continue
        assert.ok(pose.y >= surface.top(pose.x, pose.z) + 0.89)
      }
    }
  }
})

test('outer trees use the visible ground or are omitted under rock, without changing village trees', () => {
  let buried = 0, exposed = 0
  for (const tree of features(world.seed)) {
    if (tree.kind === 'Boulder') continue
    const { x, z } = tree
    const root = surface.treeBase(x, z)
    if (fieldEdge(x, z) <= 0) assert.equal(root, height(x, z))
    else if (root === undefined) buried++
    else {
      assert.equal(root, surface.top(x, z))
      exposed++
    }
  }
  assert.ok(buried > 0 && exposed > 0)
})

test('the eastern basin is clear of hills and trees with a continuous elevated ring', () => {
  for (let i = 0; i < 360; i++) {
    const a = i * degree
    const x = r => zora.x - r * Math.cos(a)
    const z = r => zora.z + r * Math.sin(a)
    assert.ok(height(x(30), z(30)) < 0)
    assert.equal(surface.treeBase(x(30), z(30)), undefined)
    assert.ok(surface.top(x(ringRadius), z(ringRadius)) >= ringHeight - 0.01)
  }
  assert.ok(surface.top(zora.x + 8.7, zora.z) > 27)
})

test('the camera clears the palace and waterfalls when orbiting close to the city', () => {
  for (const distance of [9, 23, 28, 38]) {
    for (let angle = 0; angle < 360; angle += 5) {
      const view = { ...home, x: zora.x, z: zora.z, pitch: 5 * degree, heading: angle * degree, distance }
      const pose = viewPose(view, focusHeight(view.x, view.z), world, surface)
      assert.ok(pose.y >= surface.top(pose.x, pose.z) + 0.89)
    }
  }
})

test('all parts of Zora Domain have finite geometry outside the build area', () => {
  for (const mesh of Object.values(domain)) {
    mesh.computeBoundingBox()
    assert.ok(zora.x - mesh.boundingBox.max.z > LIMIT)
    for (const key of ['position', 'normal', 'color']) {
      const data = mesh.getAttribute(key).array
      assert.ok(data.length && data.every(Number.isFinite))
    }
  }
})

test('the camera clears the Goron hall and terraces even at a shallow pitch', () => {
  const { x, z } = goron
  assert.ok(surface.top(x + 1, z - 18) > 30)
  assert.equal(surface.treeBase(x, z + 16), undefined)
  for (const distance of [5, 13, 19, 34, 60]) {
    for (let i = 0; i < 360; i += 10) {
      const pose = viewPose({ ...home, x, z, heading: i * degree, pitch: 6 * degree, distance }, focusHeight(x, z), world, surface)
      if (pose.z < -LIMIT) assert.ok(pose.y >= surface.top(pose.x, pose.z) + 0.89)
    }
  }
})
