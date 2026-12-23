import { deckHeight, radial, type ZoraPlot } from '../build/zoraPlots.ts'
import { roadProfile, type World } from '../build/planning.ts'
import { height, lerp, zora } from '../world/field.ts'
import { crossingHeight, landingZ, ringHeight, ringRadius } from '../world/zoraModel.ts'
import { along, walkwayRoute } from '../world/zoraWalks.ts'
import { zoraRoute } from '../world/zoraRoad.ts'
import { routine } from './routines.ts'

// Use the city's local coordinates for the whole outing, including the
// village streets. Local +Z points west and local +X points south.
export function crossingStops(world: Pick<World, 'buildings' | 'roads'>) {
  const route = zoraRoute(world)
  if (!route) return
  const stops = [ringRadius, 24.15, landingZ].map(z => ({ x: 0, y: crossingHeight(z) + 0.06, z }))
  for (const { x, z, road, index } of route) {
    const { deck } = roadProfile(road.points, road.width)[index]
    stops.push({ x: z - zora.z, z: zora.x - x, y: (deck ?? height(x, z)) + 0.06 })
  }
  return stops
}

export function zoraTrip(world: Pick<World, 'buildings' | 'roads'>) {
  const stops = crossingStops(world)
  if (!stops) return
  const trip = routine('zora', 'visitor', stops, 2.25, 0)
  for (const p of stops.slice(1)) trip.walk(p)
  trip.wait(4, 'rest', 0)
  for (let i = stops.length - 2; i >= 0; i--) trip.walk(stops[i])
  trip.wait(3, 'rest', Math.PI)
  return trip.finish()
}

// Residents visit the buildings for atmosphere only.
const speed = 3.2
// Follow both gangways and the shortest way along the bridges, in palace-local space.
export function commute(home: ZoraPlot, workplace: ZoraPlot) {
  const a = radial(home), b = radial(workplace)
  const { legs, length } = walkwayRoute(a.walkway, b.walkway)
  const leave = a.distance - 3, arrive = b.distance - 3
  const duration = (leave + length + arrive) / speed
  function gangway({ x, z, walkway, distance, facing }: typeof a, d: number, heading: number) {
    const t = d / distance
    return { x: lerp(x, walkway.x, t), z: lerp(z, walkway.z, t), y: deckHeight, heading: facing + heading }
  }
  function pose(progress: number) {
    let d = Math.max(0, duration + progress) * speed
    if (progress >= 0) return gangway(b, 3, Math.PI)
    if (d < leave) return gangway(a, 3 + d, 0)
    d -= leave
    for (const { edge, from, to } of legs) {
      const reach = Math.abs(to - from)
      if (d < reach) {
        const dir = Math.sign(to - from), { x, z, heading } = along(edge, from + dir * d)
        return { x, z, y: ringHeight, heading: heading + (dir < 0 ? Math.PI : 0) }
      }
      d -= reach
    }
    return gangway(b, b.distance - Math.min(d, arrive), Math.PI)
  }
  return { duration, pose }
}
