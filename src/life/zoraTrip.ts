import { deckHeight, radial, type ZoraPlot } from '../build/zoraPlots.ts'
import { roadProfile, type World } from '../build/planning.ts'
import { height, zora } from '../world/field.ts'
import { crossingHeight, landingZ, ringHeight, ringRadius } from '../world/zoraModel.ts'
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
function access(plot: ZoraPlot) {
  const { x, z, radius } = radial(plot)
  const side = Math.sign(radius - ringRadius)
  const length = Math.abs(radius - ringRadius) - 3
  return { angle: Math.atan2(x, z), side, length }
}

function spot(angle: number, radius: number, y: number, heading: number) {
  return { x: Math.sin(angle) * radius, z: Math.cos(angle) * radius, y, heading }
}

// Follow both gangways and the shorter arc of the ring, in palace-local space.
export function commute(home: ZoraPlot, workplace: ZoraPlot) {
  const a = access(home), b = access(workplace)
  const delta = b.angle - a.angle
  const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
  const arc = Math.abs(turn) * ringRadius
  const duration = (a.length + arc + b.length) / speed
  function pose(progress: number) {
    const d = Math.max(0, duration + progress) * speed
    if (progress >= 0)
      return spot(b.angle, ringRadius + b.side * b.length, deckHeight, b.angle + (b.side < 0 ? Math.PI : 0))
    if (d < a.length)
      return spot(a.angle, ringRadius + a.side * (a.length - d), deckHeight, a.angle + (a.side > 0 ? Math.PI : 0))
    if (d < a.length + arc) {
      const angle = a.angle + turn * (d - a.length) / arc
      return spot(angle, ringRadius, ringHeight, angle + Math.sign(turn) * Math.PI / 2)
    }
    return spot(b.angle, ringRadius + b.side * (d - a.length - arc), deckHeight, b.angle + (b.side < 0 ? Math.PI : 0))
  }
  return { duration, pose }
}
