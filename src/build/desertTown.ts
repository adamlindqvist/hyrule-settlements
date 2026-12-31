import { currentGround, setGround } from '../world/field.ts'
import { DESERT_SEED, desertGround, dial } from '../world/desertLand.ts'
import { buildingClearing, catalog, roadClearing, wallBetween, type Structure, type World } from './planning.ts'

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

// The two original homes remain in place on either side of the palace.
function firstHomes(): Structure[] {
  return [2.5, -2.5].map((turn, i) => ({
    id: 'start-' + i, kind: i ? 'windHome' : 'domeHome', rotation: turn + Math.PI,
    x: dial.x + (dial.radius + 6.6) * Math.sin(turn), z: dial.z + (dial.radius + 6.6) * Math.cos(turn),
  }))
}

// Only expand an untouched two-house save. Even clearing a single palm counts as an edit.
export function originalOutpost(town: World) {
  if (town.buildings.length !== 2 || town.roads.length) return false
  const homes = firstHomes()
  if (!homes.every((home, i) => {
    const b = town.buildings[i]
    return b.id === home.id && b.kind === home.kind && Math.abs(b.x - home.x) < 1e-8 &&
      Math.abs(b.z - home.z) < 1e-8 && b.rotation === home.rotation
  })) return false
  const cleared = inDesert(() => buildingClearing(emptyOutpost(), homes))
  return cleared.length === town.removed.length && cleared.every(id => town.removed.includes(id))
}

// The south gate opens onto the market. Two lanes skirt the sundial and
// meet again at the foot of the palace steps.
export function starterOutpost(): World {
  return inDesert(() => {
    const town = emptyOutpost()
    const at = (x: number, z: number) => ({ x: dial.x + x, z: dial.z + z })
    const place = (id: string, kind: Structure['kind'], x: number, z: number, rotation = 0) =>
      town.buildings.push({ id, kind, ...at(x, z), rotation })

    town.buildings.push(...firstHomes())
    place('palace', 'sunHall', 0, -17.5)
    place('garden', 'dateGarden', -16, 0, Math.PI / 2)
    place('fountain', 'wellHouse', 16, 0, -Math.PI / 2)
    for (const s of [-1, 1]) {
      const side = s < 0 ? 'west' : 'east'
      place('market-' + side, 'bazaar', s * 6.25, 16.25, -s * Math.PI / 2)
      place('terrace-' + side, 'domeHome', s * 16, 8, -s * Math.PI / 2)
      town.roads.push({
        id: 'plaza-' + side, kind: 'road',
        points: Array.from({ length: 25 }, (_, i) => {
          const angle = Math.PI * i / 24
          return at(s * 11.6 * Math.sin(angle), 11.6 * Math.cos(angle))
        }),
      })
    }
    const south = 21, jamb = catalog.gate.width / 2
    place('city-gate', 'gate', 0, south)
    const corners = [at(jamb, south), at(13, south), at(21, 13), at(21, -13), at(13, -23),
      at(-13, -23), at(-21, -13), at(-21, 13), at(-13, south), at(-jamb, south)]
    for (let i = 1; i < corners.length; i++)
      town.buildings.push(wallBetween(corners[i - 1], corners[i], 'rampart-' + i))
    town.roads.push({ id: 'palace-steps', kind: 'road', width: 2, points: [at(0, -11.6), at(0, -12.35)] })
    town.roads.push({ id: 'market-street', kind: 'road', points: [at(0, 27), at(0, 11.6)] })

    const cleared = buildingClearing(town, town.buildings)
    for (const road of town.roads) cleared.push(...roadClearing(town, road.points, road.width))
    town.removed = [...new Set(cleared)]
    return town
  })
}
