import { crater, spellPoint, spellProgress } from './life/eruption.ts'
import { lerp, lookout, smooth } from './world/field.ts'

// The camera follows Ganondorf's spell to the volcano. `follow` starts it and
// any touch, key or scroll ends it early.
export const ride = { active: false }
const pullBack = 5
export const rideEnd = 7.4
export const rideFov = 60

// How much of the ordinary view shows through at the end.
export const rideRelease = (age: number) => smooth(pullBack, rideEnd, age)

export function ridePose(age: number) {
  const k = Math.min(1, Math.max(0, spellProgress(age)))
  const orb = spellPoint(k), behind = spellPoint(k * 0.84)
  // Stand beside the terrace while he gathers the energy, then take off.
  const chase = smooth(1, 2.7, age)
  const eye = {
    x: lerp(lookout.x + 14 - 0.8 * age, behind.x - 3, chase),
    y: lerp(lookout.y + 3, behind.y + 6, chase),
    z: lerp(lookout.z + 5, behind.z + 5, chase),
  }
  const near = 1 - smooth(1.1, 1.8, age)
  const settle = smooth(4.2, 5, age)
  return { eye, look: { x: orb.x, y: lerp(orb.y - 1.6 * near, crater.y + 4, settle), z: orb.z } }
}
