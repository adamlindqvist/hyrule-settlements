import { path, type Point } from '../build/planning.ts'
import { zora, zoraSea } from './field.ts'

// Palace-local layout of the raised walkways. Local +Z points west towards
// the meadow. Only the ring around the palace stands from the start. The player
// builds the rest of the city on the open lake.
const tau = 2 * Math.PI
export const ringRadius = 23, ringHeight = 5.4

// Two wild islands far behind the palace. A bridge can land in the middle of
// each, between the shrubs that face the palace and the trees on the far side.
export const islandRadius = 10, islandBearing = 2.76
export const islands = [1, -1].map(side => ({ x: side * 31.3, z: -100, side }))
// Smaller islands near the shore of the northern and southern bays, between the
// waterfalls. Their trees stand on the side facing the cliffs.
export const seaZ = zora.x - zoraSea.x
export const islets = [[1.2, 78, 7], [1.8, 78, 6.2], [-1.12, 78, 6.2], [-2.22, 77, 7]].map(([bearing, distance, radius]) => ({
  x: distance * Math.sin(bearing), z: seaZ + distance * Math.cos(bearing), bearing, radius,
}))
// Low reefs around a shallow pool. Platforms and bridges stand high above them,
// so a lagoon never takes any building land.
export const lagoons = [
  { x: 49, z: -62, radius: 12 }, { x: 45, z: -8, radius: 8.5 },
  { x: -47, z: -42, radius: 11.5 }, { x: -46, z: -88, radius: 8 }, { x: 2, z: -72, radius: 9 },
]
export const groves = [...islands.flatMap(({ x, z, side }) => [[2.65, 7, 5.2], [1.02, 6.8, 2.9]].map(([angle, r, radius]) => ({
  x: x + r * Math.sin(side * angle), z: z + r * Math.cos(angle), radius,
}))), ...islets.map(({ x, z, bearing, radius }) => ({
  x: x + 0.6 * radius * Math.sin(bearing), z: z + 0.6 * radius * Math.cos(bearing), radius: 0.34 * radius,
}))]

// The cascades line the far shore. These angles are measured around seaZ.
export const waterfalls = [1, -1].flatMap(side =>
  [[2.85, 40, 14], [2.42, 27, 6], [2.02, 32, 9], [1.55, 23, 6.5]]
    .map(([angle, height, width]) => ({ angle: side * angle, height, width })))

type Arc = { from: number; to: number; z: number; radius: number; start: number; end: number }
// The southern and northern halves of the ring meet at the stone crossing and behind the palace.
const edges: Arc[] = [
  { from: 0, to: 1, z: 0, radius: ringRadius, start: 0, end: Math.PI },
  { from: 1, to: 0, z: 0, radius: ringRadius, start: Math.PI, end: tau },
]
const lengthOf = (e: Edge) => 'length' in e ? e.length : (e.end - e.start) * e.radius

// Columns and lamp posts around the ring. A bridge drawn by the player
// must land between them. zoraModel.ts builds them on the same bays.
const onRing = (i: number) => ({ x: ringRadius * Math.sin(i * tau / 16), z: ringRadius * Math.cos(i * tau / 16) })
export const pavilions = [6, 10].map(i => ({ ...onRing(i), radius: 3.2 }))
export const posts = [1, 2, 3, 4, 7, 9, 12, 13, 14, 15].map(onRing)

// A bridge drawn by the player, saved in world coordinates like the platforms.
export type ZoraSpan = { id: string; kind: 'span'; points: Point[] }
export const toLake = (p: Point) => ({ x: p.z - zora.z, z: zora.x - p.x })
export const toWorld = (p: Point) => ({ x: zora.x - p.z, z: zora.z + p.x })
export const deckHalf = 1.45

// The curve through a stroke, sampled for drawing, walking and collisions.
const curves = new WeakMap<Point[], Point[]>()
export function spanLine(points: Point[]) {
  let line = curves.get(points)
  if (!line) {
    const all = path(points)
    line = all.filter((_, i) => i % 3 === 0 || i === all.length - 1).map(toLake)
    curves.set(points, line)
  }
  return line
}

type Place = { edge: number; s: number }
export type Leg = { edge: number; from: number; to: number }
type Trail = { points: Point[]; at: number[]; length: number }
type Edge = Arc | Trail

function trail(points: Point[]): Trail {
  const at = [0]
  for (let i = 1; i < points.length; i++)
    at.push(at[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z))
  return { points, at, length: at.at(-1)! }
}

function walk(e: Edge, s: number) {
  if ('at' in e) {
    let i = 1
    while (i < e.at.length - 1 && e.at[i] < s) i++
    const a = e.points[i - 1], b = e.points[i], t = (s - e.at[i - 1]) / (e.at[i] - e.at[i - 1] || 1)
    return { x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z), heading: Math.atan2(b.x - a.x, b.z - a.z) }
  }
  const a = e.start + s / e.radius
  return { x: Math.sin(a) * e.radius, z: e.z + Math.cos(a) * e.radius, heading: a + Math.PI / 2 }
}

function closest(e: Edge, x: number, z: number) {
  let s = 0
  if ('at' in e) {
    let best = Infinity
    for (let i = 1; i < e.points.length; i++) {
      const a = e.points[i - 1], b = e.points[i], dx = b.x - a.x, dz = b.z - a.z
      const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)))
      const d = (a.x + t * dx - x) ** 2 + (a.z + t * dz - z) ** 2
      if (d >= best) continue
      best = d
      s = e.at[i - 1] + t * (e.at[i] - e.at[i - 1])
    }
  } else {
    const turn = Math.atan2(x, z - e.z) - e.start
    const past = turn - tau * Math.floor(turn / tau)
    // Beyond the end, choose whichever end is closer around the circle.
    s = (past - (e.end - e.start) > (tau - e.end + e.start) / 2 ? 0 : past) * e.radius
  }
  s = Math.min(lengthOf(e), Math.max(0, s))
  const p = walk(e, s)
  return { s, x: p.x, z: p.z, distance: Math.hypot(x - p.x, z - p.z) }
}

// The fixed bridges as fine polylines, to find where a drawn one crosses them.
const traced = edges.map(e => {
  const n = Math.ceil(lengthOf(e) / 0.5)
  return trail(Array.from({ length: n + 1 }, (_, i) => walk(e, i / n * lengthOf(e))))
})

function crossings(a: Trail, b: Trail, visit: (s: number, t: number) => void) {
  for (let i = 1; i < a.points.length; i++) {
    const p = a.points[i - 1], q = a.points[i], ux = q.x - p.x, uz = q.z - p.z
    // Within one bridge, visit each pair once and skip neighbouring pieces.
    for (let j = a === b ? i + 2 : 1; j < b.points.length; j++) {
      const c = b.points[j - 1]
      if (Math.abs(c.x - p.x) > 2 || Math.abs(c.z - p.z) > 2) continue
      const d = b.points[j], vx = d.x - c.x, vz = d.z - c.z
      const den = ux * vz - uz * vx
      if (Math.abs(den) < 1e-9) continue
      const t = ((c.x - p.x) * vz - (c.z - p.z) * vx) / den, u = ((c.x - p.x) * uz - (c.z - p.z) * ux) / den
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1)
        visit(a.at[i - 1] + t * (a.at[i] - a.at[i - 1]), b.at[j - 1] + u * (b.at[j] - b.at[j - 1]))
    }
  }
}

// The fixed bridges keep their edge numbers and the player's follow. Junctions are
// found from the positions alone, so a removed bridge leaves nothing to clean up.
function build(spans: ZoraSpan[]) {
  const raw = spans.map(b => trail(spanLine(b.points)))
  const hosts: Edge[] = [...edges, ...raw]
  // An end that stops against the side of another bridge continues to its middle.
  const drawn = raw.map((line, i) => {
    const points = line.points.slice()
    for (const last of [false, true]) {
      const p = last ? points.at(-1)! : points[0]
      let best = { x: 0, z: 0, distance: 2.4 }
      for (const [edge, host] of hosts.entries()) {
        if (edge === edges.length + i) continue
        const q = closest(host, p.x, p.z)
        if (q.distance < best.distance) best = q
      }
      if (best.distance === 2.4 || best.distance < 1e-3) continue
      if (last) points.push({ x: best.x, z: best.z })
      else points.unshift({ x: best.x, z: best.z })
    }
    return trail(points)
  })
  const all: Edge[] = [...edges, ...drawn]
  let node = 2
  const stops = edges.map(e => [{ s: 0, node: e.from }, { s: lengthOf(e), node: e.to }])
  for (const _ of drawn) stops.push([])
  // Where each drawn bridge meets another, for its landings.
  const meets = drawn.map((): Point[] => [])
  for (const [i, line] of drawn.entries()) {
    const own = edges.length + i
    const join = (s: number, edge: number, t: number) => {
      stops[own].push({ s, node })
      stops[edge].push({ s: t, node })
      node++
      const p = walk(line, s)
      if (!meets[i].some(q => Math.hypot(q.x - p.x, q.z - p.z) < 1)) meets[i].push(p)
    }
    for (const end of [0, line.length]) {
      const p = walk(line, end)
      for (const [edge, host] of all.entries()) {
        if (edge === own) continue
        const { s, distance } = closest(host, p.x, p.z)
        if (distance < 0.02) join(end, edge, s)
      }
    }
    for (const [edge, other] of [...traced, ...drawn.slice(0, i + 1)].entries())
      crossings(line, other, (s, t) => join(s, edge, t))
  }
  const places = new Map<number, Place[]>()
  for (const [edge, list] of stops.entries()) for (const { s, node } of list)
    places.set(node, [...places.get(node) ?? [], { edge, s }])

  function nearest(x: number, z: number, allow: (edge: number) => boolean = () => true) {
    let best = { edge: 0, s: 0, x: 0, z: 0, distance: Infinity }
    for (const [edge, e] of all.entries()) {
      if (!allow(edge)) continue
      const p = closest(e, x, z)
      if (p.distance < best.distance) best = { edge, ...p }
    }
    return best
  }

  // Shortest paths from one place to every junction.
  function explore(a: Place) {
    const reached = new Map<number, { length: number; legs: Leg[] }>()
    const open = new Map<number, { length: number; legs: Leg[] }>()
    const visit = (edge: number, from: number, length: number, legs: Leg[]) => {
      for (const { s: to, node } of stops[edge]) {
        const total = length + Math.abs(to - from)
        if (!reached.has(node) && total < (open.get(node)?.length ?? Infinity))
          open.set(node, { length: total, legs: [...legs, { edge, from, to }] })
      }
    }
    visit(a.edge, a.s, 0, [])
    while (open.size) {
      const [node, path] = [...open].reduce((p, q) => q[1].length < p[1].length ? q : p)
      open.delete(node)
      reached.set(node, path)
      for (const { edge, s } of places.get(node)!) visit(edge, s, path.length, path.legs)
    }
    return reached
  }
  function route(a: Place, b: Place) {
    let best = { legs: [] as Leg[], length: Infinity }
    if (a.edge === b.edge) best = { legs: [{ edge: a.edge, from: a.s, to: b.s }], length: Math.abs(a.s - b.s) }
    const reached = explore(a)
    for (const { s, node } of stops[b.edge]) {
      const path = reached.get(node)
      const length = path ? path.length + Math.abs(b.s - s) : Infinity
      if (length < best.length) best = { legs: [...path!.legs, { edge: b.edge, from: s, to: b.s }], length }
    }
    return best
  }
  const reached = explore({ edge: 0, s: 0 })
  const linked = stops.map(list => list.some(({ node }) => reached.has(node)))
  return {
    lengths: all.map(lengthOf),
    // Whether an unbroken walk leads from a bridge to the palace.
    linked: (edge: number) => linked[edge],
    // The closest point on every drawn bridge within range.
    drawnNear: (x: number, z: number, range: number) => drawn.map((e, i) => ({ edge: edges.length + i, ...closest(e, x, z) }))
      .filter(p => p.distance <= range),
    // The heading follows increasing s.
    along: (edge: number, s: number) => walk(all[edge], s),
    nearest, route,
    spanAt: (edge: number): ZoraSpan | undefined => spans[edge - edges.length],
    // The full line of a drawn bridge, its junctions and the distance to other bridges.
    course(id: string) {
      const i = spans.findIndex(b => b.id === id)
      return i < 0 ? undefined : { line: drawn[i].points, meets: meets[i],
        gap: (x: number, z: number) => nearest(x, z, edge => edge !== edges.length + i).distance }
    },
    drawnGap: (x: number, z: number) => Math.min(Infinity, ...drawn.map(e => closest(e, x, z).distance)),
  }
}
export type Walkways = ReturnType<typeof build>

const fixed = build([])
const networks = new WeakMap<ZoraSpan[], Walkways>()
export function lakeWalks(spans?: ZoraSpan[]) {
  if (!spans?.length) return fixed
  let net = networks.get(spans)
  if (!net) networks.set(spans, net = build(spans))
  return net
}
export const { lengths: walkways, along, nearest: nearestWalkway, route: walkwayRoute } = fixed
