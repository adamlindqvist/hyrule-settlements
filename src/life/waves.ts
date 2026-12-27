import type { World } from '../build/planning.ts'

export const raiderTypes = {
  stone: { speed: 1.03, health: 6, scale: 2.85, variant: null },
  mushroom: { speed: 1.38, health: 4, scale: 2.2, variant: 6 },
  regular: { speed: 1.7, health: 1, scale: 1, variant: 3 },
  runner: { speed: 2.55, health: 0.65, scale: 0.79, variant: 4 },
  brute: { speed: 1.32, health: 1.8, scale: 1.27, variant: 2 },
  ganondorf: { speed: 1.53, health: 5, scale: 2.7, variant: null },
  chief: { speed: 1.55, health: 2.6, scale: 1.46, variant: 5 },
}
export type RaiderType = keyof typeof raiderTypes

export const trollKinds = ['regular', 'runner', 'brute', 'chief'] as const
export const bossKinds = ['ganondorf', 'stone', 'mushroom'] as const
export const portraitKinds = [...trollKinds, 'stone', 'mushroom'] as const
export type RaidChoice = { kinds: RaiderType[]; size: 'small' | 'medium' | 'large' }

// The same lineup drives the picture buttons and the live attack.
export function chosenWave({ kinds, size }: RaidChoice) {
  const types: RaiderType[] = bossKinds.filter(kind => kinds.includes(kind))
  const trolls = trollKinds.filter(kind => kinds.includes(kind))
  if (!types.length && !trolls.length) return { types, split: false }
  const small = trolls.length ? Math.max(3, trolls.length + types.length) : types.length
  const count = size === 'small' ? small : size === 'medium' ? 8 : 18
  // Bosses without selected troops get a green escort in the two larger formations.
  if (!trolls.length) trolls.push('regular')
  for (let i = 0; types.length < count; i++) types.push(trolls[i % trolls.length])
  return { types, split: size === 'large' }
}

export const bossThreshold = 12
const tiers = [
  { buildings: 1, min: 2, max: 3 },
  { buildings: 6, min: 3, max: 5 },
  { buildings: 11, min: 5, max: 8 },
  { buildings: 21, min: 8, max: 12 },
  { buildings: 36, min: 12, max: 18 },
]
const maxBonus = 8
export const maxRaidSize = tiers[tiers.length - 1].max + maxBonus

export function villageSize(w: World) {
  return w.buildings.filter((b) => b.kind !== 'wall').length
}

// Roll once per warning. Changes to the village affect the next wave only.
export function planWave(size: number, rand: () => number, wins = 0, sizeRoll = rand()) {
  if (!size) return { types: [], split: false }
  const tier = tiers.filter((t) => t.buildings <= size).at(-1)!
  const bonus = Math.min(wins, maxBonus, tier.max)
  const count = tier.min + bonus + Math.floor(sizeRoll * (tier.max - tier.min + 1))
  const types: RaiderType[] = Array(count).fill('regular')
  if (tier.buildings >= 6) {
    for (let i = 1; i < count; i += 4) types[i] = 'runner'
  }
  if (tier.buildings >= 11) {
    for (let i = 3; i < count; i += 5) types[i] = 'brute'
  }
  if (size >= bossThreshold) types[0] = 'ganondorf'
  if (tier.buildings >= 21 && rand() < 0.25) types[2] = 'chief'
  return { types, split: tier.buildings >= 11 && rand() < 0.3 }
}
