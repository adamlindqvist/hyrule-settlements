import { distance, type World } from '../build/planning.ts'
import { radial, type ZoraPlot } from '../build/zoraPlots.ts'
import { zora } from '../world/field.ts'
import { ringHeight, ringRadius } from '../world/zoraModel.ts'
import { crossingStops } from './zoraTrip.ts'
import type { Fighter } from './raids.ts'

type Spot = { x: number; y: number; z: number }
export const guardsPerSpring = 3
type Guard = Fighter & {
  id: string
  state: 'patrol' | 'rally' | 'march' | 'defend' | 'return'
  angle: number
  direction: number
  delay: number
  speed: number
  next: number
  end: number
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
  f.speed = Math.max(5, f.trail.reduce((d, p, i) => d + distance(p, f.trail[i + 1] ?? f), 0) / 12)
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

  private recruit(plots?: ZoraPlot[]) {
    const old = new Map(this.warriors.map(f => [f.id, f]))
    this.plots = plots
    this.warriors = []
    for (const spring of plots ?? []) {
      if (spring.kind !== 'spring') continue
      const { x, z } = radial(spring)
      for (let i = 0; i < guardsPerSpring; i++) {
        const id = 'zora:' + spring.id + ':' + i
        const angle = Math.atan2(x, z) + (i - 1) * 0.095
        this.warriors.push(old.get(id) ?? {
          ...this.create(ring(angle)), id, angle, y: ringHeight, direction: x < 0 ? 1 : -1,
          state: 'patrol', delay: 0, speed: 0, next: 0, end: 0, trail: [], road: [],
        })
      }
    }
  }

  update(w: World, alarm: boolean, dt: number) {
    const plots = w.zoraBridge ? w.zoraPlots : undefined
    if (plots !== this.plots) this.recruit(plots)
    if (!this.warriors.length) return
    if (w.roads !== this.roads || w.buildings !== this.buildings) {
      this.roads = w.roads
      this.buildings = w.buildings
      // The visitor route is local to the rotated palace. Combat uses world coordinates.
      this.crossing = crossingStops(w)?.map(p => ({ x: zora.x - p.z, y: p.y, z: zora.z + p.x }))
    }
    const road = alarm ? this.crossing : undefined
    for (const [i, f] of this.warriors.entries()) {
      f.walking = false
      if (!f.hp) {
        if (alarm) continue
        // Fallen warriors recover at home between raids.
        f.hp = 1
        f.state = 'patrol'
        f.path = []
        f.trail = []
        f.road = []
        f.cooldown = f.retry = f.swing = 0
      }
      if (f.state === 'patrol') {
        if (!road) {
          f.angle += f.direction * dt * 1.8 / ringRadius
          if (Math.abs(f.angle) > Math.PI) f.angle -= Math.sign(f.angle) * 2 * Math.PI
          Object.assign(f, ring(f.angle))
          f.heading = f.angle + (f.direction < 0 ? Math.PI : 0)
          f.walking = true
          f.stride += dt * 1.8
          continue
        }
        f.state = 'rally'
        f.road = road
        f.next = 1
        // Leave room between ranks at the village entrance.
        f.end = road.length
        let spacing = 0
        while (f.end > 4 && spacing < i * 1.45) {
          spacing += distance(road[f.end - 1], road[f.end - 2])
          f.end--
        }
        f.delay = 3 + i * 0.28
        f.speed = Math.abs(f.angle) / 2.65
      }
      if (!road && f.state !== 'return') {
        goHome(f)
        f.delay = i * 0.24
      }
      if (f.state === 'rally') {
        // Form up across the landing and leave in a staggered column.
        // Advance the queue around the ring so later squads never cut across the water.
        const rank = Math.min(i, Math.max(0, (f.delay - 0.28) / 0.28))
        const target = (1 - rank) * 0.06 * f.direction
        const delta = target - f.angle
        const turn = Math.sign(delta) * Math.min(Math.abs(delta), Math.max(0.25, f.speed) * dt)
        f.angle += turn
        Object.assign(f, ring(f.angle))
        f.walking = Math.abs(turn) > 0.0001
        f.heading = f.walking ? f.angle + (turn < 0 ? Math.PI : 0) : -Math.PI / 2
        f.stride += Math.abs(turn) * ringRadius
        f.delay -= dt
        if (f.delay > 0) continue
        f.state = 'march'
        remember(f)
        const length = f.road.reduce((d, p, j) => d + distance(p, f.road[j - 1] ?? f), 0)
        f.speed = Math.max(5, length / 6.2)
      }
      if (f.state === 'march') {
        let budget = f.speed * dt
        while (budget > 0 && f.next < f.end) {
          const point = f.road[f.next]
          budget -= move(f, point, budget)
          if (distance(f, point) < 1e-6) {
            remember(f)
            f.next++
          }
        }
        if (f.next === f.end) f.state = 'defend'
      } else if (f.state === 'defend') {
        // Retrace the pursuit as well as the road, even after an early victory.
        if (distance(f, f.trail.at(-1)!) >= 0.45) remember(f)
      } else if (f.state === 'return') {
        f.delay -= dt
        if (f.delay > 0) continue
        let budget = f.speed * dt
        while (budget > 0 && f.trail.length) {
          const p = f.trail.at(-1)!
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
  }
}
