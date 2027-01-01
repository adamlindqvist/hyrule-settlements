import { platform } from '../build/goronFort.ts'
import { distance, isFort, plotHeight, transform, type Structure, type World } from '../build/planning.ts'
import { height, random } from '../world/field.ts'
import { pyre } from '../world/shadowLand.ts'
import { floor, front, seed, sentries, shopping, type Spot } from './desertFolk.ts'
import { journeys } from './journeys.ts'
import { routine, type Routine } from './routines.ts'
import { raiderTypes, type RaiderType } from './waves.ts'

const tau = 2 * Math.PI
// Everyone in Ganondorf's town is one of the monsters that attack the others. The guards
// are always armed. The militia works by day and reaches for its weapons at the alarm,
// while the rest hide at home.
export type Monster = Routine<'folk' | 'archer' | 'knight'> & { troop: RaiderType; duty?: 'guard' | 'militia' }
type Trip = ReturnType<typeof routine<Monster['role']>>
export const lordOf = (w: World) => w.buildings.find(b => b.kind === 'shadowKeep')

const households: Partial<Record<Structure['kind'], [RaiderType, Monster['duty']][]>> = {
  bokoHut: [['regular', 'militia'], ['regular', undefined]],
  mobHouse: [['brute', 'militia'], ['brute', undefined]],
}
const workplaces = ['nightMarket', 'gloomGarden', 'darkForge', 'crystalMine', 'boarPen', 'witchHut']
// Where somebody always stands at work, and which way they face.
const posts: Partial<Record<Structure['kind'], [RaiderType, number, number, number][]>> = {
  nightMarket: [['regular', 0.9, -0.62, 0], ['runner', -2.5, -0.62, 0]],
  witchHut: [['runner', 1.95, 2.5, Math.PI]],
  darkForge: [['brute', 0.2, 2.45, Math.PI]],
  boarPen: [['regular', 0.3, 1.9, Math.PI]],
}

export function shadowFolk(w: World): Monster[] {
  const folk: Monster[] = [], travel = journeys(w)
  const join = (trip: Trip, troop: RaiderType, duty?: Monster['duty'], sentry = false) =>
    folk.push({ ...trip.finish(), scale: raiderTypes[troop].scale, troop, duty, ...(sentry && { sentry }) })
  const square = (turn: number, r: number): Spot => {
    const x = pyre.x + r * Math.sin(turn), z = pyre.z + r * Math.cos(turn)
    return { x, z, y: height(x, z) + 0.13 }
  }
  // Three warm themselves by the violet fire, and a Lizalfos circles around them.
  if (w.buildings.length) {
    for (const [i, [turn, activity]] of ([[0.55, 'eat'], [2.5, 'warm'], [4.1, 'nap']] as const).entries()) {
      const guest = routine<Monster['role']>('pyre-' + i, 'folk', [square(turn, 6.2)], 1, i * 0.3)
      guest.wait(14, activity, turn + Math.PI)
      guest.wait(8, 'warm', turn + Math.PI)
      guest.wait(6, 'watch', turn + Math.PI)
      join(guest, 'regular')
    }
    const scout = routine<Monster['role']>('pyre-3', 'folk', [square(5.4, 7.3)], 1.7, 0.2)
    scout.wait(6, 'watch', 5.4)
    for (let k = 1; k <= 20; k++) scout.walk(square(5.4 + k * tau / 20, 7.3))
    join(scout, 'runner')
  }
  const work = w.buildings.filter(b => workplaces.includes(b.kind))
  let worker = 0
  for (const home of w.buildings) for (const [i, [troop, duty]] of (households[home.kind] ?? []).entries()) {
    const rand = random(seed(home.id + i)), door = front(home), role = duty ? 'knight' : 'folk'
    const near = w.buildings.filter(b => b !== home && !isFort(b.kind)).sort((a, b) => distance(a, home) - distance(b, home))
    const goals = [...new Set([work[worker++ % Math.max(1, work.length)], near[i], ...near.slice(0, 3)])].filter(b => b && distance(b, home) < 110)
    let path: Spot[] | undefined, heading = 0
    for (const goal of goals) if ((path = travel(door, front(goal, 0.9 + raiderTypes[troop].scale * 0.2)))) {
      heading = goal.rotation + Math.PI
      break
    }
    if (!path) {
      const turn = rand() * tau
      if (distance(home, pyre) < 45 && (path = travel(door, square(turn, pyre.radius + 1.6)))) heading = turn + Math.PI
    }
    const trip = routine<Monster['role']>(home.id, role, [path?.[0] ?? { ...front(home, -0.35, i * 2 - 1), y: plotHeight(home) + 0.14 }], 1.4 + rand() * 0.4, rand())
    trip.wait(5 + rand() * 6, i ? 'rest' : 'watch', home.rotation)
    if (path) {
      for (const p of path.slice(1)) trip.walk(p)
      trip.wait(9 + rand() * 6, 'watch', heading)
      for (const p of path.slice(0, -1).reverse()) trip.walk(p)
    }
    join(trip, troop, duty, !!duty)
  }
  for (const b of w.buildings) {
    for (const [i, [troop, u, v, turn]] of (posts[b.kind] ?? []).entries()) {
      const keeper = routine<Monster['role']>(b.id, 'folk', [floor(b, u, v)], 1, i * 0.5)
      keeper.wait(9, 'warm', b.rotation + turn)
      keeper.wait(4, 'watch', b.rotation + turn)
      join(keeper, troop)
    }
    if (b.kind === 'nightMarket') for (const [i, { look, basket, ...trip }] of shopping(w, b, travel).entries()) {
      const troop = i % 2 ? 'runner' : 'regular'
      folk.push({ ...trip, role: 'folk', scale: raiderTypes[troop].scale, troop })
    }
    if (b.kind === 'gate') for (const { look, armed, ...guard } of sentries(w, b, pyre))
      folk.push({ ...guard, scale: raiderTypes.regular.scale, troop: 'regular', duty: 'guard' })
    // A Lizalfos on every tower turns from one side to the other.
    if (b.kind === 'tower') {
      const post = transform(b, b.rotation, 0.3, 0.3), lookout = routine<Monster['role']>(b.id, 'archer', [{ ...post, y: plotHeight(b) + platform + 0.02 }], 1, (seed(b.id) >>> 0) % 7 / 7)
      for (const turn of [-1.1, 0, 1.1, 0]) lookout.wait(6, 'watch', b.rotation + turn)
      join(lookout, 'runner', 'guard')
    }
    if (b.kind === 'warCamp') {
      // A Boss Bokoblin inspects two of his own in the yard.
      for (const s of [-1, 1]) {
        const guard = routine<Monster['role']>(b.id, 'knight', [floor(b, s * 1.05, 2.4)], 1, s > 0 ? 0.4 : 0)
        guard.wait(9, 'watch', b.rotation)
        guard.wait(4, 'watch', b.rotation + s * 0.5)
        join(guard, 'regular', 'guard')
      }
      const yard = [-2.2, 2.2].map(u => { const p = transform(b, b.rotation, u, 4.4); return { ...p, y: height(p.x, p.z) + 0.035 } })
      const chief = routine<Monster['role']>(b.id, 'knight', [yard[0]], 0.9, 0)
      chief.wait(4, 'watch', b.rotation + Math.PI)
      chief.walk(yard[1])
      chief.wait(4, 'watch', b.rotation + Math.PI)
      chief.walk(yard[0])
      join(chief, 'chief', 'guard')
    }
    // Every other cave belongs to Hinox, and the rest to a stone giant.
    if (b.kind === 'trollCave') {
      const troop = w.buildings.filter(o => o.kind === 'trollCave').indexOf(b) % 2 ? 'stone' : 'hinox'
      const giant = routine<Monster['role']>(b.id, 'knight', [floor(b, -1.3, 1.9)], 0.8, 0)
      giant.wait(11, 'watch', b.rotation)
      giant.walk(floor(b, 1.3, 1.9))
      giant.wait(9, 'watch', b.rotation)
      giant.walk(floor(b, -1.3, 1.9))
      join(giant, troop, 'guard')
    }
  }
  // Ganondorf himself walks between his keep and the fire. There is only one of him.
  const keep = lordOf(w)
  if (keep) {
    const step = floor(keep, 0, 3.55), turn = Math.atan2(keep.x - pyre.x, keep.z - pyre.z)
    const lord = routine<Monster['role']>(keep.id, 'knight', [{ ...step, y: step.y + 0.05 }], 1.3, 0)
    lord.wait(14, 'watch', keep.rotation)
    const path = distance(keep, pyre) < 40 ? travel(front(keep), square(turn, pyre.radius + 1)) : undefined
    if (path) {
      for (const p of path) lord.walk(p)
      lord.wait(12, 'watch', turn + Math.PI)
      for (const p of [...path].reverse()) lord.walk(p)
      lord.walk({ ...step, y: step.y + 0.05 })
    }
    join(lord, 'ganondorf', 'guard')
  }
  return folk
}
