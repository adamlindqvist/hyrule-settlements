import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyWorld, contains, entrance, distance, transform } from '../src/build/planning.ts'
import { population, sample } from '../src/life/routines.ts'

const market = { id: 'm', kind: 'market', x: -3, z: 2, rotation: Math.PI }
const world = (...buildings) => ({ ...emptyWorld(), buildings })

test('the market has three merchants and two shoppers walking closed loops on the square', () => {
  const people = population(world(market))
  assert.deepEqual(
    people.map((p) => p.role),
    ['merchant', 'merchant', 'merchant', 'local', 'local'],
  )
  for (const person of people) {
    assert.ok(person.steps.every((s) => contains(market, s.to)))
    assert.deepEqual(person.steps[0].from, person.steps.at(-1).to)
    assert.ok(person.steps.some((s) => s.activity === 'work'))
  }
})

test('households and suppliers visit the matching stall and avoid blocked shortcuts', () => {
  const obstacle = { id: 'well', kind: 'well', x: -3, z: -4, rotation: 0 }
  for (const [kind, x] of [
    ['cottage', 0],
    ['harbor', -2.87],
    ['farm', 2.87],
  ]) {
    const source = { kind, id: kind, x: -3, z: -9, rotation: 0 }
    const target = transform(market, market.rotation, x, x ? 0.92 : -0.09)
    const visits = (w) =>
      population(w).filter(
        (p) =>
          p.owner === kind &&
          p.steps.some((s) => s.activity === 'work' && distance(s.to, target) < 0.01),
      )
    const open = world(source, market)
    assert.equal(visits(open).length, 1)
    if (kind !== 'cottage') {
      const [trip] = visits(open)
      const cargo = (step) =>
        sample(trip, trip.duration - trip.phase + (step.start + step.end) / 2).cargo
      assert.equal(cargo(trip.steps[1]), kind === 'farm' ? 'produce' : 'catch')
      assert.equal(cargo(trip.steps.at(-1)), undefined)
    }
    const blocked = world(source, obstacle, market)
    assert.equal(visits(blocked).length, 0)
    const points = [entrance(source, 0.6), { x: 0, z: -4 }, entrance(market, 0.6)]
    blocked.roads.push({ id: 'r', kind: 'road', points })
    assert.equal(visits(blocked).length, 1)
    assert.ok(visits(blocked)[0].steps.some((s) => distance(s.to, points[1]) < 0.3))
  }
})
