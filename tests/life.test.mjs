import { test } from 'node:test'
import assert from 'node:assert/strict'
import { population, sample } from '../src/life/routines.ts'
import {
  contains,
  emptyWorld,
  path,
  distance,
  entrance,
  transform,
  walkable,
} from '../src/build/planning.ts'
import { useGame } from '../src/store.ts'

const plot = (kind, x = -3, z = -7, rotation = 0) => ({ kind, x, z, rotation, id: kind })
const at = (building) => population({ ...emptyWorld(), buildings: [building] })

test('village buildings add their own animated occupants, even in isolation', () => {
  assert.deepEqual(population(emptyWorld()), [])
  const roles = (kind) => at(plot(kind)).map((r) => r.role)
  assert.ok(roles('cottage').includes('dog'))
  assert.equal(roles('manor').length, 3)
  assert.deepEqual(roles('barracks'), ['knight', 'knight'])
  assert.deepEqual(roles('forge'), ['smith'])
  assert.deepEqual(roles('well'), ['carrier'])
  assert.deepEqual(roles('farm'), ['farmer', 'hen', 'hen', 'sheep'])
  for (const kind of ['cottage', 'manor', 'forge', 'well', 'farm', 'barracks']) {
    const group = at(plot(kind))
    for (const r of group) {
      assert.ok(r.steps.some((s) => s.activity === 'walk'))
      assert.deepEqual(r.steps[0].from, r.steps.at(-1).to)
      assert.ok(r.duration > 0)
      for (let t = 0; t < r.duration; t += 0.1) {
        const pose = sample(r, t)
        assert.ok([pose.x, pose.y, pose.z, pose.heading, pose.stride].every(Number.isFinite))
        assert.ok(distance(pose, sample(r, t + r.duration)) < 0.0001)
      }
    }
  }
})

test('workers use the rotated plots, and household members come and go through the front door', () => {
  for (const kind of ['farm', 'forge', 'well', 'manor']) {
    const b = plot(kind, -3, -7, Math.PI * 0.5)
    const r = at(b)[0]
    const stopped = r.steps.filter((s) => s.activity === 'work' || s.activity === 'inside')
    assert.ok(stopped.length > 0)
    if (kind === 'farm') assert.ok(distance(stopped[0].from, transform(b, b.rotation, 0, 1.55)) < 0.001)
    if (kind === 'forge')
      assert.ok(distance(stopped[0].from, transform(b, b.rotation, -0.24, 0.64)) < 0.001)
    if (kind === 'well') assert.ok(distance(stopped[0].from, entrance(b)) < 0.25)
    if (kind === 'manor') {
      assert.equal(stopped[0].activity, 'inside')
      assert.ok(distance(r.steps[0].to, entrance(b)) < 0.001)
    }
  }
})

test('a curved road changes a household walk without adding people or animals', () => {
  const b = plot('cottage', -6, -10)
  const road = {
    kind: 'road',
    id: 'path',
    points: [entrance(b, 0.64), { x: -3, z: -6 }, { x: 2, z: -7 }],
  }
  const world = { ...emptyWorld(), buildings: [b], roads: [road] }
  const group = population(world)
  assert.deepEqual(group, population(JSON.parse(JSON.stringify(world))))
  assert.deepEqual(population({ ...world, buildings: [] }), [])
  assert.deepEqual(group.map((r) => r.role), at(b).map((r) => r.role))
  assert.ok(group.every((r) => r.owner === b.id))
  const line = path(road.points)
  assert.ok(group[0].steps.some((s) => distance(s.to, line.at(-1)) < 0.32))
  assert.ok(at(b)[0].steps.every((s) => distance(s.to, line.at(-1)) > 0.32))
})

test('yard routes account for neighboring buildings and natural obstacles', () => {
  const house = plot('cottage', -5, -8)
  const world = { ...emptyWorld(), buildings: [house, plot('well', -3, -3)] }
  for (const r of population(world).filter((r) => r.owner === house.id))
    for (const s of r.steps) assert.ok(walkable(world, s.to, house.id))
})

test('a building placed across the front step blocks walks through it', () => {
  const home = plot('cottage', -3, -9)
  const neighbor = plot('farm', -3, -4.4)
  const world = { ...emptyWorld(), buildings: [home, neighbor] }
  for (const r of population(world).filter((r) => r.owner === home.id)) {
    for (let t = 0; t < r.duration; t += 0.1) assert.ok(!contains(neighbor, sample(r, t)))
  }
})

test('previews stay empty and the population follows moving, removing, undoing and reset', () => {
  const game = useGame.getState
  game().resetWorld()
  const lives = () => population(game().world)
  game().choose('farm')
  game().position({ x: -3, z: -7 })
  assert.deepEqual(lives(), [])
  game().confirm()
  const residents = lives()
  assert.ok(residents.length > 0)
  game().select(game().world.buildings[0])
  game().move()
  game().position({ x: -3, z: -13 })
  game().confirm()
  const moved = lives()
  assert.equal(moved[0].owner, residents[0].owner)
  assert.notDeepEqual(moved[0].steps, residents[0].steps)
  game().select(game().world.buildings[0])
  game().remove()
  assert.deepEqual(lives(), [])
  game().undo()
  assert.deepEqual(lives(), moved)
  game().resetWorld()
  assert.deepEqual(lives(), [])
})

test('knights patrol both directions along the road and return to separate posts', () => {
  const b = plot('barracks', -4, -10, Math.PI / 2)
  const points = [-9, 9].map((x) => transform(entrance(b), b.rotation, x, 1))
  const road = { kind: 'road', id: 'main', points }
  const world = { ...emptyWorld(), buildings: [b], roads: [road] }
  const knights = population(world)
  assert.deepEqual(knights, population(JSON.parse(JSON.stringify(world))))
  assert.ok(distance(knights[0].steps[0].from, knights[1].steps[0].from) > 0.8)
  for (const [i, knight] of knights.entries()) {
    assert.equal(knight.owner, b.id)
    assert.ok(knight.steps.some((s) => s.activity === 'watch' && distance(s.to, points[i]) < 0.3))
    assert.deepEqual(knight.steps.at(-1).to, knight.steps[0].from)
  }
  assert.deepEqual(population({ ...world, buildings: [] }), [])
})

test('knights stay on the steps when the barracks entrance is blocked', () => {
  const b = plot('barracks', -3, -9)
  const neighbor = plot('farm', -3, -4)
  const people = population({ ...emptyWorld(), buildings: [b, neighbor] })
  for (const knight of people.filter((r) => r.owner === b.id)) {
    assert.ok(knight.steps.every((s) => s.activity === 'watch' && !contains(neighbor, s.to)))
  }
})
