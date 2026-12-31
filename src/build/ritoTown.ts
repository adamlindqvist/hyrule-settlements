import { currentGround, setGround } from '../world/field.ts'
import { ledges, mill, RITO_SEED, ritoGround } from '../world/ritoLand.ts'
import { buildingClearing, checkRoad, freePlot, inspect, roadClearing, wallBetween, type Point, type Structure, type World } from './planning.ts'

export const emptyRoost = (): World => ({ seed: RITO_SEED, buildings: [], roads: [], removed: [] })
const at = (x: number, z: number) => ({ x: mill.x + x, z: mill.z + z })
function onRito<T>(work: () => T) {
  const before = currentGround()
  setGround(ritoGround)
  try {
    return work()
  } finally {
    setGround(before)
  }
}

// Recognise the two earlier towns by everything in them, to the millimetre. Moving a home,
// removing a tree or keeping an undo step is enough to preserve the player's version.
const earlier = [1757424829, 4072260552]
export function originalRoost({ buildings, roads, removed }: World) {
  const text = JSON.stringify([buildings, roads, removed], (_, v) => typeof v === 'number' ? Math.round(v * 1000) + 0 : v)
  let hash = 5381
  for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 33) ^ text.charCodeAt(i)) >>> 0
  return earlier.includes(hash)
}

// The mountain rose where some villages already stood. Move whatever ended up on a cliff
// to the closest level ground, and take up the roads that run straight down one.
export function resettle(town: World): World {
  return onRito(() => {
    const bare = { ...town, buildings: [], roads: [] }
    const stuck = (b: Structure) => !!inspect(bare, b)
    const roads = town.roads.filter(r => !checkRoad(bare, r.points, r.width))
    if (roads.length === town.roads.length && !town.buildings.some(stuck)) return town
    let next: World = { ...town, roads, buildings: town.buildings.filter(b => !stuck(b)) }
    for (const b of town.buildings) if (stuck(b)) {
      let plot = freePlot(next, b)
      // Look further and further away. A wall on a cliff has nothing left to join.
      for (let reach = 8; b.kind !== 'wall' && inspect(next, plot) && reach < 48; reach += 4)
        for (let i = 0; i < 16 && inspect(next, plot); i++)
          plot = { ...b, x: b.x + reach * Math.sin(i * Math.PI / 8), z: b.z + reach * Math.cos(i * Math.PI / 8) }
      if (!inspect(next, plot)) next = { ...next, buildings: [...next.buildings, plot] }
    }
    return { ...next, removed: [...new Set([...next.removed, ...buildingClearing(next, next.buildings)])] }
  })
}

export const starterRoost = (): World => onRito(() => {
  const town = emptyRoost()
  const set = (id: string, kind: Structure['kind'], x: number, z: number, rotation = 0) =>
    town.buildings.push({ id, kind, x, z, rotation })
  const place = (id: string, kind: Structure['kind'], x: number, z: number, rotation = 0) =>
    set(id, kind, mill.x + x, mill.z + z, rotation)
  const road = (id: string, points: Point[]) => town.roads.push({ id, kind: 'road', points })
  const trail = (id: string, ...points: [number, number][]) => road(id, points.map(([x, z]) => ({ x, z })))

  // The square around the mill.
  place('nest-east', 'loftHome', 10, -8, -0.65)
  place('riverside', 'nestHome', 13, 5, -1.94)
  place('wing-watch', 'wingHall', 18.5, -5, -1.32)
  place('east-loft', 'loftHome', 14, 13, -2.45)
  place('north-nest', 'nestHome', -8.5, -14, 0.38)
  place('north-loft', 'loftHome', 0.5, -14.5)
  place('river-post', 'postRoost', 60, 8, -Math.PI / 2)
  // Homes on every shelf of the mountain. Only a bird reaches the post at the top.
  set('feathers', 'fletcher', -53.9, 13.4, Math.PI / 2)
  set('south-nest', 'nestHome', -57.7, 33.7)
  set('south-loft', 'loftHome', -63.75, 34.2)
  set('west-loft', 'loftHome', -89.4, 28.2, 1.2)
  set('west-nest', 'nestHome', -85.2, 34.4, 2.36)
  set('wind-court', 'windHall', -71.4, 8.6, 0.6)
  set('high-loft', 'loftHome', -79, -18.9, 0.8)
  set('herbs', 'herbLodge', -52.6, -12.2, -0.6)
  set('western-post', 'postRoost', ledges.eyrie.x, ledges.eyrie.z, 0.75)

  // The street splits around the mill. Both ends of every bridge and all the
  // entrances remain ordinary, editable roads and plots.
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'west' : 'east'
    place('stalls-' + side, 'skyMarket', s * 5.3, 14, -s * Math.PI / 2)
    road('circle-' + side, Array.from({ length: 25 }, (_, k) => {
      const a = k * Math.PI / 24
      return at(s * 7.7 * Math.sin(a), 7.7 * Math.cos(a))
    }))
    town.buildings.push(wallBetween(at(s * 2.25, 20), at(s * 11, 20), 'fence-' + side))
    town.buildings.push(wallBetween(at(s * 11, 20), s < 0 ? at(-14, 19) : at(18, 17), 'wing-' + side))
  }
  place('south-gate', 'gate', 0, 20)
  road('market-lane', [at(0, 7.7), at(0, 26)])
  road('loft-steps', [at(0, -7.7), at(0.4, -10.7)])
  road('cedar-crossing', [at(7.7, 0), at(56, 8)])

  // One long loop from shelf to shelf, over six hanging bridges.
  trail('mountain-path', [-37.1, 17.9], [-38.7, 22.4], [-41.4, 24.8], [-44.6, 21.4], [-47, 18.2], [-48.7, 14], [-49.4, 9.6])
  trail('south-bridge', [-48.4, 15.4], [-49.6, 18.6], [-54, 30.8])
  trail('south-shelf', [-54, 30.8], [-53.5, 34.5], [-55.6, 38.6], [-61, 40.4], [-65.6, 39])
  trail('west-bridge', [-65.6, 39], [-79.6, 32.4])
  trail('west-shelf', [-79.6, 32.4], [-82.6, 30], [-80.8, 25])
  trail('hall-bridge', [-80.8, 25], [-75.4, 17.8])
  trail('hall-shelf', [-75.4, 17.8], [-70.5, 18.6], [-65, 17], [-62.3, 12], [-63.2, 6.6], [-66, 3])
  trail('hall-steps', [-68.4, 13], [-66.7, 15.6])
  trail('north-bridge', [-66, 3], [-72.8, -11.8])
  trail('north-shelf', [-72.8, -11.8], [-72.5, -14], [-70.6, -14.8])
  trail('falls-bridge', [-70.6, -14.8], [-61, -12])
  trail('falls-shelf', [-61, -12], [-58, -8.4], [-55.4, -5.6], [-54.6, -2.8])
  trail('stair-bridge', [-54.6, -2.8], [-49.4, 9.6])

  const cleared = buildingClearing(town, town.buildings)
  for (const r of town.roads) cleared.push(...roadClearing(town, r.points, r.width))
  town.removed = [...new Set(cleared)]
  return town
})
