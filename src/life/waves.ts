import type { World } from '../build/planning.ts'

export const raiderTypes = {
  stone: { speed: 1.03, health: 6, scale: 2.85, variant: null },
  hinox: { speed: 1.38, health: 4, scale: 2.2, variant: null },
  regular: { speed: 1.7, health: 1, scale: 1, variant: 3 },
  runner: { speed: 2.55, health: 0.65, scale: 0.79, variant: 4 },
  brute: { speed: 1.32, health: 1.8, scale: 1.27, variant: 6 },
  ganondorf: { speed: 1.53, health: 5, scale: 2.7, variant: null },
  chief: { speed: 1.55, health: 2.6, scale: 1.46, variant: 5 },
  // Those who attack Ganondorf's town.
  knight: { speed: 1.75, health: 1.8, scale: 1.08, variant: null },
  gerudo: { speed: 2.3, health: 1.5, scale: 1.08, variant: null },
  zora: { speed: 2, health: 1.7, scale: 1.17, variant: null },
  goron: { speed: 1.35, health: 3.2, scale: 1.25, variant: null },
  captain: { speed: 1.9, health: 6, scale: 1.45, variant: null },
  link: { speed: 2.4, health: 5, scale: 1.2, variant: null },
}
export type RaiderType = keyof typeof raiderTypes

export const trollKinds = ['regular', 'runner', 'brute', 'chief'] as const
export const bossKinds = ['ganondorf', 'stone', 'hinox'] as const
export const portraitKinds = [...trollKinds, 'stone', 'hinox'] as const
// The monsters attack every town but their own. There it is the other way around.
export const heroKinds = ['knight', 'gerudo', 'zora', 'goron'] as const
// Link joins only when someone picks him, or by chance from the dice.
export const heroLeaders = ['link', 'captain'] as const
export type Side = { troops: readonly RaiderType[]; bosses: readonly RaiderType[] }
export const monsters: Side = { troops: trollKinds, bosses: bossKinds }
export const heroes: Side = { troops: heroKinds, bosses: heroLeaders }
export const isHero = (kind: RaiderType) => [...heroLeaders, ...heroKinds].some(hero => hero === kind)
export const armyLimit = 18
export const armySizes = { small: 3, medium: 8, large: armyLimit }
const isBoss = (kind: RaiderType) => [...heroLeaders, ...bossKinds].some(boss => boss === kind)

// One more in line. When every place is taken, someone of the most common other kind
// makes room, and the bosses are the last to go. There is only one of each boss.
export function enlist(army: RaiderType[], kind: RaiderType, size = armyLimit) {
  if (isBoss(kind) && army.includes(kind)) return army
  if (army.length < size) return [...army, kind]
  const weight = (other: RaiderType) => other === kind ? 0 : isBoss(other) ? 0.5 : army.filter(k => k === other).length
  const most = Math.max(...army.map(weight))
  if (!most) return army
  const place = army.reduce((last, other, i) => weight(other) === most ? i : last, 0)
  return army.map((other, i) => i === place ? kind : other)
}

// The bosses lead the way, and a big army comes from two sides.
export function chosenWave(army: RaiderType[]) {
  const types: RaiderType[] = [...bossKinds.filter(kind => army.includes(kind)), ...army.filter(kind => !isBoss(kind))].slice(0, armyLimit)
  return { types, split: types.length >= 12 }
}

// Fill up with more of the troops already in line. When it shrinks, the copies leave
// first, so that a monster someone picked stays for as long as there is room.
export function resizeArmy(army: RaiderType[], size: number, side = monsters) {
  const next = [...army]
  const troops = [...new Set(army.filter(kind => !isBoss(kind)))]
  if (!troops.length) troops.push(side.troops[0])
  for (let i = 0; next.length < size; i++) next.push(troops[i % troops.length])
  while (next.length > size) {
    let copy = next.length - 1
    while (copy > 0 && next.indexOf(next[copy]) === copy) copy--
    next.splice(copy || next.length - 1, 1)
  }
  return next
}

// Three to ten monsters unless a size is given, now and then with a boss.
export function surpriseArmy(rand: () => number, bosses: readonly RaiderType[], count = 3 + Math.floor(rand() * 8), troops: readonly RaiderType[] = trollKinds) {
  const pick = <T,>(from: readonly T[]) => from[Math.floor(rand() * from.length)]
  const army: RaiderType[] = rand() < 0.4 ? [pick(bosses)] : []
  while (army.length < count) army.push(pick(troops))
  return army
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

function strength(size: number, wins: number, sizeRoll: number) {
  const tier = tiers.filter((t) => t.buildings <= size).at(-1)!
  const bonus = Math.min(wins, maxBonus, tier.max)
  return { tier, count: tier.min + bonus + Math.floor(sizeRoll * (tier.max - tier.min + 1)) }
}

// Roll once per warning. Changes to the village affect the next wave only.
export function planWave(size: number, rand: () => number, wins = 0, sizeRoll = rand()) {
  if (!size) return { types: [], split: false }
  const { tier, count } = strength(size, wins, sizeRoll)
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

// Where each of them comes from, as an angle on the map: 0 is east and a quarter turn is south.
const homelands: Partial<Record<RaiderType, number>> = { link: 0, captain: 0, knight: 0, zora: 0.45, goron: -0.8, gerudo: 1.5 }
export const homeland = (kind: RaiderType) => homelands[kind] ?? 0
// Keep each people together. Two or more of them attack from a side each.
export function heroWave(army: RaiderType[]) {
  const order: RaiderType[] = [...heroLeaders, ...heroKinds]
  const types = army.filter(isHero).sort((a, b) => order.indexOf(a) - order.indexOf(b)).slice(0, armyLimit + maxBonus)
  return { types, split: types.length >= 5 && homeland(types[0]) !== homeland(types.at(-1)!) }
}

// A small town is visited by one people at a time. They join forces against a larger one.
export function planHeroes(size: number, rand: () => number, wins = 0, sizeRoll = rand()) {
  if (!size) return { types: [], split: false }
  const { tier, count } = strength(size, wins, sizeRoll)
  const peoples: RaiderType[] = [...heroKinds], joined: RaiderType[] = []
  const allies = tier.buildings < 11 ? 1 : tier.buildings < 21 ? 2 : 3
  while (joined.length < allies) joined.push(...peoples.splice(Math.floor(rand() * peoples.length), 1))
  const types = Array.from({ length: count }, (_, i) => joined[i % allies])
  if (size >= bossThreshold) types[0] = 'captain'
  return heroWave(types)
}
