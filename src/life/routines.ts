import {
  catalog,
  distance,
  entrance,
  footing,
  roadProfile,
  type Section,
  transform,
  walkable,
  type Point,
  type Structure,
  type World,
} from '../build/planning.ts'
import { houseDepth, marketStalls } from '../build/models.ts'
import { approach, gardenPath, guardPost } from '../build/castle.ts'
import { DECK, PIER } from '../build/planning.ts'
import { height, lerp, random, smooth } from '../world/field.ts'

import type { RaiderType } from './waves.ts'
export type Role =
  | 'archer'
  | 'knight'
  | 'link'
  | 'zelda'
  | 'rhomam'
  | 'local'
  | 'baker'
  | 'merchant'
  | 'smith'
  | 'logger'
  | 'farmer'
  | 'carrier'
  | 'dog'
  | 'hen'
  | 'sheep'
type Activity = 'walk' | 'fly' | 'rest' | 'work' | 'inside' | 'warm' | 'eat' | 'nap' | 'watch'
type Spot = Point & { y: number }
type Step = {
  from: Spot
  to: Spot
  start: number
  end: number
  heading: number
  activity: Activity
  stride: number
}
export type Routine<R extends string = Role> = {
  owner: string
  role: R
  steps: Step[]
  duration: number
  phase: number
  scale: number
  guardSide?: number
  sentry?: boolean
  // The kind of monster, for those who defend Ganondorf's town.
  troop?: RaiderType
  stroll?: { start: number; turn: number; end: number }
  delivery?: { cargo: 'produce' | 'catch' | 'log'; pickup: number; dropoff: number }
  gardenGate?: Spot
  door?: Spot & { heading: number }
}
const ground = (p: Point, lift = 0.035): Spot => ({ ...p, y: height(p.x, p.z) + lift })
const facing = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z)

function seed(id: string) {
  let hash = 5381
  for (const c of id) hash = Math.imul(hash, 33) ^ c.charCodeAt(0)
  return hash
}

// Bake short loops when the settlement changes. Walking is timed by distance,
// so a long road takes longer to travel and curves don't change the gait.
export function routine<R extends string = Role>(
  owner: string,
  role: R,
  points: Spot[],
  speed: number,
  phase: number,
  scale = 1,
) {
  const steps: Step[] = []
  let current = points[0],
    duration = 0,
    stride = 0
  function add(to: Spot, seconds: number, activity: Activity, heading: number) {
    if (seconds < 0.0001) return
    steps.push({
      from: current,
      to,
      start: duration,
      end: duration + seconds,
      heading,
      activity,
      stride,
    })
    duration += seconds
    stride += distance(current, to)
    current = to
  }
  function walk(to: Spot) {
    add(to, distance(current, to) / speed, 'walk', facing(current, to))
  }
  // Climbing takes as long as covering the same distance over level ground.
  function fly(to: Spot, pace: number) {
    add(to, Math.hypot(distance(current, to), to.y - current.y) / pace, 'fly', facing(current, to))
  }
  function wait(seconds: number, activity: Activity, heading: number) {
    add(current, seconds, activity, heading)
  }
  function finish(): Routine<R> {
    return { owner, role, steps, duration, phase: phase * duration, scale }
  }
  return { walk, fly, wait, finish, get duration() { return duration } }
}

// Check the whole shortcut from the front step, not just its destination.
function clear(w: World, b: Structure, a: Point, end: Point) {
  const n = Math.ceil(distance(a, end) / 0.32)
  for (let i = 1; i <= n; i++) {
    const p = { x: lerp(a.x, end.x, i / n), z: lerp(a.z, end.z, i / n) }
    if (!walkable(w, p, b.id)) return false
  }
  return true
}

function roadStep(p: Section, side: number): Spot {
  const x = p.x + side * p.nx,
    z = p.z + side * p.nz
  return { x, z, y: p.deck === null ? height(x, z) + 0.065 : p.deck + 0.018 }
}

function lane(w: World, b: Structure, start: Point, side: number) {
  let nearest = 3.2,
    width = 1,
    index = 0,
    line: Section[] = []
  for (const road of w.roads) {
    const samples = roadProfile(road.points, road.width)
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i],
        d = distance(p, start)
      const front = (p.x - start.x) * Math.sin(b.rotation) + (p.z - start.z) * Math.cos(b.rotation)
      if (
        (p.deck === null || i === 0 || i === samples.length - 1) &&
        d < nearest &&
        front > -0.24 &&
        clear(w, b, start, p)
      ) {
        nearest = d
        width = road.width ?? 1
        line = samples
        index = i
      }
    }
  }
  const route: Spot[] = []
  if (line.length) {
    const patrol = b.kind === 'barracks' || b.kind === 'linkHouse'
    const margin = patrol ? Math.min(5, Math.floor(line.length / 2)) : 5
    const dir = index < margin ? 1 : index >= line.length - margin ? -1 : side
    const limit = patrol ? 180 : 70
    const offset = b.kind === 'castle' ? 0 : (patrol ? side : -1) * 0.25 * width
    for (let i = index; line[i] && Math.abs(i - index) < limit; i += dir) {
      route.push(roadStep(line[i], offset))
    }
  }
  return route
}

function yard(w: World, b: Structure, start: Point, side: number, reach: number) {
  const route: Spot[] = []
  // Give the escort room to round the bend without doubling back on itself.
  const points = b.kind === 'castle' ? [
    [0, 0.42], [side * 0.12, 0.76], [side * 0.4, 0.96], [side * 0.9, 1], [side * 1.65, 1],
  ] : [
    [side * 0.68, 0.5],
    [side, 0.76],
    [side * 0.56, 1],
    [-side * 0.3, 1],
  ]
  for (const [x, z] of points) {
    const p = transform(start, b.rotation, x * reach, z * reach)
    if (clear(w, b, route.at(-1) ?? start, p)) route.push(ground(p))
  }
  return route
}

function outing(
  owner: string,
  role: Role,
  route: Spot[],
  speed: number,
  phase: number,
  heading: number,
  scale = 1,
  shopHeading?: number,
) {
  const loop = routine(owner, role, route, speed, phase, scale)
  const home = role === 'local' || role === 'baker'
  const graze = role === 'hen' || role === 'sheep'
  for (let i = 1; i < route.length; i++) {
    loop.walk(route[i])
    if (graze) loop.wait(1.7 + i * 0.3, 'work', facing(route[i - 1], route[i]))
  }
  if (shopHeading !== undefined) loop.wait(2.4, 'work', shopHeading)
  else loop.wait(1.6, graze ? 'work' : 'rest', heading + 1.2)
  for (let i = route.length - 2; i >= 0; i--) loop.walk(route[i])
  loop.wait(home ? 2.8 : 1.3, home ? 'inside' : graze ? 'work' : 'rest', heading)
  return loop.finish()
}

// Connect two front steps by a single road, or cross a short clear stretch of grass.
function marketTrip(w: World, source: Structure, front: Spot, side: number) {
  if (!walkable(w, front, source.id)) return
  const markets = w.buildings
    .filter((b) => b.kind === 'market')
    .sort((a, b) => distance(front, a) - distance(front, b))
  for (const market of markets) {
    const end = entrance(market, 0.55)
    if (!clear(w, market, entrance(market), end)) continue
    const floor = footing(market).top + 0.18
    const stall = marketStalls[side + 1]
    const heading = market.rotation + Math.PI
    const destination = [
      ground(end, 0.06),
      { ...entrance(market), y: floor },
      { ...transform(market, market.rotation, stall.x + side * 0.43, stall.z + 1.42), y: floor },
    ]
    for (const road of w.roads) {
      const line = roadProfile(road.points, road.width)
      function access(b: Structure, start: Point) {
        let best = 2.4,
          index = -1
        for (const [i, p] of line.entries()) {
          const d = distance(p, start)
          if (d < best && p.deck === null && clear(w, b, start, p)) {
            best = d
            index = i
          }
        }
        return index
      }
      const a = access(source, front),
        b = access(market, end)
      if (a < 0 || b < 0 || a === b) continue
      const path = line.slice(Math.min(a, b), Math.max(a, b) + 1)
      if (a > b) path.reverse()
      return { route: [...path.map((p) => roadStep(p, 0)), ...destination], heading }
    }
    const length = distance(front, end)
    if (length <= 14 && clear(w, market, end, front) && clear(w, source, front, end)) {
      const path: Spot[] = []
      for (let i = 1; i < length; i++)
        path.push(
          ground({ x: lerp(front.x, end.x, i / length), z: lerp(front.z, end.z, i / length) }),
        )
      return { route: [...path, ...destination], heading }
    }
  }
}

const royalPace = 1.02
const royalPause = 2.2

// Follow the same trail at staggered distances, including its bridge heights.
// Reverse the formation on the way home so nobody has to pass on a narrow path.
function escort(king: Routine, post: Spot, stair: Spot, side: number, heading: number, departure: number, turn: number) {
  const guard = routine(king.owner, 'knight', [post], royalPace, 0, 1.06)
  const gap = side < 0 ? 1.2 : 2.4
  const stop = turn - gap / royalPace
  if (stop <= departure) {
    guard.wait(king.duration, 'watch', heading)
    return { ...guard.finish(), guardSide: side }
  }
  const front = sample(king, departure)
  const path: Spot[] = [post, stair, front]
  for (const step of king.steps) {
    if (step.start < departure) continue
    if (step.start >= stop) break
    if (step.end > stop) {
      const { x, y, z } = sample(king, stop)
      path.push({ x, y, z })
      break
    }
    path.push(step.to)
  }
  const start = departure + (gap - distance(post, stair) - distance(stair, front)) / royalPace
  guard.wait(start, 'watch', heading)
  for (const p of path.slice(1)) guard.walk(p)
  guard.wait(royalPause, 'watch', heading + side * 0.55)
  for (const p of path.slice(0, -1).reverse()) guard.walk(p)
  const end = guard.duration
  guard.wait(king.duration - end, 'watch', heading)
  return { ...guard.finish(), guardSide: side, stroll: { start, turn, end } }
}

function atBuilding(w: World, b: Structure, people: Routine[]) {
  if (b.kind === 'wall' || b.kind === 'gate' || b.kind === 'catapult' || b.kind === 'iceTower' || b.kind === 'sawmill') return
  const rand = random(seed(b.id))
  const floor = footing(b).top - 0.1
  const local = (x: number, z: number, y: number) => ({
    ...transform(b, b.rotation, x, z),
    y: floor + y,
  })
  if (b.kind === 'market') {
    for (const { x, z } of marketStalls) {
      const left = local(x - 0.37, z, 0.28),
        right = local(x + 0.37, z, 0.28)
      const seller = routine(b.id, 'merchant', [left], 0.72, rand())
      seller.wait(2.1 + rand(), 'work', b.rotation)
      seller.walk(right)
      seller.wait(2.6, 'rest', b.rotation)
      seller.walk(left)
      people.push(seller.finish())
    }
    // A pair meet in the square, then browse opposite stalls.
    for (const sign of [-1, 1]) {
      const meeting = local(sign * 0.49, 1.69, 0.28)
      const shopper = routine(b.id, 'local', [meeting], 1, 0, sign < 0 ? 0.91 : 1)
      shopper.wait(3.2, 'rest', b.rotation - (sign * Math.PI) / 2)
      shopper.walk(local(sign * 2.15, 1, 0.28))
      shopper.wait(2.7, 'work', b.rotation + Math.PI)
      shopper.walk(meeting)
      people.push(shopper.finish())
    }
    return
  }
  if (b.kind === 'tower') {
    const posts = [
      local(-0.65, 0.65, 4.51),
      local(0.65, 0.65, 4.51),
      local(0.65, -0.65, 4.51),
      local(-0.65, -0.65, 4.51),
    ]
    const archer = routine(b.id, 'archer', posts, 0.74, rand(), 0.93)
    for (const [i, post] of posts.entries()) {
      const outward = facing(b, post)
      archer.wait(1.7, 'watch', outward - 0.48)
      archer.wait(1.7, 'watch', outward + 0.48)
      archer.walk(posts[(i + 1) % posts.length])
    }
    people.push(archer.finish())
    return
  }
  // A second plot can sit almost flush with an entrance. Stay on the
  // doorstep if there is no clear strip of ground immediately outside.
  const threshold = entrance(b)
  const outside = entrance(b, 0.55)
  const front = clear(w, b, threshold, outside)
    ? ground(outside, 0.06)
    : { ...threshold, y: floor + 0.16 }
  const facingOut = b.rotation
  const side = rand() > 0.5 ? 1 : -1
  if (b.kind === 'castle') {
    const [door, ...route] = approach.map(({ z, y }) => local(0, z, y + 0.04))
    const king = routine(b.id, 'rhomam', [door], royalPace, 0, 1.18)
    if (distance(front, threshold) > 0) {
      const road = lane(w, b, front, side)
      route.push(front, ...(road.length > 1 ? road : yard(w, b, front, side, 3.2)))
    }
    king.walk(route[0])
    king.wait(2.4, 'watch', facingOut)
    let departure = Infinity
    for (const p of route.slice(1)) {
      king.walk(p)
      if (p === front) departure = king.duration
    }
    const turn = king.duration
    king.wait(royalPause, 'rest', facingOut + side * 0.42)
    for (const p of route.slice(0, -1).reverse()) king.walk(p)
    king.walk(door)
    const end = king.duration
    king.wait(1.6, 'inside', facingOut)
    const monarch = { ...king.finish(), stroll: { start: 0, turn, end } }
    people.push(monarch)
    for (const sign of [-1, 1]) {
      const post = local(sign * guardPost.x, guardPost.z, guardPost.y + 0.01)
      const step = local(sign * 0.27, catalog.castle.depth / 2, 0.2)
      people.push(escort(monarch, post, step, sign, facingOut, departure, turn))
    }

    // Zelda enters through the lower arch and walks past the guard posts.
    const arch = local(0, 5, 0.52)
    const gate = local(0, gardenPath.z, gardenPath.y + 0.01)
    const garden = routine(b.id, 'zelda', [arch], 1.04, rand(), 1.14)
    garden.walk(gate)
    for (const sign of [side, -side]) {
      for (const x of gardenPath.beds) {
        garden.walk(local(sign * x, gardenPath.z, gardenPath.y + 0.01))
        garden.wait(2.8, 'work', facingOut + Math.PI)
        garden.wait(1.05, 'rest', facingOut + Math.PI - 0.24 * sign)
      }
      garden.walk(gate)
    }
    let stroll
    if (distance(front, threshold) > 0) {
      const start = garden.duration
      const road = lane(w, b, front, side)
      const route = [front, ...(road.length > 1 ? road : yard(w, b, front, side, 2.5))]
      for (const p of route) garden.walk(p)
      const turn = garden.duration
      garden.wait(1.9, 'rest', facingOut)
      for (const p of route.reverse()) garden.walk(p)
      garden.walk(gate)
      stroll = { start, turn, end: garden.duration }
    }
    garden.walk(arch)
    garden.wait(2, 'inside', facingOut)
    people.push({
      ...garden.finish(),
      stroll,
      gardenGate: gate,
    })
    return
  }
  if (b.kind === 'barracks' || b.kind === 'linkHouse') {
    const link = b.kind === 'linkHouse'
    const phase = rand()
    for (const sign of link ? [side] : [-1, 1]) {
      const post = transform(threshold, b.rotation, link ? 0 : sign * 0.46, 0)
      const start = transform(post, b.rotation, 0, 0.55)
      const route: Spot[] = [{ ...post, y: floor + 0.16 }]
      if (clear(w, b, post, start)) {
        const road = lane(w, b, start, sign)
        route.push(ground(start, 0.06), ...(road.length > 1 ? road : yard(w, b, start, sign, 4.8)))
      }
      const patrol = link
        ? routine(b.id, 'link', route, 1.42, phase, 1.15)
        : routine(b.id, 'knight', route, 1.24, (phase + sign * 0.21 + 1) % 1, 1.06)
      for (const p of route.slice(1)) patrol.walk(p)
      const heading = route.length > 1 ? facing(route.at(-2)!, route.at(-1)!) : facingOut
      patrol.wait(1.3, 'watch', heading + sign * 0.74)
      patrol.wait(1.3, 'watch', heading - sign * 0.74)
      for (let i = route.length - 2; i >= 0; i--) patrol.walk(route[i])
      patrol.wait(1.8, 'watch', facingOut)
      people.push(patrol.finish())
    }
    return
  }
  if (b.kind === 'farm' || b.kind === 'harbor') {
    const delivery = marketTrip(w, b, front, b.kind === 'farm' ? 1 : -1)
    if (delivery) {
      const { route, heading } = delivery
      const porter = routine(b.id, 'carrier', [front], 1.08, rand())
      porter.wait(3, 'work', b.rotation + Math.PI)
      for (const p of route) porter.walk(p)
      porter.wait(2.3, 'work', heading)
      for (const p of route.slice(0, -1).reverse()) porter.walk(p)
      porter.walk(front)
      const trip = porter.finish()
      const stops = trip.steps.filter((step) => step.activity === 'work')
      trip.delivery = {
        cargo: b.kind === 'farm' ? 'produce' : 'catch',
        pickup: stops[0].end - 0.6,
        dropoff: stops[1].start + 0.6,
      }
      people.push(trip)
    }
  }
  if (b.kind === 'cottage' || b.kind === 'manor') {
    const big = b.kind === 'manor'
    const step = local(0, catalog[b.kind].depth / 2, 0.17)
    const door = local(0, houseDepth(big) / 2 - 0.38, 0.18)
    const hinge = { ...local(-0.465, houseDepth(big) / 2 + 0.13, 0), heading: b.rotation }
    for (let i = 0; i < (big ? 2 : 1); i++) {
      const sign = i ? -side : side
      const visit = i === 0 ? marketTrip(w, b, front, 0) : undefined
      const road = visit?.route ?? lane(w, b, front, sign)
      const walk = road.length > 1 ? road : yard(w, b, front, sign, 2.9)
      const role = sign > 0 ? 'baker' : 'local'
      people.push({
        door: hinge,
        ...outing(
          b.id,
          role,
          [door, step, front, ...walk],
          1.07 + rand() * 0.22,
          rand(),
          facingOut,
          i ? 0.91 : 1,
          visit?.heading,
        ),
      })
    }
    const dog = yard(w, b, front, -side, 2.1)
    people.push(outing(b.id, 'dog', [front, ...dog], 1.55, rand(), facingOut))
  } else if (b.kind === 'farm') {
    const rows = [
      local(0, 1.55, 0.31),
      local(-0.15, 0.29, 0.31),
      local(0, -1.48, 0.31),
      local(0.14, -0.38, 0.31),
    ]
    const farmer = routine(b.id, 'farmer', rows, 0.82, rand())
    for (let i = 0; i < rows.length; i++) {
      farmer.wait(2.6, 'work', b.rotation + ((i < 2 ? -1 : 1) * Math.PI) / 2)
      farmer.walk(rows[(i + 1) % rows.length])
    }
    people.push(farmer.finish())
    for (const s of [-1, 1]) {
      const pen = local(s * 0.5, 2.1, 0.32)
      const verge = yard(w, b, front, s, 1.35)
      people.push(
        outing(
          b.id,
          'hen',
          [pen, local(s * 0.3, 2.56, 0.13), front, ...verge],
          0.84,
          rand(),
          facingOut,
        ),
      )
    }
    const pasture = yard(w, b, front, side, 3.8)
    if (pasture.length > 1) people.push(outing(b.id, 'sheep', pasture, 0.58, rand(), facingOut))
  } else if (b.kind === 'harbor') {
    // A fishmonger carries the catch from the jetty head to the smokehouse.
    const deck = DECK + 0.025
    const drop = Math.max(0, floor - DECK)
    const reach = Math.max(1, drop * 0.8)
    const quay = local(1.05, -1.25, 0.12),
      top = local(0, -1.55, 0.12)
    const foot = { ...transform(b, b.rotation, 0, -1.7 - reach - 0.15), y: deck }
    const head = { ...transform(b, b.rotation, 0, -1.7 - PIER + 0.45), y: deck }
    const trip = [front, local(1.05, 1.75, 0.12), quay, top, foot, head]
    const monger = routine(b.id, 'carrier', trip, 0.95, rand())
    for (const p of trip.slice(1)) monger.walk(p)
    monger.wait(3.4, 'work', b.rotation + Math.PI)
    for (let i = trip.length - 2; i >= 0; i--) monger.walk(trip[i])
    monger.wait(2.2, 'rest', b.rotation)
    people.push(monger.finish())
  } else if (b.kind === 'forge') {
    const anvil = local(-0.24, 0.64, 0.235),
      hearth = local(0.87, 1.15, 0.235)
    const smith = routine(b.id, 'smith', [anvil], 1, rand(), 1.06)
    smith.wait(4.5, 'work', b.rotation - Math.PI / 2)
    smith.walk(hearth)
    smith.wait(1.8, 'rest', b.rotation + Math.PI)
    smith.walk(anvil)
    people.push(smith.finish())
  } else {
    const step = local(0, 1.34, 0.08)
    const trip = [step, front, ...yard(w, b, front, side, 2.4)]
    const carrier = routine(b.id, 'carrier', trip, 1, rand())
    carrier.wait(3.2, 'work', b.rotation + Math.PI)
    for (const p of trip.slice(1)) carrier.walk(p)
    carrier.wait(1.6, 'rest', b.rotation)
    for (let i = trip.length - 2; i >= 0; i--) carrier.walk(trip[i])
    people.push(carrier.finish())
  }
}

export function population(w: World) {
  const people: Routine[] = []
  for (const b of w.buildings) atBuilding(w, b, people)
  return people
}

export function sample(r: Routine<string>, time: number) {
  const t = (time + r.phase) % r.duration
  let lo = 0,
    hi = r.steps.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (r.steps[mid].end <= t) lo = mid + 1
    else hi = mid
  }
  const s = r.steps[lo],
    prev = r.steps[(lo + r.steps.length - 1) % r.steps.length]
  const f = (t - s.start) / (s.end - s.start)
  const angle = s.heading - prev.heading
  const turn = smooth(0, Math.min(0.24, s.end - s.start), t - s.start)
  return {
    x: lerp(s.from.x, s.to.x, f),
    y: lerp(s.from.y, s.to.y, f),
    z: lerp(s.from.z, s.to.z, f),
    heading: prev.heading + Math.atan2(Math.sin(angle), Math.cos(angle)) * turn,
    stride: s.stride + distance(s.from, s.to) * f,
    cargo:
      r.delivery && t >= r.delivery.pickup && t < r.delivery.dropoff ? r.delivery.cargo : undefined,
    activity: s.activity,
    previousActivity: prev.activity,
    nextActivity: r.steps[(lo + 1) % r.steps.length].activity,
    elapsed: t - s.start,
    remaining: s.end - t,
  }
}

// During a warning, retrace an outbound walk or finish the return trip.
function runHome(person: Routine, time: number) {
  const p = sample(person, time)
  const t = (time + person.phase) % person.duration
  const run = routine(person.owner, person.role, [p], 3.6, 0, person.scale)
  const walk = person.stroll
  if (walk && t >= walk.start && t < walk.end) {
    if (t < walk.turn) {
      for (const step of person.steps.slice().reverse())
        if (step.start >= walk.start && step.start <= t) run.walk(step.from)
    } else {
      for (const step of person.steps)
        if (step.end > t && step.end <= walk.end) run.walk(step.to)
    }
  }
  // Between leaving and re-entering the arch, retrace the paved walk to the gate.
  if (person.gardenGate && t >= person.steps[0].end && t < person.steps.at(-2)!.start)
    run.walk(person.gardenGate)
  run.walk(person.steps[0].from)
  run.wait(1, person.guardSide ? 'watch' : 'inside', person.steps.at(-1)!.heading)
  return run.finish()
}

// Each royal resident keeps a separate clock so editing roads during battle
// won't bring them back outside.
export class Shelter {
  private flight?: Routine
  private started = 0
  private resumed?: number

  pose(person: Routine, time: number, danger: boolean) {
    // Begin at the castle gate even when construction happens late in the game.
    if (person.role === 'rhomam' || person.guardSide) this.resumed ??= time
    if (!danger && this.flight) {
      this.flight = undefined
      this.resumed = time
    }
    const localTime = this.resumed === undefined ? time : time - this.resumed - person.phase
    if (danger) {
      if (!this.flight || this.flight.owner !== person.owner) {
        this.flight = runHome(person, localTime)
        this.started = time
      }
      return sample(this.flight, Math.min(time - this.started, this.flight.duration - 0.5))
    }
    return sample(person, localTime)
  }
}
