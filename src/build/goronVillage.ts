import { currentGround, setGround } from '../world/field.ts'
import { goronGround, GORON_SEED, hearthPlace } from '../world/goronLand.ts'
import type { GoronPlots } from './goronPlots.ts'
import { buildingClearing, inspect, type GoronModel, type Structure, type World } from './planning.ts'

// The Gorons' own village. It has the same shape as the one in Hyrule Field, so that
// roads, bridges and buildings follow the very same rules on both maps.
export const emptyVillage = (): World => ({ seed: GORON_SEED, buildings: [], roads: [], removed: [] })

// Answer questions about the ground in Goron, whichever map is open.
export function inGoron<T>(run: () => T) {
  const before = currentGround()
  setGround(goronGround)
  try {
    return run()
  } finally {
    setGround(before)
  }
}

// The first homes stand around the fire, facing it. Everything built in the old town
// inside the volcano moves here, one plot after the other.
export function starterVillage(old?: GoronPlots): World {
  const kinds: GoronModel[] = old ? old.map(p => p.kind) : ['rockHouse', 'rockHouse']
  return inGoron(() => {
    let village = emptyVillage()
    const plots: Structure[] = []
    for (const [radius, count] of [[18.5, 9], [28, 14], [37, 18]]) for (let i = 0; i < count; i++) {
      // Begin behind the fire as seen on arrival, and work outwards to both sides.
      const turn = Math.PI + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * 2 * Math.PI / count
      const x = hearthPlace.x + radius * Math.sin(turn), z = hearthPlace.z + radius * Math.cos(turn)
      plots.push({ id: '', kind: 'rockHouse', x, z, rotation: Math.atan2(hearthPlace.x - x, hearthPlace.z - z) })
    }
    for (const [i, kind] of kinds.entries()) {
      const at = plots.findIndex(p => !inspect(village, { ...p, kind }))
      if (at < 0) continue
      village = { ...village, buildings: [...village.buildings, { ...plots[at], kind, id: 'start-' + i }] }
      plots.splice(at, 1)
    }
    return { ...village, removed: buildingClearing(village, village.buildings) }
  })
}
