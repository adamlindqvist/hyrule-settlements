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
import { houseDepth } from '../build/models.ts'
import { DECK, PIER } from '../build/planning.ts'
import { height, lerp, random, smooth } from '../world/field.ts'

export type Role =
  | 'guard'
  | 'local'
  | 'baker'
  | 'traveler'
  | 'smith'
  | 'farmer'
  | 'carrier'
  | 'dog'
  | 'hen'
  | 'sheep'
type Activity = 'walk' | 'rest' | 'work' | 'inside' | 'warm' | 'eat' | 'nap' | 'watch'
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
  function wait(seconds: number, activity: Activity, heading: number) {
    add(current, seconds, activity, heading)
  }
  function finish(): Routine<R> {
    return { owner, role, steps, duration, phase: phase * duration, scale }
  }
  return { walk, wait, finish }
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

function roadStep(p: Section, side = 0): Spot {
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
    const dir = index < 5 ? 1 : index > line.length - 6 ? -1 : side
    for (let i = index; line[i] && Math.abs(i - index) < 70; i += dir) {
      route.push(roadStep(line[i], -0.25 * width))
    }
  }
  return route
}

function yard(w: World, b: Structure, start: Point, side: number, reach: number) {
  const route: Spot[] = []
  for (const [x, z] of [
    [side * 0.68, 0.5],
    [side, 0.76],
    [side * 0.56, 1],
    [-side * 0.3, 1],
  ]) {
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
) {
  const loop = routine(owner, role, route, speed, phase, scale)
  const home = role === 'local' || role === 'baker'
  const graze = role === 'hen' || role === 'sheep'
  for (let i = 1; i < route.length; i++) {
    loop.walk(route[i])
    if (graze) loop.wait(1.7 + i * 0.3, 'work', facing(route[i - 1], route[i]))
  }
  loop.wait(1.6, graze ? 'work' : 'rest', heading + 1.2)
  for (let i = route.length - 2; i >= 0; i--) loop.walk(route[i])
  loop.wait(home ? 2.8 : 1.3, home ? 'inside' : graze ? 'work' : 'rest', heading)
  return loop.finish()
}

function atBuilding(w: World, b: Structure, people: Routine[]) {
  if (b.kind === 'wall' || b.kind === 'gate') return
  const rand = random(seed(b.id))
  const floor = footing(b).top - 0.1
  const local = (x: number, z: number, y: number) => ({
    ...transform(b, b.rotation, x, z),
    y: floor + y,
  })
  if (b.kind === 'tower') {
    const left = local(-0.88, 0.82, 4.51),
      right = local(0.88, 0.82, 4.51)
    const guard = routine(b.id, 'guard', [left], 0.72, rand(), 0.93)
    guard.wait(3.8, 'rest', b.rotation - 0.52)
    guard.walk(right)
    guard.wait(4.5, 'rest', b.rotation + 0.52)
    guard.walk(left)
    people.push(guard.finish())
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
  if (b.kind === 'cottage' || b.kind === 'manor') {
    const big = b.kind === 'manor'
    const step = local(0, catalog[b.kind].depth / 2, 0.17)
    const door = local(0, houseDepth(big) / 2 - 0.38, 0.18)
    const hinge = { ...local(-0.465, houseDepth(big) / 2 + 0.13, 0), heading: b.rotation }
    for (let i = 0; i < (big ? 2 : 1); i++) {
      const sign = i ? -side : side
      const road = lane(w, b, front, sign)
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
        outing(b.id, 'hen', [pen, local(s * 0.3, 2.56, 0.13), front, ...verge], 0.84, rand(), facingOut),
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
  for (const road of w.roads) {
    const rand = random(seed(road.id))
    const line = roadProfile(road.points, road.width)
    const n = Math.min(5, 1 + Math.floor(line.length / 85))
    for (let j = 0; j < n; j++) {
      const side = j % 2 ? -1 : 1
      const walk = line.map((p) => roadStep(p, side * 0.26 * (road.width ?? 1)))
      const phase = (rand() * 0.5 + j) / n
      people.push(
        outing(road.id, 'traveler', walk, 1.15 + rand() * 0.31, phase, facing(line[0], line[1])),
      )
      if (j === 0 && line.length > 14)
        people.push(
          outing(
            road.id,
            'dog',
            line.map((p) => roadStep(p)),
            1.54,
            phase + 0.12,
            0,
            0.88,
          ),
        )
    }
  }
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
    activity: s.activity,
    previousActivity: prev.activity,
    nextActivity: r.steps[(lo + 1) % r.steps.length].activity,
    elapsed: t - s.start,
    remaining: s.end - t,
  }
}
