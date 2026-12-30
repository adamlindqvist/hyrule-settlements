import { besideDoor } from '../build/goronModels.ts'
import { platform } from '../build/goronFort.ts'
import { distance, hasBridge, isFort, plotHeight, roadProfile, transform, type GoronModel, type Structure, type World } from '../build/planning.ts'
import { height, smooth } from '../world/field.ts'
import { type Point, tau } from '../world/geometry.ts'
import { anvil } from '../world/goronLayout.ts'
import { hearthPlace } from '../world/goronLand.ts'
import { routine as watch, type Routine } from './routines.ts'
import { deckAt, route } from './walking.ts'

type Motion = 'walk' | 'run' | 'roll' | 'carry'
type Pause = 'talk' | 'sit' | 'smith' | 'rest' | 'home' | 'bathe' | 'train'
const speed = { walk: 0.91, carry: 0.71, run: 1.75, roll: 2.86 }

function wait(action: Pause, point: Point, duration: number, heading = 0) {
  return { action, duration, point, heading }
}

function move(action: Motion, path: Point[]) {
  // Use 3D arc length for both footfalls and travel time, including on slopes.
  let distance = 0
  const segments = path.slice(1).map(([x, y, z], i) => {
    const a = path[i],
      dx = x - a[0],
      dy = y - a[1],
      dz = z - a[2]
    const start = distance
    distance += Math.hypot(dx, dy, dz)
    return { start, end: distance, a, dx, dy, dz, heading: Math.atan2(dx, dz) }
  })
  return { action, segments, duration: distance / speed[action], distance, heading: segments.at(-1)!.heading }
}
function turn(a: number, b: number, f: number) {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f
}

function routine(
  size: number,
  variant: number,
  offset: number,
  steps: ReturnType<typeof wait | typeof move>[],
  style: 'elder' | 'crest' | 'bun' | 'miner' | 'guard' | 'tuft' = (['tuft', 'crest', 'bun'] as const)[variant % 3],
) {
  const duration = steps.reduce((total, s) => total + s.duration, 0)
  function pose(time: number) {
    let t = (time + offset) % duration
    let i = 0
    while (i + 1 < steps.length && t >= steps[i].duration) t -= steps[i++].duration
    const step = steps[i],
      prev = steps[(i + steps.length - 1) % steps.length]
    const action = step.action,
      progress = t / step.duration
    let x,
      y,
      z,
      heading,
      travel = 0,
      tuck = 0,
      grade = 0
    if ('segments' in step) {
      travel = step.distance * progress
      const k = step.segments.findIndex((s) => travel <= s.end)
      const seg = step.segments[k]
      const f = (travel - seg.start) / (seg.end - seg.start)
      x = seg.a[0] + seg.dx * f
      y = seg.a[1] + seg.dy * f
      z = seg.a[2] + seg.dz * f
      grade = Math.atan2(seg.dy, Math.hypot(seg.dx, seg.dz))
      const before = step.segments[k - 1]?.heading ?? seg.heading
      const after = step.segments[k + 1]?.heading ?? seg.heading
      heading = turn(turn(before, seg.heading, 0.5), turn(seg.heading, after, 0.5), f)
      if (action === 'roll') tuck = smooth(0, 0.55, t) * smooth(0, 0.65, step.duration - t)
    } else {
      ;[x, y, z] = step.point
      heading = step.heading
    }
    const inside = action === 'home' ? smooth(0, 1.9, Math.min(t, step.duration - t)) : 0
    if (action === 'home') {
      travel = inside * 1.82
      x -= Math.sin(heading) * travel
      z -= Math.cos(heading) * travel
      if (progress < 0.5) heading += Math.PI
    }
    heading = turn(prev.heading, heading, smooth(0, Math.min(0.65, step.duration), t))
    const walking = 'segments' in step || action === 'home'
    const pace = walking ? smooth(0, 0.5, Math.min(t, step.duration - t)) : 0
    return { x, y, z, heading, action, grade, progress, travel, pace, tuck, visible: inside < 1 ? 1 : 0 }
  }
  const color = colors[variant % colors.length]
  const tint = ['#ffffff', '#ffcfad', '#fff2bd', '#eab9a4', '#ffe4d5'][variant % 5]
  const width = 0.9 + (variant % 7) * 0.035
  const rhythm = 1.28 + (variant % 11) * 0.054
  return { size, width, tint, style, color, rhythm, duration, pose, owner: undefined as string | undefined, person: undefined as Post | undefined }
}

// Those who defend the village have a post, which the raids move them from.
type Post = Routine
function onDuty(resident: ReturnType<typeof routine>, owner: string, role: 'archer' | 'knight', [x, y, z]: Point, heading: number) {
  const post = watch(owner, role, [{ x, y, z }], 1, 0)
  post.wait(60, 'watch', heading)
  return { ...resident, owner, person: post.finish() }
}

const colors = ['#e9322a', '#138ecf', '#22998a', '#974c97', '#ef7622', '#4354a6', '#9db838', '#ce3569']
const at = (w: World, x: number, z: number): Point => [x, (deckAt(w, { x, z }) ?? height(x, z)) + 0.04, z]
// Places to go. A Goron visits work and rest before calling on a neighbour.
const sights: GoronModel[] = ['hotSpring', 'lavaForge', 'oreMill', 'stoneMine', 'ironMine', 'guardHall', 'chiefHall']
const mines: GoronModel[] = ['stoneMine', 'ironMine', 'oreMill']

// A walk over open ground, or along a road where the direct way is barred by lava.
function trip(w: World, from: Point, to: Point) {
  const start = { x: from[0], z: from[2] }, goal = { x: to[0], z: to[2] }
  let path = route(w, start, goal, false, 1.3)
  if (!path.length) for (const road of w.roads) {
    if (!hasBridge(road.points, road.width)) continue
    const line = roadProfile(road.points, road.width).map(({ x, z }) => ({ x, z }))
    if (distance(line.at(-1)!, start) + distance(line[0], goal) < distance(line[0], start) + distance(line.at(-1)!, goal)) line.reverse()
    const near = distance(start, line[0]) < 1.5 ? [start] : route(w, start, line[0], false)
    const far = distance(line.at(-1)!, goal) < 1.5 ? [goal] : route(w, line.at(-1)!, goal, false, 1.3)
    if (near.length && far.length) {
      path = [...near, ...line.filter((_, i) => i % 3 === 0), line.at(-1)!, ...far]
      break
    }
  }
  if (!path.length) return
  // Drop the small steps of the search wherever the walk stays straight.
  const bends = path.filter((p, i) => {
    const a = path[i - 1], b = path[i + 1]
    return !a || !b || i % 4 === 0 || Math.abs((p.x - a.x) * (b.z - p.z) - (p.z - a.z) * (b.x - p.x)) > 0.01
  })
  return [from, ...bends.map(p => at(w, p.x, p.z))]
}

export function goronResidents(w: World) {
  const { x: hx, z: hz } = hearthPlace
  const around = (turn: number, radius: number) => at(w, hx + radius * Math.sin(turn), hz + radius * Math.cos(turn))
  const lap = Array.from({ length: 41 }, (_, i) => around(i * tau / 40, 6.4))
  const residents = [
    routine(1.14, 0, 0, [wait('sit', around(0.5, 3.1), 8, 0.5 + Math.PI)], 'elder'),
    routine(0.94, 2, 0, [wait('sit', around(2.4, 3.1), 8, 2.4 + Math.PI)]),
    routine(1.02, 19, 0, [wait('talk', around(4.1, 3.6), 7, 4.1 + Math.PI)]),
    routine(0.64, 9, 5, [move('run', lap), wait('rest', lap[0], 4, 1.57)]),
  ]
  for (const [i, b] of w.buildings.entries()) {
    // Keep appearance stable when another building is removed.
    let variant = 17
    for (const c of b.id) variant = (Math.imul(variant, 31) + c.charCodeAt(0)) >>> 0
    if (b.kind === 'tower') {
      // The lookout stands on top and turns from one side to the other.
      const post = transform(b, b.rotation, 0.35, 0.3), y = plotHeight(b) + platform + 0.02
      residents.push(onDuty(routine(0.98, variant, i * 5, [-1.1, 0, 1.1, 0].map(turn => wait('rest', [post.x, y, post.z], 6, b.rotation + turn))),
        b.id, 'archer', [post.x, y, post.z], b.rotation))
      continue
    }
    if (isFort(b.kind)) continue
    const kind = b.kind as GoronModel, heading = b.rotation
    const local = (x: number, z: number) => {
      const p = besideDoor(kind, x, z), q = transform(b, b.rotation, p.x, p.z)
      return at(w, q.x, q.z)
    }
    const door = local(0, 1), porch = local(0, 3.4)
    if (kind === 'rockHouse' || kind === 'caveHome' || kind === 'chiefHall') {
      const from: Structure[] = w.buildings.filter(o => o.id !== b.id && !isFort(o.kind) && distance(o, b) < 60)
      from.sort((o, q) => Number(!sights.includes(o.kind as GoronModel)) - Number(!sights.includes(q.kind as GoronModel)) || distance(o, b) - distance(q, b))
      // Try a few goals, starting with a different one for every home. Everyone likes the fire.
      const goals = from.slice(0, 3).map(o => {
        const p = besideDoor(o.kind as GoronModel, 0, 3.6), q = transform(o, o.rotation, p.x, p.z)
        return at(w, q.x, q.z)
      })
      if (distance(b, hearthPlace) < 60) goals.splice(i % 2, 0, around(i * 1.9, 5))
      let path: Point[] | undefined
      for (let k = 0; k < goals.length && !path; k++) path = trip(w, porch, goals[(k + i) % goals.length])
      const way = [door, ...path ?? [porch]]
      residents.push(routine(0.82 + (variant % 9) * 0.035, variant, i * 4 + 8, [
        wait('home', door, 7.8, heading), move('walk', way), wait('talk', way.at(-1)!, 7, heading), move('walk', [...way].reverse()),
      ]))
      // The chief receives guests on the steps.
      if (kind === 'chiefHall') residents.push(routine(1.2, 24, i, [wait('talk', local(-1.4, 3), 8, heading + 0.5)]))
    } else if (kind === 'hotSpring') {
      const [x, y, z] = local(0, 0)
      residents.push(routine(0.91, variant, i, [wait('bathe', [x, y + 0.1, z], 9, heading)]))
    } else if (kind === 'guardHall') {
      // Two warriors practise in front of their hall, and march out when the alarm sounds.
      for (const s of [-1, 1]) residents.push(onDuty(routine(s < 0 ? 1.12 : 1.04, variant + (s < 0 ? 0 : 3), i + s, [wait('train', local(s * 1.7, 3.2), 8, heading - s * 0.4)], 'guard'),
        b.id, 'knight', local(s * 1.7, 3.2), heading))
    } else if (kind === 'lavaForge') {
      residents.push(routine(1.04, variant, i, [wait('smith', local(anvil.x, anvil.z - 1.2), 6, heading)]))
    } else if (kind === 'cannonTower') {
      const [a, c] = [local(-2.4, 3.8), local(2.4, 3.8)]
      residents.push(routine(1.05, variant, i * 2, [wait('rest', a, 5, heading), move('walk', [a, c]), wait('rest', c, 5, heading), move('walk', [c, a])]))
    } else if (mines.includes(kind)) {
      const heap = local(2.4, 3)
      residents.push(routine(1, variant, i * 3, [
        wait('rest', porch, 4, heading), move('carry', [porch, heap]), wait('rest', heap, 4, heading), move('walk', [heap, porch]),
      ], 'miner'))
    }
  }
  return residents
}
