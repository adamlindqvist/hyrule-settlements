import {
  bridgeSections,
  footprint,
  footing,
  nearby,
  transform,
  type Structure,
  type World,
} from './build/planning.ts'
import { cameraFloor, height, LIMIT, smooth } from './world/field.ts'
import type { LandscapeSurface } from './world/surface.ts'

export const degree = Math.PI / 180
export const treeMarker = { height: 6.3, pixels: 34 }
export const limits = {
  pitch: [5 * degree, Math.PI / 2],
  distance: [5, 96],
  fov: [32, 80],
} as const

// Start at the original scenic viewpoint, expressed in real orbit units.
export const home = { x: -2, z: -6, pitch: 22.5 * degree, heading: 0, distance: 33.8, fov: 55 }
export type View = typeof home

// Translate older saves' zoom-dependent controls into their actual view.
export function legacyView(c: Omit<View, 'fov'>): View {
  const scenic = (1 - smooth(0.79, 1.29, c.pitch)) * (1 - smooth(28, 72, c.distance))
  const pitch = c.pitch - 0.392 * scenic
  return { ...c, pitch, distance: (c.distance * Math.sin(c.pitch)) / Math.sin(pitch), fov: home.fov }
}

export const roof = {
  wall: 3.1,
  tower: 9.1,
  gate: 5.2,
  cottage: 5,
  manor: 6.5,
  linkHouse: 5,
  zeldaHouse: 5.2,
  well: 3.6,
  farm: 3,
  market: 2.9,
  barracks: 5.6,
  forge: 4.8,
  sawmill: 4.4,
  harbor: 3.4,
}
const tops = new WeakMap<Structure, number>()

// A wide orbit can put a mountain between the lens and the village.
// Ease the eye forward along the same sightline as the ridge approaches.
// The saved zoom stays unchanged, so the full orbit returns on clear ground.
function clearRadius(view: View, focusY: number, radius: number, surface: LandscapeSurface) {
  const sx = Math.sin(view.heading), sz = Math.cos(view.heading)
  const slope = Math.tan(view.pitch)
  let clear = radius
  for (let d = 5; d < clear; d++) {
    const x = view.x + d * sx, z = view.z + d * sz
    if (Math.max(Math.abs(x), Math.abs(z)) <= LIMIT) continue
    const gap = focusY + d * slope - surface.top(x, z)
    clear = Math.min(clear, d + (radius - d) * smooth(0, Math.min(3, d * 0.06), gap))
  }
  return clear
}

// Keep the chosen direction and tilt when lifting over an obstacle.
export function viewPose(view: View, focusY: number, world: World, surface?: LandscapeSurface) {
  const { pitch, heading, distance } = view
  const requested = distance * Math.cos(pitch)
  const radius = surface ? clearRadius(view, focusY, requested, surface) : requested
  const x = view.x + Math.sin(heading) * radius
  const z = view.z + Math.cos(heading) * radius
  let base = cameraFloor(x, z)
  if (surface && Math.max(Math.abs(x), Math.abs(z)) > LIMIT) {
    // The near plane can touch a steep face before the eye does.
    base = Math.max(base, surface.top(x, z) + 0.9)
    for (const dx of [-0.65, 0.65]) {
      for (const dz of [-0.65, 0.65]) base = Math.max(base, surface.top(x + dx, z + dz) + 0.9)
    }
  }
  let y = Math.max(base, focusY + radius * Math.tan(pitch))
  if (y < 4.2) {
    for (const p of bridgeSections(world)) {
      const reach = p.radius + 2.26
      if (Math.abs(p.x - x) > reach || Math.abs(p.z - z) > reach) continue
      const d = Math.hypot(p.x - x, p.z - z)
      y = Math.max(y, base + (p.deck + 1.98 - base) * (1 - smooth(p.radius + 0.36, reach, d)))
    }
  }
  if (y < base + 11) {
    for (const b of world.buildings) {
      const range = b.kind === 'wall' ? footprint(b).width / 2 + 4 : 8
      if (Math.abs(b.x - x) > range || Math.abs(b.z - z) > range) continue
      const local = transform({ x: 0, z: 0 }, -b.rotation, x - b.x, z - b.z)
      const plot = footprint(b)
      const gap = Math.max(Math.abs(local.x) - plot.width / 2, Math.abs(local.z) - plot.depth / 2)
      if (gap > 3) continue
      if (b.kind === 'wall') {
        y = Math.max(y, base + (roof.wall - 0.4) * (1 - smooth(0.35, 3, gap)))
        continue
      }
      if (!tops.has(b)) tops.set(b, footing(b).top + roof[b.kind] + 0.4)
      y = Math.max(y, base + (tops.get(b)! - base) * (1 - smooth(0.35, 3, gap)))
    }
    for (const f of nearby(world, { x, z })) {
      const d = Math.hypot(f.x - x, f.z - z)
      const r = f.scale * (f.kind === 'Oak' ? 2.45 : f.kind === 'Pine' ? 1.7 : 1.25)
      if (d > r + 2.3) continue
      const root = surface ? surface.treeBase(f.x, f.z) : height(f.x, f.z)
      if (root === undefined) continue
      const top = root + f.scale * (f.kind === 'Boulder' ? 1.4 : 7.1) + 0.4
      y = Math.max(y, base + (top - base) * (1 - smooth(r, r + 2.3, d)))
    }
  }
  // Frame the skyline at landscape angles and centre overhead views.
  const offset =
    0.205 * smooth(5 * degree, home.pitch, pitch) * (1 - smooth(home.pitch, 68 * degree, pitch))
  return { x, y, z, pitch, heading, offset }
}
