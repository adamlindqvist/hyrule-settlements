import { currentGround, setGround } from '../world/field.ts'
import { mill, RITO_SEED, ritoGround } from '../world/ritoLand.ts'
import { buildingClearing, roadClearing, wallBetween, type Point, type Structure, type World } from './planning.ts'

export const emptyRoost = (): World => ({ seed: RITO_SEED, buildings: [], roads: [], removed: [] })
const at = (x: number, z: number) => ({ x: mill.x + x, z: mill.z + z })
const firstHomes = (): Structure[] => [
  { id: 'nest-west', kind: 'nestHome', ...at(-11, -5), rotation: 0.88 },
  { id: 'nest-east', kind: 'loftHome', ...at(10, -8), rotation: -0.65 },
]

// The original two homes occupied an empty clearing. Moving one, removing a tree
// or keeping an undo step is enough to preserve the player's version.
export function originalRoost(town: World) {
  return town.seed === RITO_SEED && !town.roads.length && Array.isArray(town.removed) &&
    !town.removed.length && town.buildings.length === 2 &&
    firstHomes().every((home, i) => {
      const b = town.buildings[i]
      return b?.id === home.id && b.kind === home.kind && b.x === home.x && b.z === home.z && b.rotation === home.rotation
    })
}

export function starterRoost(): World {
  const before = currentGround()
  setGround(ritoGround)
  try {
    const town = emptyRoost()
    const place = (id: string, kind: Structure['kind'], x: number, z: number, rotation = 0) =>
      town.buildings.push({ id, kind, ...at(x, z), rotation })
    const road = (id: string, points: Point[]) => town.roads.push({ id, kind: 'road', points })
    town.buildings = firstHomes()
    place('wind-court', 'windHall', 0, -14)
    place('western-post', 'postRoost', -18, -10, 0.7)
    place('herbs', 'herbLodge', -13, 5, 1.94)
    place('riverside', 'nestHome', 13, 5, -1.94)
    place('feathers', 'fletcher', 18, -5, -1.32)
    place('west-loft', 'loftHome', -14, 13, 2.45)
    place('east-loft', 'loftHome', 14, 13, -2.45)
    place('north-nest', 'nestHome', -9, -15, 0.38)
    place('north-loft', 'loftHome', 10, -17, -0.48)
    place('river-post', 'postRoost', 60, 8, -Math.PI / 2)

    // The street splits around the mill. Both ends of the bridge and all the
    // entrances remain ordinary, editable roads and plots.
    for (const s of [-1, 1]) {
      const side = s < 0 ? 'west' : 'east'
      place('stalls-' + side, 'skyMarket', s * 5.3, 14, -s * Math.PI / 2)
      road('circle-' + side, Array.from({ length: 25 }, (_, k) => {
        const a = k * Math.PI / 24
        return at(s * 7.7 * Math.sin(a), 7.7 * Math.cos(a))
      }))
      town.buildings.push(wallBetween(at(s * 2.25, 20), at(s * 11, 20), 'fence-' + side))
      town.buildings.push(wallBetween(at(s * 11, 20), at(s * 18, 17), 'wing-' + side))
    }
    place('south-gate', 'gate', 0, 20)
    road('market-lane', [at(0, 7.7), at(0, 26)])
    road('hall-steps', [at(0, -7.7), at(0, -9.1)])
    road('cedar-crossing', [at(7.7, 0), at(56, 8)])
    road('post-lane', [at(-7.7, 0), at(-16, 0), at(-19, -2), at(-19, -5)])
    const cleared = buildingClearing(town, town.buildings)
    for (const r of town.roads) cleared.push(...roadClearing(town, r.points, r.width))
    town.removed = [...new Set(cleared)]
    return town
  } finally {
    setGround(before)
  }
}
