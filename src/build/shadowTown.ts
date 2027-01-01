import { currentGround, setGround } from '../world/field.ts'
import { pyre, SHADOW_SEED, shadowGround } from '../world/shadowLand.ts'
import { buildingClearing, catalog, roadClearing, wallBetween, type Structure, type World } from './planning.ts'

// The town of Ganondorf's monsters, west of Hyrule Field. It follows the very same rules
// for roads, bridges and buildings as the towns it fears.
export const emptyLair = (): World => ({ seed: SHADOW_SEED, buildings: [], roads: [], removed: [] })

// The keep looks over the square with the violet fire. A road leads east through the gate
// and over the malice, towards Hyrule.
export function starterLair(): World {
  const before = currentGround()
  setGround(shadowGround)
  try {
    const town = emptyLair(), at = (x: number, z: number) => ({ x: pyre.x + x, z: pyre.z + z })
    const place = (id: string, kind: Structure['kind'], x: number, z: number, rotation = 0) =>
      town.buildings.push({ id, kind, ...at(x, z), rotation })
    const quarter = Math.PI / 2
    place('keep', 'shadowKeep', 0, -17)
    place('hut-north-west', 'bokoHut', -11.5, -12, 0.75)
    place('moblins', 'mobHouse', -16, -2.5, quarter)
    place('hut-west', 'bokoHut', -15.6, 5.8, quarter + 0.3)
    place('witch', 'witchHut', -11, 13, 2.45)
    place('market', 'nightMarket', 0.5, 15.6, Math.PI)
    place('hut-south', 'bokoHut', 10.5, 13.5, -2.45)
    place('barracks', 'warCamp', 12.5, -10.5, -0.85)
    place('garden', 'gloomGarden', -30, 8, quarter)
    place('troll', 'trollCave', -24, -15.5, 0.8)
    for (const s of [-1, 1]) town.roads.push({
      id: 'circle-' + (s < 0 ? 'west' : 'east'), kind: 'road',
      points: Array.from({ length: 25 }, (_, k) => at(s * 9.4 * Math.sin(k * Math.PI / 24), 9.4 * Math.cos(k * Math.PI / 24))),
    })
    const east = 18, jamb = catalog.gate.width / 2
    place('east-gate', 'gate', east, 0, quarter)
    place('north-tower', 'tower', 17.2, -18)
    place('south-tower', 'tower', 16.8, 19)
    const wall = (id: string, a: [number, number], b: [number, number]) => town.buildings.push(wallBetween(at(...a), at(...b), id))
    wall('wall-1', [east, -jamb], [east, -9])
    wall('wall-2', [east, -9], [17.2, -16.5])
    wall('wall-3', [east, jamb], [east, 9])
    wall('wall-4', [east, 9], [16.8, 17.5])
    const road = (id: string, ...points: [number, number][]) => town.roads.push({ id, kind: 'road', points: points.map(p => at(...p)) })
    road('keep-steps', [0, -9.4], [0, -11.9])
    road('gate-street', [9.4, 0], [21, 0])
    road('malice-bridge', [21, 0], [25, 0.3], [44, 0.5], [51, 2])
    road('back-lane', [-8.4, 4.2], [-12, 1.6], [-19.5, 1.6], [-24.5, 1.4])

    const cleared = buildingClearing(town, town.buildings)
    for (const r of town.roads) cleared.push(...roadClearing(town, r.points, r.width))
    town.removed = [...new Set(cleared)]
    return town
  } finally {
    setGround(before)
  }
}
