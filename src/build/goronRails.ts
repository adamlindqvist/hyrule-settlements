import { height } from '../world/field.ts'
import { Batch } from '../world/geometry.ts'
import { bridge } from './roads.ts'
import { catalog, contains, distance, roadProfile, roadRadius, transform, type Point, type Road, type Section, type Structure, type World } from './planning.ts'

// A railway is a road with tracks on it. It gets its bridges, obstacles, undo and saving
// from there. Only the ends are special: they reach for mines, forges and other rails.
export const isMine = (b: Structure) => b.kind === 'stoneMine' || b.kind === 'ironMine'
export const takesOre = (b: Structure) => b.kind === 'lavaForge' || b.kind === 'oreMill'
export const railsOf = (w: World) => w.roads.filter(r => r.rail)

// Where a cart stops in front of a building, beside the anvil at a forge, and a point
// straight ahead of it that keeps the track from cutting the corner.
export type Dock = Point & { building: Structure; approach: Point }
export function docks(w: World): Dock[] {
  return w.buildings.filter(b => isMine(b) || takesOre(b)).map(building => {
    const side = building.kind === 'lavaForge' ? -1.3 : 0, front = catalog[building.kind].depth / 2
    const at = (out: number) => transform(building, building.rotation, side, front + out)
    return { ...at(roadRadius() + 0.1), building, approach: at(4) }
  })
}

// Let a stroke begin and end anywhere on a mine or a forge, or near the end of a rail.
export function layRail(w: World, corners: Point[]): Point[] {
  if (corners.length < 2) return corners
  const list = docks(w), ends = railsOf(w).flatMap(r => [r.points[0], r.points.at(-1)!])
  const reach = (p: Point, other: Point) => {
    const dock = list.filter(d => contains(d.building, p, 0.4) || distance(d, p) < 2.8).sort((a, b) => distance(a, p) - distance(b, p))[0]
    if (dock && !contains(dock.building, other, 0.4)) return { point: { x: dock.x, z: dock.z }, dock }
    const end = ends.filter(q => distance(q, p) < 1.7).sort((a, b) => distance(a, p) - distance(b, p))[0]
    return { point: end ? { x: end.x, z: end.z } : p, dock: undefined }
  }
  const first = reach(corners[0], corners.at(-1)!), last = reach(corners.at(-1)!, corners[0])
  // Drop what was drawn on the buildings themselves.
  const free = corners.slice(1, -1).filter(p => [first, last].every(({ point, dock }) =>
    distance(point, p) > 1 && (!dock || (distance(dock.approach, p) > 1.4 && !contains(dock.building, p, 1.2)))))
  const lead = first.dock && distance(first.dock.approach, last.point) > 1.5 ? [first.dock.approach] : []
  const tail = last.dock && distance(last.dock.approach, first.point) > 1.5 ? [last.dock.approach] : []
  return curved([first.point, ...lead, ...free, ...tail, last.point].filter((p, i, all) => !i || distance(p, all[i - 1]) > 0.35))
}

// Carts take wide bends. Cut every corner with a curve as large as the track allows.
function curved(points: Point[]) {
  return points.flatMap((p, i) => {
    const a = points[i - 1], b = points[i + 1]
    if (!a || !b) return [p]
    const toward = (q: Point) => {
      const t = Math.min(3.4, distance(p, q) * 0.46) / distance(p, q)
      return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }
    }
    const u = toward(a), v = toward(b)
    return [0, 0.25, 0.5, 0.75, 1].map(t => ({
      x: u.x * (1 - t) ** 2 + 2 * p.x * t * (1 - t) + v.x * t * t, z: u.z * (1 - t) ** 2 + 2 * p.z * t * (1 - t) + v.z * t * t,
    }))
  })
}

// Whether each end of a track carries on into another one.
export const joined = (rails: Pick<Road, 'points'>[], points: Point[]) => [points[0], points.at(-1)!].map(p =>
  rails.some(r => r.points !== points && [r.points[0], r.points.at(-1)!].some(q => distance(p, q) < 0.6)))

export const railTop = 0.27
const steel = '#b9aaa4', side = '#6f6068', wood = '#7a4530', gravel = ['#5a4650', '#66515b', '#4e3c46']
// Sleepers and rails along the sections. Buffer stops close the loose ends.
export function trackMesh(line: Section[], ends = [true, true]) {
  const b = new Batch()
  const level = (p: Section, out = 0) => p.deck ?? Math.max(0, height(p.x + p.nx * out, p.z + p.nz * out)) + 0.05
  const at = (p: Section, out: number, up: number): [number, number, number] => [p.x + p.nx * out, level(p) + up, p.z + p.nz * out]
  let along = 0.2, sleeper = 0
  for (let i = 1; i < line.length; i++) {
    const p = line[i - 1], q = line[i]
    if (p.deck === null || q.deck === null) {
      // A bed of gravel follows the ground on either side.
      const bed = (s: Section, out: number, up: number): [number, number, number] => [s.x + s.nx * out, level(s, out) + up, s.z + s.nz * out]
      for (const [l, r, a, c] of [[-0.78, -0.55, -0.12, 0.05], [-0.55, 0.55, 0.05, 0.05], [0.55, 0.78, 0.05, -0.12]])
        b.quad(bed(p, l, a), bed(p, r, c), bed(q, r, c), bed(q, l, a), gravel[(i >> 1) % 3])
    }
    along += distance(p, q)
    if (along >= sleeper) {
      sleeper = along + 0.62
      b.box(q.x, level(q) + 0.09, q.z, 0.24, 0.11, 1.24, wood, 0, Math.atan2(q.nx, q.nz))
    }
    for (const s of [-0.4, 0.4]) {
      const [l, r] = [s - 0.055, s + 0.055]
      b.quad(at(p, l, railTop), at(p, r, railTop), at(q, r, railTop), at(q, l, railTop), steel)
      b.quad(at(p, l, 0.1), at(p, l, railTop), at(q, l, railTop), at(q, l, 0.1), side)
      b.quad(at(p, r, railTop), at(p, r, 0.1), at(q, r, 0.1), at(q, r, railTop), side)
    }
  }
  for (const [i, p] of [line[0], line.at(-1)!].entries()) if (ends[i]) {
    const yaw = Math.atan2(p.nx, p.nz)
    b.box(p.x, level(p) + 0.5, p.z, 0.2, 0.26, 1.3, '#66372d', 0, yaw)
    for (const s of [-0.42, 0.42]) b.box(p.x + p.nx * s, level(p) + 0.3, p.z + p.nz * s, 0.2, 0.55, 0.18, '#3b3039', 0, yaw)
  }
  return b
}

export function railMesh(points: Point[], ends?: boolean[]) {
  const line = roadProfile(points), b = trackMesh(line, ends)
  for (let i = 0; i < line.length; i++) {
    if (line[i].deck === null) continue
    let end = i
    while (end + 1 < line.length && line[end + 1].deck !== null) end++
    if (end > i) bridge(b, line, i, end)
    i = end
  }
  return b.geometry()
}
