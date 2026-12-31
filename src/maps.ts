import { home, type View } from './view.ts'
import { clamp, fortress, LIMIT, SOUTH } from './world/field.ts'

export const maps = ['hyrule', 'zora', 'goron', 'desert', 'rito'] as const
export type MapId = typeof maps[number]
export type Views = Partial<Record<MapId, View>>
export const mapNames = { hyrule: 'Hyrule Field', zora: 'Zora', goron: 'Goron', desert: 'Gerudo', rito: 'Rito Village' }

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
    // Look past the gate and market, keeping the palace clear of the sundial.
    x: -50, z: 15, distance: clamp(59 / aspect, 51, 96),
    pitch: 0.59, fov: clamp(60 / aspect, 55, 68), heading: -0.32,
  }
  if (map === 'rito') {
    // Look through the market towards the mill and the bell on the ridge.
    const portrait = clamp((1 - aspect) * 2, 0, 1)
    return {
      x: -26 - 4 * portrait, z: 23 - 4 * portrait, distance: clamp(55 / aspect, 51, 92),
      pitch: 0.41, fov: clamp(60 / aspect, 55, 68), heading: -0.54 + 0.17 * portrait,
    }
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
