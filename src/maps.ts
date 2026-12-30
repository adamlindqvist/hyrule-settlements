import { home, type View } from './view.ts'
import { clamp, eastLimit, fortress, LIMIT, SOUTH, zora, zoraSea } from './world/field.ts'

export const maps = ['hyrule', 'zora', 'goron'] as const
export type MapId = typeof maps[number]
export type Views = Partial<Record<MapId, View>>
export const mapNames = { hyrule: 'Hyrule Field', zora: 'Zora', goron: 'Goron' }

export function arrival(map: MapId, aspect = 1): View {
  if (map === 'goron') return {
    // The fire on the plain, with the lava and the volcano beyond.
    x: -24, z: 16, distance: clamp(74 / aspect, 58, 92),
    pitch: 0.34, fov: clamp(60 / aspect, 55, 68), heading: -0.12,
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
  // Goron is as large as the meadow, and measured from the same origin.
  if (map === 'goron') return { x: clamp(x, -LIMIT, LIMIT), z: clamp(z, -LIMIT, SOUTH) }
  return { x: clamp(x, fortress.x, LIMIT), z: clamp(z, -LIMIT, SOUTH) }
}
