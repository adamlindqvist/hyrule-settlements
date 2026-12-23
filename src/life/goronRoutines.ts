import { goron, smooth } from '../world/field.ts'
import { type Point, tau } from '../world/geometry.ts'
import { anvil, arc, bridgeZ, climbRoute, hearth, homes, ring } from '../world/goronLayout.ts'

type Motion = 'walk' | 'run' | 'roll' | 'carry'
type Pause = 'talk' | 'sit' | 'smith' | 'rest' | 'home'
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

function doorstep(index: number): Point {
  const {
    door: [x, y, z],
    angle,
  } = homes[index]
  return [x - 0.8 * Math.sin(angle * 0.8), y, z + 0.8 * Math.cos(angle * 0.8)]
}
const home = (i: number) => wait('home', doorstep(i), 7.8, -homes[i].angle * 0.8)
const red = '#e9322a',
  blue = '#138ecf',
  green = '#22998a',
  purple = '#974c97'
const mine: Point = [-6.2, upper, -13.85],
  furnace: Point = [9.64, plaza, 2.54]
const stairs = climbRoute(true)
const race = arc(4.79, 0, tau, plaza)
const balcony = arc(15.15, 0.12, -0.61, middle)
const stop: Point = [-14.32, middle, 7.88]
const lookout: Point = [28.65, middle, bridgeZ],
  cross: Point = [14.45, middle, bridgeZ]
const upperView = ring(21.54, 0.611, upper)
const miners = [
  wait('rest', mine, 5.5, Math.PI),
  move('carry', [
    mine,
    ...arc(21.84, -0.285, 0.4, upper),
    ...climbRoute(false).reverse(),
    [4.4, plaza, 0.26],
    furnace,
  ]),
  wait('rest', furnace, 5.8, 2),
  walk(furnace, [6.68, plaza, 0.06], ...climbRoute(false, 2.1), ...arc(21.84, 0.474, -0.23, upper), mine),
]
const rolling = climbRoute(false, -2.14)
const rest: Point = [1.11, plaza, -1.57]

export const gorons = [
  routine(1.14, red, 0, [wait('sit', [hearth[0] - 2.22, hearth[1], hearth[2] + 0.65], 8, 1.15)], true),
  routine(0.94, green, 0, [wait('sit', [hearth[0] + 2.22, hearth[1], hearth[2] + 0.65], 8, -1.15)]),
  routine(1.15, blue, 0, [wait('smith', [anvil[0], plaza, anvil[2] - 1.13], 6)]),
  routine(1.04, red, 0, [wait('talk', [-8.26, plaza, 6.53], 7, 1.24)]),
  routine(0.98, purple, 0, [wait('talk', [-6.3, plaza, 7.19], 7, -1.9)]),
  routine(1.08, blue, 14, miners),
  routine(1.08, green, 61, miners),
  routine(0.9, red, 3, [
    move('roll', [...rolling].reverse().concat([rest])),
    wait('rest', rest, 5.7),
    walk(rest, ...rolling),
    wait('rest', rolling.at(-1)!, 6, 0),
  ]),
  ...[0, 1].map((i) =>
    routine(i ? 0.61 : 0.66, i ? red : blue, i * 10.4, [move('run', race), wait('rest', race[0], 4, 1.57)]),
  ),
  routine(0.96, blue, 5, [
    home(3),
    walk(doorstep(3), ...balcony, doorstep(2)),
    home(2),
    walk(doorstep(2), ...balcony.slice().reverse(), doorstep(3)),
  ]),
  routine(1.04, red, 14, [
    home(0),
    walk(doorstep(0), ...arc(6.6, -0.7, -1.53, plaza), ...stairs, doorstep(4)),
    home(4),
    walk(doorstep(4), ...stairs.slice().reverse(), ...arc(6.6, -1.53, -0.7, plaza), doorstep(0)),
  ]),
  routine(0.96, green, 8, [
    home(5),
    walk(doorstep(5), upperView),
    wait('rest', upperView, 6, -1),
    walk(upperView, doorstep(5)),
  ]),
  routine(1.02, purple, 9, [
    wait('rest', cross, 4),
    walk(cross, lookout),
    wait('rest', lookout, 7),
    walk(lookout, cross),
  ]),
  routine(1, red, 10, [
    home(1),
    walk(doorstep(1), [-15.72, middle, 3.54], stop),
    wait('rest', stop, 6),
    walk(stop, [-15.72, middle, 3.54], doorstep(1)),
  ]),
]
