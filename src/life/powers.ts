import { Vector3, type Camera } from 'three'
import { raiderTypes } from './waves.ts'
import type { Raider } from './raids.ts'

export const recharge = { lightning: 2, fireball: 4 }
export type Power = keyof typeof recharge
export const flight = 0.42
export const blastRadius = 4.5

// Measure in screen pixels so a finger can hit even a distant runner.
// Use the full body line, including the much taller boss.
export function pickMonster(raiders: Raider[], camera: Camera, width: number, height: number, x: number, y: number) {
  let best = 72
  let target: Raider | undefined
  for (const t of raiders) {
    if (!t.hp || t.gateDelay) continue
    const feet = new Vector3(t.x, t.y, t.z).project(camera)
    const head = new Vector3(t.x, t.y + raiderTypes[t.kind].scale * 2, t.z).project(camera)
    if (feet.z > 1 || feet.z < -1 || head.z > 1 || head.z < -1) continue
    const ax = (feet.x + 1) * width / 2, ay = (1 - feet.y) * height / 2
    const dx = (head.x - feet.x) * width / 2, dy = (feet.y - head.y) * height / 2
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
    const px = ax + k * dx, py = ay + k * dy
    if (px < 0 || px > width || py < 0 || py > height) continue
    const d = Math.hypot(x - px, y - py)
    if (d < best) {
      best = d
      target = t
    }
  }
  return target
}
