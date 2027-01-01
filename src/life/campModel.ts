import { Batch, tau, type Point } from '../world/geometry.ts'
import { height, random } from '../world/field.ts'
import { fireOffset, type Camp } from '../world/camps.ts'

const bark = '#774124',
  wood = '#ae6231',
  cut = '#f2b966',
  rope = '#ffdb91'
const iron = '#422f35'

function tent(b: Batch, y: number, east: boolean) {
  const hide = east ? '#c55432' : '#c16b32'
  const trim = east ? '#38676a' : '#9a3525'
  const front = -1.84,
    rear = -3.76
  const peak = y + 2.45
  b.tri([-1.57, y, rear], [0, peak, rear], [1.57, y, rear], '#572c20')
  b.tri([-1.48, y, front - 0.1], [0, peak, front - 0.1], [1.48, y, front - 0.1], '#3c2525')
  b.box(0, peak, -2.78, 0.15, 0.15, 2.65, bark)
  for (const s of [-1, 1]) {
    const roof = (f: number, z: number, lift = 0): Point => [
      s * (1.63 * f + lift),
      peak - 2.45 * f + lift,
      z,
    ]
    for (let i = 0; i < 4; i++) {
      const z = front - 0.5 * i
      b.quad(roof(0, z), roof(0, z - 0.5), roof(1, z - 0.5), roof(1, z), i % 2 ? '#df9246' : hide)
      b.quad(
        roof(0.73, z, 0.01),
        roof(0.73, z - 0.5, 0.01),
        roof(0.9, z - 0.5, 0.01),
        roof(0.9, z, 0.01),
        trim,
      )
      b.tri(roof(0.86, z, 0.025), roof(0.86, z - 0.43, 0.025), roof(0.75, z - 0.215, 0.025), rope)
    }
    b.quad(
      roof(0, front),
      roof(1, front),
      [s * 0.91, y, front + 0.15],
      [0, peak - 0.68, front + 0.1],
      '#f3bb64',
    )
    b.tri(
      [0, peak, front + 0.16],
      [s * 0.56, peak - 0.81, front + 0.16],
      [0, peak - 1.13, front + 0.16],
      trim,
    )
    for (const z of [front + 0.26, rear]) {
      b.column(s * 1.68, y - 0.07, z, 0.102, 0.076, 2.98, 7, wood, -s * 1.96)
      b.column(s * 1.78, y - 0.03, z, 0.1, 0.087, 0.57, 6, bark)
      b.column(s * 1.78, y + 0.3, z, 0.116, 0.116, 0.106, 6, cut)
    }
    b.box(s * 0.135, peak - 0.55, front + 0.2, 0.109, 0.32, 0.05, rope, s * -0.5)
  }
  b.column(0, peak - 0.14, front + 0.26, 0.165, 0.165, 0.19, 7, cut)
  b.column(0, peak, rear + 0.38, 0.054, 0.046, 1.24, 6, bark)
  b.tri(
    [0, peak + 1.21, rear + 0.38],
    [0, peak + 0.64, rear + 0.38],
    [0.96, peak + 0.83, rear + 0.5],
    trim,
  )
}

function barrel(b: Batch, x: number, y: number, z: number) {
  b.column(x, y, z, 0.37, 0.446, 0.54, 11, wood)
  b.column(x, y + 0.54, z, 0.446, 0.37, 0.51, 11, '#c07a40')
  b.column(x, y + 1.05, z, 0.33, 0.33, 0.016, 11, cut)
  for (const h of [0.13, 0.79]) b.column(x, y + h, z, 0.43, 0.43, 0.104, 11, iron)
}

export function campModel(site: Camp) {
  const b = new Batch(),
    rand = random(site.id === 'east' ? 77 : 56)
  const base = height(site.x, site.z)
  const floor = (x: number, z: number) => height(site.x + x, site.z + z) - base
  // A worn, uneven patch of earth following the slope of the clearing.
  const rings: Point[][] = []
  for (let j = 0; j <= 6; j++) {
    const ring: Point[] = []
    for (let i = 0; i < 32; i++) {
      const a = (i * tau) / 32
      const r = j * (0.63 + 0.085 * rand())
      const x = Math.sin(a) * r,
        z = Math.cos(a) * r - 0.34
      ring.push([x, floor(x, z) + 0.022, z])
    }
    if (j)
      for (let i = 0; i < ring.length; i++) {
        const k = (i + 1) % ring.length
        const tone =
          j === 1 ? '#925035' : j === 6 ? '#c4ae57' : rand() < 0.55 ? '#dba35d' : '#dfa960'
        b.quad(rings[j - 1][i], ring[i], ring[k], rings[j - 1][k], tone)
      }
    rings.push(ring)
  }
  tent(b, floor(0, -2.7) - 0.17, site.id === 'east')
  // Scattered chips and pebbles break up the bare earth by the fire.
  for (let i = 0; i < 38; i++) {
    const a = rand() * tau,
      r = 0.88 + 2.67 * rand()
    const x = r * Math.cos(a),
      z = r * Math.sin(a)
    b.box(
      x,
      floor(x, z) + 0.034,
      z,
      0.05 + rand() * 0.111,
      0.021,
      0.063,
      i % 2 ? '#f5c074' : '#bf8244',
      0,
      a,
    )
  }
  const jug = floor(2.26, 1.72)
  b.column(2.26, jug, 1.72, 0.25, 0.385, 0.42, 9, '#963f29')
  b.column(2.26, jug + 0.42, 1.72, 0.385, 0.242, 0.25, 9, '#d36b38')
  b.column(2.26, jug + 0.35, 1.72, 0.377, 0.373, 0.11, 9, rope)
  b.column(2.26, jug + 0.67, 1.72, 0.286, 0.286, 0.085, 9, cut)
  b.column(2.26, jug + 0.755, 1.72, 0.204, 0.204, 0.006, 9, iron)
  for (const s of [-1, 1]) {
    barrel(b, 2.54 * s, floor(2.54 * s, -1.72) - 0.04, -1.72)
    // Short, rope-bound split rail fences leave the entrance open.
    for (const z of [-0.62, 0.72, 2.06]) {
      const x = s * (3.4 - z * 0.227),
        y = floor(x, z)
      b.column(x, y - 0.12, z, 0.128, 0.104, 1.34, 7, wood, -s * 0.14, 0.11)
      b.column(x - s * 0.14, y + 1.22, z + 0.11, 0.104, 0.075, 0.094, 7, cut)
      b.column(x - s * 0.09, y + 0.79, z + 0.08, 0.142, 0.142, 0.13, 7, rope)
    }
    for (const h of [0.38, 0.85])
      b.box(3.21 * s, floor(3.21 * s, 0.72) + h, 0.72, 0.17, 0.16, 3.27, bark, 0, -s * 0.22)
    b.column(s * 0.76, -0.06, fireOffset, 0.075, 0.054, 1.35, 7, bark, -0.1 * s)
    b.column(s * 0.68, 0.98, fireOffset, 0.043, 0.039, 0.32, 6, wood, s * 0.17)
  }
  for (let i = 0; i < 5; i++) {
    const k = i < 3 ? i : i - 2.5
    const x = -2.58 + k * 0.308,
      z = 1.98 + k * 0.08
    const y = floor(x, z) + 0.15 + (i < 3 ? 0 : 0.303)
    b.box(x, y, z, 0.286, 0.302, 1.29, i % 2 ? bark : wood, 0, 0.26)
    b.box(x + 0.167, y, z + 0.625, 0.227, 0.24, 0.024, cut, 0, 0.26)
  }
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10,
      x = Math.sin(a) * 0.576,
      z = fireOffset + Math.cos(a) * 0.576
    b.blob(x, floor(x, z) + 0.119, z, 0.224, 0.17, 0.19, 6, i % 2 ? '#85736b' : '#aa9681', rand)
  }
  for (const a of [-0.77, 0.77]) b.box(0, 0.145, fireOffset, 0.165, 0.141, 0.92, '#46271f', 0, a)
  b.box(0, 1.176, fireOffset, 1.88, 0.094, 0.106, wood)
  for (const s of [-1, 1])
    b.column(s * 0.344, 0.963, fireOffset, 0.024, 0.024, 0.23, 6, iron, -s * 0.19)
  b.column(0, 0.69, fireOffset, 0.242, 0.395, 0.19, 11, iron)
  b.column(0, 0.875, fireOffset, 0.395, 0.325, 0.153, 11, '#342933')
  b.column(0, 1, fireOffset, 0.368, 0.37, 0.056, 11, '#615051')
  b.column(0, 1.055, fireOffset, 0.306, 0.306, 0.013, 11, '#bc4e18')
  return b.geometry()
}

export function fireModel(edge = '#ff6314', core = '#ffdf37') {
  const b = new Batch()
  for (let i = 0; i < 7; i++) {
    const a = (i * tau) / 7,
      x = Math.sin(a) * 0.263,
      z = Math.cos(a) * 0.263
    b.column(x, 0, z, 0.177, 0, 0.32 + (i % 3) * 0.099, 6, edge, -x * 0.31, -z * 0.31)
    b.column(x * 1.29, 0, z * 1.29, 0.134, 0, 0.31, 5, core, 0.047)
  }
  return b.geometry()
}
