import { hasGangway, radial, type ZoraPlot } from '../build/zoraPlots.ts'
import { random, seaDistance, smooth, zoraSea } from '../world/field.ts'
import { spanPiers } from '../world/zoraModel.ts'
import {
  islands, islandRadius, islets, lagoons, lakeWalks, ringRadius, seaZ, toLake, toWorld, type ZoraSpan,
} from '../world/zoraWalks.ts'
import { routine, type Routine } from './routines.ts'
import { commute } from './zoraTrip.ts'

type Point = { x: number; z: number }
type Circle = Point & { radius: number }
const tau = 2 * Math.PI
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

// Everything that stands in the water, in the palace's coordinates.
const fixed: Circle[] = [
  { x: 0, z: -7.8, radius: 9 }, { x: 0, z: 10.5, radius: 8.6 },
  ...[-1, 1].map(side => ({ x: side * 15, z: -7.8, radius: 1.5 })),
  ...[26, 36].map(z => ({ x: 0, z, radius: 1.8 })),
  ...Array.from({ length: 16 }, (_, i) => ({
    x: ringRadius * Math.sin(i * tau / 16), z: ringRadius * Math.cos(i * tau / 16), radius: 1.8,
  })),
  ...islands.map(i => ({ x: i.x, z: i.z, radius: islandRadius * 1.32 })),
  ...islets.map(i => ({ x: i.x, z: i.z, radius: i.radius * 1.32 })),
  ...lagoons.map(l => ({ x: l.x, z: l.z, radius: l.radius * 1.12 })),
]

// A chart of the open water for one swimmer or boat. `clearance` is half its width.
const step = 2.5, columns = 80, rows = 80
export function chart(plots: ZoraPlot[], spans: ZoraSpan[] | undefined, clearance: number) {
  const walks = lakeWalks(spans)
  const circles = [...fixed, ...plots.map(p => ({ ...toLake(p), radius: 1.9 })), ...(spans ?? []).flatMap(b => {
    const { line, meets, gap } = walks.course(b.id)!
    const { landings, lamps } = spanPiers(line, meets, gap)
    return [...landings, ...lamps].map(({ x, z }) => ({ x, z, radius: 1.8 }))
  })]
  const open = (p: Point, skip?: Circle[]) => {
    const w = toWorld(p)
    return seaDistance(w.x, w.z) < zoraSea.radius - 7 - clearance &&
      circles.every(c => skip?.includes(c) || distance(c, p) >= c.radius + clearance)
  }
  const at = (i: number): Point => ({ x: (i % columns - columns / 2) * step, z: seaZ + (Math.floor(i / columns) - rows / 2) * step })
  const free = Array.from({ length: columns * rows }, (_, i) => open(at(i)))
  function clear(a: Point, b: Point, skip: Circle[]) {
    const dx = b.x - a.x, dz = b.z - a.z, square = dx * dx + dz * dz || 1
    return circles.every(c => {
      if (skip.includes(c)) return true
      const t = Math.min(1, Math.max(0, ((c.x - a.x) * dx + (c.z - a.z) * dz) / square))
      return Math.hypot(a.x + t * dx - c.x, a.z + t * dz - c.z) >= c.radius + clearance
    })
  }
  function nearestFree(p: Point) {
    let best = -1, gap = 20
    for (let i = 0; i < free.length; i++) if (free[i]) {
      const d = distance(at(i), p)
      if (d < gap) {
        gap = d
        best = i
      }
    }
    return best
  }
  // The way around whatever lies between two places. Leave the circle a trip starts or ends in.
  function route(from: Point, to: Point): Point[] | undefined {
    const skip = circles.filter(c => Math.min(distance(c, from), distance(c, to)) < c.radius + clearance)
    if (clear(from, to, skip)) return [from, to]
    const start = nearestFree(from), goal = nearestFree(to)
    if (start < 0 || goal < 0) return
    const parent = new Int32Array(free.length).fill(-1), queue = [goal]
    parent[goal] = goal
    for (let head = 0; head < queue.length && parent[start] < 0; head++) {
      const i = queue[head], column = i % columns
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const j = i + dx + dz * columns
        if (column + dx < 0 || column + dx >= columns || j < 0 || j >= free.length || !free[j] || parent[j] >= 0) continue
        if (dx && dz && !(free[i + dx] && free[i + dz * columns])) continue
        parent[j] = i
        queue.push(j)
      }
    }
    if (parent[start] < 0) return
    const trail = [at(start)]
    for (let i = start; i !== goal;) trail.push(at(i = parent[i]))
    trail.push(to)
    // Pull the trail tight, one long stroke at a time.
    const path = [from]
    for (let i = -1; i < trail.length - 1;) {
      let next = i + 1
      for (let j = trail.length - 1; j > next; j--) if (clear(path.at(-1)!, trail[j], skip)) next = j
      path.push(trail[i = next])
    }
    return path
  }
  return { open, route }
}

export type Trip = { duration: number; swim?: boolean; pose: (progress: number) => Point & { y: number; heading: number } }

const swimSpeed = 2.3
// Swim between the submerged doors of two platforms. `progress` counts seconds
// after arrival, as in commute. Swimmers dive at either end.
export function swimTrip(path: Point[]): Trip {
  const at = [0]
  for (let i = 1; i < path.length; i++) at.push(at[i - 1] + distance(path[i - 1], path[i]))
  const length = at.at(-1)!
  const place = (d: number) => {
    let i = 1
    while (i < path.length - 1 && at[i] < d) i++
    const t = Math.min(1, Math.max(0, (d - at[i - 1]) / (at[i] - at[i - 1] || 1)))
    return { x: path[i - 1].x + t * (path[i].x - path[i - 1].x), z: path[i - 1].z + t * (path[i].z - path[i - 1].z) }
  }
  const duration = length / swimSpeed
  return { duration, swim: true, pose(progress) {
    const d = Math.min(length, Math.max(0, duration + progress) * swimSpeed)
    // Look a little ahead and behind to round off the corners.
    const a = place(Math.max(0, d - 0.9)), b = place(Math.min(length, d + 0.9))
    const depth = 1 - smooth(1.6, 3.8, Math.min(d, length - d))
    return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: -0.24 - 2.2 * depth, heading: Math.atan2(b.x - a.x, b.z - a.z) }
  } }
}

const workplaces = ['fishPool', 'crystalSpire', 'fishMarket', 'boatHouse']
const residents: Partial<Record<ZoraPlot['kind'], number>> = { shellHouse: 1, villa: 2 }
export const isHome = (kind: ZoraPlot['kind']) => !!residents[kind]

// Everyone with a home on the lake has somewhere to go. They walk if they can,
// but one in three prefers the water, and so does whoever shares a villa.
export function errands(plots: ZoraPlot[] = [], spans?: ZoraSpan[]) {
  const homes = plots.flatMap(home => Array.from({ length: residents[home.kind] ?? 0 }, (_, i) => ({ home, second: i > 0 })))
  if (!homes.length) return []
  const walks = lakeWalks(spans), water = chart(plots, spans, 0.6)
  const work = plots.filter(p => workplaces.includes(p.kind))
  return homes.map(({ home, second }, i): { out: Trip; back: Trip } | undefined => {
    const nearby = plots.filter(p => p !== home).sort((a, b) => distance(a, home) - distance(b, home))
    const goal = work[i] ?? nearby[second ? 1 : 0] ?? nearby[0]
    if (!goal) return
    if (!second && i % 3 !== 2) {
      const out: Trip = commute(home, goal, walks)
      if (Number.isFinite(out.duration)) return { out, back: commute(goal, home, walks) }
    }
    const path = water.route(toLake(home), toLake(goal))
    return path && { out: swimTrip(path), back: swimTrip([...path].reverse()) }
  })
}

function seed(id: string) {
  let hash = 11
  for (const c of id) hash = Math.imul(hash, 31) ^ c.charCodeAt(0)
  return hash
}

// One boat per boat house, in world coordinates. It visits two or three quiet
// spots, casts a line at each and ties up at home in between.
export function fishers(plots: ZoraPlot[] = [], spans?: ZoraSpan[]) {
  const houses = plots.filter(p => p.kind === 'boatHouse')
  if (!houses.length) return []
  const water = chart(plots, spans, 1.5), sites = plots.map(toLake), taken: Point[] = []
  const boats: Routine<'boat'>[] = []
  for (const house of houses) {
    const rand = random(seed(house.id)), site = radial(house, lakeWalks(spans))
    const center = toLake(house)
    // Moor on the side away from the gangway, just outside the deck.
    const away = (hasGangway(site) ? site.facing : 0) + Math.PI
    const berth = [0, 1, -1, 2, -2, 3, -3, 4].map(i => {
      const a = away + i * Math.PI / 4
      return { x: center.x + 5.1 * Math.sin(a), z: center.z + 5.1 * Math.cos(a), a }
    }).find(p => water.open(p))
    if (!berth) continue
    const stops: Point[] = [berth]
    const legs: Point[][] = []
    for (let i = 0; i < 60 && stops.length < 4; i++) {
      const a = berth.a + (rand() - 0.5) * 4.4, r = 11 + rand() * 20
      const spot = { x: center.x + r * Math.sin(a), z: center.z + r * Math.cos(a) }
      if (!water.open(spot) || [...stops, ...taken].some(p => distance(p, spot) < 7) ||
        sites.some(p => distance(p, spot) < 8.5)) continue
      const leg = water.route(stops.at(-1)!, spot)
      if (!leg) continue
      legs.push(leg)
      stops.push(spot)
    }
    const home = stops.length > 1 && water.route(stops.at(-1)!, berth)
    if (!home) continue
    taken.push(...stops)
    const float = (p: Point) => ({ ...toWorld(p), y: 0 })
    const moored = berth.a
    const loop = routine(house.id, 'boat', [float(berth)], 1.35 + rand() * 0.3, rand())
    loop.wait(7 + rand() * 4, 'rest', moored)
    for (const leg of legs) {
      for (const p of leg.slice(1)) loop.walk(float(p))
      loop.wait(9 + rand() * 7, 'work', rand() * tau)
    }
    for (const p of home.slice(1)) loop.walk(float(p))
    boats.push(loop.finish())
  }
  return boats
}

