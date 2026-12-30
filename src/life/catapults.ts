import { distance, plotHeight, transform, type Point, type Structure } from '../build/planning.ts'
import { smooth } from '../world/field.ts'
import type { Raider } from './raids.ts'

export const pivot = 1.96
export const cup = { y: .76, z: -1.61 }
export const restAngle = .26
const releaseAngle = .78
const releaseTime = .44
const reloadTime = 3.8
export const range = 32
export const impactRadius = 3.5

type Spot = Point & { y: number }
export type Shot = { from: Spot; to: Spot; age: number; duration: number; target: Raider }
type Engine = { site: Structure; floor: number; yaw: number; cycle: number; target?: Raider }

export function armAngle(cycle: number) {
  if (cycle < 0) return restAngle
  if (cycle < .26) return restAngle - .21 * smooth(0, .26, cycle)
  if (cycle < releaseTime) return .05 + (releaseAngle - .05) * ((cycle - .26) / .18) ** 2
  if (cycle < .65) return releaseAngle + .91 * (1 - ((.65 - cycle) / .21) ** 2)
  return 1.69 + (restAngle - 1.69) * smooth(.9, 2.85, cycle)
}

export function loadScale(cycle: number) {
  if (cycle < releaseTime) return 1
  return smooth(2.85, 3.32, cycle)
}

// Rotate the cup about the same axle as the mesh before releasing the stone.
export function releasePoint(site: Point, floor: number, yaw: number) {
  const c = Math.cos(releaseAngle), s = Math.sin(releaseAngle)
  return { ...transform(site, yaw, 0, cup.y * s + cup.z * c), y: floor + pivot + cup.y * c - cup.z * s }
}

// The end of the barrel on top of a cannon tower.
export const barrel = { y: 6.55, z: 2.1 }
export const muzzle = (site: Point, floor: number, yaw: number) => ({ ...transform(site, yaw, 0, barrel.z), y: floor + barrel.y })
// How far the barrel has jumped back after a shot.
export const recoil = (cycle: number) => cycle < releaseTime ? 0 : 1 - smooth(releaseTime, 1.5, cycle)

export function stonePosition(shot: Shot, age = shot.age) {
  const { from, to, duration } = shot
  const t = Math.min(1, age / duration)
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t + 16 * age * Math.max(0, duration - age),
    z: from.z + (to.z - from.z) * t,
  }
}

export class Catapults {
  engines = new Map<string, Engine>()
  shots: Shot[] = []

  reset() {
    this.shots.length = 0
    for (const engine of this.engines.values()) {
      engine.yaw = engine.site.rotation
      engine.cycle = -1
      engine.target = undefined
    }
  }

  sync(buildings: Structure[]) {
    const next = new Map<string, Engine>()
    for (const site of buildings) {
      if (site.kind !== 'catapult' && site.kind !== 'cannonTower') continue
      const old = this.engines.get(site.id)
      next.set(site.id, old?.site === site ? old :
        { site, floor: plotHeight(site), yaw: site.rotation, cycle: -1 })
    }
    this.engines = next
  }

  update(dt: number, enemies: Raider[], ruined: (id: string) => boolean, impact: (p: Spot) => void) {
    // Released stones keep flying even if their launcher collapses.
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const shot = this.shots[i]
      shot.age += dt
      if (shot.age >= shot.duration) {
        this.shots.splice(i, 1)
        impact(shot.to)
      }
    }
    const claimed = new Set(this.shots.map(s => s.target))
    for (const engine of this.engines.values()) if (engine.target) claimed.add(engine.target)
    for (const [id, engine] of this.engines) {
      const { site } = engine
      if (ruined(id)) {
        engine.target = undefined
        engine.cycle = -1
        continue
      }
      if (engine.cycle >= releaseTime) {
        engine.cycle += dt
        if (engine.cycle >= reloadTime) engine.cycle = -1
        continue
      }
      if (!engine.target?.hp || !enemies.includes(engine.target) || distance(site, engine.target) > range) {
        engine.cycle = -1
        engine.target = undefined
        let best = Infinity
        for (const t of enemies) {
          if (!t.hp || t.gateDelay) continue
          const d = distance(site, t)
          if (d > range) continue
          // Prefer an unclaimed target when several engines defend the same gate.
          const score = d + (claimed.has(t) ? range : 0)
          if (score < best) {
            engine.target = t
            best = score
          }
        }
      }
      const target = engine.target
      if (target) claimed.add(target)
      const heading = target ? Math.atan2(target.x - site.x, target.z - site.z) : site.rotation
      const turn = heading - engine.yaw
      const angle = Math.atan2(Math.sin(turn), Math.cos(turn))
      const step = dt * 4.2
      engine.yaw += Math.max(-step, Math.min(step, angle))
      if (!target || (engine.cycle < 0 && Math.abs(angle) > step)) continue
      engine.cycle = Math.max(0, engine.cycle) + dt
      if (engine.cycle < releaseTime) continue
      const from = site.kind === 'cannonTower' ? muzzle(site, engine.floor, engine.yaw) : releasePoint(site, engine.floor, engine.yaw)
      const duration = .88 + distance(from, target) * .026
      // Lead moving enemies slightly. Once released, the shot cannot steer.
      const lead = target.walking ? Math.min(1.7, duration * 1.15) : 0
      const to = { ...transform(target, target.heading, 0, lead), y: target.y + .45 }
      this.shots.push({ from, to,
        age: engine.cycle - releaseTime, duration, target })
      engine.target = undefined
    }
  }
}
