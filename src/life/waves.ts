import type { World } from '../build/planning.ts'

export const raiderTypes = {
  regular: { speed: 1.7, health: 1, scale: 1, variant: 3 },
  runner: { speed: 2.55, health: 0.65, scale: 0.79, variant: 4 },
  brute: { speed: 1.32, health: 1.8, scale: 1.27, variant: 2 },
  ganondorf: { speed: 1.53, health: 5, scale: 1.96, variant: null },
  chief: { speed: 1.55, health: 2.6, scale: 1.46, variant: 5 },
}
export type RaiderType = keyof typeof raiderTypes

export const bossThreshold = 12
const tiers = [
  { buildings: 1, min: 2, max: 3 },
  { buildings: 6, min: 3, max: 5 },
  { buildings: 11, min: 5, max: 8 },
  { buildings: 21, min: 8, max: 12 },
  { buildings: 36, min: 12, max: 18 },
]
export const maxRaidSize = tiers[tiers.length - 1].max

export function villageSize(w: World) {
  return w.buildings.filter((b) => b.kind !== 'wall').length
}

// Roll once per warning. Changes to the village affect the next wave only.
export function planWave(size: number, rand: () => number) {
  if (!size) return { types: [], split: false }
  const small = size >= 11 && rand() < 0.18
  const tier = tiers.filter((t) => t.buildings <= (small ? 1 : size)).at(-1)!
  const count = tier.min + Math.floor(rand() * (tier.max - tier.min + 1))
  const types: RaiderType[] = Array(count).fill('regular')
  if (tier.buildings >= 6) {
    for (let i = 1; i < count; i += 4) types[i] = 'runner'
  }
  if (tier.buildings >= 11) {
    for (let i = 3; i < count; i += 5) types[i] = 'brute'
  }
  // The actual village size determines the leader, even on a small raid.
  if (size >= bossThreshold) types[0] = 'ganondorf'
  if (tier.buildings >= 21 && rand() < 0.25) types[2] = 'chief'
  return { types, split: tier.buildings >= 11 && rand() < 0.3 }
}
