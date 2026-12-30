import { currentGround, setGround } from '../world/field.ts'
import { DESERT_SEED, desertGround, dial } from '../world/desertLand.ts'
import { buildingClearing, inspect, type Structure, type World } from './planning.ts'

// The desert people's own town. It has the same shape as the village in Hyrule Field, so
// that roads, bridges and buildings follow the very same rules on every map.
export const emptyOutpost = (): World => ({ seed: DESERT_SEED, buildings: [], roads: [], removed: [] })

// Answer questions about the ground in the desert, whichever map is open.
export function inDesert<T>(run: () => T) {
  const before = currentGround()
  setGround(desertGround)
  try {
    return run()
  } finally {
    setGround(before)
  }
}

// Two homes face the sundial. The rest is up to the player.
export function starterOutpost(): World {
  return inDesert(() => {
    let town = emptyOutpost()
    for (const [i, [kind, turn]] of ([['domeHome', 2.5], ['windHome', -2.5]] as const).entries()) {
      const r = dial.radius + 6.6, home: Structure = { id: 'start-' + i, kind, x: dial.x + r * Math.sin(turn), z: dial.z + r * Math.cos(turn), rotation: turn + Math.PI }
      if (!inspect(town, home)) town = { ...town, buildings: [...town.buildings, home] }
    }
    return { ...town, removed: buildingClearing(town, town.buildings) }
  })
}
