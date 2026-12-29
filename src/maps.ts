import { home, type View } from './view.ts'
import { clamp, eastLimit, fortress, goron, LIMIT, SOUTH, northLimit, zora, zoraSea } from './world/field.ts'

export const maps = ['hyrule', 'zora', 'goron'] as const
export type MapId = typeof maps[number]
export type Views = Partial<Record<MapId, View>>
export const mapNames = { hyrule: 'Hyrule Field', zora: 'Zora', goron: 'Goron' }

export function arrival(map: MapId, aspect = 1): View {
  if (map === 'goron') return {
    x: goron.x + 2, z: goron.z + (aspect < 0.9 ? 6 : 1.9), distance: clamp(48 / aspect, 41, 96),
    pitch: aspect < 0.9 ? 0.55 : 0.36, fov: clamp(50 / aspect, 48, 64), heading: 0.065,
  }
  if (map === 'zora') return {
    x: zora.x - 18, z: zora.z, distance: clamp(54 / aspect, 65, 96),
    pitch: Math.PI * 0.222, fov: clamp(56 / aspect, 53, 65), heading: -Math.PI / 2,
  }
  return { ...home }
}

// Keep the focus inside the current map. The eye can still look across
// the boundary at the neighbouring town, bridge or mountain pass.
export function focusOnMap(map: MapId, x: number, z: number) {
  if (map === 'zora') {
    const dx = x - zoraSea.x, dz = z - zoraSea.z
    // Leave a point already on the rim alone, so that clamping twice changes nothing.
    const edge = zoraSea.radius - 1, d = Math.hypot(dx, dz)
    const scale = d > edge + 1e-6 ? edge / d : 1
    return { x: Math.min(eastLimit, zoraSea.x + dx * scale), z: zoraSea.z + dz * scale }
  }
  if (map === 'goron') {
    x = clamp(x, goron.x - 28, goron.x + 32)
    return { x, z: clamp(z, northLimit(x), goron.z + 27) }
  }
  return { x: clamp(x, fortress.x, LIMIT), z: clamp(z, -LIMIT, SOUTH) }
}
