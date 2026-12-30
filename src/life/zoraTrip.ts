import { roadProfile, type World } from '../build/planning.ts'
import { height, zora } from '../world/field.ts'
import { crossingHeight, landingZ, ringRadius } from '../world/zoraModel.ts'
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
