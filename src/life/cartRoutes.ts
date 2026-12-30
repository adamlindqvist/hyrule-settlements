import { docks, isMine, railsOf, railTop, takesOre } from '../build/goronRails.ts'
import { distance, roadProfile, type Point, type World } from '../build/planning.ts'
import { height, smooth } from '../world/field.ts'

type Track = Point & { y: number; at: number }
export type CartRoute = { key: string; length: number; duration: number; ore: 'stone' | 'iron'; pose: (time: number) => ReturnType<typeof pose> }
const speed = 2.6, load = 3.4, joint = 0.8

// Every mine whose rails lead to a forge or a mill gets a cart. Several stretches count
// as one railway where their ends meet, and the shortest chain of them wins.
export function cartRoutes(w: World): CartRoute[] {
  const rails = railsOf(w).map(r => roadProfile(r.points).map(({ x, z, deck }) => ({ x, z, y: deck ?? Math.max(0, height(x, z)) + 0.05 })))
  if (!rails.length) return []
  const stops = docks(w), routes: CartRoute[] = []
  for (const mine of stops) {
    if (!isMine(mine.building)) continue
    const queue: { end: Point; used: number[]; line: (Point & { y: number })[] }[] = [{ end: mine, used: [], line: [] }]
    const seen = new Set<string>()
    for (const { end, used, line } of queue) {
      if (line.length && stops.some(d => takesOre(d.building) && distance(d, end) < joint)) {
        routes.push(route(mine.building.id, line, mine.building.kind === 'ironMine' ? 'iron' : 'stone'))
        break
      }
      for (const [i, rail] of rails.entries()) {
        if (used.includes(i)) continue
        const ahead = distance(rail[0], end) < joint ? rail : distance(rail.at(-1)!, end) < joint ? [...rail].reverse() : undefined
        // A loop of rails leads to the same place twice.
        if (!ahead || seen.has(i + '>' + (ahead === rail))) continue
        seen.add(i + '>' + (ahead === rail))
        queue.push({ end: ahead.at(-1)!, used: [...used, i], line: [...line, ...ahead] })
      }
    }
  }
  return routes
}

function route(key: string, line: (Point & { y: number })[], ore: CartRoute['ore']): CartRoute {
  const track: Track[] = []
  for (const { x, y, z } of line) {
    const last = track.at(-1), step = last ? Math.hypot(x - last.x, y + railTop - last.y, z - last.z) : 0
    if (last && step < 0.02) continue
    track.push({ x, y: y + railTop, z, at: (last?.at ?? 0) + step })
  }
  const length = track.at(-1)!.at, travel = length / speed + 1
  const duration = 2 * (travel + load)
  return { key, length, duration, ore, pose: time => pose(track, length, travel, time % duration) }
}

// Full on the way to the forge, and empty on the way back.
function pose(track: Track[], length: number, travel: number, t: number) {
  const half = travel + load, home = t >= half, run = Math.min(1, Math.max(0, t % half - load) / travel)
  // Ease in and out of each stop.
  const ramp = Math.min(0.25, 1.6 / travel), top = 1 / (1 - ramp)
  const eased = run < ramp ? top * run * run / (2 * ramp) : run > 1 - ramp ? 1 - top * (1 - run) ** 2 / (2 * ramp) : top * (run - ramp / 2)
  const at = (home ? 1 - eased : eased) * length
  let i = 1
  while (i < track.length - 1 && track[i].at < at) i++
  const a = track[i - 1], b = track[i], f = Math.min(1, Math.max(0, (at - a.at) / (b.at - a.at)))
  // Read the slope and the heading over the length of the cart.
  const back = track[Math.max(0, i - 3)], front = track[Math.min(track.length - 1, i + 2)]
  const wait = t % half
  return {
    x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f,
    heading: Math.atan2(front.x - back.x, front.z - back.z), pitch: -Math.atan2(front.y - back.y, Math.hypot(front.x - back.x, front.z - back.z)),
    cargo: home ? 1 - smooth(0.6, 2, wait) : smooth(0.8, 2.6, wait), at, home, moving: run > 0 && run < 1,
  }
}
