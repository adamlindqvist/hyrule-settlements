import { distance, type Point, type World } from '../build/planning.ts'
import { radial, type ZoraPlot } from '../build/zoraPlots.ts'
import { deckAt, route } from './walking.ts'
import { height, LIMIT, zora } from '../world/field.ts'
import { ringHeight, ringRadius } from '../world/zoraModel.ts'
import { crossingStops } from './zoraTrip.ts'
import type { Fighter } from './raids.ts'

type Spot = { x: number; y: number; z: number }
export const guardsPerSpring = 3
const runSpeed = 4.6, returnSpeed = 3.6, columnGap = 2.25
type Guard = Fighter & {
  id: string
  state: 'patrol' | 'rally' | 'march' | 'defend' | 'return'
  angle: number
  progress: number
  next: number
  trail: Spot[]
  road: Spot[]
}

function ring(angle: number) {
  return { x: zora.x - ringRadius * Math.cos(angle), y: ringHeight, z: zora.z + ringRadius * Math.sin(angle) }
}

function move(f: Guard, p: Spot, budget: number) {
  const length = distance(f, p)
  if (!length) return 0
  const step = Math.min(budget, length)
  f.heading = Math.atan2(p.x - f.x, p.z - f.z)
  f.x += (p.x - f.x) * (step / length)
  f.z += (p.z - f.z) * (step / length)
  f.y += (p.y - f.y) * (step / length)
  f.stride += step
  f.walking = true
  return step
}

function remember(f: Guard) {
  f.trail.push({ x: f.x, y: f.y, z: f.z })
}

function goHome(f: Guard) {
  f.state = 'return'
  f.path = []
  f.swing = 0
  f.cooldown = 0
  f.retry = 0
}

// Hyrule shows only the stone bridge and a distant palace, not the ring. Unroll
// the ring along that bridge there, so a patrol walks out from the palace and the
// distance to the entrance stays the same. Out of sight inside the palace beyond that.
const palaceDoor = 36
export function bridgePose(f: Pick<Guard, 'state' | 'angle' | 'x' | 'y' | 'z' | 'heading'>) {
  if (f.state !== 'patrol' && f.state !== 'rally') return { x: f.x, y: f.y, z: f.z, heading: f.heading }
  const away = Math.abs(f.angle) * ringRadius
  if (away > palaceDoor) return
  const side = Math.sign(f.angle)
  return {
    x: zora.x - ringRadius + away, y: ringHeight, z: zora.z + side * Math.min(0.6, away * 0.3),
    heading: f.state === 'patrol' && f.angle >= 0 ? Math.PI / 2 : -Math.PI / 2,
  }
}

export class ZoraGuard {
  warriors: Guard[] = []
  private plots?: ZoraPlot[]
  private roads?: World['roads']
  private buildings?: World['buildings']
  private crossing?: Spot[]

  private create: (point: Spot) => Fighter
  constructor(create: (point: Spot) => Fighter) {
    this.create = create
  }

  // Keep the landing clear when several warriors recover together.
  private freeAngle(start: number, except?: Guard) {
    const slots = Math.floor(2 * Math.PI * ringRadius / columnGap)
    for (let i = 0; i < slots; i++) {
      const angle = start + i * 2 * Math.PI / slots
      const p = ring(angle)
      if (!this.warriors.some(f => f !== except && distance(f, p) < 1.65))
        return Math.atan2(Math.sin(angle), Math.cos(angle))
    }
    return start
  }

  private recruit(plots?: ZoraPlot[]) {
    const old = new Map(this.warriors.map(f => [f.id, f]))
    this.plots = plots
    this.warriors = []
    for (const spring of plots ?? []) {
      if (spring.kind !== 'spring') continue
      const { x, z } = radial(spring)
      for (let i = 0; i < guardsPerSpring; i++) {
        const id = 'zora:' + spring.id + ':' + i
        const existing = old.get(id)
        if (existing) {
          this.warriors.push(existing)
          continue
        }
        const angle = this.freeAngle(Math.atan2(x, z) + (i - 1) * 0.095)
        this.warriors.push({
          ...this.create(ring(angle)), id, angle, y: ringHeight, progress: 0,
          state: 'patrol', next: 0, trail: [], road: [],
        })
      }
    }
  }

  // Check the proposed step, not just the current position. Always let a
  // warrior move away from a neighbour, even if they started too close.
  blocked(f: Fighter, to: Point, step: number, gap = 1.25) {
    const d = distance(f, to)
    if (!d) return false
    const scale = Math.min(1, step / d)
    const x = f.x + (to.x - f.x) * scale, z = f.z + (to.z - f.z) * scale
    return this.warriors.some(other => {
      if (other === f || !other.hp) return false
      const next = (other.x - x) ** 2 + (other.z - z) ** 2
      return next < gap * gap && next < (other.x - f.x) ** 2 + (other.z - f.z) ** 2
    })
  }

  // Pursuits can cross one another. If two warriors meet head-on, find a
  // clear path to an earlier point of the trail rather than pushing through.
  private rejoin(w: World, f: Guard) {
    if (f.x > LIMIT) return
    const allies = this.warriors.filter(g => g !== f && g.hp && distance(f, g) < 6)
    let i = f.trail.length - 1
    while (i > 3 && distance(f, f.trail[i]) < 5) i--
    if (i <= 2 || distance(f, f.trail[i]) < 0.7) return
    const path = route(w, f, f.trail[i], false, 0.7, false,
      p => allies.some(g => distance(g, p) < 1.35))
    if (!path.length) return
    f.trail.length = i + 1
    for (const p of path.reverse()) {
      f.trail.push({ ...p, y: (deckAt(w, p) ?? height(p.x, p.z)) + 0.04 })
    }
  }

  update(w: World, alarm: boolean, dt: number) {
    const plots = w.zoraPlots
    if (plots !== this.plots) this.recruit(plots)
    if (!this.warriors.length) return
    if (w.roads !== this.roads || w.buildings !== this.buildings) {
      this.roads = w.roads
      this.buildings = w.buildings
      // The visitor route is local to the rotated palace. Combat uses world coordinates.
      this.crossing = crossingStops(w)?.map(p => ({ x: zora.x - p.z, y: p.y, z: zora.z + p.x }))
    }
    const road = alarm ? this.crossing : undefined
    for (const f of this.warriors) {
      f.walking = false
      if (alarm && !f.hp) continue
      if (!f.hp) {
        f.hp = 1
        f.state = 'patrol'
        f.angle = this.freeAngle(f.angle, f)
        Object.assign(f, ring(f.angle))
        f.path = []
        f.trail = []
        f.road = []
        f.cooldown = f.retry = f.swing = 0
      }
      if (f.state === 'patrol') {
        if (!road) {
          const angle = f.angle + dt * 1.8 / ringRadius
          if (this.blocked(f, ring(angle), dt * 1.8, 1.65)) continue
          f.angle = angle > Math.PI ? angle - 2 * Math.PI : angle
          Object.assign(f, ring(f.angle))
          f.heading = f.angle
          f.walking = true
          f.stride += dt * 1.8
          continue
        }
        f.state = 'rally'
        f.road = road
        f.next = 1
        f.progress = -Math.abs(f.angle) * ringRadius
      }
      if (!road && f.state !== 'return') goHome(f)
      if (f.state === 'defend') {
        if (distance(f, f.trail.at(-1)!) >= 0.45) remember(f)
      } else if (f.state === 'return') {
        let budget = returnSpeed * dt
        while (budget > 0 && f.trail.length) {
          const p = f.trail.at(-1)!
          if (this.blocked(f, p, budget)) {
            f.retry += dt
            if (f.retry > 0.6) {
              this.rejoin(w, f)
              f.retry = 0
            }
            break
          }
          f.retry = 0
          budget -= move(f, p, budget)
          if (distance(f, p) < 1e-6) f.trail.pop()
        }
        if (!f.trail.length) {
          f.state = 'patrol'
          f.hp = 1
          f.road = []
        }
      }
    }
    if (!road) return

    // Signed distance from the entrance lets the two sides of the ring
    // merge into one column. The closest warrior gets the right of way.
    const column = this.warriors.filter(f => f.state === 'rally' || f.state === 'march')
    column.sort((a, b) => b.progress - a.progress)
    let limit = Infinity
    for (const f of column) {
      let budget = Math.min(runSpeed * dt, Math.max(0, limit - f.progress))
      if (f.state === 'rally') {
        const step = Math.min(budget, -f.progress)
        f.progress += step
        budget -= step
        const side = Math.sign(f.angle)
        f.angle = -side * f.progress / ringRadius
        Object.assign(f, ring(f.angle))
        f.heading = f.angle + (side > 0 ? Math.PI : 0)
        f.stride += step
        f.walking = step > 0
        if (f.progress >= 0) {
          f.state = 'march'
          remember(f)
        }
      }
      while (budget > 0 && f.state === 'march') {
        const point = f.road[f.next]
        if (this.blocked(f, point, budget)) {
          // Join the fight from the back of the line if the entrance is busy.
          if (f.next >= 3 && distance(f, f.road.at(-1)!) < 8) f.state = 'defend'
          break
        }
        const step = move(f, point, budget)
        budget -= step
        f.progress += step
        if (distance(f, point) < 1e-6) {
          remember(f)
          if (++f.next === f.road.length) f.state = 'defend'
        }
      }
      limit = f.progress - columnGap
    }
  }
}
