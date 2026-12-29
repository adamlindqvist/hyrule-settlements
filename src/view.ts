import type { MapId } from './maps.ts'
import { facing, starterPlots, terraceAt } from './build/goronPlots.ts'
import { deckHeight, deckRadius, zoraCatalog } from './build/zoraPlots.ts'
import {
  bridgeSections,
  footprint,
  footing,
  nearby,
  transform,
  type Structure,
  type World,
} from './build/planning.ts'
import { cameraFloor, goron, height, LIMIT, smooth } from './world/field.ts'
import { lakeWalks, ringHeight, toLake } from './world/zoraWalks.ts'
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
  iceTower: 8.2,
  catapult: 4.5,
  gate: 5.2,
  cottage: 5,
  manor: 6.5,
  linkHouse: 5,
  castle: 15.1,
  well: 3.6,
  farm: 3,
  market: 2.9,
  barracks: 5.6,
  forge: 4.8,
  sawmill: 4.4,
  harbor: 3.4,
}
const tops = new WeakMap<Structure, number>()

// Only correct height at the eye. A ridge near the focus must never
// change the horizontal distance travelled by a pan.
export function viewPose(view: View, focusY: number, world: World, surface?: LandscapeSurface, map?: MapId) {
  const { pitch, heading, distance } = view
  const radius = distance * Math.cos(pitch)
  const x = view.x + Math.sin(heading) * radius
  const z = view.z + Math.cos(heading) * radius
  const local = map === 'goron' || map === 'zora'
  let base = local ? 0.9 : cameraFloor(x, z)
  if (surface && (local || Math.max(Math.abs(x), Math.abs(z)) > LIMIT)) {
    // The near plane can touch a steep face before the eye does.
    base = Math.max(base, surface.top(x, z) + 0.9)
    for (const dx of [-0.65, 0.65]) {
      for (const dz of [-0.65, 0.65]) base = Math.max(base, surface.top(x + dx, z + dz) + 0.9)
    }
  }
  if (z < -LIMIT && (!map || map === 'goron')) {
    // The dynamic plots sit outside the static terrain sampler. Keep the
    // camera above their roofs, including the overhang in front of the door.
    const plots = world.goronPlots ?? starterPlots
    for (const plot of plots) {
      const { kind } = plot
      const yaw = facing(plot)
      const dx = x - goron.x - plot.x, dz = z - goron.z - plot.z
      const u = dx * Math.cos(yaw) - dz * Math.sin(yaw)
      const v = dx * Math.sin(yaw) + dz * Math.cos(yaw)
      const gap = Math.max(Math.abs(u) - 3.9, v - 1.7, -v - 4.3)
      if (gap > 2) continue
      const roof = kind === 'hotSpring' ? 3.5 : kind === 'lavaForge' ? 6.4 : 6
      base = Math.max(base, (terraceAt(plot) + roof + 1) * (1 - smooth(0, 2, gap)))
    }
  }
  if (x > LIMIT && (!map || map === 'zora')) {
    for (const plot of world.zoraPlots ?? []) {
      const d = Math.hypot(plot.x - x, plot.z - z)
      const top = deckHeight + zoraCatalog[plot.kind].height
      base = Math.max(base, (top + 1) * (1 - smooth(deckRadius, deckRadius + 2.5, d)))
    }
    // The lamps on a drawn bridge reach about a unit above its deck.
    if (world.zoraSpans?.length) {
      const p = toLake({ x, z })
      base = Math.max(base, (ringHeight + 2.4) * (1 - smooth(2.6, 5, lakeWalks(world.zoraSpans).drawnGap(p.x, p.z))))
    }
  }
  let y = Math.max(base, focusY + distance * Math.sin(pitch))
  if (!local && y < 4.2) {
    for (const p of bridgeSections(world)) {
      const reach = p.radius + 2.26
      if (Math.abs(p.x - x) > reach || Math.abs(p.z - z) > reach) continue
      const d = Math.hypot(p.x - x, p.z - z)
      y = Math.max(y, base + (p.deck + 1.98 - base) * (1 - smooth(p.radius + 0.36, reach, d)))
    }
  }
  if (!local && y < base + roof.castle + 2) {
    for (const b of world.buildings) {
      const plot = footprint(b)
      const range = Math.hypot(plot.width / 2 + 3, plot.depth / 2 + 3)
      if (Math.abs(b.x - x) > range || Math.abs(b.z - z) > range) continue
      const local = transform({ x: 0, z: 0 }, -b.rotation, x - b.x, z - b.z)
      const gap = Math.max(Math.abs(local.x) - plot.width / 2, Math.abs(local.z) - plot.depth / 2)
      if (gap > 3) continue
      if (b.kind === 'wall') {
        y = Math.max(y, base + (roof.wall - 0.4) * (1 - smooth(0.35, 3, gap)))
        continue
      }
      if (!tops.has(b)) tops.set(b, footing(b).top + roof[b.kind] + 0.4)
      let top = tops.get(b)!
      if (b.kind === 'castle') {
        // Descend in stages over the lower towers and the gatehouse.
        const radius = Math.hypot(local.x, local.z + 2.82)
        top -= 3.4 * smooth(1, 3, radius) + 2.9 * smooth(4.7, 7, radius) + 3.6 * smooth(2, 5, local.z)
      }
      y = Math.max(y, base + (top - base) * (1 - smooth(0.35, 3, gap)))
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
