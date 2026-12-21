import { distance, entrance, path, roadRadius, type Point, type Road, type World } from '../build/planning.ts'
import { LIMIT, zora } from './field.ts'

type Stop = Point & { road: Road; index: number }
type Link = { entry: Stop; previous?: Stop }

// A clipped stroke can finish one sample short of the boundary. Match the
// whole width of the stone landing, including an off-centre approach.
function landingIndex(road: Road) {
  const reach = roadRadius(road.width) + 0.26
  return path(road.points).findIndex(p =>
    Math.hypot(LIMIT - p.x, Math.max(0, Math.abs(p.z - zora.z) - 1.65)) <= reach)
}

export function zoraHint(world: World, draft: Road[]) {
  if (world.zoraBridge || draft.length <= world.roads.length) return ''
  if (zoraRoute({ roads: draft, buildings: world.buildings })) return 'Bekräfta för att återuppbygga bron till Zora Domain'
  if (draft.slice(world.roads.length).some(road => landingIndex(road) >= 0))
    return 'Brofästet är nått. Anslut vägen till en entré i byn.'
  return ''
}

function trace(links: Map<Road, Link>, last: Stop) {
  const route: Stop[] = []
  let end: Stop | undefined = last
  while (end) {
    const link: Link = links.get(end.road)!
    const points = path(end.road.points)
    const dir = end.index < link.entry.index ? 1 : -1
    for (let i = end.index; ; i += dir) {
      route.push({ ...points[i], road: end.road, index: i })
      if (i === link.entry.index) break
    }
    end = link.previous
  }
  return route.reverse()
}

// Traverse the confirmed roads from the landing. Use the same sampled curves
// and widths as the drawn surface, so junctions also work mid-stroke.
export function zoraRoute({ roads, buildings }: Pick<World, 'roads' | 'buildings'>) {
  const links = new Map<Road, Link>()
  for (const road of roads) {
    const line = path(road.points)
    const index = landingIndex(road)
    if (index >= 0) links.set(road, { entry: { ...line[index], road, index } })
  }
  if (!links.size) return
  const doors = buildings
    .filter(b => b.kind !== 'wall' && b.kind !== 'gate' && b.kind !== 'tower')
    .map(b => entrance(b))
  if (!doors.length) return

  // One cell is wider than two adjacent lanes of the widest road.
  const cells = new Map<number, Stop[]>()
  const key = (p: Point) => Math.floor(p.x / 3) * 128 + Math.floor(p.z / 3)
  for (const road of roads) {
    if (links.has(road)) continue
    path(road.points).forEach((p, index) => {
      const bucket = cells.get(key(p)) ?? []
      bucket.push({ ...p, road, index })
      cells.set(key(p), bucket)
    })
  }
  // Map iteration includes roads added at junctions, in breadth-first order.
  for (const [road, { entry }] of links) {
    const line = path(road.points), radius = roadRadius(road.width)
    for (let step = 0; step < line.length; step++) {
      for (const index of step ? [entry.index - step, entry.index + step] : [entry.index]) {
        const p = line[index]
        if (!p) continue
        if (doors.some(door => distance(p, door) <= radius + 0.65))
          return trace(links, { ...p, road, index })
        const cell = key(p)
        for (const dx of [-128, 0, 128]) for (const dz of [-1, 0, 1]) {
          const bucket = cells.get(cell + dx + dz)
          if (!bucket) continue
          for (const q of bucket) {
            if (links.has(q.road) || distance(p, q) > radius + roadRadius(q.road.width) + 0.015) continue
            links.set(q.road, { entry: q, previous: { ...p, road, index } })
          }
        }
      }
    }
  }
}

export function restoreZora(world: World): World {
  if (world.zoraBridge || !zoraRoute(world)) return world
  return { ...world, zoraBridge: true }
}
