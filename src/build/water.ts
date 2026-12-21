import { LIMIT, waterPoint, waterSize } from '../world/field.ts'
import { contains, footprint, pier, roadProfile, type Point, type World } from './planning.ts'

export type WaterMode = 'brush' | 'erase'
export type WaterPreview = { water: number[]; allowed: number[]; blocked: number[] }

function capsule(a: Point, b: Point, radius: number, visit: (key: number) => void) {
  const dx = b.x - a.x, dz = b.z - a.z
  const lengthSq = dx * dx + dz * dz
  const first = (v: number) => Math.max(4, Math.ceil((LIMIT + v - radius) * 2))
  const last = (v: number) => Math.min(waterSize - 5, Math.floor((LIMIT + v + radius) * 2))
  const x1 = last(Math.max(a.x, b.x)), z1 = last(Math.max(a.z, b.z))
  const x0 = first(Math.min(a.x, b.x))
  for (let z = first(Math.min(a.z, b.z)); z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      const px = x / 2 - LIMIT - a.x, pz = z / 2 - LIMIT - a.z
      const t = lengthSq ? Math.max(0, Math.min(1, (px * dx + pz * dz) / lengthSq)) : 0
      if ((px - dx * t) ** 2 + (pz - dz * t) ** 2 <= radius ** 2) visit(z * waterSize + x)
    }
  }
}

const protection = new WeakMap<World, Uint8Array>()
function protectedCells(world: World) {
  const cached = protection.get(world)
  if (cached) return cached
  const mask = new Uint8Array(waterSize ** 2)
  const protect = (i: number) => { mask[i] = 1 }
  for (const b of [...world.buildings, ...(world.forestry?.plans.map(p => p.building) ?? [])]) {
    const { width, depth } = footprint(b)
    capsule(b, b, Math.hypot(width, depth) / 2 + 2.5, i => {
      if (contains(b, waterPoint(i), 2.5)) protect(i)
    })
    if (b.kind === 'harbor') capsule(b, pier(b).at(-1)!, 3, protect)
  }
  for (const road of world.roads) {
    const sections = roadProfile(road.points, road.width)
    sections.forEach((s, i) => {
      const suspended = s.deck !== null && sections[i - 1]?.deck != null && sections[i + 1]?.deck != null
      capsule(s, s, s.radius + 2.5, suspended ? key => { mask[key] ||= 2 } : protect)
    })
  }
  protection.set(world, mask)
  return mask
}

export function previewWater(world: World, points: Point[], radius: number, tool: WaterMode, base = world.water): WaterPreview {
  const mask = protectedCells(world)
  const cells = new Set<number>()
  points.forEach((p, i) => capsule(points[i - 1] ?? p, p, radius, key => cells.add(key)))
  const water = new Set(base)
  const allowed: number[] = [], blocked: number[] = []
  for (const key of cells) {
    if (mask[key] === 1 || (mask[key] === 2 && tool === 'erase')) {
      blocked.push(key)
      continue
    }
    allowed.push(key)
    if (tool === 'erase') water.delete(key)
    else water.add(key)
  }
  return { water: [...water], allowed, blocked }
}
