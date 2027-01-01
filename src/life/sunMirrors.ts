import { distance, plotHeight, type Point, type Structure } from '../build/planning.ts'
import type { Raider } from './raids.ts'
import { raiderTypes } from './waves.ts'

export const mirrorRange = 25
export const mirrorHeight = 7.7, watchHeight = 7.45
const pulse = 0.25, power = 0.24, polished = 0.38, turning = 2.6

type Mirror = { site: Structure; y: number; yaw: number; heat: number; target?: Raider; lit: boolean }

// A mirror tower gathers the sun on one raider at a time. The beam cannot miss, but the
// mirror has to turn before it can strike the next one. The eye on Ganondorf's tower
// burns in the same way.
export class SunMirrors {
  towers = new Map<string, Mirror>()

  sync(buildings: Structure[]) {
    const next = new Map<string, Mirror>()
    for (const site of buildings) {
      if (site.kind !== 'mirrorTower' && site.kind !== 'eyeTower') continue
      const old = this.towers.get(site.id)
      next.set(site.id, old?.site === site ? old : { site, y: plotHeight(site) + (site.kind === 'eyeTower' ? watchHeight : mirrorHeight), yaw: site.rotation, heat: 0, lit: false })
    }
    this.towers = next
  }

  reset() {
    for (const tower of this.towers.values()) {
      tower.target = undefined
      tower.lit = false
      tower.heat = 0
    }
  }

  // A glassworks in the town keeps the mirrors polished.
  update(dt: number, enemies: Raider[], ruined: (id: string) => boolean, bright: boolean, hit: (target: Raider, damage: number) => void) {
    const open = (t: Raider, p: Point) => t.hp > 0 && !t.gateDelay && distance(t, p) <= mirrorRange
    for (const [id, tower] of this.towers) {
      if (ruined(id)) {
        tower.target = undefined
        tower.lit = false
        continue
      }
      if (!tower.target || !enemies.includes(tower.target) || !open(tower.target, tower.site)) {
        tower.target = undefined
        let near = Infinity
        for (const t of enemies) {
          // Spread the beams over the attackers while there are enough of them.
          const taken = [...this.towers.values()].some(o => o !== tower && o.target === t)
          const d = distance(t, tower.site) + (taken ? mirrorRange : 0)
          if (open(t, tower.site) && d < near) [tower.target, near] = [t, d]
        }
      }
      const { target, site } = tower
      const turn = (target ? Math.atan2(target.x - site.x, target.z - site.z) : site.rotation) - tower.yaw
      const angle = Math.atan2(Math.sin(turn), Math.cos(turn)), step = turning * dt
      tower.yaw += Math.max(-step, Math.min(step, angle))
      tower.lit = !!target && Math.abs(angle) <= step + 0.05
      if (!tower.lit || !target) continue
      tower.heat += dt
      while (tower.heat >= pulse && target.hp) {
        tower.heat -= pulse
        hit(target, pulse * (bright ? polished : power))
      }
    }
  }
}

// Where the beam starts and ends.
export function beam({ site, y, yaw, target }: Mirror) {
  if (!target) return
  return { from: { x: site.x + 0.85 * Math.sin(yaw), y, z: site.z + 0.85 * Math.cos(yaw) }, to: { x: target.x, y: target.y + 0.7 * raiderTypes[target.kind].scale, z: target.z } }
}
