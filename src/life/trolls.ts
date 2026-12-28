import {
  catalog,
  contains,
  distance,
  features,
  roadProfile,
  transform,
  walkable,
  type Point,
  type World,
} from '../build/planning.ts'
import { camps, campRadius, clearings, fireOffset, type Camp } from '../world/camps.ts'
import { height, LIMIT, random } from '../world/field.ts'
import { raiderTypes } from './waves.ts'
import { routine, type Routine } from './routines.ts'

export const buffer = 8 * catalog.cottage.width
export type Troll = Routine<'troll'> & { variant: number }
const ground = ({ x, z }: Point) => ({ x, z, y: height(x, z) + 0.035 })
const facing = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z)

function residents(c: Camp): Troll[] {
  const seat = (x: number, z: number) => ground({ x: c.x + x, z: c.z + z })
  const east = c.id === 'east'
  return [seat(-1.73, 0.64), seat(1.65, 0.45), seat(-0.53, -1.15)].map((home, i) => {
    const sizeIndex = (i + Number(east)) % 3
    const loop = routine(
      c.id,
      'troll',
      [home],
      1.05,
      [0.05, 0.34, 0.7][i],
      [1, 0.93, 1.07][sizeIndex],
    )
    const fire = facing(home, { x: c.x, z: c.z + fireOffset })
    loop.wait(10, 'warm', fire)
    loop.wait(8, 'eat', fire)
    if (i === 2) {
      loop.wait(15, 'nap', fire)
      loop.wait(6, 'watch', fire)
    } else {
      const lookout = seat(i ? 1.15 : -1.15, 3.85)
      loop.walk(lookout)
      loop.wait(7, 'watch', i ? 0.68 : -0.68)
      loop.walk(home)
      loop.wait(12, i ? 'nap' : 'warm', fire)
    }
    return { ...loop.finish(), variant: raiderTypes.regular.variant }
  })
}

// Everyone in a party follows the same bend with a fixed offset. Test the
// whole swept route for every member, including those at the back.
function patrol(w: World, start: Point, angle: number, count: number, id: string, phase: number) {
  const formation = Array.from({ length: count }, (_, i) =>
    transform(start, angle, ((i % 2) - 0.5) * 1.54, -Math.floor(i / 2) * 1.95 - (i % 2) * 0.52),
  )
  const routes = formation.map((p) => [ground(p)])
  for (let step = 0; step <= 40; step++) {
    for (const [i, p] of formation.entries()) {
      const next = transform(p, angle, Math.min(step, 40 - step) * 0.09, step * 0.3)
      if (!walkable(w, next, '')) return
      if (step === 20 || step === 40) routes[i].push(ground(next))
    }
  }
  return routes.map(([a, b, c], i): Troll => {
    const loop = routine(id, 'troll', [a], 1.24, phase, [0.93, 1.05, 1, 0.96][i])
    loop.walk(b)
    loop.walk(c)
    loop.wait(4, 'watch', angle + (i % 2 ? 0.65 : -0.65))
    loop.walk(b)
    loop.walk(a)
    loop.wait(3.2, 'watch', angle + Math.PI + (i % 2 ? 0.4 : -0.4))
    return { ...loop.finish(), variant: raiderTypes.regular.variant }
  })
}

export function forestLife(world: World) {
  const sites = camps(world)
  const roads = world.roads.map((r) => roadProfile(r.points, r.width))
  // Check a disc enclosing the entire route, so the buffer also holds on
  // turns, between samples, and along long or rotated wall sections.
  function remote(p: Point, radius: number) {
    const pad = buffer + radius
    return (
      distance(p, { x: -2, z: -6 }) > pad &&
      !world.buildings.some((b) => contains(b, p, pad)) &&
      !roads.some((line) => line.some((q) => distance(p, q) <= pad + q.radius + 0.13))
    )
  }
  const people: Troll[] = []
  const occupied = sites.filter((c) => remote(c, campRadius))
  for (const c of occupied) people.push(...residents(c))

  const groups = [
    { x: -42, z: 21, count: 3 },
    { x: 49, z: 30, count: 2 },
    { x: -25, z: -48, count: 4 },
  ]
  for (const c of clearings) {
    if (!occupied.includes(c)) groups.push({ x: c.x, z: c.z, count: 3 })
  }
  const removed = new Set(world.removed)
  // A route centre lies at most six units from its tree and needs nine
  // units of clearance. Reject impossible trees once for all parties.
  const trees = features(world.seed).filter(
    (f) =>
      f.kind !== 'Boulder' &&
      !removed.has(f.id) &&
      Math.max(Math.abs(f.x), Math.abs(f.z)) < LIMIT - 2 &&
      remote(f, 3),
  )
  const taken: Point[] = [...sites]
  for (const [i, target] of groups.entries()) {
    // Try nearby woods first, then fall back to more distant groves as the
    // settlement expands. If no safe route fits, leave this party off-map.
    trees.sort((a, b) => distance(a, target) - distance(b, target) || a.id - b.id)
    search: for (const tree of trees) {
      const rand = random(world.seed + tree.id * 259 + i)
      for (let attempt = 0; attempt < 6; attempt++) {
        const angle = rand() * Math.PI * 2
        const center = transform(tree, angle, 3 + rand() * 3, 0)
        if (taken.some((p) => distance(center, p) < 18) || !remote(center, 9)) continue
        const start = transform(center, angle, 0, -5)
        const party = patrol(world, start, angle, target.count, 'party-' + i, rand())
        if (!party) continue
        people.push(...party)
        taken.push(center)
        break search
      }
    }
  }
  return { people, sites, occupied }
}
