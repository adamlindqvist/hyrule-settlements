import type { Raids } from '../life/raids.ts'
import { fortress, smooth, stairHeight, stairs } from './field.ts'

export const bridgeSeconds = 1.3
export const bridgeWidth = 5.4
const depth = (stairs.foot - stairs.top) / stairs.count

// The bridge exists while anyone from the castle has to cross it.
export function bridgeOpen({ phase, boss, returningBoss, trolls }: Pick<Raids, 'phase' | 'boss' | 'returningBoss' | 'trolls'>) {
  if (phase === 'quiet') return false
  if (returningBoss || boss) return true
  return trolls.some(t => t.marchSpeed !== undefined)
}

// Slabs light up one by one from the terrace down. `span` runs from 0 to 1.
export function bridgeSlab(i: number, span: number) {
  const x = stairs.top + (i + 0.5) * depth
  const grown = smooth(0, 0.16, span * 1.16 - i / stairs.count)
  return { x, y: stairHeight(x), z: fortress.z, depth, grown }
}
