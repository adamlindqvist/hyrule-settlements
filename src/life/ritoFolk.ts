import { platform } from '../build/goronFort.ts'
import { bridgeSections, contains, distance, footprint, isFort, plotHeight, transform, walkable, type Point, type Structure, type World } from '../build/planning.ts'
import { height, lerp, random } from '../world/field.ts'
import { roof } from '../view.ts'
import { mill } from '../world/ritoLand.ts'
import { journeys } from './journeys.ts'
import { routine, type Routine } from './routines.ts'
import type { Look } from './ritoFigures.ts'

type Bird = Routine & { courier?: boolean; look: Look }
const villagers: Look[] = ['lagoon', 'mint', 'slate', 'rose', 'eagle', 'indigo']
function resident(id: string, index: number) {
  let hash = 0
  for (const c of id) hash = (hash * 31 + c.charCodeAt(0)) >>> 0
  return villagers[(hash + index) % villagers.length]
}
const households: Partial<Record<Structure['kind'], number>> = { nestHome: 1, loftHome: 2, windHall: 3 }
const door = (b: Structure, offset = 0) => transform(b, b.rotation, offset, footprint(b).depth / 2 + 0.75)

type Spot = Point & { y: number }
type Flight = (from: Spot, to: Spot, courier?: boolean) => Spot[]

// Take off from one doorstep and land on another. The birds clear every roof, bridge and
// crag on the way, and start to climb well before they reach it.
const climb = 1.5
function airspace(w: World): Flight {
  const plots = w.buildings.map(b => ({ b, top: plotHeight(b) + roof[b.kind] + 1.2, reach: Math.hypot(footprint(b).width, footprint(b).depth) / 2 + 1.5 }))
  const decks = bridgeSections(w).filter((_, i) => i % 5 === 0)
  function floor(p: Point) {
    let y = Math.max(0, height(p.x, p.z)) + 2.6
    for (const { b, top, reach } of plots) if (top > y && distance(b, p) < reach && contains(b, p, 1.3)) y = top
    for (const d of decks) if (d.deck + 3.4 > y && distance(d, p) < 2.4) y = d.deck + 3.4
    return y
  }
  return (from, to, courier) => {
    const span = distance(from, to), count = Math.max(8, Math.ceil(span / 1.2)), gap = span / count
    const line = Array.from({ length: count + 1 }, (_, i): Spot => {
      // Clockwise arcs separate those who fly in opposite directions.
      const t = i / count, wave = Math.sin(t * Math.PI), arc = wave * 0.095
      const p = { x: lerp(from.x, to.x, t) + (to.z - from.z) * arc, z: lerp(from.z, to.z, t) - (to.x - from.x) * arc }
      const lift = Math.min(courier ? 15 : 6, span * (courier ? 0.4 : 0.16)) * wave ** 0.7
      return { ...p, y: Math.max(floor(p) + (courier ? 2 * wave : 0), lerp(from.y, to.y, t) + lift) }
    })
    for (let i = 1; i <= count; i++) line[i].y = Math.max(line[i].y, line[i - 1].y - climb * gap)
    for (let i = count - 1; i >= 0; i--) line[i].y = Math.max(line[i].y, line[i + 1].y - climb * gap)
    // The first and last wingbeats go almost straight up and down.
    return [from, { ...line[1], x: lerp(from.x, line[1].x, 0.4), z: lerp(from.z, line[1].z, 0.4) }, ...line.slice(2, -2),
      { ...line[count - 1], x: lerp(to.x, line[count - 1].x, 0.4), z: lerp(to.z, line[count - 1].z, 0.4) }, to]
  }
}

// Couriers cross high above the treetops to the next post, even over a gorge.
function delivery(home: Structure, posts: Structure[], flight: Flight) {
  const perch = (b: Structure) => ({ ...transform(b, b.rotation, 0, 2.12), y: plotHeight(b) + 4.65 })
  const a = perch(home)
  const next = posts.filter(b => b !== home).sort((a, b) => distance(a, home) - distance(b, home))[0]
  const end = next ? perch(next) : { x: mill.x + 5.5, z: mill.z - 1, y: 4 }
  const trip = routine(home.id, 'carrier', [a], 6, 0)
  trip.wait(4, 'rest', home.rotation)
  for (const p of flight(a, end, true).slice(1)) trip.fly(p, 7)
  trip.wait(3, 'work', next?.rotation ?? 0)
  for (const p of flight(end, a, true).slice(1)) trip.fly(p, 7)
  return { ...trip.finish(), courier: true, look: 'macaw' as const }
}

export function ritoFolk(w: World): Bird[] {
  const birds: Bird[] = [], walk = journeys(w), flight = airspace(w), rand = random(6267)
  const taken = new Set<string>()
  const doorstep = (b: Structure, offset: number) => {
    const p = door(b, offset)
    return walkable(w, p, b.id) ? p : door(b)
  }
  // Let visitors stop along the whole front, and further out when it fills up,
  // instead of stacking in the doorway.
  const visit = (b: Structure) => {
    const spread = b.kind === 'skyMarket' ? [-2.52, -1.26, 0, 1.26, 2.52] : [-1.1, 0, 1.1]
    for (const out of [0, 1.1, 2.2]) for (const offset of spread) {
      const p = transform(b, b.rotation, offset, footprint(b).depth / 2 + 0.75 + out)
      if (taken.has(p.x + ',' + p.z) || !walkable(w, p, b.id)) continue
      taken.add(p.x + ',' + p.z)
      return p
    }
    return door(b)
  }
  const posts = w.buildings.filter(b => b.kind === 'postRoost')
  for (const b of w.buildings) {
    const at = (u: number, v: number, dy = 0.18) => ({ ...transform(b, b.rotation, u, v), y: plotHeight(b) + dy })
    if (b.kind === 'postRoost') birds.push(delivery(b, posts, flight))
    if (b.kind === 'tower') {
      const lookout = routine(b.id, 'archer', [at(0, 0.45, platform + 0.05)], 1, rand())
      for (const turn of [-1, 0, 1, 0]) lookout.wait(4, 'watch', b.rotation + turn)
      birds.push({ ...lookout.finish(), look: 'indigo' })
    }
    if (b.kind === 'wingHall') for (const s of [-1, 1]) {
      const guard = routine(b.id, 'knight', [at(s * 1.4, 2)], 1.15, rand())
      guard.wait(4, 'watch', b.rotation)
      guard.walk(at(s * 0.5, 2.4))
      guard.wait(4, 'watch', b.rotation)
      guard.walk(at(s * 1.4, 2))
      birds.push({ ...guard.finish(), look: 'eagle' })
    }
    if (b.kind === 'skyMarket' || b.kind === 'grainMill' || b.kind === 'fletcher' || b.kind === 'herbLodge') {
      const keeper = routine(b.id, 'merchant', [b.kind === 'skyMarket' ? at(-1.5, -0.5) : at(0, footprint(b).depth / 2 - 0.25)], 1, rand())
      keeper.wait(6, 'work', b.rotation)
      keeper.wait(4, 'rest', b.rotation - 0.7)
      birds.push({ ...keeper.finish(), look: b.kind === 'herbLodge' ? 'mint' : resident(b.id, 0) })
    }
    const size = households[b.kind]
    if (!size) continue
    const neighbours = w.buildings.filter(g => g !== b && !isFort(g.kind)).sort((a, c) => distance(a, b) - distance(c, b))
    const market = neighbours.find(g => g.kind === 'skyMarket')
    for (let i = 0; i < size; i++) {
      const goal = (i === 0 && market) || neighbours[i % neighbours.length]
      const offset = (i - (size - 1) / 2) * 1.19
      const step = doorstep(b, offset), from = { ...step, y: height(step.x, step.z) + 0.04 }
      const porch = { ...transform(b, b.rotation, offset, footprint(b).depth / 2 - 0.3), y: plotHeight(b) + 0.18 }
      const trip = routine(b.id, 'local', [goal ? from : porch], 1.8, rand(), i === 1 ? 0.76 : 1)
      trip.wait(5 + rand() * 4, 'rest', b.rotation)
      if (goal) {
        const spot = visit(goal)
        const to = { ...spot, y: height(spot.x, spot.z) + 0.04 }
        // Fly one way and stroll the other, over the bridges. Without a path, fly both ways.
        const path = walk(from, to), stroll = path && [from, ...path.slice(1, -1), to]
        const out = stroll && i % 2 ? stroll : undefined, back = stroll && !out ? [...stroll].reverse() : undefined
        if (out) for (const p of out.slice(1)) trip.walk(p)
        else for (const p of flight(from, to).slice(1)) trip.fly(p, 5)
        trip.wait(7, 'work', goal.rotation + Math.PI)
        if (back) for (const p of back.slice(1)) trip.walk(p)
        else for (const p of flight(to, from).slice(1)) trip.fly(p, 5)
      }
      birds.push({ ...trip.finish(), look: resident(b.id, i) })
    }
  }
  return birds
}
