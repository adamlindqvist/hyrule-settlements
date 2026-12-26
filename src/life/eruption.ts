import { contains, distance, features, footprint, roadProfile, type Point, type World } from '../build/planning.ts'
import { localPoint, terraceAt, type GoronPlot, type GoronPlots } from '../build/goronPlots.ts'
import { ring } from '../world/goronLayout.ts'
import { bank, goron, height, LIMIT, lookout, smooth, volcano } from '../world/field.ts'
import { bossThreshold, villageSize } from './waves.ts'

// Seconds into the eruption at which each stage ends.
const stages = { cast: 5, wake: 10, erupt: 30, fade: 42 }
export type Stage = keyof typeof stages
export const eruptionDuration = stages.fade
// Never start this close to a raid, so the two cannot overlap.
export const eruptionMargin = 60

export const spellArrival = 4.8
export const bombFlight = 6
export const bombDamage = 0.25
// The chance that a hit on the village brings the whole building down.
export const directHit = 1 / 3
const meadowBombs = 6, townBombs = 5
export const maxBombs = meadowBombs + townBombs
const townHits = 2
const villageHits = 3
export const crater = { x: volcano.x, y: 42, z: volcano.z }

// Every effect is a pure function of the age, and zero once it is over.
const pulse = (age: number, from: number, full: number, until: number, over: number) =>
  smooth(from, full, age) * (1 - smooth(until, over, age))
export const gesture = (age: number) => pulse(age, 0, 0.8, 4.2, 5.2)
// It leaves his hands slowly and gathers speed.
export function spellProgress(age: number) {
  const t = (age - 1.1) / (spellArrival - 1.1)
  return t > 0 ? t ** 1.5 : t
}
const hands = { x: lookout.x, y: lookout.y + 6.75, z: lookout.z }
const summit = { x: -44, y: 98, z: -108 }
export function spellPoint(k: number) {
  const a = (1 - k) ** 2, b = 2 * k * (1 - k), c = k * k
  return {
    x: a * hands.x + b * summit.x + c * crater.x,
    y: a * hands.y + b * summit.y + c * crater.y,
    z: a * hands.z + b * summit.z + c * crater.z,
  }
}
export const heat = (age: number) => 0.45 * pulse(age, spellArrival, 8.5, 30, 41) + 0.55 * pulse(age, 9.6, 11, 28, 38)
export const fountain = (age: number) => pulse(age, 9.6, 11.4, 27, 31) * (0.82 + 0.18 * Math.sin(age * 2.3))
export const gloom = (age: number) => pulse(age, 6.5, 13, 30, eruptionDuration)
export const quake = (age: number) => pulse(age, 5, 7, 25, 31) * (1 - 0.6 * smooth(11.5, 16, age))

export type Bomb = Point & {
  y: number
  // The radius of the warning ring on the ground.
  radius: number
  launch: number
  lands: number
  building?: string
  direct?: boolean
  // Lands in Goron, on a terrace instead of the terrain, and maybe on a building.
  town?: boolean
  plot?: GoronPlot
}

export function bombPosition(b: Bomb, age: number) {
  const k = Math.min(1, Math.max(0, (age - b.launch) / bombFlight))
  return {
    x: crater.x + (b.x - crater.x) * k,
    y: crater.y + (b.y - crater.y) * k + 190 * k * (1 - k),
    z: crater.z + (b.z - crater.z) * k,
  }
}

// Small villages are spared. The bombs then land among the trees instead.
export function planBombs(w: World, ruined: (id: string) => boolean, rand: () => number) {
  const spots: (Point & Pick<Bomb, 'radius' | 'building' | 'direct'>)[] = []
  if (villageSize(w) >= bossThreshold) {
    const standing = w.buildings.filter(b => b.kind !== 'wall' && !ruined(b.id))
    while (spots.length < villageHits && standing.length) {
      const [b] = standing.splice(Math.floor(rand() * standing.length), 1)
      const { width, depth } = footprint(b)
      spots.push({ x: b.x, z: b.z, building: b.id, direct: rand() < directHit, radius: Math.hypot(width, depth) / 2 + 1 })
    }
  }
  const removed = new Set(w.removed)
  const trees = features(w.seed).filter(f => f.kind !== 'Boulder' && !removed.has(f.id))
  const roads = w.roads.flatMap(r => roadProfile(r.points, r.width))
  for (let attempt = 0; attempt < 60 && spots.length < meadowBombs && trees.length; attempt++) {
    const tree = trees[Math.floor(rand() * trees.length)]
    const angle = rand() * Math.PI * 2
    const p = { x: tree.x + 3 * Math.sin(angle), z: tree.z + 3 * Math.cos(angle) }
    if (Math.max(Math.abs(p.x), Math.abs(p.z)) > LIMIT - 5 || bank(p.x, p.z) < 2.5 ||
      w.buildings.some(b => contains(b, p, 10)) || roads.some(r => distance(r, p) < 5) ||
      spots.some(s => distance(s, p) < 12)) continue
    spots.push({ ...p, radius: 2.6 })
  }
  // Mix the two kinds, so the village is not hit by one salvo.
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[spots[i], spots[j]] = [spots[j], spots[i]]
  }
  return spots.map((spot, i): Bomb => {
    const launch = 11.5 + i * 1.5
    return { ...spot, y: Math.max(0, height(spot.x, spot.z)), launch, lands: launch + bombFlight }
  })
}

// Gorons curl up like boulders while it lasts.
export const cover = (age: number) => pulse(age, 6, 7.4, 31, 33.5)

// Open ground on each terrace, clear of the fire, the stairs and the hall.
const clearings = [
  ring(6.6, -2.5, goron.plaza), ring(7, 2.5, goron.plaza), ring(6.4, 1.75, goron.plaza),
  ring(16.4, -0.75, goron.middle), ring(16.6, 0.2, goron.middle), ring(16.4, -0.2, goron.middle),
  ring(22.4, -0.6, goron.upper), ring(23, 0.62, goron.upper),
]
export function planTownBombs(plots: GoronPlots, rand: () => number) {
  const pick = <T>(list: T[]) => list.splice(Math.floor(rand() * list.length), 1)[0]
  const spots: Pick<Bomb, 'x' | 'y' | 'z' | 'radius' | 'plot'>[] = []
  const standing = [...plots]
  while (spots.length < townHits && standing.length) {
    const plot = pick(standing)
    const [x, y, z] = localPoint(plot, 0, plot.kind === 'hotSpring' ? 0 : -1.4)
    spots.push({ x, y, z, plot, radius: 3.6 })
  }
  const open = clearings.filter(([x, y, z]) => plots.every(p => terraceAt(p) !== y || Math.hypot(p.x - x, p.z - z) > 5))
  while (spots.length < townBombs && open.length) {
    const [x, y, z] = pick(open)
    spots.push({ x, y, z, radius: 1.9 })
  }
  return spots.map((spot, i): Bomb => {
    const launch = 11 + ((i * 2) % 5) * 1.8
    return { ...spot, x: goron.x + spot.x, z: goron.z + spot.z, town: true, launch, lands: launch + bombFlight }
  })
}

// The height of a building in Goron. The town raises its ruins once it is safe.
export function townScale(bombs: Bomb[], plot: Pick<GoronPlot, 'x' | 'z'>, age: number) {
  const b = bombs.find(b => b.plot?.x === plot.x && b.plot.z === plot.z)
  return b ? 1 - smooth(0, 0.45, age - b.lands) * (1 - smooth(32, 41, age)) : 1
}

export function bombedLoss(loss: number, direct = false) {
  return direct ? 1 : Math.min(1, Math.round((loss + bombDamage) * 100) / 100)
}

export class Eruption {
  age = eruptionDuration
  bombs: Bomb[] = []
  // Peaceful spells begun since the last eruption. The first one is calm.
  rest = 1

  get active() {
    return this.age < eruptionDuration
  }
  get stage(): Stage | null {
    const { age } = this
    return (Object.keys(stages) as Stage[]).find(s => age < stages[s]) ?? null
  }
  // Erupt in every other spell of peace.
  get due() {
    return this.rest >= 2
  }
  get raining() {
    return this.bombs.some(b => b.lands > this.age)
  }

  begin(bombs: Bomb[]) {
    this.age = 0
    this.rest = 0
    this.bombs = bombs
  }

  // Returns the bombs that reach the ground during this step.
  tick(dt: number) {
    if (!this.active) return []
    const before = this.age
    this.age = Math.min(eruptionDuration, before + dt)
    const landed = this.bombs.filter(b => b.lands > before && b.lands <= this.age)
    if (!this.active) this.bombs = []
    return landed
  }
}
