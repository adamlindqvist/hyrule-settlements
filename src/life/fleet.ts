import {
  bridgeSections,
  boatCount,
  distance,
  mooring,
  pier,
  transform,
  type Point,
  type Structure,
  type World,
} from '../build/planning.ts'
import { bank, LIMIT, random } from '../world/field.ts'
import { routine, type Routine } from './routines.ts'

export const WATERLINE = 0.03
const afloat = ({ x, z }: Point) => ({ x, z, y: WATERLINE })
const facing = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z)

function seed(id: string) {
  let hash = 7
  for (const c of id) hash = Math.imul(hash, 31) ^ c.charCodeAt(0)
  return hash
}

function voyage(w: World, b: Structure, i: number, spots: Point[]): Routine<'boat'> {
  const rand = random(seed(b.id) + i * 977)
  const berth = afloat(mooring(b, i))
  const side = i % 2 ? -1 : 1
  const outward = b.rotation + Math.PI
  const route = [berth]
  const reach = 18 + i * 5 + Math.floor(rand() * 6)
  const obstacles = [
    ...bridgeSections(w).map(p => ({ ...p, clearance: 2.4 })),
    ...w.buildings.filter(o => o.kind === 'harbor').flatMap(o =>
      pier(o).map(p => ({ ...p, clearance: o.id === b.id ? 1.25 : 2 }))),
  ].filter(p => distance(p, berth) <= reach + 6)
  function navigable(p: Point, clearance: number) {
    return Math.max(Math.abs(p.x), Math.abs(p.z)) <= LIMIT - 1.5 &&
      bank(p.x, p.z) <= -clearance && !obstacles.some(q => distance(p, q) < q.clearance)
  }
  function clear(a: Point, end: Point) {
    const n = Math.ceil(distance(a, end) / 0.35)
    for (let k = 1; k <= n; k++) {
      const t = k / n
      const clearance = a === berth ? 0.7 + 0.6 * t : 1.3
      if (!navigable({ x: a.x + (end.x - a.x) * t, z: a.z + (end.z - a.z) * t }, clearance)) return false
    }
    return true
  }
  const out = transform(berth, b.rotation, side * 0.4, -3.2)
  if (clear(berth, out)) route.push(afloat(out))
  const start = route.at(-1)!
  const queue = [{ x: start.x, z: start.z, parent: -1, steps: 0 }]
  const seen = new Set([0])
  const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  let best = 0, score = -Infinity
  for (let j = 0; j < queue.length; j++) {
    const p = queue[j]
    if (p.steps === reach) continue
    for (const [dx, dz] of directions) {
      const next = { x: p.x + dx, z: p.z + dz, parent: j, steps: p.steps + 1 }
      const key = Math.round(next.x - start.x) * (2 * reach + 1) + Math.round(next.z - start.z)
      if (seen.has(key) || !clear(p, next)) continue
      seen.add(key)
      queue.push(next)
      const depth = Math.min(5, -bank(next.x, next.z))
      const spacing = spots.reduce((gap, spot) => Math.min(gap, distance(spot, next)), 12)
      const value = distance(berth, next) + depth + spacing + rand() * 0.5
      if (value > score) {
        score = value
        best = queue.length - 1
      }
    }
  }
  const path: Point[] = []
  for (let j = best; j > 0; j = queue[j].parent) path.push(queue[j])
  while (path.length) {
    const from = route.at(-1)!
    const target = path.findIndex(p => clear(from, p))
    if (target < 0) break
    route.push(afloat(path[target]))
    path.length = target
  }
  spots.push(route.at(-1)!)
  const loop = routine(b.id, 'boat', route, 1.05 + rand() * 0.25, rand())
  loop.wait(5 + rand() * 4, 'rest', outward)
  for (const p of route.slice(1)) loop.walk(p)
  const last = route.at(-1)!,
    before = route.at(-2) ?? berth
  loop.wait(8 + rand() * 8, 'work', facing(before, last) + side * 1.2)
  for (let j = route.length - 2; j >= 0; j--) loop.walk(route[j])
  // Swing round alongside the jetty before tying up again.
  loop.wait(1.2, 'rest', outward)
  return loop.finish()
}

export function fleet(w: World) {
  const boats: Routine<'boat'>[] = []
  for (const b of w.buildings) {
    if (b.kind !== 'harbor') continue
    const spots: Point[] = []
    for (let i = 0; i < boatCount(b); i++) boats.push(voyage(w, b, i, spots))
  }
  return boats
}
