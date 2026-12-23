import { atBridge, facing, isMine, localPoint, polar, terraceAt, type GoronPlots } from '../build/goronPlots.ts'
import { goron, smooth } from '../world/field.ts'
import { type Point, tau } from '../world/geometry.ts'
import { anvil, arc, bridgeZ, climbRoute, hearth, ring } from '../world/goronLayout.ts'

type Motion = 'walk' | 'run' | 'roll' | 'carry'
type Pause = 'talk' | 'sit' | 'smith' | 'rest' | 'home' | 'bathe' | 'train'
const speed = { walk: 0.91, carry: 0.71, run: 1.75, roll: 2.86 }
const { plaza, middle, upper } = goron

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
const walk = (...points: Point[]) => move('walk', points)
function turn(a: number, b: number, f: number) {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f
}

function routine(
  size: number,
  color: string,
  offset: number,
  steps: ReturnType<typeof wait | typeof move>[],
  elder = false,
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
  return { size, color, elder, duration, pose }
}

const red = '#e9322a',
  blue = '#138ecf',
  green = '#22998a',
  purple = '#974c97'
const race = arc(4.79, 0, tau, plaza)
// Keep the near lane clear of the parked ore cart.
const lookout: Point = [28.65, middle, bridgeZ + 0.46],
  cross: Point = [14.45, middle, bridgeZ + 0.46]
const stairs = climbRoute(true)
const rolling = climbRoute(false, -2.14)
const rest: Point = [1.11, plaza, -1.57]

export function goronResidents(plots: GoronPlots) {
  const residents = [
    routine(1.14, red, 0, [wait('sit', [hearth[0] - 2.22, hearth[1], hearth[2] + 0.65], 8, 1.15)], true),
    routine(0.94, green, 0, [wait('sit', [hearth[0] + 2.22, hearth[1], hearth[2] + 0.65], 8, -1.15)]),
    routine(1.04, red, 0, [wait('talk', [-8.26, plaza, 6.53], 7, 1.24)]),
    routine(0.98, purple, 0, [wait('talk', [-6.3, plaza, 7.19], 7, -1.9)]),
    routine(0.9, red, 3, [
      move('roll', [...rolling].reverse().concat([rest])),
      wait('rest', rest, 5.7),
      walk(rest, ...rolling),
      wait('rest', rolling.at(-1)!, 6, 0),
    ]),
    ...[0, 1].map((i) =>
      routine(i ? 0.61 : 0.66, i ? red : blue, i * 10.4, [move('run', race), wait('rest', race[0], 4, 1.57)]),
    ),
    routine(1.02, purple, 9, [
      wait('rest', cross, 4),
      walk(cross, lookout),
      wait('rest', lookout, 7),
      plots.some(p => atBridge(p) && isMine(p)) ? move('carry', [lookout, cross]) : walk(lookout, cross),
    ]),
  ]
  // The westernmost plaza household walks up the winding stairs.
  const west = plots.filter(p => p.kind === 'rockHouse' && p.x < 0 && terraceAt(p) === plaza)
    .sort((a, b) => a.x - b.x)[0]
  plots.forEach((plot, i) => {
    const heading = facing(plot), y = terraceAt(plot)
    const door = localPoint(plot, 0, 0.86)
    const { angle, radius } = polar(plot)
    const inner = y === upper ? 20.86 : y === middle ? 13.96 : 6.85
    const balcony = atBridge(plot) ? localPoint(plot, 1.65, 1.35)
      : ring(Math.min(radius - 1.5, inner), angle, y)
    if (plot.kind === 'rockHouse') {
      const path = plot === west ? [door, ...arc(6.7, angle, -1.53, plaza), ...stairs] : [door, balcony]
      residents.push(routine(0.94, [red, blue, purple, green][i % 4], i * 4 + 8, [
        wait('home', door, 7.8, heading), walk(...path),
        wait('rest', path.at(-1)!, 5, heading), walk(...path.reverse()),
      ]))
    } else if (plot.kind === 'hotSpring') {
      residents.push(routine(0.91, green, i, [wait('bathe', [plot.x, y + 0.08, plot.z], 9, heading)]))
    } else if (plot.kind === 'guardHall') {
      residents.push(routine(1.02, red, i, [wait('train', door, 8, heading)]))
    } else if (plot.kind === 'lavaForge') {
      residents.push(routine(1.04, blue, i, [wait('smith', localPoint(plot, anvil.x, anvil.z - 1.13), 6, heading)]))
    } else if (isMine(plot)) {
      residents.push(routine(1, blue, i * 3, [
        wait('rest', door, 4, heading), move('carry', [door, balcony]),
        wait('rest', balcony, 4, heading), walk(balcony, door),
      ]))
    }
  })
  return residents
}
