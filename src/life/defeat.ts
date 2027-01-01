import { smooth } from '../world/field.ts'
import type { Raider } from './raids.ts'
import { isHero, raiderTypes, type RaiderType } from './waves.ts'

type Spot = { x: number; y: number; z: number }
// `push` is the heading of the final blow. A negative age waits for the arrow to arrive.
export type Fallen = { raider: Raider; age: number; from: Spot; to: Spot; push: number }

const isHeavy = (kind: RaiderType) => raiderTypes[kind].scale >= 2
// Troops are flung through the air. Giants sway first, then topple like trees.
const troop = { fall: 0, land: 0.62, burst: 1.12, end: 2.4 }
const giant = { fall: 0.5, land: 1.2, burst: 2.05, end: 3.6 }
// Ganondorf escapes. The blow bursts around him, but he leaves no body behind.
const escape = { fall: 0, land: 0, burst: 0, end: 1.3 }
// So do the heroes who attack his town. They are whisked home in a cloud of stars.
export const escapes = (kind: RaiderType) => kind === 'ganondorf' || isHero(kind)
export const fallTiming = (kind: RaiderType) => escapes(kind) ? escape : isHeavy(kind) ? giant : troop

// How far the middle of the body travels from where it was hit.
export const throwDistance = (kind: RaiderType) =>
  escapes(kind) ? 0 : isHeavy(kind) ? 0.8 * raiderTypes[kind].scale : 1.7 + 0.5 / raiderTypes[kind].scale

const clamp = (n: number) => Math.max(0, Math.min(1, n))
const hop = (k: number) => 4 * clamp(k) * (1 - clamp(k))

// Everything about the body at one moment. `turn` tips it over backwards, `middle` is
// the height of its waist above the ground and `doom` runs from a white flash at -1
// to violet shadow at 1.
export function fallPose({ raider: { kind }, age }: Fallen, calm = false) {
  const { fall, land, burst } = fallTiming(kind)
  const { scale } = raiderTypes[kind]
  const heavy = isHeavy(kind)
  const k = clamp((age - fall) / (land - fall || 1))
  const after = age - land
  let turn, travel, lift
  if (heavy) {
    turn = Math.PI / 2 * k * k - 0.09 * hop((age - land) / 0.3)
    travel = Math.sin(Math.PI / 2 * k * k)
    lift = 0.12 * scale * hop(after / 0.3)
  } else {
    // One full somersault before landing flat. Runners are light enough for two.
    const flips = calm ? 0 : kind === 'runner' ? 2 : 1
    turn = (Math.PI / 2 + 2 * Math.PI * flips) * k
    travel = 1 - (1 - k) ** 1.5
    lift = (calm ? 0.3 : 1.9) * hop(k) + 0.34 * hop(after / 0.27)
  }
  const upright = 0.8 * scale, flat = (heavy ? 0.46 : 0.27) * scale
  const rest = heavy ? upright * Math.cos(turn) + flat * Math.sin(turn) : upright + (flat - upright) * k
  const sway = heavy && !calm ? 0.13 * Math.sin(age * 13) * smooth(0, 0.1, age) * (1 - smooth(fall - 0.1, fall + 0.1, age)) : 0
  const charge = clamp((age - burst + 0.38) / 0.38)
  return {
    travel, turn, sway, middle: rest + lift,
    // Draw a breath, shudder and swell just before the burst.
    swell: 1 + 0.32 * charge ** 3 - 0.1 * hop(charge * 1.4) + (calm ? 0 : 0.04 * charge * Math.sin(age * 70)),
    doom: age < 0 ? 0 : age < 0.2 ? -(1 - age / 0.2) : smooth(land, burst - 0.1, age),
    visible: !escapes(kind) && age < burst,
  }
}

// `dust` is kicked up where a giant hits the ground. Offsets run along the fallen body.
export type Burst = { at: number; size: number; along: number; dust?: boolean }
export function bursts(kind: RaiderType): Burst[] {
  const { scale } = raiderTypes[kind]
  const { land, burst } = fallTiming(kind)
  if (kind === 'ganondorf') return [{ at: 0, size: 4.2, along: 0 }]
  if (!isHeavy(kind)) return [{ at: burst, size: 1.25 + 0.75 * scale, along: 0 }]
  return [
    { at: land, size: 1.25 * scale, along: 0, dust: true },
    { at: burst - 0.5, size: 0.5 * scale, along: 0.55 * scale },
    { at: burst - 0.25, size: 0.55 * scale, along: -0.55 * scale },
    { at: burst, size: 1.6 * scale, along: 0 },
  ]
}

export function advanceFallen(fallen: Fallen[], dt: number) {
  for (const f of fallen) {
    f.age += dt
    const { raider: t, from, to, age } = f
    if (escapes(t.kind)) continue
    const { land } = fallTiming(t.kind)
    const { travel } = fallPose(f)
    t.x = from.x + (to.x - from.x) * travel
    t.y = from.y + (to.y - from.y) * travel
    t.z = from.z + (to.z - from.z) * travel
    // Kick in the air, then stay sprawled in the last position.
    t.walking = age > 0
    if (age > 0 && age < land) t.stride += dt * 3.1
  }
  return fallen.filter(f => f.age < fallTiming(f.raider.kind).end)
}
