import { home, type View } from './view.ts'
import { clamp, fortress, LIMIT, SOUTH } from './world/field.ts'

export const maps = ['hyrule', 'zora', 'goron', 'desert'] as const
export type MapId = typeof maps[number]
export type Views = Partial<Record<MapId, View>>
export const mapNames = { hyrule: 'Hyrule Field', zora: 'Zora', goron: 'Goron', desert: 'Ambraöknen' }

export function arrival(map: MapId, aspect = 1): View {
  if (map === 'goron') return {
    // The fire on the plain, with the lava and the volcano beyond.
    x: -24, z: 16, distance: clamp(74 / aspect, 58, 92),
    pitch: 0.34, fov: clamp(60 / aspect, 55, 68), heading: -0.12,
  }
  if (map === 'zora') return {
    // The pearl on its island, with the river, the falls and the palace beyond.
    x: 13, z: 26, distance: clamp(74 / aspect, 58, 92),
    pitch: 0.3, fov: clamp(60 / aspect, 55, 68), heading: 0.14,
  }
  if (map === 'desert') return {
    // The sundial, with the river of sand and the ring on its plateau beyond.
    x: -32, z: 14, distance: clamp(74 / aspect, 58, 92),
    pitch: 0.29, fov: clamp(60 / aspect, 55, 68), heading: -0.16,
  }
  return { ...home }
}

// Keep the focus inside the current map. The eye can still look across
// the boundary at the neighbouring town, bridge or mountain pass.
export function focusOnMap(map: MapId, x: number, z: number) {
  // The other maps are as large as the meadow, and measured from the same origin.
  if (map !== 'hyrule') return { x: clamp(x, -LIMIT, LIMIT), z: clamp(z, -LIMIT, SOUTH) }
  return { x: clamp(x, fortress.x, LIMIT), z: clamp(z, -LIMIT, SOUTH) }
}
