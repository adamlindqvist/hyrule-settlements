import { distance, type World } from '../build/planning.ts'
import { lerp, smooth, zora } from '../world/field.ts'
import { crossingStops } from './zoraTrip.ts'

const speed = 3.2, spacing = 3.9, stop = 5
type Stop = { x: number; y: number; z: number; at: number }

// Only the market is a destination. Other village doorsteps along the way
// should not end this trip, even if they are the closest ones to the bridge.
export function caravanRoute(world: World, resources = false) {
  if (!world.zoraBridge) return
  const buildings = world.buildings.filter(b =>
    b.kind === 'market' && !(resources && world.damage?.[b.id] === 1))
  if (!buildings.length) return
  const stops = crossingStops({ roads: world.roads, buildings })
  if (!stops) return
  const line: Stop[] = []
  let length = 0
  for (const p of stops) {
    const point = { x: zora.x - p.z, y: p.y, z: zora.z + p.x }
    const last = line.at(-1)
    if (last) {
      const d = distance(last, point)
      if (d < 0.001) continue
      length += d
    }
    line.push({ ...point, at: length })
  }
  function position(at: number) {
    let lo = 0, hi = line.length - 1
    while (hi > lo + 1) {
      const mid = (lo + hi) >> 1
      if (line[mid].at < at) lo = mid
      else hi = mid
    }
    const a = line[lo], b = line[hi]
    const t = (at - a.at) / (b.at - a.at)
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) }
  }

  // Both carts turn in place at the same time. The rear cart leads on the
  // way home, keeping the column on the road even on the narrow bridge.
  const travel = (length - spacing - 3.6) / speed
  const half = travel + stop
  function pose(seconds: number, index: number) {
    const t = seconds % half
    const homeward = seconds % (2 * half) >= half
    const turn = smooth(0.9, 3.7, t)
    const moving = t >= stop
    const run = Math.max(0, t - stop)
    const at = 1.8 + (1 - index) * spacing + speed * (homeward ? travel - run : run)
    const p = position(at), a = position(at - 0.65), b = position(at + 0.65)
    const angle = Math.PI * (turn + (homeward ? 0 : -1))
    const heading = Math.atan2(b.x - a.x, b.z - a.z) + angle
    const pitch = -Math.atan2(b.y - a.y, distance(a, b)) * Math.cos(angle)
    const wood = homeward === (t >= 2.3)
    const load = 1 - smooth(1.3, 2.3, t) + smooth(2.3, 3.3, t)
    return { ...p, heading, pitch, wood, load, moving, stride: speed * (run + (homeward ? travel : 0)) }
  }
  return { half, pose }
}
