import {
  bridgeSections,
  boatCount,
  distance,
  mooring,
  pier,
  transform,
  type Point,
  type Structure,
  type World,
} from '../build/planning.ts'
import { bank, channel, LIMIT, random } from '../world/field.ts'
import { routine, type Routine } from './routines.ts'

export const WATERLINE = 0.03
const afloat = (p: Point) => ({ ...p, y: WATERLINE })
const facing = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z)

function seed(id: string) {
  let hash = 7
  for (const c of id) hash = Math.imul(hash, 31) ^ c.charCodeAt(0)
  return hash
}

// Open water: deep enough, inside the map, clear of bridges and other jetties.
function navigable(w: World, p: Point, home: string) {
  if (bank(p.x, p.z) > -1.3 || Math.max(Math.abs(p.x), Math.abs(p.z)) > LIMIT - 1.5) return false
  if (bridgeSections(w).some((q) => distance(p, q) < 2.4)) return false
  return !w.buildings.some(
    (o) => o.kind === 'harbor' && o.id !== home && pier(o).some((q) => distance(p, q) < 2),
  )
}

// Each boat leaves its berth, heads out past the jetty head, then follows the
// river up- or downstream to its fishing spot. It fishes for a while and rows
// back the same way. Every boat in a harbour takes its own stretch of river.
function voyage(w: World, b: Structure, i: number): Routine<'boat'> {
  const rand = random(seed(b.id) + i * 977)
  const berth = afloat(mooring(b, i))
  const side = i % 2 ? -1 : 1
  const outward = b.rotation + Math.PI
  const route = [berth]
  // Clear the jetty head by a boat length before turning into the stream.
  const out = transform(berth, b.rotation, side * 0.4, -3.2)
  if (navigable(w, out, b.id)) route.push(afloat(out))
  const start = route.at(-1)!
  const direction = (Math.floor(i / 2) + i) % 2 ? 1 : -1
  const lane = side * (0.5 + 0.35 * Math.floor(i / 2))
  const reach = 10 + i * 6 + rand() * 6
  for (let d = 1.2; d <= reach; d += 1.2) {
    const z = start.z + direction * d
    const centre = { x: channel(z) + lane, z }
    // Ease from the jetty into mid-stream over the first few metres.
    const t = Math.min(1, d / 6)
    const p = { x: start.x + (centre.x - start.x) * t, z }
    if (!navigable(w, p, b.id)) break
    route.push(afloat(p))
  }
  const loop = routine(b.id, 'boat', route, 1.05 + rand() * 0.25, rand())
  loop.wait(5 + rand() * 4, 'rest', outward)
  for (const p of route.slice(1)) loop.walk(p)
  const last = route.at(-1)!,
    before = route.at(-2) ?? berth
  loop.wait(8 + rand() * 8, 'work', facing(before, last) + side * 1.2)
  for (let j = route.length - 2; j >= 0; j--) loop.walk(route[j])
  // Swing round alongside the jetty before tying up again.
  loop.wait(1.2, 'rest', outward)
  return loop.finish()
}

export function fleet(w: World) {
  const boats: Routine<'boat'>[] = []
  for (const b of w.buildings) {
    if (b.kind !== 'harbor') continue
    for (let i = 0; i < boatCount(b); i++) boats.push(voyage(w, b, i))
  }
  return boats
}
