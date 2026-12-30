import { bridgeSections, contains, distance, walkable, type Point, type World } from '../build/planning.ts'
import { bank, currentGround, fieldEdge } from '../world/field.ts'

export function deckAt(w: World, p: Point) {
  let nearest = Infinity
  let deck: number | undefined
  for (const section of bridgeSections(w)) {
    const d = distance(p, section)
    if (d < nearest && d <= section.radius) {
      nearest = d
      deck = section.deck
    }
  }
  return deck
}

function passable(w: World, p: Point, owner: string) {
  return bank(p.x, p.z) <= 0.5 ? deckAt(w, p) !== undefined : walkable(w, p, owner)
}
// Those who swim or float go under the walls of a town on the water, but around its houses.
function navigable(w: World, p: Point, owner: string) {
  if (bank(p.x, p.z) > 0.5) return false
  const ground = currentGround()
  return !ground || (fieldEdge(p.x, p.z) < -1 && !ground.fixtures.some(f => distance(p, f) < f.road + 0.4) &&
    !w.buildings.some(b => b.id !== owner && b.kind !== 'wall' && b.kind !== 'gate' && contains(b, p, 0.3)))
}

// Short, bounded searches on the same terrain and footprint checks as village walks.
// Raiders stop at the first occupied plot. Only villagers can pass through gates.
export function route(w: World, start: Point, goal: Point, raid: boolean, range = 1.15, ford = false,
  occupied?: (p: Point) => boolean, owner = '') {
  const clear = (p: Point) => passable(w, p, owner) || (ford && navigable(w, p, owner))
  type Node = Point & { previous?: Node; score: number }
  const open: Node[] = [{ x: start.x, z: start.z, score: 0 }]
  const seen = new Set<number>()
  for (let count = 0; open.length && count < 800; count++) {
    let best = 0
    for (let i = 1; i < open.length; i++) if (open[i].score < open[best].score) best = i
    const node = open[best]
    open[best] = open[open.length - 1]
    open.pop()
    if (raid ? w.buildings.some((b) => contains(b, node, 1.05)) : distance(node, goal) < range) {
      const path: Point[] = []
      for (let n = node; n.previous; n = n.previous) path.push({ x: n.x, z: n.z })
      return path.reverse()
    }
    for (let i = 0; i < 8; i++) {
      const dx = Math.round(Math.cos((i * Math.PI) / 4)) * 0.6
      const dz = Math.round(Math.sin((i * Math.PI) / 4)) * 0.6
      const x = node.x + dx,
        z = node.z + dz
      const key = Math.round(x * 2) * 1000 + Math.round(z * 2)
      if (seen.has(key)) continue
      seen.add(key)
      const p = { x, z }
      if (occupied?.(p) || !clear(p) || !clear({ x: x - dx / 2, z: z - dz / 2 })) continue
      open.push({ x, z, previous: node, score: distance(p, goal) })
    }
  }
  return []
}
