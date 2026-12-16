import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, features } from '../src/build/planning.ts'
import { degree, home, limits, viewPose } from '../src/view.ts'
import { focusHeight, height, LIMIT } from '../src/world/field.ts'
import { fortressModel } from '../src/world/fortressModel.ts'
import { ground, landscapeArt } from '../src/world/landscapeGeometry.ts'
import { landscapeSurface } from '../src/world/surface.ts'

const terrain = ground()
const landmarks = landscapeArt()
const keep = fortressModel()
const surface = landscapeSurface(terrain, landmarks, keep.rock)
const world = emptyWorld()
after(() => {
  for (const mesh of [terrain, ...Object.values(landmarks), ...Object.values(keep)]) mesh.dispose()
})

test('a low orbit stops in front of the southern ridge and recovers its zoom in the meadow', () => {
  const view = { ...home, x: 10.42, z: 71.656, pitch: 5 * degree, heading: 0.45, distance: 96 }
  const focus = focusHeight(view.x, view.z)
  const radius = view.distance * Math.cos(view.pitch)
  const x = view.x + Math.sin(view.heading) * radius
  const z = view.z + Math.cos(view.heading) * radius
  assert.ok(surface.top(x, z) > height(x, z) + 6)
  const pose = viewPose(view, focus, world, surface)
  assert.ok(pose.z < z)
  assert.ok(pose.y >= surface.top(pose.x, pose.z) + 0.89)
  assert.equal(pose.pitch, view.pitch)
  assert.equal(pose.heading, view.heading)
  const clear = viewPose({ ...view, x: 0, z: 0 }, 1.7, world, surface)
  assert.ok(Math.abs(Math.hypot(clear.x, clear.z) - radius) < 1e-6)
  assert.equal(view.distance, 96)
})

test('wide orbits stay above the rendered ground, volcano and outer cliffs', () => {
  for (const [x, z] of [[100, 100], [-100, 100], [88, -90], [-57, -100], [-131, 10]]) {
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
    if (Math.max(Math.abs(x), Math.abs(z)) <= LIMIT) assert.equal(root, height(x, z))
    else if (root === undefined) buried++
    else {
      assert.equal(root, surface.top(x, z))
      exposed++
    }
  }
  assert.ok(buried > 0 && exposed > 0)
})
