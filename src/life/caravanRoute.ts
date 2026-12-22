import { distance, type World } from '../build/planning.ts'
import { lerp, smooth, zora } from '../world/field.ts'
import { crossingStops } from './zoraTrip.ts'

const speed = 3.2, spacing = 3.9, stop = 5
type Stop = { x: number; y: number; z: number; at: number }

// Only the market is a destination. Other village doorsteps along the way
// should not end this trip, even if they are the closest ones to the bridge.
export function caravanRoute(world: World, resources = false) {
  if (!world.zoraBridge || world.zoraBridgeBroken) return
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

  // Roll gently into and out of a stop, keeping the same cruising speed.
  const ramp = 0.6
  const travel = (length - spacing - 3.6) / speed + ramp
  const half = travel + stop
  function pose(seconds: number, index: number) {
    const t = seconds % half
    const homeward = seconds % (2 * half) >= half
    const run = Math.max(0, t - stop)
    const edge = Math.min(run, travel - run, ramp)
    const progress = run < ramp ? run * run / (2 * ramp)
      : run > travel - ramp ? travel - ramp - edge * edge / (2 * ramp) : run - ramp / 2
    const stride = speed * (homeward ? travel - ramp - progress : progress)
    const at = 1.8 + (1 - index) * spacing + stride
    const p = position(at), a = position(at - 0.65), b = position(at + 0.65)
    const heading = Math.atan2(b.x - a.x, b.z - a.z)
    const pitch = -Math.atan2(b.y - a.y, distance(a, b))
    const wood = homeward === (t >= 2.3)
    const load = 1 - smooth(1.3, 2.3, t) + smooth(2.3, 3.3, t)
    const merchant = changeEnds(t - index * 0.36, homeward, stride, edge / ramp)
    return { ...p, heading, pitch, wood, load, moving: run > 0, stride, homeward, merchant }
  }
  return { half, pose }
}

// The axle stays put. Release one handle, follow a rounded path around
// the wheel, then face the other handle before taking hold.
function changeEnds(t: number, homeward: boolean, stride: number, pace: number) {
  const sign = homeward ? 1 : -1
  const u = Math.min(1, Math.max(0, (t - 1) / 2.7))
  const a = u * Math.PI
  const x = 1.32 * Math.sin(a)
  const z = -1.6 * Math.cos(a)
  const tangent = Math.atan2(1.32 * Math.cos(a), 1.6 * Math.sin(a))
  const facing = lerp(tangent * smooth(0.55, 1.1, t), -Math.PI, smooth(3.6, 4.15, t))
  const grip = 1 - smooth(0.25, 0.7, t) + smooth(4, 4.45, t)
  const beat = pace * Math.sin(stride * 3.1) + Math.sin(u * Math.PI * 5) * Math.sin(a)
  return { x: sign * x, z: sign * z, heading: facing + (homeward ? 0 : Math.PI), grip, beat }
}
