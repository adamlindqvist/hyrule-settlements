import { seaDistance, zoraSea } from '../world/field.ts'
import {
  deckHalf, groves, pavilions, posts, ringHeight, ringRadius, spanLine, toLake, toWorld,
  type Walkways, type ZoraSpan,
} from '../world/zoraWalks.ts'
import { distance, type Point, type StrokePart } from './planning.ts'
import { deckRadius, onLake, underFalls, type ZoraPlot } from './zoraPlots.ts'

// Land on a bridge near the pointer, between its lamp posts and pavilions.
export function attach(walks: Walkways, p: Point, reach: number): Point | undefined {
  const local = toLake(p), near = walks.nearest(local.x, local.z)
  if (near.distance > reach) return
  const length = walks.lengths[near.edge]
  for (let step = 0; step <= 7; step += 0.25) for (const s of [near.s + step, near.s - step]) {
    if (s < 0 || s > length) continue
    const q = walks.along(near.edge, s)
    if (posts.every(o => distance(o, q) > deckHalf + 0.6) &&
      pavilions.every(o => distance(o, q) > o.radius + deckHalf + 0.2)) return toWorld(q)
  }
  return toWorld(near)
}

// Turn the corners of a stroke into a curve wide enough for the deck. With the
// magnet on, both ends reach for a bridge, or stop at the edge of a platform.
export function layBridge(walks: Walkways, plots: ZoraPlot[] = [], corners: Point[], snap: boolean) {
  const points: Point[] = []
  for (const p of corners) if (!points.length || distance(points.at(-1)!, p) >= 0.6) points.push({ x: p.x, z: p.z })
  if (points.length < 2) return points
  if (snap) for (const last of [false, true]) {
    const i = last ? points.length - 1 : 0, inward = points[last ? i - 1 : 1], p = points[i]
    const host = attach(walks, p, 2.6)
    if (host && distance(host, inward) > 0.6) {
      points[i] = host
      continue
    }
    const edge = deckRadius + deckHalf + 0.2
    const plot = plots.find(b => distance(b, p) < edge + 0.6)
    if (!plot || distance(plot, inward) <= edge + 0.6) continue
    const d = distance(plot, inward)
    points[i] = { x: plot.x + (inward.x - plot.x) * edge / d, z: plot.z + (inward.z - plot.z) * edge / d }
  }
  return points.flatMap((p, i) => {
    const a = points[i - 1], b = points[i + 1]
    if (!a || !b) return [p]
    const toward = (q: Point) => {
      const t = Math.min(3, distance(p, q) / 2.5) / distance(p, q)
      return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }
    }
    const u = toward(a), v = toward(b)
    return [u, { x: (u.x + 2 * p.x + v.x) / 4, z: (u.z + 2 * p.z + v.z) / 4 }, v]
  })
}

function obstacle(plots: ZoraPlot[], { x, z }: Point) {
  const p = toWorld({ x, z }), gap = (o: Point) => distance(o, { x, z })
  if (seaDistance(p.x, p.z) > zoraSea.radius - 7) return 'Bron måste stanna på sjön'
  // A stroke may start anywhere on the deck of the ring, also on its inner side.
  if (Math.hypot(x, z) < ringRadius - 2.6 && (z < -4 || gap({ x: 0, z: 10.5 }) < 10 || gap({ x: 0, z: -7.8 }) < 10))
    return 'Lämna plats för palatset och fontänen'
  if (z > 15 && Math.abs(x) < 3.6) return 'Lämna plats för stenbron'
  if (underFalls(x, z, deckHalf)) return 'Lämna plats för vattenfallet'
  if (groves.some(o => gap(o) < o.radius + deckHalf)) return 'Dra bron runt träden'
  if (pavilions.some(o => gap(o) < o.radius + deckHalf)) return 'Lämna plats för paviljongen'
  if (plots.some(o => gap(toLake(o)) < deckRadius + deckHalf)) return 'Dra bron runt byggnaden'
  return ''
}

// Bridges cross the lake as roads cross the meadow. The green stretches of a
// stroke can be built even if something stands in the way of the rest.
export function planBridge(plots: ZoraPlot[] = [], points: Point[]) {
  const parts: StrokePart[] = []
  if (points.length < 2) return { problem: '', parts }
  const line = spanLine(points), reasons = line.map(p => obstacle(plots, p))
  const first = reasons.findIndex(Boolean)
  const mark = (i: number) => ({ ...toWorld(line[i]), deck: ringHeight })
  if (first < 0) {
    const long = distance(points[0], points.at(-1)!) >= 2.5 || line.length > 12
    return { problem: long ? '' : 'Dra bron längre', parts: [{ points, valid: long }] }
  }
  let start = 0
  for (let end = 1; end < line.length; end++) {
    const valid = !reasons[end - 1] && !reasons[end]
    if (end + 1 < line.length && valid === (!reasons[end] && !reasons[end + 1])) continue
    parts.push({ points: line.slice(start, end + 1).map(toWorld), valid: valid && end - start >= 4 })
    start = end
  }
  return { problem: reasons[first], blocked: mark(first), parts }
}

// Skip damaged entries instead of rejecting the save they belong to.
export function readSpans(data: unknown): ZoraSpan[] {
  const spans: ZoraSpan[] = []
  if (!Array.isArray(data)) return spans
  for (const b of data) {
    if (b?.kind !== 'span' || typeof b.id !== 'string' || !b.id || spans.some(o => o.id === b.id)) continue
    if (!Array.isArray(b.points) || b.points.length < 2 || !b.points.every((p: Point | null) => p && onLake(p))) continue
    if (b.points.every((p: Point) => distance(p, b.points[0]) < 1)) continue
    spans.push({ id: b.id, kind: 'span', points: b.points })
  }
  return spans
}
