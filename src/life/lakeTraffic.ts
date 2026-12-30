import { bridgeSections, contains, distance, footprint, isFort, overWater, pierLevel, plotHeight, roadProfile, transform, type Point, type Structure, type World } from '../build/planning.ts'
import { fieldEdge, height, LIMIT, random, SOUTH } from '../world/field.ts'
import { arch, columns, pearl, shoreGap, stacks } from '../world/zoraLand.ts'
import { platform } from '../build/goronFort.ts'
import { route } from './walking.ts'
import { routine, type Routine } from './routines.ts'

const tau = 2 * Math.PI
type Circle = Point & { radius: number }
type Spot = Point & { y: number }
const landmarks: Circle[] = [
  ...stacks.map(([x, z, , width]) => ({ x, z, radius: width * 1.3 })), ...columns.map(({ x, z }) => ({ x, z, radius: 1.1 })),
  ...[-1, 1].map(side => ({ x: arch.x + side * arch.half, z: arch.z, radius: 4 })),
]

// A chart of the open water for one swimmer or boat. `clearance` is half its width.
// Swimmers pass under the bridges, but a boat has to go around.
const step = 2.5, across = 2 * LIMIT / step + 1, rows = (LIMIT + SOUTH) / step + 1
export function chart(w: World, clearance: number, boat = false) {
  const circles = [...landmarks, ...w.buildings.filter(b => b.kind !== 'wall' && overWater(b)).map(b => ({ x: b.x, z: b.z, radius: footprint(b).width * (boat ? 0.5 : 0.27) }))]
  // Walls stand on arches, which only a boat is too tall for.
  const walls = boat ? w.buildings.filter(b => b.kind === 'wall') : []
  const decks = boat ? bridgeSections(w).filter((_, i) => i % 3 === 0) : []
  const open = (p: Point) => fieldEdge(p.x, p.z) < -2 && shoreGap(p.x, p.z) < -0.7 - clearance &&
    circles.every(c => distance(c, p) >= c.radius + clearance) && decks.every(d => distance(d, p) >= d.radius + clearance) &&
    !walls.some(b => contains(b, p, clearance))
  const at = (i: number): Point => ({ x: i % across * step - LIMIT, z: Math.floor(i / across) * step - LIMIT })
  const free = Array.from({ length: across * rows }, (_, i) => open(at(i)))
  function clear(a: Point, b: Point) {
    const n = Math.ceil(distance(a, b) / 1.2)
    for (let i = 1; i < n; i++) if (!open({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n })) return false
    return true
  }
  function nearestFree(p: Point) {
    let best = -1, gap = 12
    for (let i = 0; i < free.length; i++) if (free[i]) {
      const d = distance(at(i), p)
      if (d < gap) [gap, best] = [d, i]
    }
    return best
  }
  // The way around whatever lies between two places.
  function course(from: Point, to: Point): Point[] | undefined {
    if (clear(from, to)) return [from, to]
    const start = nearestFree(from), goal = nearestFree(to)
    if (start < 0 || goal < 0) return
    const parent = new Int32Array(free.length).fill(-1), queue = [goal]
    parent[goal] = goal
    for (let head = 0; head < queue.length && parent[start] < 0; head++) {
      const i = queue[head], column = i % across
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const j = i + dx + dz * across
        if (column + dx < 0 || column + dx >= across || j < 0 || j >= free.length || !free[j] || parent[j] >= 0) continue
        if (dx && dz && !(free[i + dx] && free[i + dz * across])) continue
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
      for (let j = Math.min(trail.length - 1, i + 14); j > next; j--) if (clear(path.at(-1)!, trail[j])) next = j
      path.push(trail[i = next])
    }
    return path
  }
  return { open, course }
}

const stand = (x: number, z: number): Spot => ({ x, z, y: (pierLevel(x, z) ?? height(x, z)) + 0.04 })
const front = (b: Structure, out = 0.9): Point => transform(b, b.rotation, 0, footprint(b).depth / 2 + out)

// Every road and bridge as one net. Roads join wherever they touch.
export function roadNet(w: World) {
  const nodes: Point[] = [], links: number[][] = []
  for (const r of w.roads) {
    const line = roadProfile(r.points, r.width), first = nodes.length
    for (let i = 0; i < line.length; i += 4) nodes.push(line[i])
    if ((line.length - 1) % 4) nodes.push(line.at(-1)!)
    for (let i = first; i < nodes.length; i++) links[i] = [i - 1, i + 1].filter(j => j >= first && j < nodes.length)
  }
  const cells = new Map<string, number[]>(), key = (p: Point, i = 0, j = 0) => (Math.floor(p.x / 2) + i) + ',' + (Math.floor(p.z / 2) + j)
  for (const [i, p] of nodes.entries()) cells.set(key(p), [...cells.get(key(p)) ?? [], i])
  const around = (p: Point) => [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(j => cells.get(key(p, i, j)) ?? []))
  for (const [i, p] of nodes.entries()) for (const j of around(p)) if (j !== i && !links[i].includes(j) && distance(nodes[j], p) < 1.7) links[i].push(j)
  const nearest = (p: Point) => around(p).filter(i => distance(nodes[i], p) < 2.4).sort((i, j) => distance(nodes[i], p) - distance(nodes[j], p))[0]
  return (from: Point, to: Point): Point[] | undefined => {
    const start = nearest(from), goal = nearest(to)
    if (start === undefined || goal === undefined) return
    const cost = new Map([[start, 0]]), came = new Map<number, number>(), open = new Set([start])
    while (open.size) {
      let i = -1, least = Infinity
      for (const k of open) if (cost.get(k)! < least) [least, i] = [cost.get(k)!, k]
      open.delete(i)
      if (i === goal) break
      for (const j of links[i]) {
        const c = least + distance(nodes[i], nodes[j])
        if (c < (cost.get(j) ?? Infinity)) {
          cost.set(j, c)
          came.set(j, i)
          open.add(j)
        }
      }
    }
    if (!cost.has(goal)) return
    const path = [to]
    for (let i: number | undefined = goal; i !== undefined; i = came.get(i)) path.push(nodes[i])
    return [...path, from].reverse()
  }
}

function seed(id: string) {
  let hash = 11
  for (const c of id) hash = Math.imul(hash, 31) ^ c.charCodeAt(0)
  return hash
}

// Lookouts and spear warriors have the roles that the raids know them by.
type Folk = Routine<'folk' | 'archer' | 'knight'> & { swim?: boolean; armed?: boolean }
const workplaces = ['fishPool', 'crystalSpire', 'fishMarket', 'boatHouse']
const households: Partial<Record<Structure['kind'], number>> = { shellHouse: 1, villa: 2 }

// Everyone with a home has somewhere to go: to work, or else to a neighbour. They follow
// the roads, cross open ground, or swim. A few people are always at the pearl.
export function lakeFolk(w: World): Folk[] {
  const folk: Folk[] = []
  const court = (turn: number, r: number) => stand(pearl.x + r * Math.sin(turn), pearl.z + r * Math.cos(turn))
  for (const [i, turn] of [0.6, 1.5, 3.9].entries()) {
    const visitor = routine('pearl-' + i, 'folk', [court(turn, 5.2)], 1.2, i * 0.3)
    visitor.wait(9, 'rest', turn + Math.PI)
    for (let k = 1; k <= 8; k++) visitor.walk(court(turn + k * tau / 8, 5.2 + i * 0.9))
    visitor.walk(court(turn, 5.2))
    folk.push(visitor.finish())
  }
  const water = chart(w, 0.5), net = roadNet(w), swims: Folk[] = []
  for (let i = 0; i < 4; i++) {
    const at = (k: number): Point => ({ x: pearl.x + 28 * Math.sin(i * tau / 4 + k), z: pearl.z + 28 * Math.cos(i * tau / 4 + k) })
    const lap = Array.from({ length: 25 }, (_, k) => at(k * tau / 24)).filter(water.open)
    if (lap.length < 4) continue
    // Swim along the arc of open water and back again.
    const run = lap.slice(0, 1 + Math.max(3, lap.findIndex((p, k) => k > 0 && distance(p, lap[k - 1]) > 9) - 1))
    if (run.some((p, k) => k > 0 && distance(p, run[k - 1]) > 9)) continue
    const swimmer = routine('swimmer-' + i, 'folk', [{ ...run[0], y: 0 }], 2.1, i * 0.23)
    for (const p of [...run.slice(1), ...run.slice(0, -1).reverse()]) swimmer.walk({ ...p, y: 0 })
    swims.push({ ...swimmer.finish(), swim: true })
  }
  const work = w.buildings.filter(b => workplaces.includes(b.kind))
  let worker = 0
  for (const home of w.buildings) for (let i = 0; i < (households[home.kind] ?? 0); i++) {
    const rand = random(seed(home.id + i)), door = front(home), near = w.buildings.filter(b => b !== home && !isFort(b.kind)).sort((a, b) => distance(a, home) - distance(b, home))
    const goals = [...new Set([work[worker++ % Math.max(1, work.length)], near[i], ...near.slice(0, 3)])].filter(b => b && distance(b, home) < 110)
    const wet = (p: Point) => shoreGap(p.x, p.z) < -0.4
    let done = false
    for (const goal of goals) {
      const place = front(goal), byRoad = net(door, place) ?? (distance(door, place) < 45 && !wet(door) && !wet(place)
        ? (path => path.length ? [door, ...path, place] : undefined)(route(w, door, place, false, 1.3)) : undefined)
      const course = byRoad ? undefined : wet(door) && wet(place) ? water.course(door, place) : undefined
      const path = byRoad ?? course
      if (!path) continue
      const spot = (p: Point) => course ? { ...p, y: 0 } : stand(p.x, p.z)
      const trip = routine(home.id, 'folk', [spot(path[0])], course ? 2.2 : 1.7 + rand() * 0.4, rand())
      trip.wait(5 + rand() * 6, course ? 'inside' : 'rest', home.rotation)
      for (const p of path.slice(1)) trip.walk(spot(p))
      trip.wait(9 + rand() * 6, course ? 'inside' : 'work', goal.rotation + Math.PI)
      for (const p of path.slice(0, -1).reverse()) trip.walk(spot(p))
      ;(course ? swims : folk).push({ ...trip.finish(), ...course && { swim: true } })
      done = true
      break
    }
    if (done) continue
    // Nobody to visit yet. Enjoy the view from the doorstep.
    const [x, z] = [-1.4 + i * 2.8, footprint(home).depth / 2 - 0.55], p = transform(home, home.rotation, x, z)
    const rest = routine(home.id, 'folk', [{ ...p, y: plotHeight(home) + 0.04 }], 1, 0)
    rest.wait(20, 'rest', home.rotation)
    folk.push(rest.finish())
  }
  // A lookout on every tower turns from one side to the other.
  for (const b of w.buildings) if (b.kind === 'tower') {
    const post = transform(b, b.rotation, 0.3, 0.3)
    const lookout = routine<Folk['role']>(b.id, 'archer', [{ ...post, y: plotHeight(b) + platform + 0.02 }], 1, seed(b.id) % 7 / 7)
    for (const turn of [-1.1, 0, 1.1, 0]) lookout.wait(6, 'watch', b.rotation + turn)
    folk.push({ ...lookout.finish(), armed: true })
  }
  // Three spear warriors stand guard around every holy spring.
  for (const b of w.buildings) if (b.kind === 'spring') for (let i = 0; i < 3; i++) {
    const r = footprint(b).width / 2 - 0.32, at = (k: number) => ({ x: b.x + r * Math.sin(k), z: b.z + r * Math.cos(k), y: plotHeight(b) + 0.04 })
    const guard = routine<Folk['role']>(b.id, 'knight', [at(i * tau / 3)], 1.1, 0)
    for (let k = 0; k < 24; k++) {
      if (k % 8 === 0) guard.wait(5, 'watch', i * tau / 3 + k * tau / 24)
      guard.walk(at(i * tau / 3 + (k + 1) * tau / 24))
    }
    folk.push({ ...guard.finish(), armed: true })
  }
  return [...folk, ...swims]
}

// One boat per boat house. It visits two or three quiet spots, casts a line at each and
// ties up at home in between. A boat house far from the water has none.
export function fishers(w: World) {
  const houses = w.buildings.filter(b => b.kind === 'boatHouse')
  if (!houses.length) return []
  const water = chart(w, 1.4, true), taken: Point[] = [], boats: Routine<'boat'>[] = []
  for (const house of houses) {
    const rand = random(seed(house.id))
    let berth: Point & { a: number } | undefined
    // Moor beside the house, preferably on the side away from its door.
    for (const reach of [5.4, 7, 9]) for (const i of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const a = house.rotation + Math.PI + i * Math.PI / 4, p = { x: house.x + reach * Math.sin(a), z: house.z + reach * Math.cos(a), a }
      if (!berth && water.open(p)) berth = p
    }
    if (!berth) continue
    const stops: Point[] = [berth], legs: Point[][] = []
    for (let i = 0; i < 90 && stops.length < 4; i++) {
      const a = berth.a + (rand() - 0.5) * 5, r = 10 + rand() * 22
      const spot = { x: house.x + r * Math.sin(a), z: house.z + r * Math.cos(a) }
      if (!water.open(spot) || [...stops, ...taken].some(p => distance(p, spot) < 7)) continue
      const leg = water.course(stops.at(-1)!, spot)
      if (!leg) continue
      legs.push(leg)
      stops.push(spot)
    }
    const home = stops.length > 1 && water.course(stops.at(-1)!, berth)
    if (!home) continue
    taken.push(...stops)
    const float = (p: Point) => ({ x: p.x, z: p.z, y: 0 })
    const loop = routine(house.id, 'boat', [float(berth)], 1.35 + rand() * 0.3, rand())
    loop.wait(7 + rand() * 4, 'rest', berth.a)
    for (const leg of legs) {
      for (const p of leg.slice(1)) loop.walk(float(p))
      loop.wait(9 + rand() * 7, 'work', rand() * tau)
    }
    for (const p of home.slice(1)) loop.walk(float(p))
    boats.push(loop.finish())
  }
  return boats
}
