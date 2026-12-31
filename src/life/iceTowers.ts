import { distance, plotHeight, type Structure } from '../build/planning.ts'
import type { Raider } from './raids.ts'
import { raiderTypes } from './waves.ts'

export const iceRange = 26
export const freezeTime = 2.5
export const iceReload = 3.6
export const crystalHeight = 6.72

type Tower = { site: Structure; y: number; cooldown: number }
type IceBall = { tower: Tower; target: Raider; age: number; duration: number }

export function icePosition(shot: IceBall, age = shot.age) {
  const { tower, target, duration } = shot
  const t = Math.min(1, Math.max(0, age / duration))
  return {
    x: tower.site.x + (target.x - tower.site.x) * t,
    y: tower.y + (target.y + raiderTypes[target.kind].scale - tower.y) * t + 6 * t * (1 - t),
    z: tower.site.z + (target.z - tower.site.z) * t,
  }
}

export class IceTowers {
  towers = new Map<string, Tower>()
  shots: IceBall[] = []

  sync(buildings: Structure[]) {
    const next = new Map<string, Tower>()
    for (const site of buildings) {
      if (site.kind !== 'iceTower' && site.kind !== 'frostSpire') continue
      const old = this.towers.get(site.id)
      next.set(site.id, old?.site === site ? old :
        { site, y: plotHeight(site) + crystalHeight, cooldown: old?.cooldown ?? 0 })
    }
    this.towers = next
  }

  reset() {
    this.shots.length = 0
    for (const tower of this.towers.values()) tower.cooldown = 0
  }

  update(dt: number, enemies: Raider[], ruins: ReadonlyMap<string, number>, hit: (target: Raider) => void) {
    // Thaw even when the last tower has been removed.
    for (const t of enemies) {
      if (t.frozen) t.frozen = Math.max(0, t.frozen - dt)
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const shot = this.shots[i]
      shot.age += dt
      if (shot.age < shot.duration) continue
      this.shots.splice(i, 1)
      const t = shot.target
      if (!t.hp) continue
      t.frozen = t.kind === 'ganondorf' ? 1.2 : freezeTime
      t.walking = false
      t.swing = 0
      hit(t)
    }
    for (const [id, tower] of this.towers) {
      tower.cooldown = Math.max(0, tower.cooldown - dt)
      if (tower.cooldown > 0 || ruins.has(id)) continue
      let nearest = iceRange
      let target: Raider | undefined
      for (const t of enemies) {
        if (!t.hp || t.gateDelay || t.frozen || this.shots.some(s => s.target === t)) continue
        const d = distance(tower.site, t)
        if (d <= nearest) {
          nearest = d
          target = t
        }
      }
      if (!target) continue
      this.shots.push({ tower, target, age: 0, duration: .42 + nearest * .022 })
      tower.cooldown = iceReload
    }
  }
}
