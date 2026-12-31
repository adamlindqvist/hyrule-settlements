import { platform } from '../build/goronFort.ts'
import { distance, footprint, isFort, plotHeight, transform, walkable, type Structure, type World } from '../build/planning.ts'
import { height, lerp, random, smooth } from '../world/field.ts'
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

// Couriers climb above the treetops and glide to the next post, even across a gorge.
function delivery(home: Structure, posts: Structure[]) {
  const perch = (b: Structure) => ({ ...transform(b, b.rotation, 0, 2.12), y: plotHeight(b) + 4.65 })
  const a = perch(home)
  const next = posts.filter(b => b !== home).sort((a, b) => distance(a, home) - distance(b, home))[0]
  const end = next ? perch(next) : { x: mill.x + 5.5, z: mill.z - 1, y: 4 }
  const trip = routine(home.id, 'carrier', [a], 6, 0)
  const count = Math.max(12, Math.ceil(distance(a, end) / 2))
  const path = Array.from({ length: count + 1 }, (_, i) => {
    // Clockwise arcs separate couriers flying in opposite directions.
    const t = i / count, arc = Math.sin(t * Math.PI) * 0.095
    const x = lerp(a.x, end.x, t) + (end.z - a.z) * arc
    const z = lerp(a.z, end.z, t) - (end.x - a.x) * arc
    const lift = Math.sin(t * Math.PI) ** 0.6
    const clearance = 15 + 5 * (1 - smooth(8, 24, distance({ x, z }, mill)))
    return { x, z, y: lerp(lerp(a.y, end.y, t), height(x, z) + clearance, lift) }
  })
  trip.wait(4, 'rest', home.rotation)
  for (const p of path.slice(1)) trip.walk(p)
  trip.wait(3, 'work', next?.rotation ?? 0)
  for (const p of path.slice(0, -1).reverse()) trip.walk(p)
  return { ...trip.finish(), courier: true, look: 'macaw' as const }
}

export function ritoFolk(w: World): Bird[] {
  const birds: Bird[] = [], walk = journeys(w), rand = random(6267)
  const visitors = new Map<string, number>()
  const doorstep = (b: Structure, offset: number) => {
    const p = door(b, offset)
    return walkable(w, p, b.id) ? p : door(b)
  }
  const posts = w.buildings.filter(b => b.kind === 'postRoost')
  for (const b of w.buildings) {
    const at = (u: number, v: number, dy = 0.18) => ({ ...transform(b, b.rotation, u, v), y: plotHeight(b) + dy })
    if (b.kind === 'postRoost') birds.push(delivery(b, posts))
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
      const from = doorstep(b, offset)
      // Let customers stop along the whole counter instead of stacking at its centre.
      const slot = visitors.get(goal?.id) ?? 0
      const marketVisit = goal?.kind === 'skyMarket'
      const to = goal && doorstep(goal, marketVisit ? (slot % 5 - 2) * 1.26 : (slot % 3 - 1) * 1.1)
      let path = to && walk(from, to)
      let destination = goal
      if (path) visitors.set(goal.id, slot + 1)
      else if (marketVisit && neighbours[0] !== goal) {
        destination = neighbours[0]
        path = walk(from, door(destination))
      }
      const trip = routine(b.id, 'local', [path?.[0] ?? at(offset, footprint(b).depth / 2 - 0.3)], 1.8, rand(), i === 1 ? 0.76 : 1)
      trip.wait(5 + rand() * 4, 'rest', b.rotation)
      if (path) {
        for (const p of path.slice(1)) trip.walk(p)
        trip.wait(7, 'work', destination.rotation + Math.PI)
        for (const p of path.slice(0, -1).reverse()) trip.walk(p)
      }
      birds.push({ ...trip.finish(), look: resident(b.id, i) })
    }
  }
  return birds
}
