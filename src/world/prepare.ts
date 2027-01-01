import { emptyWorld, type World } from '../build/planning.ts'
import { desertMiniature, fieldMiniature, lakeMiniature } from './miniatureModels.ts'
import { miniatureSurface, type LandscapeSurface } from './surface.ts'
import type { MapId } from '../maps.ts'
import { fortressModel } from './fortressModel.ts'
import { westPassModel } from './westPassModel.ts'
import { desertLandModel } from './desertLandModel.ts'
import { ritoLandModel, bellPeaks } from './ritoLandModel.ts'
import { projectGeometry, toRito, type Neighbour } from './travel.ts'
import { goronLandModel } from './goronLandModel.ts'
import { landscapeArt } from './landscapeGeometry.ts'
import { zoraLandModel } from './zoraLandModel.ts'
import { shadowLandModel } from './shadowLandModel.ts'
import { zoraModel } from './zoraModel.ts'

function returnView(from: Neighbour, world: World, land: LandscapeSurface) {
  const parts = fieldMiniature(from, world)
  const distant = miniatureSurface(parts)
  return { parts, surface: { ...land, top: (x: number, z: number) => Math.max(land.top(x, z), distant(x, z)) } }
}

// Snapshot the other maps once on arrival. Only the active map runs a simulation.
export function prepareWorld(map: MapId, saves?: { world: World }) {
  if (map === 'zora') {
    const lakes = zoraLandModel()
    return { map, lakes, ...returnView(map, saves?.world ?? emptyWorld(), lakes.surface) } as const
  }
  if (map === 'goron') {
    const land = goronLandModel()
    return { map, land, ...returnView(map, saves?.world ?? emptyWorld(), land.surface) } as const
  }
  if (map === 'desert') {
    const sands = desertLandModel()
    return { map, sands, ...returnView(map, saves?.world ?? emptyWorld(), sands.surface) } as const
  }
  if (map === 'rito') {
    const snow = ritoLandModel()
    return { map, snow, ...returnView(map, saves?.world ?? emptyWorld(), snow.surface) } as const
  }
  if (map === 'shadow') {
    const dark = shadowLandModel()
    return { map, dark, ...returnView(map, saves?.world ?? emptyWorld(), dark.surface) } as const
  }
  const landmarks = landscapeArt(), keep = fortressModel(), west = westPassModel(), skyline = zoraModel('skyline')
  const parts = [...lakeMiniature(), ...desertMiniature()]
  parts.push({ geometry: projectGeometry(bellPeaks(), toRito), material: 'land' })
  parts.push({ geometry: landmarks.fall, material: 'lava' })
  return { map, landmarks, keep, west, skyline, parts, distant: miniatureSurface([...parts, { geometry: west.stone }, { geometry: west.peaks }]) } as const
}
export type PreparedWorld = ReturnType<typeof prepareWorld>
