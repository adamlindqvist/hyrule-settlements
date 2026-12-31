import { distance, type Point, type World } from '../build/planning.ts'
import { height } from '../world/field.ts'
import { roadNet } from './lakeTraffic.ts'
import { deckAt, route } from './walking.ts'

type Spot = Point & { y: number }
// The way between two places: along the roads, or over open ground. Drop the small steps
// of the search wherever the walk stays straight.
export function journeys(w: World) {
  const net = roadNet(w)
  const stand = (p: Point): Spot => ({ x: p.x, z: p.z, y: (deckAt(w, p) ?? height(p.x, p.z)) + 0.04 })
  return (from: Point, to: Point, reach = 45): Spot[] | undefined => {
    let line = net(from, to)
    if (!line) {
      if (distance(from, to) > reach) return
      const walk = route(w, from, to, false, 1.3)
      if (!walk.length) return
      line = [from, ...walk, to]
    }
    return line.filter((p, i, all) => {
      const a = all[i - 1], b = all[i + 1]
      return !a || !b || i % 4 === 0 || Math.abs((p.x - a.x) * (b.z - p.z) - (p.z - a.z) * (b.x - p.x)) > 0.01
    }).map(stand)
  }
}
