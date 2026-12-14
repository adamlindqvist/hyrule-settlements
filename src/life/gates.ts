import type { Structure } from '../build/planning.ts'
import { smooth } from '../world/field.ts'
import type { sample } from './routines.ts'

type Visitor = Pick<ReturnType<typeof sample>, 'x' | 'y' | 'z' | 'activity' | 'heading'>
export type GateMotion = { progress: number; hold: number }

// Both directions share a single clearance zone. In the outer zone only open
// for movement toward the arch, so a nearby worker won't hold the gate open.
export function advanceGate(
  motion: GateMotion,
  gate: Structure,
  floor: number,
  visitors: Visitor[],
  dt: number,
) {
  const c = Math.cos(gate.rotation),
    s = Math.sin(gate.rotation)
  let approaching = false
  let nearest = Infinity
  for (const p of visitors) {
    const dx = p.x - gate.x,
      dz = p.z - gate.z
    if (p.activity === 'inside' || Math.abs(p.y - floor) > 1.35 || dx * dx + dz * dz > 12) continue
    const across = Math.abs(dx * c - dz * s)
    const along = dx * s + dz * c
    const depth = Math.abs(along)
    if (across > 1.38 || depth > 3.1) continue
    if (depth <= 1.65 || (p.activity === 'walk' && along * Math.cos(p.heading - gate.rotation) < -0.2)) {
      approaching = true
      nearest = Math.min(nearest, depth)
    }
  }
  motion.hold = approaching ? 0.45 : Math.max(0, motion.hold - dt)
  // On reload or a long frame a walker may already be inside the arch.
  const clearance = 1 - smooth(1.65, 2.95, nearest)
  motion.progress =
    motion.hold > 0
      ? Math.max(clearance, Math.min(1, motion.progress + dt / 0.66))
      : Math.max(0, motion.progress - dt / 0.95)
  return (smooth(0, 1, motion.progress) * Math.PI) / 2
}
