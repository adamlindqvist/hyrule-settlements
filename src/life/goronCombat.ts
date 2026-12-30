import { smooth } from '../world/field.ts'
import type { Fighter } from './raids.ts'

// Seconds relative to impact. The hit effect and damage land at zero.
export function hammerPose(time: number, phase: number, fighter?: Pick<Fighter, 'swing' | 'contactIn'>) {
  // A single practice blow, with time to settle back into guard.
  const beat = fighter
    ? fighter.swing > 0 ? 0.32 - fighter.swing : -(fighter.contactIn ?? Infinity)
    : time % 4.8 - 1
  const raised = smooth(-0.46, -0.15, beat) * (1 - smooth(-0.15, 0, beat))
  const impact = smooth(-0.15, 0, beat) * (1 - smooth(0.055, 0.32, beat))
  const breath = Math.sin(phase) * (1 - raised - impact)
  return {
    lean: 0.025 * breath - 0.16 * raised + 0.23 * impact,
    twist: 0.055 * Math.sin(phase * 0.6) - 0.29 * raised + 0.31 * impact,
    dip: 0.09 * impact,
    arm: -0.86 + 0.09 * breath - 1.65 * raised - 0.42 * impact,
    outward: 0.32 * (1 - impact),
    handle: 0.33 + 0.07 * breath - 0.94 * raised + 1.32 * impact,
    offhand: -0.46 - 0.08 * breath - 0.63 * raised + 0.72 * impact,
  }
}
