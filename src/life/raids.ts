import {
  bridgeSections,
  contains,
  distance,
  nearby,
  walkable,
  type Point,
  type World,
} from '../build/planning.ts'
import { planWave, raiderTypes, villageSize, type RaiderType } from './waves.ts'
import { bank, height, LIMIT, lookout, smooth, stairs, stairHeight } from '../world/field.ts'
import { sample, type Routine } from './routines.ts'

export const repairDuration = 15
export const warningDuration = 10
export const bonusPeaceMinutes = 5
const battleDuration = 3 * 60

type Spot = Point & { y: number }
type Pose = ReturnType<typeof sample>
export type Fighter = Spot & {
  role: 'link' | 'knight' | 'archer' | 'troll'
  hp: number
  maxHealth: number
  heading: number
  stride: number
  cooldown: number
  walking: boolean
  path: Point[]
  retry: number
  swing: number
}
export type Raider = Fighter & {
  kind: RaiderType
  group: number
  targetId: string
  origin: Point
  trail: Point[]
  offset: Point
}
export const orbDuration = 0.6
type Effect = Spot & { age: number } & (
  | { kind: 'hit' | 'smoke' | 'bolt'; from?: Spot }
  | { kind: 'orb'; from: Spot; target: Fighter | string }
)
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

function deckAt(w: World, p: Point) {
  let nearest = Infinity
  let deck: number | undefined
  for (const section of bridgeSections(w)) {
    const d = distance(p, section)
    if (d < nearest && d <= section.radius) {
      nearest = d
      deck = section.deck
    }
  }
  return deck
}

function passable(w: World, p: Point) {
  return bank(p.x, p.z) <= 0.5 ? deckAt(w, p) !== undefined : walkable(w, p, '')
}

// Short, bounded searches on the same terrain and footprint checks as village walks.
// Raiders stop at the first occupied plot. Only villagers can pass through gates.
function route(w: World, start: Point, goal: Point, raid: boolean, range = 1.15, ford = false) {
  const clear = (p: Point) => passable(w, p) || (ford && bank(p.x, p.z) <= 0.5)
  type Node = Point & { previous?: Node; score: number }
  const open: Node[] = [{ x: start.x, z: start.z, score: 0 }]
  const seen = new Set<number>()
  for (let count = 0; open.length && count < 800; count++) {
    let best = 0
    for (let i = 1; i < open.length; i++) if (open[i].score < open[best].score) best = i
    const node = open[best]
    open[best] = open[open.length - 1]
    open.pop()
    if (raid ? w.buildings.some((b) => contains(b, node, 1.05)) : distance(node, goal) < range) {
      const path: Point[] = []
      for (let n = node; n.previous; n = n.previous) path.push({ x: n.x, z: n.z })
      return path.reverse()
    }
    for (let i = 0; i < 8; i++) {
      const dx = Math.round(Math.cos((i * Math.PI) / 4)) * 0.6
      const dz = Math.round(Math.sin((i * Math.PI) / 4)) * 0.6
      const x = node.x + dx,
        z = node.z + dz
      const key = Math.round(x * 2) * 1000 + Math.round(z * 2)
      if (seen.has(key)) continue
      seen.add(key)
      const p = { x, z }
      if (!clear(p) || !clear({ x: x - dx / 2, z: z - dz / 2 })) continue
      open.push({ x, z, previous: node, score: distance(p, goal) })
    }
  }
  return []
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
    const deck = deckAt(w, f)
    f.y = deck === undefined ? ground(f) : deck + 0.018
    f.walking = true
    f.stride += step
  }
  if (step === d) f.path.shift()
  return step
}

function nearest(list: Fighter[], p: Point, range: number) {
  let found: Fighter | undefined
  for (const f of list) {
    const d = distance(f, p)
    if (f.hp > 0 && d <= range) {
      found = f
      range = d
    }
  }
  return found
}

export class Raids {
  phase: 'quiet' | 'warning' | 'battle' | 'repair' = 'quiet'
  remaining: number
  trolls: Raider[] = []
  defenders = new Map<string, Fighter>()
  damage = new Map<string, number>()
  private ruins = new Map<string, number>()
  private battlefield?: World

  returningBoss?: Fighter & { speed: number }
  bossDefeated = false
  get boss() {
    return this.trolls.find((t) => t.kind === 'ganondorf')
  }

  effects: Effect[] = []
  poses = new Map<Routine, Fighter>()
  private world?: World
  private size = 0
  private rand: () => number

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
    for (const t of this.trolls) {
      if (!t.hp) continue
      t.path = []
      if (!buildings.length) continue
      const target =
        buildings.find((b) => b.id === t.targetId) ??
        buildings.reduce((a, b) => distance(a, t) <= distance(b, t) ? a : b)
      t.targetId = target.id
      if (buildings.some((b) => contains(b, t, 1.06))) continue
      const goal = { x: target.x + t.offset.x, z: target.z + t.offset.z }
      t.path = route(field, t, goal, true)
      if (!t.path.length) t.path = route(field, t, target, true)
    }
    for (const f of this.defenders.values()) f.retry = 0
  }

  private runHome(w: World, boss: Fighter) {
    // Use village paths and bridges first. Without a crossing he can wade through the river.
    const exit = { x: -LIMIT + 1, z: lookout.z }
    const path = route(w, boss, exit, false)
    if (!path.length && distance(boss, exit) > 1.15) {
      path.push(...route(w, boss, exit, false, 1.15, true))
    }
    path.push({ x: stairs.foot, z: lookout.z }, lookout)
    const length = path.reduce((sum, p, i) => sum + distance(path[i - 1] ?? boss, p), 0)
    this.returningBoss = { ...boss, path, swing: 0, speed: Math.max(6, length / repairDuration) }
  }

  private advanceHome(w: World, dt: number) {
    const runner = this.returningBoss
    if (!runner) return
    // Carry unused distance across short waypoints, even on slow frames.
    let budget = dt * runner.speed
    while (budget > 0 && runner.path.length) budget -= stepAlongPath(w, runner, budget)
    if (runner.x <= stairs.foot) runner.y = stairHeight(runner.x) + 0.045
    if (!runner.path.length) this.returningBoss = undefined
  }

  private retreat(w: World) {
    // Cross the ruins on the way out. Prefer a fresh route after village edits,
    // with the actual approach as a fallback for winding paths.
    const field = { ...w, buildings: w.buildings.filter((b) => !this.ruins.has(b.id)) }
    this.battlefield = field
    for (const t of this.trolls) {
      t.swing = 0
      t.path = route(field, t, t.origin, false)
      if (!t.path.length && distance(t, t.origin) > 1.15) t.path = [...t.trail].reverse()
      const edge = t.path.at(-1) ?? t
      const tree = nearby(w, t.origin)
        .filter((f) => f.kind !== 'Boulder' && !w.buildings.some((b) => contains(b, f, 12)))
        .sort((a, b) => distance(a, t.origin) - distance(b, t.origin))[0]
      if (tree) t.path.push(...route(field, edge, tree, false, 2.2))
    }
  }

  constructor(rand = Math.random) {
    this.rand = rand
    this.remaining = this.peaceInterval()
  }

  private peaceInterval() {
    return (5 + this.rand() * 5) * 60
  }

  startNow(w: World) {
    if (this.phase !== 'quiet' || !villageSize(w)) return false
    this.prepare(w)
    return this.trolls.length > 0
  }

  private prepare(w: World) {
    const { types, split } = planWave(villageSize(w), this.rand)
    const angle = this.rand() * Math.PI * 2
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
            const p = { x: goal.x + depth * dx, z: goal.z + depth * dz }
            if (
              !walkable(w, p, '') ||
              w.buildings.some((b) => contains(b, p, 12)) ||
              party.some((t) => distance(p, t) < 1.5)
            )
              continue
            const path = route(w, p, goal, true)
            if (!path.length) {
              if (party.length === start) break
              continue
            }
            const kind = types[party.length]
            party.push({
              ...fighter('troll', p, facing(p, goal)),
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
    addGroup(0, split ? Math.ceil(types.length / 2) : types.length, angle)
    if (split) addGroup(1, types.length, angle + Math.PI)
    if (party.length < types.length) addGroup(0, types.length, angle + Math.PI / 2)
    if (party.length === types.length && party.length) {
      this.trolls = party
      this.phase = 'warning'
      this.remaining = warningDuration
    } else this.remaining = 15
  }

  private hit(f: Fighter, victim: Fighter) {
    f.heading = facing(f, victim)
    if (f.cooldown > 0) return
    const ranged = f.role === 'archer'
    f.swing = 0.32
    f.cooldown = ranged ? 1.45 : 0.95
    const damage = { archer: 0.25, link: 0.68, knight: 0.34, troll: 0.12 }[f.role]
    victim.hp = Math.max(0, victim.hp - damage / victim.maxHealth)
    const { x, y, z } = victim
    if (ranged)
      this.effects.push({ x, y, z, age: 0, kind: 'bolt', from: { x: f.x, y: f.y, z: f.z } })
    const escaped = !victim.hp && victim === this.boss
    this.effects.push({ x, y, z, age: ranged ? -0.25 : 0, kind: victim.hp || escaped ? 'hit' : 'smoke' })
  }

  private castOrb(t: Raider, p: Spot, target: Fighter | string) {
    t.heading = facing(t, p)
    if (t.cooldown > 0) return
    t.swing = 0.32
    t.cooldown = 2.3
    const from = { x: t.x, y: t.y + 1.35, z: t.z }
    this.effects.push({ x: p.x, y: p.y, z: p.z, age: 0, kind: 'orb', from, target })
  }

  private damageBuilding(b: World['buildings'][number], power: number) {
    const fortified = b.kind === 'wall' || b.kind === 'gate' || b.kind === 'tower'
    const loss = (this.damage.get(b.id) ?? 0) + power * (fortified ? 0.04 : 0.1)
    if (loss < 1 - Number.EPSILON) {
      this.damage.set(b.id, loss)
      return false
    }
    this.damage.set(b.id, 1)
    this.ruins.set(b.id, 0)
    this.effects.push({ x: b.x, y: ground(b), z: b.z, kind: 'smoke', age: -0.25 })
    return true
  }

  tick(w: World, people: Routine[], time: number, dt: number) {
    this.poses.clear()
    const changed = this.world !== w
    if (changed) {
      this.world = w
      this.size = villageSize(w)
      for (const id of this.damage.keys())
        if (!w.buildings.some((b) => b.id === id)) {
          this.damage.delete(id)
          this.ruins.delete(id)
        }
      if (!this.size) {
        this.damage.clear()
        this.ruins.clear()
        this.battlefield = undefined
        this.phase = 'quiet'
        this.remaining = this.peaceInterval()
        this.returningBoss = undefined
        this.bossDefeated = false
        this.effects = []
        this.trolls = []
        this.defenders.clear()
        return
      }
      if (this.phase === 'repair' && this.trolls.length) this.retreat(w)
      else if (this.trolls.length) this.retarget(w)
      else this.battlefield = undefined
    }
    if (!this.size) return
    this.remaining -= dt
    if (this.phase === 'quiet') {
      if (this.remaining <= 0) this.prepare(w)
      return
    }
    for (const [id, age] of this.ruins) this.ruins.set(id, age + dt)
    for (const effect of this.effects) effect.age += dt
    this.effects = this.effects.filter((e) => e.age < 0.85)
    if (this.phase === 'repair') {
      this.advanceHome(w, dt)
      for (const t of this.trolls) {
        stepAlongPath(this.battlefield ?? w, t, dt * (3.8 + raiderTypes[t.kind].speed))
      }
      this.trolls = this.trolls.filter((t) => t.path.length)
      // Restore the same fraction of each building's initial damage over the repair phase.
      const fraction = Math.max(0, this.remaining) / (this.remaining + dt)
      for (const [id, value] of this.damage) this.damage.set(id, value * fraction)
      if (this.remaining <= 0) {
        this.trolls = []
        this.damage.clear()
        this.ruins.clear()
        this.battlefield = undefined
        this.phase = 'quiet'
        this.remaining = this.peaceInterval() + (this.bossDefeated ? bonusPeaceMinutes * 60 : 0)
        this.returningBoss = undefined
        this.bossDefeated = false
      }
      return
    }
    if (this.phase === 'warning') {
      if (this.remaining > 0) return
      this.phase = 'battle'
      this.remaining = battleDuration
    }
    const field = this.battlefield ?? w
    const knights: Fighter[] = []
    const active = new Map<string, Fighter>()
    for (const person of people) {
      const role = person.role
      if (role !== 'link' && role !== 'knight' && role !== 'archer') continue
      if (role === 'archer' && this.ruins.has(person.owner)) continue
      const key = person.owner + (active.has(person.owner) ? ':2' : '')
      const p = sample(person, time)
      const f = this.defenders.get(key) ?? fighter(role, p, p.heading)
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
      const enemy = nearest(this.trolls, f, role === 'archer' ? 15 : role === 'link' ? 45 : 30)
      if (role === 'archer') {
        if (enemy) this.hit(f, enemy)
        else {
          f.x = p.x
          f.z = p.z
          f.y = p.y
          this.poses.delete(person)
        }
      } else {
        knights.push(f)
        if (!enemy) continue
        if (distance(f, enemy) <= 1.3) this.hit(f, enemy)
        else {
          if (f.retry <= 0) {
            f.path = route(field, f, enemy, false)
            f.retry = f.path.length ? 0.65 : 2
          }
          stepAlongPath(field, f, dt * (role === 'link' ? 3.6 : 2.85))
        }
      }
    }
    this.defenders = active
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
      t.swing = Math.max(0, t.swing - dt)
      t.cooldown -= dt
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
      const knight = nearest(knights, t, 1.35)
      if (knight) this.hit(t, knight)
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
    const boss = this.boss
    this.bossDefeated = !!boss && !boss.hp
    if (this.remaining <= 0 || this.bossDefeated || !this.trolls.some((t) => t.hp)) {
      if (boss) this.runHome(this.battlefield ?? w, boss)
      this.effects = this.effects.filter((e) => e.kind !== 'orb')
      this.phase = 'repair'
      this.remaining = repairDuration
      this.trolls = this.trolls.filter((t) => t.hp > 0 && t !== boss)
      if (this.trolls.length) this.retreat(w)
      this.defenders.clear()
    }
  }
}
