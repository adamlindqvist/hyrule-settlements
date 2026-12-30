import { seaDistance, zora, zoraSea } from '../world/field.ts'
import { ringRadius } from '../world/zoraModel.ts'
import { distance, isZoraKind, path, type Point } from './planning.ts'

// The old city stood on a round lake east of the meadow, on platforms in coordinates of
// their own. Saves still hold it. zoraTown.ts moves it to the land of lakes.
export type ZoraKind = 'shellHouse' | 'villa' | 'fishPool' | 'fishMarket' | 'boatHouse' | 'crystalSpire' | 'spring' | 'lakeTower'
export type ZoraPlot = Point & { id: string; kind: ZoraKind; rotation: number }
// A bridge drawn by the player.
export type ZoraSpan = { id: string; kind: 'span'; points: Point[] }
// The same place seen from the palace, with +Z towards the meadow.
export const toLake = (p: Point) => ({ x: p.z - zora.z, z: zora.x - p.x })

// A gangway led to the closest bridge within reach, or to the ring around the palace.
export function gangway(plot: Point, spans: ZoraSpan[]) {
  const p = toLake(plot), r = Math.hypot(p.x, p.z) || 1
  let best: Point = { x: p.x * ringRadius / r, z: p.z * ringRadius / r }
  for (const b of spans) for (const q of path(b.points).map(toLake)) if (distance(p, q) < distance(p, best)) best = q
  return distance(p, best) <= 16 ? best : undefined
}

function polar(angle: number, radius: number) {
  return { x: zora.x - Math.cos(angle) * radius, z: zora.z + Math.sin(angle) * radius }
}
export function onLake(p: Point) {
  return Number.isFinite(p.x) && Number.isFinite(p.z) && seaDistance(p.x, p.z) < zoraSea.radius
}

// Upgrade the original fixed platforms in saves and undo snapshots. Only check that
// the rest stand in the lake. The bridges can change between versions, and one
// platform that no longer fits must never cost the player the whole save.
export function readPlots(data: unknown): ZoraPlot[] | undefined {
  if (!Array.isArray(data)) return
  const angles = [-0.5, -0.956, -1.49, 1.49, 0.956, 0.5]
  if (data.length === angles.length && data.every(k => k === null || (typeof k === 'string' && isZoraKind(k)))) {
    return data.flatMap((kind, i) => kind === null ? [] : [{
      id: 'legacy-' + i, kind, rotation: 0, ...polar(angles[i], Math.abs(angles[i]) < 0.6 ? 28.8 : 15.4),
    }])
  }
  const plots: ZoraPlot[] = []
  for (const b of data) {
    if (!b || typeof b.id !== 'string' || !b.id || typeof b.kind !== 'string' || !isZoraKind(b.kind) ||
      !Number.isFinite(b.rotation) || !Number.isFinite(b.x) || !Number.isFinite(b.z) ||
      plots.some(other => other.id === b.id) || !onLake(b)) return
    plots.push(b)
  }
  return plots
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
