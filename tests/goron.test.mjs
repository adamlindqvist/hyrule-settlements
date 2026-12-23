import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { emptyWorld } from '../src/build/planning.ts'
import { home, pan, reset, target, visitGoron } from '../src/input.ts'
import { goronFigures } from '../src/life/goronFigures.ts'
import { gorons } from '../src/life/goronRoutines.ts'
import { readSave } from '../src/save.ts'
import { goron, LIMIT, northLimit } from '../src/world/field.ts'
import { bridgeZ, climb, hearth, levels } from '../src/world/goronLayout.ts'
import { goronModel } from '../src/world/goronModel.ts'

const model = goronModel(),
  figures = goronFigures(),
  world = emptyWorld()
after(() => {
  for (const geo of [...Object.values(model), ...Object.values(figures)]) geo.dispose()
})

test('the pass extends the camera only at Goron and saves its view', () => {
  try {
    visitGoron(1.6)
    assert.ok(target.z < -LIMIT && Math.abs(target.x - goron.x) < 4)
    const save = { version: 2, world, history: [], camera: { ...target }, snap: true }
    globalThis.window = { localStorage: { getItem: () => JSON.stringify(save) } }
    assert.deepEqual(readSave().camera, target)
    pan(0, 1000)
    assert.equal(target.z, northLimit(target.x))
    save.camera.x = 0
    assert.deepEqual(readSave().camera, home)
    reset()
    assert.equal(target.z, home.z)
  } finally {
    delete globalThis.window
    Object.assign(target, home)
  }
})

test('city and figure geometry is finite and stays outside the building area', () => {
  for (const geo of [...Object.values(model), ...Object.values(figures)]) {
    for (const key of ['position', 'normal', 'color']) {
      const values = geo.getAttribute(key).array
      assert.ok(values.length && values.every(Number.isFinite))
    }
  }
  for (const geo of Object.values(model)) {
    geo.computeBoundingBox()
    assert.ok(geo.boundingBox.max.z + goron.z < -LIMIT)
  }
})

test('bridge ends, stair landings and paving by the fire have distinct surface depths', () => {
  const mesh = new Mesh(model.city, new MeshBasicMaterial({ side: DoubleSide }))
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const check = (x, z, floor) => {
    ray.ray.origin.set(x, floor + 1, z)
    const [top, below] = ray.intersectObject(mesh)
    assert.ok(top && Math.abs(top.point.y - floor) < 0.1, `Missing surface at ${x}, ${z}`)
    assert.ok(!below || below.distance - top.distance > 0.02, `Overlapping surfaces at ${x}, ${z}`)
    return top.point.y
  }
  try {
    for (const x of [17.1, 27.2]) check(x, bridgeZ - 0.1, goron.middle)
    const square = check(0.31, 14.2, goron.plaza)
    const landing = check(0.31, 16.8, square - 0.3)
    check(0.31, 17.2, landing - 0.3)
    for (const { to } of levels) {
      const [x, y, z] = climb(to - 0.06, true)
      check(x, z, y)
    }
    for (const [x, z] of [[1.61, 7.13], [-2.24, 8.8], [4.05, 5.26], [-3.9, 8.74]])
      check(x, z, goron.plaza)
  } finally {
    mesh.material.dispose()
  }
})

test('residents follow the physical stairs, ramp, plaza, homes and bridge throughout each routine', () => {
  const mesh = new Mesh(model.city, new MeshBasicMaterial({ side: DoubleSide }))
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 1.93)
  const activities = new Set()
  for (const [i, resident] of gorons.entries()) {
    let last = resident.pose(0)
    for (let t = 0; t <= resident.duration + 0.2; t += 0.2) {
      const p = resident.pose(t)
      activities.add(p.action)
      assert.ok(Math.hypot(p.x - last.x, p.z - last.z, p.y - last.y) < 1.4)
      last = p
      if (!p.visible) continue
      const clearance = Math.hypot(p.x - hearth[0], p.z - hearth[2]) - resident.size * 0.8
      assert.ok(clearance > 1.3, 'Resident ' + i + ' touches the fire ring at ' + t)
      // Start above the torso to catch lower roofs poking through a higher path.
      ray.ray.origin.set(p.x, p.y + 1.66, p.z)
      const hits = ray.intersectObject(mesh)
      assert.ok(hits.some(hit => hit.point.y <= p.y + 0.28), 'No ground below resident ' + i + ' at ' + t)
      if (p.action !== 'home')
        assert.ok(hits[0].point.y <= p.y + 0.36, 'Obstruction on route ' + i + ' at ' + t)
    }
  }
  mesh.material.dispose()
  for (const action of ['walk', 'run', 'roll', 'carry', 'talk', 'sit', 'smith', 'home'])
    assert.ok(activities.has(action))
})

test('workers, runners and rolling residents have room to pass one another', () => {
  for (let t = 0; t < 360; t += 0.1) {
    const poses = gorons.map((resident) => resident.pose(t))
    for (const [i, p] of poses.entries())
      for (let j = i + 1; j < poses.length; j++) {
        const q = poses[j]
        if (!p.visible || !q.visible) continue
        const gap = Math.hypot(p.x - q.x, p.z - q.z, p.y - q.y)
        assert.ok(
          gap > (gorons[i].size + gorons[j].size) * 0.66,
          'Residents ' + i + ' and ' + j + ' overlap at ' + t,
        )
      }
  }
})

test('Gorons keep a measured pace through bends and pause between runs', () => {
  const limits = { walk: 1, carry: 0.8, run: 1.9, roll: 3 }
  for (const resident of gorons) {
    const actions = new Set()
    let last = resident.pose(0)
    for (let t = 0.1; t < resident.duration; t += 0.1) {
      const p = resident.pose(t)
      actions.add(p.action)
      if (p.action === last.action && p.action in limits) {
        const speed = 10 * Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z)
        assert.ok(speed <= limits[p.action], p.action + ' exceeded its speed on a curve')
      }
      last = p
    }
    if (actions.has('run') || actions.has('roll')) assert.ok(actions.has('rest'))
  }
})
