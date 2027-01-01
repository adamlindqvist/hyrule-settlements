import { advanceFallen, throwDistance, type Fallen } from './defeat.ts'
import { IceTowers } from './iceTowers.ts'
import { SunMirrors } from './sunMirrors.ts'
import { contactTime, giantContact, recoveryEnd, type Strike } from './stoneGiant.ts'
import { Catapults, impactRadius } from './catapults.ts'
import { blastRadius, flight, recharge, type Power } from './powers.ts'
import { ZoraGuard } from './zoraGuard.ts'
import { bombedLoss, Eruption, eruptionMargin, planBombs, type Bomb } from './eruption.ts'
import { fullRepairSeconds, repairSeconds } from './repairs.ts'
import { deckAt, route } from './walking.ts'
import {
  bridgeSections,
  floorAt,
  isTower,
  transform,
  footprint,
  type Structure,
  contains,
  distance,
  nearby,
  walkable,
  type Point,
  type World,
} from '../build/planning.ts'
import { chosenWave, heroWave, homeland, planHeroes, planWave, raiderTypes, villageSize, type RaiderType } from './waves.ts'
import { bank, channel, currentGround, height, LIMIT, lookout, smooth, stairs, stairHeight, fieldEdge } from '../world/field.ts'
import { sample, type Routine } from './routines.ts'

export const retreatDuration = 15
export const warningDuration = 10
export const bonusPeaceMinutes = 5
export const cheerDuration = 4.5
const battleDuration = 3 * 60

// Integral of a cosine speed ramp at each end of the journey. Differences
// give the same distance at any frame rate, including after a route change.
function travelTime(seconds: number, duration: number) {
  const ramp = 1.4
  const t = Math.max(0, Math.min(seconds, duration))
  const edge = Math.min(t, duration - t, ramp)
  const lost = 0.45 * (edge + ramp / Math.PI * Math.sin(Math.PI * edge / ramp))
  return t <= duration / 2 ? t - lost : t - 0.9 * ramp + lost
}

type Spot = Point & { y: number }
type Pose = ReturnType<typeof sample>
export type Fighter = Spot & {
  role: 'link' | 'knight' | 'archer' | 'troll' | 'zora'
  hp: number
  maxHealth: number
  power?: number
  heading: number
  stride: number
  cooldown: number
  walking: boolean
  path: Point[]
  retry: number
  swing: number
  contactIn?: number
  // Monsters that defend their own town. The largest take up more room and reach further.
  troop?: RaiderType
  slam?: Strike
  lastHand?: number
}
export type Raider = Fighter & {
  kind: RaiderType
  gliding?: boolean
  frozen?: number
  strike?: Strike & { target: string | Fighter }
  healIn?: number
  marchSpeed?: number
  gateDelay?: number
  group: number
  targetId: string
  origin: Point
  trail: Point[]
  offset: Point
  // Buildings in Goron or Zora that no way leads to, and whether that goes for all of them.
  missed?: Set<string>
  stranded?: boolean
}
export const orbDuration = 0.6
type Effect = Spot & { age: number } & (
  | { kind: 'hit' | 'smoke' | 'bolt' | 'magic' | 'heal' | 'healPulse' | 'shield' | 'impact'; from?: Spot }
  | { kind: 'lightning' }
  | { kind: 'fireball'; target: Raider; landed?: boolean }
  | { kind: 'orb'; from: Spot; target: Fighter | string }
)
const giantReach = 3.05
// Sentries come free with a gate or a palace. They turn back a small band, but a town
// that expects more than that still needs defences of its own.
const sentryPower = 0.5
// How hard each monster hits when it defends Ganondorf's town, compared to a knight.
const might: Partial<Record<RaiderType, number>> = { runner: 0.6, regular: 0.65, brute: 0.8, chief: 1, hinox: 1.1, stone: 2, ganondorf: 1.3 }
const girth = (f: Fighter) => f.troop ? Math.max(0, raiderTypes[f.troop].scale - 1) * 0.72 : 0
// The heroes hit harder than monsters do, since a whole town of monsters meets them.
const heroPower = 3.2
const orbRange = 11

// Face the closest surface, even at the far end of a long wall.
function strikePoint(t: Point, b: Structure) {
  const size = footprint(b)
  const p = transform({ x: 0, z: 0 }, -b.rotation, t.x - b.x, t.z - b.z)
  const clamp = (n: number, span: number) => Math.max(-span / 2, Math.min(n, span / 2))
  return transform(b, b.rotation, clamp(p.x, size.width), clamp(p.z, size.depth))
}

// Those who stand guard on the terrace of their own building first step down in front of it.
// The building itself is in the way of every other path.
function doorstep(w: World, owner: string, p: Point) {
  const b = w.buildings.find(b => b.id === owner)
  if (!b || b.kind === 'gate' || !contains(b, p, 0.3)) return
  const { x } = transform({ x: 0, z: 0 }, -b.rotation, p.x - b.x, p.z - b.z)
  return transform(b, b.rotation, x, footprint(b).depth / 2 + 0.6)
}

const facing = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z)
const ground = (p: Point) => height(p.x, p.z) + 0.035

function fighter(role: Fighter['role'], p: Point, heading: number): Fighter {
  return {
    role,
    x: p.x,
    z: p.z,
    y: ground(p),
    heading,
    hp: 1,
    maxHealth: role === 'link' ? 2 : 1,
    stride: 0,
    cooldown: 0,
    swing: 0,
    walking: false,
    path: [],
    retry: 0,
  }
}

export function battlePose(p: Pose, f: Fighter): Pose {
  const bounce = Math.sin((Math.PI * f.swing) / 0.32)
  return {
    ...p,
    x: f.x,
    y: f.y + bounce * 0.15,
    z: f.z,
    heading: f.heading,
    stride: f.stride,
    activity: f.walking ? 'walk' : 'rest',
    elapsed: 1,
    remaining: 1,
  }
}

// Monsters pole themselves across the lakes of Zora on rafts. The giants wade instead,
// and defenders swim.
export const raftHeight = 0.16
const waterline = (f: Fighter) => currentGround()?.pier === undefined || f.role !== 'troll' ? -0.2
  : raiderTypes[(f as Raider).kind].scale >= 2 ? -0.8 : raftHeight
export const afloat = (f: Fighter) => currentGround()?.pier !== undefined && f.y < 0.7 && bank(f.x, f.z) < -0.2

function levelAt(w: World, f: Fighter, p: Point = f) {
  const deck = deckAt(w, p)
  return deck === undefined ? Math.max(waterline(f), ground(p)) : deck + 0.018
}

function stepAlongPath(w: World, f: Fighter, budget: number) {
  const p = f.path[0]
  if (!p) return 0
  const d = distance(p, f)
  const step = Math.min(d, budget)
  if (d > 0) {
    f.heading = facing(f, p)
    f.x += ((p.x - f.x) * step) / d
    f.z += ((p.z - f.z) * step) / d
    const level = levelAt(w, f)
    // In a town on the water the ways cross at different heights. Climb and dive in stride.
    const reach = currentGround()?.pier === undefined ? Infinity : step * 2.5
    f.y += Math.max(-reach, Math.min(reach, level - f.y))
    f.walking = true
    f.stride += step
  }
  if (step === d) f.path.shift()
  return step
}

// Light troops glide straight over the ice. The first wall or rooftop along
// their approach forces a landing outside its footprint.
function landing(w: World, from: Point, target: Point) {
  const count = Math.ceil(distance(from, target) / 0.3)
  for (let i = 1; i <= count; i++) {
    const p = { x: from.x + (target.x - from.x) * i / count, z: from.z + (target.z - from.z) * i / count }
    if (w.buildings.some(b => contains(b, p, 0.95))) return [p]
  }
  return []
}
function glide(t: Raider, dt: number) {
  const to = t.path[0], d = distance(t, to), step = Math.min(d, dt * 3.2)
  t.heading = facing(t, to)
  t.x += (to.x - t.x) * step / (d || 1)
  t.z += (to.z - t.z) * step / (d || 1)
  const lift = smooth(0, 15, d - step)
  t.y = Math.max(0, ground(t)) + 11 * lift
  if (step === d) {
    t.gliding = false
    t.path.shift()
    t.trail.push(to)
  }
}

function nearest(list: Fighter[], p: Point, range: number) {
  let found: Fighter | undefined
  for (const f of list) {
    const d = distance(f, p) - girth(f)
    if (f.hp > 0 && d <= range) {
      found = f
      range = d
    }
  }
  return found
}

export type RaidStatus = {
  phase: Raids['phase']
  seconds: number
  duration: number
  alive: number
  boss: boolean
  victory: boolean
  bonus: boolean
  repairing: boolean
  lightning: number
  fireball: number
}

const entrance = { x: -LIMIT + 1, z: lookout.z }

function approach(w: World, start: Point, goal: Point) {
  const path = route(w, start, goal, true)
  if (path.length) return path
  // The local search can miss a bridge away from the straight line to town.
  if (start.x < channel(start.z) && goal.x > channel(goal.z)) {
    const crossing = bridgeSections(w).filter(p => bank(p.x, p.z) < -1)
      .sort((a, b) => distance(start, a) + distance(a, goal) - distance(start, b) - distance(b, goal))[0]
    if (crossing) {
      const first = route(w, start, crossing, false)
      if (first.length) {
        const last = route(w, first.at(-1)!, goal, true)
        if (last.length) return [...first, ...last]
      }
    }
  }
  return route(w, start, goal, true, 1.15, true)
}

function pathLength(start: Point, path: Point[]) {
  return path.reduce((sum, p, i) => sum + distance(path[i - 1] ?? start, p), 0)
}

export class Raids {
  wins = 0
  sizeRoll?: number
  victory = false
  peaceDuration = 0
  recoveryDuration = retreatDuration

  get status(): RaidStatus {
    const { phase, remaining, victory, bossDefeated } = this
    const duration = { quiet: this.peaceDuration, warning: warningDuration, battle: battleDuration, triumph: cheerDuration, march: retreatDuration, repair: this.recoveryDuration }[phase]
    return {
      lightning: Math.ceil(this.cooldowns.lightning * 10) / 10,
      fireball: Math.ceil(this.cooldowns.fireball * 10) / 10,
      repairing: phase === 'repair' && this.damage.size > 0,
      phase, duration, seconds: Math.max(0, Math.ceil(remaining)),
      alive: this.trolls.filter(t => t.hp > 0).length,
      boss: !!this.boss, victory, bonus: bossDefeated || !!this.banner,
    }
  }

  phase: 'quiet' | 'warning' | 'battle' | 'triumph' | 'march' | 'repair' = 'quiet'
  remaining: number
  trolls: Raider[] = []
  readonly zora = new ZoraGuard(p => fighter('zora', p, 0))
  readonly eruption = new Eruption()
  private healingIn = 0
  private shields = new Map<string, number>()
  private forges: string[] = []
  private magicTowers = new Set<string>()
  defenders = new Map<string, Fighter>()
  damage = new Map<string, number>()
  private ruins = new Map<string, number>()
  private battlefield?: World

  banner?: Spot
  get cheerAge() {
    return this.phase === 'triumph' ? cheerDuration - this.remaining : 0
  }

  returningBoss?: Fighter & { speed: number; remaining: number }

  get flightLift() {
    const home = this.returningBoss
    if (!home && (this.phase !== 'warning' || !this.boss)) return 0
    const left = home?.remaining ?? this.remaining
    const duration = home ? retreatDuration : warningDuration
    return smooth(0, 1.1, duration - left) * smooth(0, 1.25, left - 0.2)
  }
  bossDefeated = false
  get boss() {
    return this.trolls.find((t) => t.kind === 'ganondorf')
  }

  readonly ice = new IceTowers()
  readonly catapults = new Catapults()
  readonly mirrors = new SunMirrors()
  private polished: string[] = []
  effects: Effect[] = []
  // Beaten monsters on their way out. They no longer take part in the battle.
  fallen: Fallen[] = []

  private tickCatapults(dt: number) {
    if (!this.catapults.engines.size && !this.catapults.shots.length) return
    const enemies = this.phase === 'battle' ? this.trolls : []
    this.catapults.update(dt, enemies, id => this.ruins.has(id), point => {
      this.effects.push({ ...point, age: 0, kind: 'impact' })
      for (const t of enemies) {
        if (!t.hp || t.gateDelay) continue
        const d = distance(t, point)
        if (d <= impactRadius) this.damageRaider(t, d <= 1.9 ? 1.85 : .85, point)
      }
    })
  }

  private cooldowns = { lightning: 0, fireball: 0 }

  cast(power: Power, target: Raider) {
    if (this.phase !== 'battle' || this.cooldowns[power] || !target.hp || target.gateDelay ||
        !this.trolls.includes(target)) return false
    this.cooldowns[power] = recharge[power]
    const { x, y, z } = target
    if (power === 'lightning') {
      this.effects.push({ x, y, z, kind: power, age: 0 })
      this.damageRaider(target, 2)
    } else {
      this.effects.push({ x, y, z, kind: power, age: 0, target })
    }
    return true
  }

  private damageRaider(t: Raider, damage: number, from?: Point) {
    t.hp = Math.max(0, t.hp - damage / t.maxHealth)
    const { x, y, z } = t
    this.effects.push({ x, y, z, age: 0, kind: 'hit' })
    if (!t.hp) this.fell(t, from)
  }

  // Throw a beaten monster away from the blow, or backwards when it came from above.
  private fell(t: Raider, from?: Point, age = 0) {
    const push = from && distance(from, t) > 0.1 ? facing(from, t) : t.heading + Math.PI
    const { x, y, z } = t
    const start = { x, y, z }
    const w = this.battlefield ?? this.world
    const land = transform(t, push, 0, throwDistance(t.kind))
    const to = { ...land, y: w ? levelAt(w, t, land) : y }
    // Fall on the spot rather than into a house or over the edge of a cliff.
    if (w && (w.buildings.some(b => contains(b, land, 0.4)) || (!t.gliding && Math.abs(to.y - y) > 1.6)))
      Object.assign(to, { x, z, y: levelAt(w, t) })
    t.gliding = false
    t.frozen = 0
    t.strike = undefined
    t.swing = 0
    t.path = []
    this.fallen.push({ raider: t, age, from: start, to: t.kind === 'ganondorf' ? start : to, push })
  }

  private advancePowers(dt: number) {
    for (const power of ['lightning', 'fireball'] as const) {
      const remaining = this.cooldowns[power] - dt
      this.cooldowns[power] = remaining < 1e-8 ? 0 : remaining
    }
    for (const e of this.effects) {
      if (e.kind !== 'fireball' || e.landed) continue
      e.x = e.target.x
      e.y = e.target.y
      e.z = e.target.z
      if (e.age < flight) continue
      e.landed = true
      for (const t of this.trolls) {
        if (t.hp && !t.gateDelay && distance(t, e) <= blastRadius) this.damageRaider(t, 1.1, e)
      }
    }
  }
  poses = new Map<Routine, Fighter>()
  private world?: World
  private size = 0
  private defended = false
  private rand: () => number

  shield(id: string) {
    return this.shields.get(id) ?? 30
  }

  get magicWeapons() {
    return this.forges.some(id => !this.ruins.has(id))
  }

  // Keep the collapse separate from health so a last-second hit still animates.
  buildingScale(id: string) {
    const age = this.ruins.get(id)
    if (age === undefined) return 1
    return 1 - smooth(0, 0.45, age) * (this.damage.get(id) ?? 1)
  }

  private retarget(w: World) {
    const buildings = w.buildings.filter((b) => !this.ruins.has(b.id))
    const field = { ...w, buildings }
    this.battlefield = field
    if (this.away) {
      // Lava and water bar many ways. Let a few at a time find a new one, so that no frame stalls.
      this.pending = this.trolls.filter(t => t.hp > 0)
      for (const t of this.pending) {
        t.path = []
        t.missed = undefined
        t.stranded = false
      }
      for (const f of this.defenders.values()) f.retry = 0
      return
    }
    let shared: Point[] | undefined
    for (const [index, t] of this.trolls.entries()) {
      if (!t.hp) continue
      const prefix = t.marchSpeed !== undefined && t.x < entrance.x
        ? t.path.slice(0, t.path.indexOf(entrance) + 1) : []
      t.path = []
      if (!buildings.length) continue
      const target =
        buildings.find((b) => b.id === t.targetId) ??
        buildings.reduce((a, b) => distance(a, t) <= distance(b, t) ? a : b)
      t.targetId = target.id
      if (buildings.some((b) => contains(b, t, 1.06))) continue
      const goal = { x: target.x + t.offset.x, z: target.z + t.offset.z }
      if (t.marchSpeed !== undefined) {
        const start = prefix.at(-1) ?? t
        if (start === entrance) shared ??= approach(field, start, target)
        t.path = [...prefix, ...(start === entrance ? shared! : approach(field, start, target))]
        if (this.phase === 'warning') this.setMarchSpeed(t, index)
        continue
      }
      t.path = route(field, t, goal, true)
      if (!t.path.length) t.path = route(field, t, target, true)
    }
    for (const f of this.defenders.values()) f.retry = 0
  }

  private pending: Raider[] = []
  private findWays(field: World) {
    for (const t of this.pending.splice(0, 2)) {
      if (!t.hp) continue
      if (field.buildings.some(b => contains(b, t, 1.06))) {
        if (t.gliding) {
          t.gliding = false
          t.y = Math.max(0, ground(t))
        }
        continue
      }
      let target: Structure | undefined, range = Infinity
      for (const b of field.buildings) {
        if (t.missed?.has(b.id)) continue
        // Finish what was begun before turning to anything closer.
        const d = b.id === t.targetId ? 0 : distance(b, t)
        if (d < range) [target, range] = [b, d]
      }
      if (!target) {
        t.stranded = true
        continue
      }
      t.targetId = target.id
      t.path = t.gliding ? landing(field, t, target) : this.way(field, t, target, true)
      if (t.path.length) continue
      t.missed = (t.missed ?? new Set()).add(target.id)
      this.pending.push(t)
    }
  }

  private castlePath(w: World, boss: Point) {
    // Use village paths and bridges first. Without a crossing he can wade through the river.
    const exit = entrance
    const path = route(w, boss, exit, false)
    if (!path.length && distance(boss, exit) > 1.15) {
      path.push(...route(w, boss, exit, false, 1.15, true))
    }
    path.push({ x: stairs.foot, z: lookout.z }, lookout)
    return path
  }

  private runHome(w: World, boss: Fighter) {
    const path = this.castlePath(w, boss)
    const length = pathLength(boss, path)
    this.returningBoss = { ...boss, path, swing: 0, remaining: retreatDuration,
      speed: length / travelTime(retreatDuration, retreatDuration) }
  }

  private advanceHome(w: World, dt: number) {
    const runner = this.returningBoss
    if (!runner) return
    // Carry unused distance across short waypoints, even on slow frames.
    const before = travelTime(runner.remaining, retreatDuration)
    runner.remaining = Math.max(0, runner.remaining - dt)
    let budget = (before - travelTime(runner.remaining, retreatDuration)) * runner.speed
    while (budget > 0 && runner.path.length) budget -= stepAlongPath(w, runner, budget)
    if (runner.x <= stairs.foot) runner.y = stairHeight(runner.x) + 0.045
    if (!runner.path.length || runner.remaining < 1e-8) this.returningBoss = undefined
  }

  // Survivors converge on the leader's route and file through the gate in order.
  private victoryMarch(w: World) {
    this.phase = 'march'
    this.remaining = retreatDuration
    const field = this.battlefield = { ...w, buildings: w.buildings.filter(b => !this.ruins.has(b.id)) }
    const leader = this.boss ?? this.trolls[0]
    const rally = { x: leader.x, z: leader.z }
    // Those who came over the hills go back the same way.
    let home = this.away ? this.way(field, rally, leader.origin, false) : this.castlePath(field, rally)
    if (!home.length) home = [...leader.trail].reverse()
    const spacing = Math.min(.38, 6 / this.trolls.length)
    const travel = retreatDuration - spacing * (this.trolls.length - 1)
    for (const [i, t] of this.trolls.entries()) {
      const join = this.way(field, t, rally, false)
      if (!join.length && distance(t, rally) > 1.15) join.push(...route(field, t, rally, false, 1.15, true))
      if (t !== leader) join.push(rally)
      t.path = [...join, ...home]
      t.marchSpeed = pathLength(t, t.path) / (travel + i * spacing)
    }
  }

  private retreat(w: World) {
    // Cross the ruins on the way out. Prefer a fresh route after village edits,
    // with the actual approach as a fallback for winding paths.
    const field = { ...w, buildings: w.buildings.filter((b) => !this.ruins.has(b.id)) }
    this.battlefield = field
    for (const t of this.trolls) {
      t.swing = 0
      t.strike = undefined
      if (t.marchSpeed !== undefined) {
        if (this.remaining < this.recoveryDuration) continue
        t.path = [...t.trail].reverse()
        t.marchSpeed = pathLength(t, t.path) / retreatDuration
        continue
      }
      t.path = this.way(field, t, t.origin, false)
      if (!t.path.length && distance(t, t.origin) > 1.15) t.path = [...t.trail].reverse()
      const edge = t.path.at(-1) ?? t
      const tree = nearby(w, t.origin)
        .filter((f) => f.kind !== 'Boulder' && !w.buildings.some((b) => contains(b, f, 12)))
        .sort((a, b) => distance(a, t.origin) - distance(b, t.origin))[0]
      if (tree) t.path.push(...route(field, edge, tree, false, 2.2))
    }
  }

  // The other towns are attacked by the same rules, but from their own hills and waters.
  // Ganondorf and the volcano's spell belong to Hyrule.
  readonly mountain: boolean
  readonly lake: boolean
  readonly desert: boolean
  readonly rito: boolean
  // In Ganondorf's town the sides have changed places: the monsters defend it.
  readonly shadow: boolean
  constructor(rand = Math.random, mountain = false, lake = false, desert = false, rito = false, shadow = false) {
    this.rand = rand
    this.mountain = mountain
    this.lake = lake
    this.desert = desert
    this.rito = rito
    this.shadow = shadow
    this.remaining = this.peaceInterval()
  }

  private get away() {
    return this.mountain || this.lake || this.desert || this.rito || this.shadow
  }
  // In Zora both sides cross the water as easily as the land.
  private way(w: World, start: Point, goal: Point, raid: boolean, owner = '') {
    return route(w, start, goal, raid, 1.15, this.lake, undefined, owner)
  }

  private peaceInterval(bonus = false) {
    this.peaceDuration = (5 + this.rand() * 5 + (bonus ? bonusPeaceMinutes : 0)) * 60
    return this.peaceDuration
  }

  // Let any bombed ruins rise again before the next raid.
  get canRaid() {
    return this.phase === 'quiet' && !this.eruption.active && !this.ruins.size
  }

  get canErupt() {
    return !this.away && this.phase === 'quiet' && !this.eruption.active && (!this.size || this.remaining >= eruptionMargin)
  }

  erupt(w: World) {
    if (!this.canErupt) return false
    this.eruption.begin(planBombs(w, id => this.ruins.has(id), this.rand))
    return true
  }

  private strike(w: World, { building, direct, ...spot }: Bomb) {
    // The plot can be cleared or moved while the bomb is in the air.
    const b = w.buildings.find(b => b.id === building)
    if (!b || this.ruins.has(b.id) || !contains(b, spot)) return
    const loss = bombedLoss(this.damage.get(b.id) ?? 0, direct)
    this.damage.set(b.id, loss)
    if (loss === 1) this.ruins.set(b.id, 0)
  }

  // The village mends itself after a battle, and once the last bomb has landed.
  get healing() {
    return this.phase === 'repair' || (this.phase === 'quiet' && !this.eruption.raining)
  }

  private heal(dt: number) {
    // Every building regains health at the same rate, independently.
    for (const [id, loss] of this.damage) {
      const left = loss - dt / fullRepairSeconds
      if (left > 1e-8) this.damage.set(id, left)
      else {
        this.damage.delete(id)
        this.ruins.delete(id)
      }
    }
  }

  startNow(w: World, army?: RaiderType[]) {
    if (!this.canRaid || !villageSize(w)) return false
    if (army && !army.length) return false
    this.prepare(w, army)
    return this.trolls.length > 0
  }

  // Cover the long approach during the warning, leaving room for a normal
  // engagement. Stagger the column so the escort does not merge into the boss.
  private setMarchSpeed(t: Raider, index: number) {
    const length = pathLength(t, t.path)
    const pass = t.path.slice(0, t.path.indexOf(entrance) + 1)
    const meadow = Math.max(0, length - pathLength(t, pass))
    const stop = Math.min(20 + index * 1.45, meadow * 0.85)
    const time = travelTime(this.remaining - (t.gateDelay ?? 0), warningDuration)
    t.marchSpeed = (length - stop) / Math.max(0.001, time)
  }

  private march(w: World, t: Raider, dt: number) {
    if (t.gateDelay) {
      const waiting = Math.min(t.gateDelay, dt)
      t.gateDelay -= waiting
      dt -= waiting
    }
    const left = Math.max(0, this.remaining)
    const travel = this.phase === 'warning'
      ? travelTime(left + dt, warningDuration) - travelTime(left, warningDuration) : dt
    let budget = t.marchSpeed! * travel
    const stride = t.stride
    while (budget > 0 && t.path.length) {
      const point = t.path[0]
      budget -= stepAlongPath(w, t, budget)
      if (point !== t.path[0] && this.phase === 'warning') t.trail.push(point)
    }
    // The boss floats. Keep the escort's leg cadence independent of route length.
    t.stride = t.kind === 'ganondorf' && this.phase === 'warning' ? stride : Math.min(t.stride, stride + 2.5 * dt)
    if (t.x <= stairs.foot) t.y = stairHeight(t.x) + 0.045
  }

  private prepare(w: World, army?: RaiderType[]) {
    // Keep the base roll stable so a lucky roll cannot erase an earned increase.
    this.sizeRoll ??= this.rand()
    const { types, split } = army ? (this.shadow ? heroWave : chosenWave)(army)
      : (this.shadow ? planHeroes : planWave)(villageSize(w), this.rand, this.wins, this.sizeRoll)
    if (this.away) for (const [i, kind] of types.entries()) if (kind === 'ganondorf') types[i] = 'stone'
    // Everyone who attacks Ganondorf's town comes from the direction of their own.
    const from = (kind: RaiderType) => homeland(kind) + (this.rand() - 0.5) * 0.5
    const angle = this.shadow && types.length ? from(types[0]) : this.rand() * Math.PI * 2
    const party: Raider[] = []
    // Look outward from an edge of the village, so a dense town centre
    // cannot block the entire wave. Leave gaps for trees and riverbanks.
    const addGroup = (group: number, end: number, direction: number) => {
      for (let attempt = 0; attempt < 16 && party.length < end; attempt++) {
        const a =
          direction + (attempt % 2 ? 1 : -1) * Math.ceil(attempt / 2) * (split ? 0.14 : 0.39)
        const dx = Math.cos(a),
          dz = Math.sin(a)
        const score = (p: Point) => p.x * dx + p.z * dz
        const target = w.buildings.reduce((best, b) => (score(b) > score(best) ? b : best))
        const start = party.length
        for (let row = 0; row < 8 && party.length < end; row++) {
          const depth = 26 + row * 1.9
          for (const column of [0, -1, 1, -2, 2, -3, 3]) {
            if (party.length >= end) break
            const offset = { x: -column * 1.85 * dz, z: column * 1.85 * dx }
            const goal = { x: target.x + offset.x, z: target.z + offset.z }
            // Leave room for the wide bosses while keeping the destination on the plot.
            const spread = raiderTypes[types[party.length]].scale >= 2 ? 1 : 0
            const p = { x: goal.x + depth * dx + spread * offset.x, z: goal.z + depth * dz + spread * offset.z }
            // The first group in Zora comes across the water whenever there is room for it.
            const gliding = this.rito && !spread && party.length % 2 === 0
            const wet = this.lake && bank(p.x, p.z) < -1.4 && fieldEdge(p.x, p.z) < -2
            if (
              !(gliding && fieldEdge(p.x, p.z) < -2 || wet || ((!this.lake || group || attempt > 9) && walkable(w, p, ''))) ||
              w.buildings.some((b) => contains(b, p, 12)) ||
              party.some((t) => distance(p, t) < (raiderTypes[t.kind].scale >= 2 ? 2.6 : 1.5))
            )
              continue
            const path = gliding ? landing(w, p, target) : this.way(w, p, goal, true)
            if (!path.length) {
              if (party.length === start) break
              continue
            }
            const kind = types[party.length]
            party.push({
              ...fighter('troll', p, facing(p, goal)),
              ...(this.shadow && { power: kind === 'link' ? heroPower * 1.9 : kind === 'captain' ? heroPower * 1.6 : heroPower }),
              ...(gliding && { gliding, y: Math.max(0, ground(p)) + 11 }),
              ...(wet && { y: raiderTypes[kind].scale >= 2 ? -0.8 : raftHeight }),
              path,
              origin: p,
              trail: [p],
              group,
              kind,
              maxHealth: raiderTypes[kind].health,
              targetId: target.id,
              offset,
            })
          }
          if (party.length === start) break
        }
      }
    }
    const mainCount = split ? Math.ceil(types.length / 2) : types.length
    if (types[0] === 'ganondorf') {
      const target = w.buildings.reduce((a, b) => distance(a, entrance) < distance(b, entrance) ? a : b)
      const path = approach(w, entrance, target)
      if (!path.length && !contains(target, entrance, 1.06)) {
        this.remaining = this.peaceDuration = 15
        return
      }
      const escort = (end: number) => {
        while (party.length < end) {
          const i = party.length
          const kind = types[i]
          const lane = i ? [-1, 1, 0][(i - 1) % 3] : 0
          // Only two rows fit between the gate and the stairs. Let the
          // remaining ranks emerge from the gate as the terrace clears.
          const row = Math.ceil(i / 3)
          const gateDelay = Math.max(0, row - 2) * 0.32
          const p = { x: lookout.x - Math.min(2, row) * 1.55, z: lookout.z + lane * 1.35 }
          party.push({
            ...fighter('troll', p, Math.PI / 2), y: stairHeight(p.x) + 0.045,
            path: [{ x: stairs.foot, z: p.z }, entrance, ...path],
            origin: p, trail: [p], group: 0, kind, marchSpeed: 0, gateDelay,
            maxHealth: raiderTypes[kind].health, targetId: target.id, offset: { x: 0, z: 0 },
          })
        }
      }
      escort(mainCount)
      if (split) addGroup(1, types.length, angle)
      escort(types.length)
    } else {
      addGroup(0, mainCount, angle)
      if (split) addGroup(1, types.length, this.shadow ? from(types[mainCount]) : angle + Math.PI)
      if (party.length < types.length) addGroup(0, types.length, angle + Math.PI / 2)
    }
    if (party.length === types.length && party.length) {
      this.trolls = party
      this.fallen = []
      this.cooldowns = { lightning: 0, fireball: 0 }
      this.phase = 'warning'
      this.remaining = warningDuration
      party.forEach((t, i) => {
        if (t.marchSpeed !== undefined) this.setMarchSpeed(t, i)
      })
    } else this.remaining = this.peaceDuration = 15
  }

  private hit(f: Fighter, victim: Fighter, magic = false) {
    f.heading = facing(f, victim)
    if (f.cooldown > 0) return
    const ranged = f.role === 'archer'
    f.swing = 0.32
    f.cooldown = ranged ? 1.45 : 0.95
    const damage = { archer: 0.25, link: 0.68, knight: 0.34, zora: 0.34, troll: 0.12 }[f.role]
    const power = (f.power ?? 1) * (magic ? (ranged ? 2 : 1.5) : 1)
    victim.hp = Math.max(0, victim.hp - damage * power / victim.maxHealth)
    const { x, y, z } = victim
    if (ranged)
      this.effects.push({ x, y, z, age: 0, kind: magic ? 'magic' : 'bolt', from: { x: f.x, y: f.y, z: f.z } })
    const raider = victim.role === 'troll'
    const kind = !victim.hp && !raider ? 'smoke' : magic && !this.away ? 'magic' : 'hit'
    const age = ranged ? -0.25 : 0
    this.effects.push({ x, y, z, age, kind })
    if (!victim.hp && raider) this.fell(victim as Raider, f, age)
  }

  // The stone giant brings down a fist on everyone in front of it.
  private smash(f: Fighter, dt: number) {
    const strike = f.slam!, before = strike.age
    strike.age += dt
    if (before < contactTime && strike.age >= contactTime) {
      const fist = giantContact(strike.hand).multiplyScalar(raiderTypes.stone.scale)
      const point = transform(f, f.heading, fist.x, fist.z)
      this.effects.push({ ...point, y: f.y, kind: 'impact', age: 0 })
      for (const t of this.trolls)
        if (t.hp && distance(t, point) <= 2.1) this.damageRaider(t, 0.34 * (f.power ?? 1), f)
    }
    if (strike.age < recoveryEnd) return
    f.slam = undefined
    f.cooldown = 0.5
  }

  private castOrb(t: Fighter, p: Spot, target: Fighter | string) {
    t.heading = facing(t, p)
    if (t.cooldown > 0) return
    t.swing = 0.32
    t.cooldown = 2.3
    const from = { x: t.x, y: t.y + 1.9, z: t.z }
    this.effects.push({ x: p.x, y: p.y, z: p.z, age: 0, kind: 'orb', from, target })
  }

  private damageBuilding(b: World['buildings'][number], power: number) {
    const fortified = b.kind === 'wall' || b.kind === 'gate' || isTower(b.kind) || b.kind === 'cannonTower' || b.kind === 'mirrorTower' || b.kind === 'eyeTower' || b.kind === 'frostSpire'
    let impact = power * (fortified ? 4 : 10)
    if (b.enchanted && b.kind === 'wall') impact /= 2
    if (b.enchanted && b.kind === 'castle' && this.shield(b.id)) {
      const absorbed = Math.min(impact, this.shield(b.id))
      this.shields.set(b.id, this.shield(b.id) - absorbed)
      this.effects.push({ x: b.x, y: ground(b) + 8, z: b.z, age: 0, kind: 'shield' })
      impact -= absorbed
      if (!impact) return false
    }
    const points = Math.round((this.damage.get(b.id) ?? 0) * 100) + impact
    const loss = Math.min(points / 100, 1)
    this.damage.set(b.id, loss)
    if (loss < 1) return false
    this.ruins.set(b.id, 0)
    this.effects.push({ x: b.x, y: this.lake ? floorAt(b.x, b.z) : ground(b), z: b.z, kind: 'smoke', age: -0.25 })
    return true
  }

  tick(w: World, people: Routine[], time: number, dt: number) {
    this.fallen = advanceFallen(this.fallen, dt)
    this.tickRaid(w, people, time, dt)
    // Wait for the middle of the peace. An empty meadow has no clock running.
    if (this.size && this.eruption.due && this.remaining <= this.peaceDuration / 2) this.erupt(w)
    for (const bomb of this.eruption.tick(dt)) this.strike(w, bomb)
    if (this.phase !== 'quiet') return
    for (const [id, age] of this.ruins) this.ruins.set(id, age + dt)
    if (this.healing) this.heal(dt)
  }

  private tickRaid(w: World, people: Routine[], time: number, dt: number) {
    this.poses.clear()
    // Deliveries and nonfatal hits do not change navigation.
    const changed = this.world?.buildings !== w.buildings ||
      this.world.roads !== w.roads || this.world.removed !== w.removed || this.world.seed !== w.seed
    if (changed) {
      if (this.world?.buildings !== w.buildings) {
        this.ice.sync(w.buildings)
        this.catapults.sync(w.buildings)
        this.mirrors.sync(w.buildings)
        this.polished = w.buildings.filter(b => b.kind === 'glassHouse' || b.kind === 'crystalMine').map(b => b.id)
        this.forges = []
        this.magicTowers.clear()
        for (const b of w.buildings) {
          // Hammers from a lava forge hit harder without any magic.
          if (b.kind === 'lavaForge' || b.kind === 'darkForge') this.forges.push(b.id)
          if (!b.enchanted) continue
          if (b.kind === 'forge') this.forges.push(b.id)
          if (b.kind === 'tower') this.magicTowers.add(b.id)
        }
        // Crystal spires in Zora, fletchers in Rito and the crystal mine strengthen every lookout.
        if ((this.lake && w.buildings.some(b => b.kind === 'crystalSpire')) || (this.rito && w.buildings.some(b => b.kind === 'fletcher')) ||
          (this.shadow && this.polished.length))
          for (const b of w.buildings) if (b.kind === 'tower') this.magicTowers.add(b.id)
      }
      this.world = { ...w }
      this.size = villageSize(w)
      this.defended = w.buildings.some(b => b.kind === 'tower' || b.kind === 'cannonTower' || b.kind === 'guardHall' || b.kind === 'spearHall' || b.kind === 'mirrorTower' || b.kind === 'wingHall' || b.kind === 'frostSpire' || b.kind === 'warCamp' || b.kind === 'eyeTower')
      for (const id of this.damage.keys())
        if (!w.buildings.some((b) => b.id === id)) {
          this.damage.delete(id)
          this.ruins.delete(id)
        }
      if (!this.size) {
        this.shields.clear()
        this.damage.clear()
        this.ruins.clear()
        this.battlefield = undefined
        this.victory = false
        this.banner = undefined
        this.phase = 'quiet'
        this.remaining = this.peaceInterval()
        this.returningBoss = undefined
        this.bossDefeated = false
        this.ice.reset()
        this.catapults.reset()
        this.mirrors.reset()
        this.effects = []
        this.trolls = []
        this.defenders.clear()
        this.zora.update(w, false, dt)
        return
      }
      if (this.phase === 'march' || this.phase === 'triumph') {
        // Keep the procession on its chosen route when the player edits the village.
        this.battlefield = { ...w, buildings: w.buildings.filter(b => !this.ruins.has(b.id)) }
      } else if (this.phase === 'repair' && this.trolls.length) this.retreat(w)
      else if (this.trolls.length) this.retarget(w)
      else this.battlefield = undefined
    }
    this.zora.update(w, this.phase === 'warning' || this.phase === 'battle', dt)
    if (!this.size) return
    // Nobody comes unasked for a town on the other maps that has nothing to defend itself with.
    if (this.phase === 'quiet' && this.away && !this.defended) return
    this.remaining -= dt
    if (this.phase === 'quiet') {
      if (this.remaining <= 0) this.prepare(w)
      return
    }
    for (const [id, age] of this.ruins) this.ruins.set(id, age + dt)
    for (const effect of this.effects) effect.age += dt
    this.effects = this.effects.filter((e) => e.age < 0.85)
    if (this.phase === 'triumph') {
      if (this.remaining <= 1e-8) this.victoryMarch(w)
      return
    }
    if (this.phase === 'march') {
      for (const t of this.trolls) this.march(this.battlefield ?? w, t, dt)
      this.trolls = this.trolls.filter(t => t.path.length)
      if (this.remaining <= 1e-8) {
        this.trolls = []
        this.phase = 'repair'
        this.remaining = this.recoveryDuration = fullRepairSeconds
      }
      return
    }
    if (this.phase === 'repair') {
      this.tickCatapults(dt)
      this.advanceHome(w, dt)
      for (const t of this.trolls) {
        if (t.marchSpeed !== undefined) this.march(this.battlefield ?? w, t, dt)
        else stepAlongPath(this.battlefield ?? w, t, dt * (3.8 + raiderTypes[t.kind].speed))
      }
      this.trolls = this.trolls.filter((t) => t.path.length)
      if (this.healing) this.heal(dt)
      if (this.remaining <= 1e-8) {
        this.trolls = []
        this.catapults.reset()
        this.damage.clear()
        this.ruins.clear()
        this.battlefield = undefined
        this.victory = false
        this.phase = 'quiet'
        this.remaining = this.peaceInterval(this.bossDefeated || !!this.banner)
        this.banner = undefined
        this.eruption.rest++
        this.returningBoss = undefined
        this.bossDefeated = false
      }
      return
    }
    if (this.phase === 'warning') {
      for (const t of this.trolls) {
        if (t.marchSpeed !== undefined) this.march(w, t, Math.min(dt, this.remaining + dt))
      }
      if (this.remaining > 0) return
      this.phase = 'battle'
      this.remaining = battleDuration
    }
    this.advancePowers(dt)
    this.ice.update(dt, this.trolls, this.ruins, t => this.damageRaider(t, .36))
    this.tickCatapults(dt)
    this.mirrors.update(dt, this.trolls, id => this.ruins.has(id), this.polished.some(id => !this.ruins.has(id)), (t, damage) => this.damageRaider(t, damage))
    const field = this.battlefield ?? w
    const forge = this.magicWeapons
    const groundTroops = this.rito ? this.trolls.filter(t => !t.gliding) : this.trolls
    const knights: Fighter[] = []
    const active = new Map<string, Fighter>()
    for (const person of people) {
      const role = person.role
      if (role !== 'link' && role !== 'knight' && role !== 'archer') continue
      if (role === 'archer' && this.ruins.has(person.owner)) continue
      let key = person.owner
      while (active.has(key)) key += ':2'
      // The royal escort returns to the gate during the warning.
      const p = sample(person, person.guardSide ? 0 : time)
      const known = this.defenders.get(key), f = known ?? fighter(role, p, p.heading)
      // Gorons are made of sterner stuff, and the spear warriors of Zora wear armour.
      if (!known && person.troop) {
        f.troop = person.troop
        f.power = might[f.troop]! * (person.sentry ? sentryPower : 1)
        f.maxHealth = raiderTypes[f.troop].health * 0.8
      } else if (!known && person.sentry) f.power = sentryPower
      else if (!known && this.away && role === 'knight') f.maxHealth = this.desert ? 1.4 : 1.8
      active.set(key, f)
      this.poses.set(person, f)
      if (!f.hp) continue
      if (!this.defenders.has(key) || (role === 'archer' && changed)) {
        f.x = p.x
        f.z = p.z
        f.y = p.y
      }
      f.walking = false
      f.swing = Math.max(0, f.swing - dt)
      f.cooldown -= dt
      f.retry -= dt
      const enemy = nearest(role === 'knight' ? groundTroops : this.trolls, f, role === 'archer' ? 15 : role === 'link' ? 45 : 30)
      if (role === 'archer') {
        if (enemy) this.hit(f, enemy, this.magicTowers.has(person.owner))
        else {
          f.x = p.x
          f.z = p.z
          f.y = p.y
          this.poses.delete(person)
        }
      } else {
        knights.push(f)
        f.contactIn = undefined
        if (!enemy) {
          f.slam = undefined
          continue
        }
        const range = distance(f, enemy)
        if (this.mountain && role === 'knight') f.contactIn = Math.max(f.cooldown, (range - 1.3) / 2.85)
        if (f.slam) {
          this.smash(f, dt)
          continue
        }
        if (f.troop === 'ganondorf' && range <= orbRange) {
          this.castOrb(f, enemy, enemy)
          continue
        }
        if (range <= 1.3 + girth(f)) {
          if (f.troop !== 'stone') this.hit(f, enemy, forge)
          else if (f.cooldown <= 0) {
            f.heading = facing(f, enemy)
            f.lastHand = -(f.lastHand ?? -1)
            f.slam = { age: 0, hand: f.lastHand }
          }
        }
        else {
          if (f.retry <= 0) {
            const step = this.desert || this.rito || this.shadow ? doorstep(field, person.owner, f) : undefined
            f.path = this.way(field, step ?? f, enemy, false, this.lake ? person.owner : '')
            if (step && f.path.length) f.path.unshift(step)
            f.retry = f.path.length ? 0.65 : 2
          }
          stepAlongPath(field, f, dt * (role === 'link' ? 3.6 : 2.85))
        }
      }
    }
    const engaged = new Set<Fighter>()
    for (const f of this.zora.warriors) {
      if (f.state !== 'defend' || !f.hp || f.walking) continue
      knights.push(f)
      active.set(f.id, f)
      f.swing = Math.max(0, f.swing - dt)
      f.cooldown -= dt
      f.retry -= dt
      const closest = nearest(this.trolls, f, Infinity)
      if (!closest) continue
      const enemy = engaged.has(closest) && distance(f, closest) > 2.1
        ? nearest(this.trolls.filter(t => !engaged.has(t)), f, distance(f, closest) + 6) ?? closest
        : closest
      engaged.add(enemy)
      if (distance(f, enemy) <= 2.1) this.hit(f, enemy, forge)
      else {
        if (f.retry <= 0) {
          const allies = this.zora.warriors.filter(g => g !== f && g.hp && distance(f, g) < 5)
          f.path = route(field, f, enemy, false, 1.8, false,
            p => allies.some(g => distance(g, p) < 1.33))
          f.retry = f.path.length ? 0.65 : 1
        }
        let budget = dt * 4.5
        while (budget > 0 && f.path.length) {
          if (this.zora.blocked(f, f.path[0], budget)) break
          budget -= stepAlongPath(field, f, budget)
        }
      }
    }
    this.defenders = active
    this.healingIn -= dt
    if (this.healingIn <= 0) {
      this.healingIn = 2
      const wells = field.buildings.filter(b => b.kind === 'hotSpring' || b.kind === 'wellHouse' || b.kind === 'herbLodge' || (this.lake && b.kind === 'spring') || b.kind === 'witchHut' || (b.enchanted && b.kind === 'well'))
      const healer = [...active.values()].find(f => f.hp && f.troop === 'hinox')
      for (const f of active.values()) {
        if (!f.hp || f.hp >= 1 || !(wells.some(b => distance(b, f) <= 12) || (healer && healer !== f && distance(healer, f) <= 8))) continue
        f.hp = Math.min(1, f.hp + 0.12)
        this.effects.push({ x: f.x, y: f.y + 1, z: f.z, age: 0, kind: 'heal' })
      }
    }
    let collapsed = false
    for (const e of this.effects) {
      if (e.kind !== 'orb') continue
      const victim = e.target
      if (typeof victim !== 'string') {
        e.x = victim.x
        e.y = victim.y
        e.z = victim.z
      }
      if (e.age < orbDuration) continue
      if (typeof victim === 'string') {
        const b = field.buildings.find((b) => b.id === victim && !this.ruins.has(b.id))
        if (!b || !contains(b, e, 0.1)) continue
        if (this.damageBuilding(b, 3)) collapsed = true
      } else if (victim.role === 'troll') {
        if (victim.hp) this.damageRaider(victim as Raider, forge ? 0.7 : 0.5)
        continue
      } else {
        if (!victim.hp || !knights.includes(victim)) continue
        victim.hp = Math.max(0, victim.hp - 0.38 / victim.maxHealth)
      }
      this.effects.push({
        x: e.x, y: e.y, z: e.z, age: 0,
        kind: typeof victim !== 'string' && !victim.hp ? 'smoke' : 'hit',
      })
    }
    this.effects = this.effects.filter((e) => e.kind !== 'orb' || e.age < orbDuration)
    for (const t of this.trolls) {
      if (!t.hp) continue
      t.walking = false
      if (t.frozen) continue
      t.swing = Math.max(0, t.swing - dt)
      t.cooldown -= dt
      if (t.gliding) {
        if (t.path.length) glide(t, dt)
        continue
      }
      if (t.kind === 'hinox') {
        t.healIn = Math.max(0, (t.healIn ?? 0) - dt)
        if (!t.healIn) {
          for (const ally of this.trolls) {
            if (ally === t || !ally.hp || ally.hp >= 1 || ally.gateDelay || distance(t, ally) > 8) continue
            ally.hp = Math.min(1, ally.hp + .35 / ally.maxHealth)
            this.effects.push({ x: ally.x, y: ally.y + raiderTypes[ally.kind].scale, z: ally.z, age: 0, kind: 'heal' })
            t.healIn = 6
          }
          if (t.healIn) this.effects.push({ x: t.x, y: t.y + 2, z: t.z, age: 0, kind: 'healPulse' })
        }
      }
      if (t.kind === 'ganondorf') {
        const defender = nearest(knights, t, 8)
        if (defender) {
          this.castOrb(t, defender, defender)
          continue
        }
        // Aim at the first plot on this approach, so walls still intercept spells.
        if (t.path.length <= 8) {
          const end = t.path.at(-1) ?? t
          const plot = field.buildings.find((b) => !this.ruins.has(b.id) && contains(b, end, 1.06))
          if (plot) {
            this.castOrb(t, { x: plot.x, z: plot.z, y: ground(plot) }, plot.id)
            continue
          }
        }
      }
      const giant = t.kind === 'stone'
      const knight = nearest(knights, t, giant ? giantReach : 1.35)
      const plot = giant && !knight && !t.strike && t.path.length <= 7
        ? field.buildings.find(b => !this.ruins.has(b.id) && contains(b, t, giantReach) && contains(b, t.path.at(-1) ?? t, 1.06))
        : undefined
      if (giant && (t.strike || knight || plot)) {
        if (!t.strike) {
          if (t.cooldown > 0) continue
          const target = knight ?? plot
          if (!target) continue
          t.heading = facing(t, plot ? strikePoint(t, plot) : target)
          t.lastHand = -(t.lastHand ?? -1)
          t.strike = { age: 0, hand: t.lastHand, target: 'id' in target ? target.id : target }
          if (!knight) t.cooldown = 2.4
        }
        const strike = t.strike
        const before = strike.age
        strike.age += dt
        if (before < contactTime && strike.age >= contactTime) {
          const { target, hand } = strike
          if (typeof target === 'string') {
            const b = field.buildings.find(b => b.id === target && !this.ruins.has(b.id) && contains(b, t, giantReach))
            if (b && this.damageBuilding(b, 3)) collapsed = true
          } else if (target.hp && knights.includes(target) && distance(t, target) <= giantReach) {
            this.hit(t, target)
          }
          const fist = giantContact(hand).multiplyScalar(raiderTypes.stone.scale)
          const impact = transform(t, t.heading, fist.x, fist.z)
          this.effects.push({
            ...impact, y: t.y,
            kind: 'impact', age: 0,
          })
        }
        if (strike.age >= recoveryEnd) t.strike = undefined
      } else if (knight) this.hit(t, knight)
      else if (t.path.length) {
        const waypoint = t.path[0]
        stepAlongPath(field, t, dt * raiderTypes[t.kind].speed)
        if (waypoint !== t.path[0]) t.trail.push(waypoint)
      } else {
        const b = field.buildings.find((b) => !this.ruins.has(b.id) && contains(b, t, 1.06))
        if (!b || t.cooldown > 0) continue
        t.heading = facing(t, b)
        t.swing = 0.32
        t.cooldown = 1.35
        if (this.damageBuilding(b, 1)) collapsed = true
        this.effects.push({
          x: t.x + Math.sin(t.heading),
          y: t.y,
          z: t.z + Math.cos(t.heading),
          kind: 'hit',
          age: 0,
        })
      }
    }
    if (collapsed) this.retarget(w)
    if (this.pending.length) this.findWays(this.battlefield ?? w)
    // Those who cannot reach the village at all turn back.
    if (this.away && this.trolls.every(t => !t.hp || t.stranded)) this.remaining = 0
    const boss = this.boss
    this.bossDefeated = !!boss && !boss.hp
    const overrun = this.ruins.size === w.buildings.length && this.ruins.size > 0
    if (overrun || this.remaining <= 0 || this.bossDefeated || !this.trolls.some((t) => t.hp)) {
      this.victory = this.bossDefeated || !this.trolls.some(t => t.hp)
      if (this.victory) this.wins++
      this.effects = this.effects.filter((e) => e.kind !== 'orb')
      this.ice.reset()
      this.mirrors.reset()
      for (const t of this.trolls) {
        t.frozen = 0
        if (t.gliding) {
          t.gliding = false
          t.y = Math.max(0, ground(t))
        }
      }
      this.shields.clear()
      this.healingIn = 0
      this.defenders.clear()
      this.poses.clear()
      if (overrun && !this.victory) {
        const last = w.buildings.reduce((a, b) => this.ruins.get(a.id)! < this.ruins.get(b.id)! ? a : b)
        // Keep the flag outside the walls as the building rises again.
        const plot = footprint(last)
        // In Zora it stands on the platform itself, since there may be water all around.
        const pole = transform(last, last.rotation, -plot.width * (this.lake ? .3 : .4), plot.depth / 2 + (this.lake ? -.4 : .35))
        this.banner = { ...pole, y: this.lake ? floorAt(pole.x, pole.z) : ground(pole) }
        this.phase = 'triumph'
        this.remaining = cheerDuration
        this.catapults.reset()
        this.effects = this.effects.filter(e => e.kind === 'smoke' || e.kind === 'impact')
        this.trolls = this.trolls.filter(t => t.hp > 0)
        for (const t of this.trolls) {
          t.walking = false
          t.swing = 0
          t.strike = undefined
          t.gateDelay = 0
          t.path = []
        }
        return
      }
      this.phase = 'repair'
      if (boss) this.runHome(this.battlefield ?? w, boss)
      this.trolls = this.trolls.filter((t) => t.hp > 0 && t !== boss)
      const longest = repairSeconds(Math.max(0, ...this.damage.values()))
      const retreat = this.trolls.length || this.returningBoss || !longest ? retreatDuration : 0
      this.remaining = this.recoveryDuration = Math.max(retreat, longest)
      if (this.trolls.length) this.retreat(w)
    }
  }
}
