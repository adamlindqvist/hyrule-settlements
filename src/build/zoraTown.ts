import { currentGround, setGround } from '../world/field.ts'
import { pearl, ZORA_SEED, zoraGround } from '../world/zoraLand.ts'
import { ringRadius } from '../world/zoraModel.ts'
import { buildingClearing, distance, entrance, inspect, openPlot, planRoad, roadClearing, type Point, type RoadWidth, type Structure, type World } from './planning.ts'
import { gangway, toLake, type ZoraPlot, type ZoraSpan } from './zoraPlots.ts'

// Zora's own town. It has the same shape as the village in Hyrule Field, so that roads,
// bridges and buildings follow the very same rules on every map.
export const emptyTown = (): World => ({ seed: ZORA_SEED, buildings: [], roads: [], removed: [] })

// Answer questions about the ground in Zora, whichever map is open.
export function inZora<T>(run: () => T) {
  const before = currentGround()
  setGround(zoraGround)
  try {
    return run()
  } finally {
    setGround(before)
  }
}

function addRoad(w: World, id: string, points: Point[], width: RoadWidth) {
  const parts = planRoad(w, points, width).parts.filter(part => part.valid)
  return parts.length ? { ...w, roads: [...w.roads, ...parts.map((part, i) => ({ id: id + '-' + i, kind: 'road' as const, points: part.points, width }))] } : w
}
// Stand on the closest free spot, looking the same way.
function addBuilding(w: World, b: Structure, reach: number) {
  const plot = inspect(w, b) ? openPlot(w, b, reach) : b
  return plot ? { town: { ...w, buildings: [...w.buildings, plot] }, plot } : undefined
}

// A ring bridge around the pearl, a bridge ashore and two homes: small enough to leave
// the rest to the player. An older city keeps its place around the ring, which used to
// surround the palace. Turn it to the side where most of it lands on water.
export function starterTown(plots?: ZoraPlot[], spans: ZoraSpan[] = []): World {
  return inZora(() => {
    let town = emptyTown()
    const ring = Array.from({ length: 25 }, (_, i) => {
      const a = i * Math.PI / 12
      return { x: pearl.x + ringRadius * Math.sin(a), z: pearl.z + ringRadius * Math.cos(a) }
    })
    town = addRoad(town, 'ring', ring, 2)
    if (!plots?.length && !spans.length) {
      town = addRoad(town, 'shore', [ring[0], { x: 9, z: 40 }, { x: 13, z: 51 }], 2)
      for (const [i, turn] of [2.1, -2.1].entries()) {
        const r = ringRadius + 4.4, x = pearl.x + r * Math.sin(turn), z = pearl.z + r * Math.cos(turn)
        const home: Structure = { id: 'start-' + i, kind: 'shellHouse', x, z, rotation: turn + Math.PI }
        town = addBuilding(town, home, 8)?.town ?? town
      }
    } else {
      const place = (turn: number, p: Point) => ({
        x: pearl.x + p.x * Math.cos(turn) + p.z * Math.sin(turn), z: pearl.z - p.x * Math.sin(turn) + p.z * Math.cos(turn),
      })
      const marks = [...(plots ?? []).map(toLake), ...spans.flatMap(b => b.points.map(toLake))]
      const score = (turn: number) => marks.filter(p => {
        const q = place(turn, p)
        return Math.abs(q.x) < 92 && q.z > -92 && q.z < 142 && zoraGround.bank(q.x, q.z) < 0
      }).length
      const turn = [0, 1, 2, 3].map(i => i * Math.PI / 2).reduce((a, b) => score(b) > score(a) ? b : a)
      const ways: { id: string; from: Structure; to: Point }[] = []
      for (const p of plots ?? []) {
        const way = gangway(p, spans), at = place(turn, toLake(p)), to = way && place(turn, way)
        const rotation = to ? Math.atan2(to.x - at.x, to.z - at.z) : p.rotation
        const moved = addBuilding(town, { id: p.id, kind: p.kind, ...at, rotation }, 60)
        if (!moved) continue
        town = moved.town
        if (to && distance(moved.plot, at) < 6) ways.push({ id: p.id, from: moved.plot, to })
      }
      for (const b of spans) town = addRoad(town, b.id, b.points.map(p => place(turn, toLake(p))), 2)
      for (const { id, from, to } of ways) {
        const door = entrance(from, 0.64)
        if (distance(door, to) > 0.8) town = addRoad(town, 'way-' + id, [door, to], 1)
      }
    }
    return { ...town, removed: [...new Set([...buildingClearing(town, town.buildings), ...town.roads.flatMap(r => roadClearing(town, r.points, r.width))])] }
  })
}
