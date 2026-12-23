import { zora, zoraBasin } from './field.ts'

// Palace-local layout of the raised walkways. Local +Z points west towards
// the meadow. The crescent shares its centre with the lake and branches off
// the ring on either side of the palace, leaving older building sites as they were.
const tau = 2 * Math.PI
export const ringRadius = 23, ringHeight = 5.4
export const lakeZ = zora.x - zoraBasin.x
export const crescentRadius = 36
const forkZ = (crescentRadius ** 2 - lakeZ ** 2 - ringRadius ** 2) / (-2 * lakeZ)
const forkX = Math.sqrt(ringRadius ** 2 - forkZ ** 2)
export const ringFork = Math.atan2(forkX, forkZ)
export const crescentFork = Math.atan2(forkX, forkZ - lakeZ)
export const crescentEnd = lakeZ - crescentRadius

// Angles are measured around the centre of the lake.
export const towerRadius = 3.4
export const towers = [-2.35, -1.3, 1.3, 2.35].map(a => ({
  x: 40.3 * Math.sin(a), z: lakeZ + 40.3 * Math.cos(a),
}))
export const waterfalls = [1, -1].flatMap(side =>
  [[2.76, 27, 9], [2.3, 18, 3.6], [1.92, 21, 5.4], [1.5, 15, 4.2]]
    .map(([angle, height, width]) => ({ angle: side * angle, height, width })))

type Arc = { from: number; to: number; z: number; radius: number; start: number; end: number }
// Junctions: 0 and 1 are the south and north forks. 2 is the back of the ring
// and 3 the back of the crescent. A zero radius marks the straight avenue.
const edges: Arc[] = [
  { from: 1, to: 0, z: 0, radius: ringRadius, start: -ringFork, end: ringFork },
  { from: 0, to: 2, z: 0, radius: ringRadius, start: ringFork, end: Math.PI },
  { from: 2, to: 1, z: 0, radius: ringRadius, start: Math.PI, end: tau - ringFork },
  { from: 0, to: 3, z: lakeZ, radius: crescentRadius, start: crescentFork, end: Math.PI },
  { from: 3, to: 1, z: lakeZ, radius: crescentRadius, start: Math.PI, end: tau - crescentFork },
  { from: 2, to: 3, z: -ringRadius, radius: 0, start: 0, end: -crescentEnd - ringRadius },
]
const lengthOf = (e: Arc) => (e.end - e.start) * (e.radius || 1)
export const walkways = edges.map(lengthOf)

// The heading follows increasing s.
export function along(edge: number, s: number) {
  const e = edges[edge]
  if (!e.radius) return { x: 0, z: e.z - s, heading: Math.PI }
  const a = e.start + s / e.radius
  return { x: Math.sin(a) * e.radius, z: e.z + Math.cos(a) * e.radius, heading: a + Math.PI / 2 }
}

export function nearestWalkway(x: number, z: number) {
  let best = { edge: 0, s: 0, x: 0, z: 0, distance: Infinity }
  for (const [edge, e] of edges.entries()) {
    const length = lengthOf(e)
    let s = e.z - z
    if (e.radius) {
      const turn = Math.atan2(x, z - e.z) - e.start
      const past = turn - tau * Math.floor(turn / tau)
      // Beyond the end, choose whichever end is closer around the circle.
      s = (past - (e.end - e.start) > (tau - e.end + e.start) / 2 ? 0 : past) * e.radius
    }
    s = Math.min(length, Math.max(0, s))
    const p = along(edge, s), distance = Math.hypot(x - p.x, z - p.z)
    if (distance < best.distance) best = { edge, s, x: p.x, z: p.z, distance }
  }
  return best
}

type Place = { edge: number; s: number }
export type Leg = { edge: number; from: number; to: number }

// There are only four junctions, so try every simple path between two places.
export function walkwayRoute(a: Place, b: Place) {
  let best: Leg[] = [], shortest = Infinity
  function finish(legs: Leg[], length: number) {
    if (length >= shortest) return
    best = legs
    shortest = length
  }
  if (a.edge === b.edge) finish([{ edge: a.edge, from: a.s, to: b.s }], Math.abs(a.s - b.s))
  function visit(node: number, seen: number[], legs: Leg[], length: number) {
    if (length >= shortest) return
    for (const [edge, e] of edges.entries()) {
      if (e.from !== node && e.to !== node) continue
      const end = walkways[edge], from = e.from === node ? 0 : end
      if (edge === b.edge) finish([...legs, { edge, from, to: b.s }], length + Math.abs(b.s - from))
      const next = e.from === node ? e.to : e.from
      if (!seen.includes(next)) visit(next, [...seen, next], [...legs, { edge, from, to: end - from }], length + end)
    }
  }
  const { from, to } = edges[a.edge], end = walkways[a.edge]
  visit(from, [from], [{ edge: a.edge, from: a.s, to: 0 }], a.s)
  visit(to, [to], [{ edge: a.edge, from: a.s, to: end }], end - a.s)
  return { legs: best, length: shortest }
}

// The outer promenade follows the crescent and closes along the front of the ring.
const loop = [3, 4, 0]
export const promenadeLength = loop.reduce((sum, edge) => sum + walkways[edge], 0)
export function promenade(distance: number) {
  let s = distance - promenadeLength * Math.floor(distance / promenadeLength)
  for (const edge of loop) {
    if (s <= walkways[edge]) return along(edge, s)
    s -= walkways[edge]
  }
  return along(loop[0], 0)
}
