import type { MapId } from '../maps.ts'
import { lakeTerrain } from './townTerrain.ts'
import { fortressModel } from './fortressModel.ts'
import { goronLandModel } from './goronLandModel.ts'
import { landscapeArt } from './landscapeGeometry.ts'
import { townSurface } from './surface.ts'
import { zoraLake } from './zoraLake.ts'
import { zoraModel } from './zoraModel.ts'

// Called once per arrival. Only the chosen map allocates geometry and a
// camera collision index. No references to the previous scene are retained.
export function prepareWorld(map: MapId) {
  if (map === 'zora') {
    const domain = { ...zoraModel(), ...zoraLake() }
    const terrain = lakeTerrain().geometry()
    const surface = townSurface([terrain], [domain.city, domain.cliffs, domain.falls, domain.lights, domain.crystals])
    return { map, domain, terrain, surface } as const
  }
  if (map === 'goron') {
    const land = goronLandModel()
    return { map, land, surface: land.surface } as const
  }
  const landmarks = landscapeArt(), keep = fortressModel(), skyline = zoraModel('skyline')
  return { map, landmarks, keep, skyline } as const
}
export type PreparedWorld = ReturnType<typeof prepareWorld>
