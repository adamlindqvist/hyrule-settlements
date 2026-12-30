import type { Look } from './desertFigures.ts'
import { platform } from '../build/goronFort.ts'
import { distance, footprint, isFort, plotHeight, transform, type Point, type Structure, type World } from '../build/planning.ts'
import { random } from '../world/field.ts'
import { dial } from '../world/desertLand.ts'
import { roadNet } from './lakeTraffic.ts'
import { routine, type Routine } from './routines.ts'
import { deckAt, route } from './walking.ts'
import { height } from '../world/field.ts'

const tau = 2 * Math.PI
export type Spot = Point & { y: number }
// Lookouts and spear bearers have the roles that the raids know them by.
export type Folk = Routine<'folk' | 'archer' | 'knight'> & { armed?: boolean; look?: Look }
function seed(id: string) {
  let hash = 23
  for (const c of id) hash = Math.imul(hash, 31) ^ c.charCodeAt(0)
  return hash
}
const front = (b: Structure, out = 0.9, side = 0): Point => transform(b, b.rotation, side, footprint(b).depth / 2 + out)
const trades: Look[] = ['weaver', 'herder', 'merchant', 'elder']
const households: Partial<Record<Structure['kind'], number>> = { domeHome: 1, windHome: 2, travelTent: 1, sunHall: 2 }
const workplaces = ['bazaar', 'glassHouse', 'amberMine', 'dateGarden', 'camelYard', 'wellHouse']

// The way between two places: along the roads, or over open ground. Drop the small steps
// of the search wherever the walk stays straight.
function journeys(w: World) {
  const net = roadNet(w)
  const stand = (p: Point): Spot => ({ x: p.x, z: p.z, y: (deckAt(w, p) ?? height(p.x, p.z)) + 0.04 })
  return (from: Point, to: Point, reach = 45): Spot[] | undefined => {
    let line = net(from, to)
    if (!line) {
      if (distance(from, to) > reach) return
      const walk = route(w, from, to, false, 1.3)
      if (!walk.length) return
      line = [from, ...walk, to]
    }
    return line.filter((p, i, all) => {
      const a = all[i - 1], b = all[i + 1]
      return !a || !b || i % 4 === 0 || Math.abs((p.x - a.x) * (b.z - p.z) - (p.z - a.z) * (b.x - p.x)) > 0.01
    }).map(stand)
  }
}

// Everyone with a home has somewhere to go: to work, or else to a neighbour. A few people
// are always at the sundial, reading the time.
export function desertFolk(w: World): Folk[] {
  const folk: Folk[] = [], travel = journeys(w)
  const plaza = (turn: number, r: number): Spot => {
    const x = dial.x + r * Math.sin(turn), z = dial.z + r * Math.cos(turn)
    return { x, z, y: height(x, z) + 0.16 }
  }
  // An elder tells the time, and two children chase each other around the plaza.
  for (const [i, [turn, look, speed]] of ([[0.5, 'elder', 0.8], [2.3, 'weaver', 1.15], [4.4, 'child', 2.3], [4.9, 'child', 2.3]] as const).entries()) {
    const visitor = routine<Folk['role']>('dial-' + i, 'folk', [plaza(turn, 6)], speed, i === 3 ? 0.62 : i * 0.31)
    visitor.wait(8, 'rest', turn + Math.PI)
    for (let k = 1; k <= 16; k++) visitor.walk(plaza(turn + k * tau / 16, 6 + Math.min(i, 2) * 0.9 * Math.sin(k * Math.PI / 16)))
    folk.push({ ...visitor.finish(), look })
  }
  const work = w.buildings.filter(b => workplaces.includes(b.kind))
  let worker = 0
  for (const home of w.buildings) for (let i = 0; i < (households[home.kind] ?? 0); i++) {
    const rand = random(seed(home.id + i)), look = trades[((seed(home.id) >>> 0) + i) % trades.length], door = front(home), near = w.buildings.filter(b => b !== home && !isFort(b.kind)).sort((a, b) => distance(a, home) - distance(b, home))
    const goals = [...new Set([work[worker++ % Math.max(1, work.length)], near[i], ...near.slice(0, 3)])].filter(b => b && distance(b, home) < 110)
    let path: Spot[] | undefined, heading = 0
    for (const goal of goals) if ((path = travel(door, front(goal)))) {
      heading = goal.rotation + Math.PI
      break
    }
    if (!path) {
      // No neighbour within reach. The sundial is a good place to meet.
      const turn = rand() * tau
      if (distance(home, dial) < 45 && (path = travel(door, plaza(turn, dial.radius + 1.6)))) heading = turn + Math.PI
    }
    if (path) {
      const trip = routine<Folk['role']>(home.id, 'folk', [path[0]], 1.6 + rand() * 0.4, rand())
      trip.wait(5 + rand() * 6, 'rest', home.rotation)
      for (const p of path.slice(1)) trip.walk(p)
      trip.wait(9 + rand() * 6, 'work', heading)
      for (const p of path.slice(0, -1).reverse()) trip.walk(p)
      folk.push({ ...trip.finish(), look })
    } else {
      const p = front(home, -0.35, -1.2 + i * 2.4), rest = routine<Folk['role']>(home.id, 'folk', [{ ...p, y: plotHeight(home) + 0.14 }], 1, 0)
      rest.wait(20, 'rest', home.rotation)
      folk.push({ ...rest.finish(), look })
    }
  }
  for (const b of w.buildings) {
    // Someone always minds the stalls, and the furnace.
    if (b.kind === 'bazaar' || b.kind === 'glassHouse') {
      const p = transform(b, b.rotation, b.kind === 'bazaar' ? 0.9 : 1.95, b.kind === 'bazaar' ? -0.55 : 1.45)
      const keeper = routine<Folk['role']>(b.id, 'folk', [{ ...p, y: plotHeight(b) + 0.14 }], 1, 0)
      keeper.wait(12, 'work', b.rotation + (b.kind === 'bazaar' ? 0 : Math.PI))
      folk.push({ ...keeper.finish(), look: b.kind === 'bazaar' ? 'merchant' : 'herder' })
    }
    // A lookout on every tower turns from one side to the other.
    if (b.kind === 'tower') {
      const post = transform(b, b.rotation, 0.3, 0.3), lookout = routine<Folk['role']>(b.id, 'archer', [{ ...post, y: plotHeight(b) + platform + 0.02 }], 1, (seed(b.id) >>> 0) % 7 / 7)
      for (const turn of [-1.1, 0, 1.1, 0]) lookout.wait(6, 'watch', b.rotation + turn)
      folk.push({ ...lookout.finish(), armed: true, look: 'guard' })
    }
    // Two spear bearers pace the yard of their hall until the alarm sounds.
    if (b.kind === 'spearHall') for (const s of [-1, 1]) {
      const at = (u: number, v: number): Spot => ({ ...transform(b, b.rotation, u, v), y: plotHeight(b) + 0.14 })
      const guard = routine<Folk['role']>(b.id, 'knight', [at(s * 1.5, 2.3)], 1, s > 0 ? 0.4 : 0)
      guard.wait(6, 'watch', b.rotation)
      guard.walk(at(s * 0.5, 2.3))
      guard.wait(4, 'watch', b.rotation)
      guard.walk(at(s * 1.5, 2.3))
      folk.push({ ...guard.finish(), armed: true, look: 'guard' })
    }
  }
  return folk
}

export type Train = ReturnType<typeof train>
const pace = 1.7, gap = 2.3, stop = 9
export const camelsInTrain = 3
// The camels keep to one line, so on the way home the last of them goes first.
function train(key: string, path: Spot[]) {
  const track: (Spot & { at: number })[] = []
  for (const p of path) {
    const last = track.at(-1), step = last ? distance(last, p) : 0
    if (!last || step > 0.02) track.push({ ...p, at: (last?.at ?? 0) + step })
  }
  const length = track.at(-1)!.at, run = length - (camelsInTrain - 1) * gap, travel = run / pace + 1.2, half = travel + stop
  const place = (at: number) => {
    let i = 1
    while (i < track.length - 1 && track[i].at < at) i++
    const a = track[i - 1], b = track[i], f = (at - a.at) / (b.at - a.at)
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f }
  }
  function pose(time: number, i: number) {
    const t = ((time % (2 * half)) + 2 * half) % (2 * half), home = t >= half, u = Math.max(0, t % half - stop) / travel
    // Ease in and out of each stop.
    const ramp = Math.min(0.25, 1.2 / travel), top = 1 / (1 - ramp)
    const eased = u < ramp ? top * u * u / (2 * ramp) : u > 1 - ramp ? 1 - top * (1 - u) ** 2 / (2 * ramp) : top * (u - ramp / 2)
    const lead = (camelsInTrain - 1) * gap + run * (home ? 1 - eased : eased), at = Math.min(length, Math.max(0, lead - i * gap))
    const p = place(at), a = place(Math.max(0, at - 0.6)), b = place(Math.min(length, at + 0.6))
    // Turn around on the spot during the stop.
    const swing = Math.min(1, Math.max(0, (t % half - 3 - i * 0.5) / 1.6)), ease = swing * swing * (3 - 2 * swing)
    const heading = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI * (home ? ease : 1 + ease)
    return { ...p, heading, stride: at, moving: u > 0 && u < 1 }
  }
  return { key, length, pose }
}
// One train for every camel yard, as soon as there is somewhere to go. It prefers a bazaar.
export function camelTrains(w: World): Train[] {
  const travel = journeys(w), trains: Train[] = []
  for (const yard of w.buildings) if (yard.kind === 'camelYard') {
    const goals = w.buildings.filter(b => b !== yard && !isFort(b.kind)).sort((a, b) => Number(b.kind === 'bazaar') - Number(a.kind === 'bazaar') || distance(a, yard) - distance(b, yard)).slice(0, 5)
    for (const goal of goals) {
      const path = travel(front(yard, 0.8), front(goal, 1.3))
      if (!path) continue
      const length = path.reduce((sum, p, i) => sum + (i ? distance(p, path[i - 1]) : 0), 0)
      if (length < 10) continue
      trains.push(train(yard.id, path))
      break
    }
  }
  return trains
}
