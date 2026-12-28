import { random } from '../world/field.ts'
import { Batch, outer, tau, type Point } from '../world/geometry.ts'

const stone = '#c9bbaa', trim = '#f2dfbe', shadow = '#897979', recess = '#423946'
const slate = ['#243453', '#354c79', '#405e8c', '#334b75']
const brass = '#deb46a'
const sides = [-1, 1]

// Landings on the palace axis, shared by the stonework and Rhomam's walk.
// Each entry gives the local depth, elevation and steps from the previous landing.
export const approach = [
  { z: 0.62, y: 3.28, steps: 0 },
  { z: 1.56, y: 3.28, steps: 0 },
  { z: 4.5, y: 0.48, steps: 14 },
  { z: 6.1, y: 0.48, steps: 0 },
  { z: 7, y: 0.16, steps: 4 },
]
export const guardPost = { x: 1.49, y: 0.24, z: 6.08 }

export const gardenPath = { beds: [3.1, 4.86], z: 6.83, y: 0.24 }

function flowerBeds(b: Batch) {
  const rand = random(1843)
  const colors = ['#fff8dd', '#fe4589', '#5289ff', '#b453ec', '#ffcc21']
  for (const sign of sides) {
    // Continue the guard platform as a paved walk in front of the flowers.
    b.box(sign * 3.84, -0.84, 6.55, 3.82, 2, 0.9, shadow)
    b.box(sign * 3.84, 0.2, 6.55, 3.82, 0.08, 0.9, trim)
    for (const [i, center] of gardenPath.beds.entries()) {
      const x = sign * center, z = gardenPath.z - 0.96
      b.box(x, -0.72, z, 1.63, 2.26, 0.93, stone)
      b.box(x, 0.42, z, 1.72, 0.13, 1, trim)
      b.box(x, 0.49, z, 1.54, 0.06, 0.84, '#703e27')
      for (let j = 0; j < 15; j++) {
        const u = x + (j % 5 - 2) * 0.3
        const v = z + (Math.floor(j / 5) - 1) * 0.27 + rand() * 0.05
        const h = 0.22 + rand() * 0.23
        b.column(u, 0.51, v, 0.16, 0.07, 0.2, 5, '#458829')
        b.column(u, 0.51, v, 0.032, 0.023, h, 5, '#37782d')
        b.column(u, 0.51 + h, v, 0.048, 0.14, 0.1, 6, colors[(j + i * 2 + sign + 1) % colors.length])
        b.column(u, 0.61 + h, v, 0.06, 0.04, 0.035, 5, '#ffb819')
      }
    }
  }
}

function windowArch(b: Batch, x: number, y: number, z: number, a: number, w: number, h: number, glass = recess) {
  function pane(width: number, height: number, depth: number, color: string) {
    const p = (dx: number, dy: number): Point =>
      [x + dx * Math.cos(a) + depth * Math.sin(a), y + dy, z - dx * Math.sin(a) + depth * Math.cos(a)]
    const r = width / 2, t = height - r
    b.quad(p(-r, 0), p(r, 0), p(r, t), p(-r, t), color)
    b.quad(p(-r, t), p(r, t), p(r * 0.58, t + r * 0.69), p(-r * 0.58, t + r * 0.69), color)
    b.tri(p(-r * 0.58, t + r * 0.69), p(r * 0.58, t + r * 0.69), p(0, height), color)
  }
  pane(w, h, 0.01, trim)
  pane(w * 0.76, h - 0.07, 0.022, shadow)
  pane(w * 0.62, h - 0.11, 0.034, glass)
  b.box(x, y, z, w * 1.1, 0.064, 0.13, trim, 0, a)
}

function steeple(b: Batch, x: number, y: number, z: number, r: number, height: number) {
  const profile = [1.08, 0.94, 0.81, 0.68, 0.56, 0.45, 0.35, 0.26, 0.18, 0.11, 0.045]
  const h = height / 10
  for (let j = 0; j < 10; j++)
    b.column(x, y + j * h, z, r * profile[j] + 0.014, r * profile[j + 1], h, 8, slate[j % 4])
  for (const j of [1, 3]) {
    const radius = r * profile[j] + 0.034
    b.column(x, y + j * h, z, radius, radius - 0.01, 0.045, 8, j === 1 ? shadow : '#ae9a83')
  }
  const tip = y + height
  b.column(x, tip - 0.18, z, 0.065, 0.028, 0.62, 6, brass)
  b.column(x, tip + 0.35, z, 0.066, 0, 0.26, 6, '#ffe4a3')
}

function tower(b: Batch, x: number, z: number, r: number, foot: number, top: number, roof: number) {
  const ring = (y: number, lower: number, upper: number, h: number, paint: string) =>
    b.column(x, y, z, r * lower, r * upper, h, 8, paint)
  const central = r > 0.8
  const sill = top - (central ? 1.45 : 1.17)
  ring(foot, 1, 1, top - foot, stone)
  ring(foot, 1.19, 1.06, 0.39, shadow)
  ring(foot + 0.39, 1.1, 1, 0.12, trim)
  const middle = (foot + sill) / 2
  for (const y of [middle, sill, top - 0.27]) {
    ring(y, 1, 1.12, 0.095, shadow)
    ring(y + 0.095, 1.13, 1.13, 0.085, trim)
  }
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8
    const edge = a + tau / 16
    const post = (y: number, height: number, width: number, color: string) =>
      b.box(...outer(x, y + height / 2, z, r, edge), width, height, 0.096, color, 0, edge)
    post(foot + 0.3, top - foot - 0.4, r * 0.13, '#e1d1b8')
    post(top - 0.1, 0.38, r * 0.21, trim)
    if (central || i % 2 === 0 || roof < 1)
      windowArch(b, ...outer(x, sill + 0.22, z, r * 0.924, a), a, r * 0.57, top - sill - 0.52,
        central ? '#79afaf' : roof === 0 ? '#a7988c' : recess)
    if (i % 2 === 0 && sill - middle > 0.95) {
      const h = Math.min(1.05, sill - middle - 0.3)
      windowArch(b, ...outer(x, middle + 0.23, z, r * 0.924, a), a, r * 0.5, h, central ? recess : '#a7988c')
    }
  }
  if (roof) steeple(b, x, top - 0.08, z, r, roof)
  else {
    ring(top - 0.12, 1.13, 1.13, 0.15, stone)
    for (let i = 0; i < 8; i++) {
      const a = i * tau / 8
      b.box(...outer(x, top + 0.16, z, r * 0.91, a), r * 0.49, 0.31, 0.24, trim, 0, a)
    }
  }
}

// A true open vault, with voussoirs around the front and a shaded underside.
function arch(b: Batch, x: number, z: number, depth: number, spring: number, r: number, top: number) {
  const n = 9
  const point = (i: number, radius: number, dz: number): Point =>
    [x + Math.cos(i * Math.PI / n) * radius, spring + Math.sin(i * Math.PI / n) * radius, z + dz]
  const cap = (i: number, dz: number): Point => [point(i, r, 0)[0], top, z + dz]
  for (let i = 0; i < n; i++) {
    for (const dz of [0, -depth])
      b.quad(point(i, r, dz), cap(i, dz), cap(i + 1, dz), point(i + 1, r, dz), stone)
    const rim = r * 1.16
    b.quad(point(i, r, 0.06), point(i + 1, r, 0.06), point(i + 1, r, -depth), point(i, r, -depth), shadow)
    b.quad(point(i, r, 0.06), point(i, rim, 0.06), point(i + 1, rim, 0.06), point(i + 1, r, 0.06),
      i % 2 ? '#d9c9b5' : trim)
  }
  b.box(x, top, z - depth / 2, r * 2 + 0.1, 0.075, depth + 0.1, trim)
}

function stairs(b: Batch) {
  for (let i = 1; i < approach.length; i++) {
    const from = approach[i - 1], to = approach[i]
    const count = to.steps || 1
    const tread = (to.z - from.z) / count
    for (let j = 1; j <= count; j++) {
      const z = from.z + (j - 0.5) * tread
      const y = from.y + (to.y - from.y) * j / count
      const width = i === 2 ? 1.94 : 2.1
      b.box(0, (y - 1.9) / 2, z, width, y + 1.9, tread, j % 2 ? '#bdaa98' : '#cbbbac')
      if (i === 2) for (const s of sides)
        b.box(s * 0.99, y + 0.02, z, 0.22, 0.32, tread, trim)
    }
  }
  // Twin gate towers stand well below the palace, with an open arcade above the entry.
  arch(b, 0, 5.57, 0.83, 2.29, 0.91, 3.4)
  const capHeight = 0.14
  const baseTop = guardPost.y - capHeight
  const baseBottom = -1.9
  for (const s of sides) {
    b.box(s * guardPost.x, (baseBottom + baseTop) / 2, 6.25, 0.87, baseTop - baseBottom, 1.49, shadow)
    b.box(s * guardPost.x, guardPost.y - capHeight / 2, 6.25, 0.88, capHeight, 1.5, trim)
    tower(b, s * 1.51, 5.13, 0.73, -0.15, 4.02, 0)
    b.column(s * 1.51, -1.9, 5.13, 0.94, 0.86, 1.85, 8, shadow)
    b.box(s * 1.1, 1.84, 5.13, 0.38, 3.12, 0.88, stone)
    b.box(s * 1.01, 1.39, 5.59, 0.17, 1.86, 0.18, trim)
    b.box(s * 1.01, 2.29, 5.59, 0.29, 0.14, 0.28, trim)
  }
  for (const i of [-1, 0, 1]) {
    arch(b, i * 0.63, 5.54, 0.39, 3.76, 0.27, 4.1)
    for (const s of sides) b.column(i * 0.63 + s * 0.3, 3.41, 5.35, 0.065, 0.06, 0.37, 6, trim)
  }
  for (let i = -2; i <= 2; i++) b.box(i * 0.41, 4.19, 5.34, 0.21, 0.18, 0.39, stone)
}

function palace(b: Batch) {
  const cz = -2.82
  // Receding galleries leave the central lantern and its flying buttresses exposed.
  for (const [r, y, h] of [[3.3, 3.06, 2.31], [2.57, 5.37, 1.77], [1.73, 7.14, 1.09]]) {
    b.column(0, y, cz, r, r, h, 12, '#a69591')
    b.column(0, y + h - 0.29, cz, r, r + 0.16, 0.21, 12, shadow)
    b.column(0, y + h - 0.08, cz, r + 0.18, r + 0.18, 0.09, 12, trim)
    b.column(0, y + h, cz, r + 0.06, r - 0.7, 0.36, 12, slate[1])
    for (let i = 0; i < 12; i++) {
      const a = i * tau / 12
      windowArch(b, ...outer(0, y + 0.27, cz, r * 0.966, a), a, r * 0.31, h - 0.57)
      if (r > 2) b.box(...outer(0, y + h / 2, cz, r * 0.966 + 0.06, a), 0.067, h - 0.48, 0.085, stone, 0, a)
      b.box(...outer(0, y + h / 2, cz, r, a + tau / 24), 0.14, h, 0.21, stone, 0, a + tau / 24)
    }
  }
  tower(b, 0, cz, 0.86, 7.12, 11.57, 2.93)
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * tau / 8
    b.box(...outer(0, 8.19, cz, 1.43, a), 2.16, 0.22, 0.2, trim, -0.91, a - Math.PI / 2)
  }
  for (const s of sides) {
    // Swept stone wings on the highest needle.
    for (let j = 0; j < 3; j++)
      b.box(s * (0.32 + j * 0.078), 13.42 + j * 0.17, cz, 0.36, 0.11, 0.11, trim, s * 0.55)
    b.box(s * 0.25, 13.53, cz, 0.12, 0.58, 0.13, shadow, -s * 0.32)
    tower(b, s * 1.66, -1.02, 0.58, 4.93, 8.19, 2.71)
    tower(b, s * 1.26, -4.39, 0.53, 5.04, 8.18, 2.57)
    tower(b, s * 2.68, -2.44, 0.43, 4.35, 7.27, 1.96)
    tower(b, s * 3.54, -3.64, 0.55, 2.88, 6.64, 2.36)
    tower(b, s * 3.85, -0.23, 0.54, 2.73, 6.06, 2.49)
    // Low domed chapels to either side of the processional stair.
    tower(b, s * 2.67, 1.25, 0.46, 2.07, 4.27, 0.78)
    // Paired winged finials frame the foot of the gable.
    b.column(s * 1.11, 3.02, 1.73, 0.31, 0.22, 0.68, 8, stone)
    b.column(s * 1.11, 3.7, 1.73, 0.29, 0.28, 0.11, 8, trim)
    for (let j = 0; j < 3; j++)
      b.box(s * (1.19 + j * 0.09), 3.99 + j * 0.16, 1.74, 0.56, 0.096, 0.14, trim, s * 0.64)
    b.column(s * 1.06, 3.8, 1.74, 0.14, 0, 0.64, 6, trim)
    b.box(s * 1.24, 4.33, 0.66, 0.56, 2.44, 1.09, shadow)
    b.box(s * 1.17, 4.42, 1.21, 0.35, 2.32, 0.37, stone)
    for (const y of [3.51, 5.43]) b.box(s * 1.17, y, 1.28, 0.49, 0.2, 0.51, trim)
    b.box(s * 0.81, 6.05, 0.58, 2.43, 0.22, 1.87, slate[0], -s * 0.83)
    b.box(s * 0.81, 6.05, 1.54, 2.46, 0.17, 0.12, trim, -s * 0.83)
    b.box(s * 0.62, 5.91, 1.38, 1.76, 0.09, 0.14, trim, -s * 0.83)
    steeple(b, s * 1.42, 5.53, 1.03, 0.19, 0.98)
  }
  b.box(0, 4.67, 0.56, 2.04, 2.85, 0.12, '#30293b')
  // The raised portcullis is visible in the shadow of the upper arch.
  for (let i = -4; i <= 4; i++) {
    const bottom = 5.51 - Math.abs(i) * 0.043
    b.column(i * 0.2, bottom, 1.07, 0, 0.05, 0.18, 5, '#817266')
    b.box(i * 0.2, bottom + 0.4, 1.07, 0.074, 0.48, 0.08, '#635450')
  }
  b.box(0, 5.64, 1.07, 1.84, 0.075, 0.11, '#7f7062')
  arch(b, 0, 1.24, 0.62, 4.92, 0.97, 6.02)
  b.tri([-0.9, 6.02, 1.23], [0.9, 6.02, 1.23], [0, 6.91, 1.23], stone)
  b.box(0, 6.37, 1.39, 0.29, 0.29, 0.12, brass, Math.PI / 4)
}

// A hillside in concentric shelves. The winding approach follows the middle
// shelf; the front is cut back to leave the king's stair and gate unobstructed.
function hillside(b: Batch) {
  const rand = random(319)
  const n = 48
  const ridge = Array.from({ length: n }, () => rand() - 0.5)
  function level(i: number) {
    return 0.56 + 2.44 * Math.min(1, Math.min(i, n - i) / 15)
  }
  function section(i: number): Point[] {
    const a = i * tau / n
    const u = Math.sin(a), v = Math.cos(a), noise = ridge[i]
    const y = level(i)
    const p = (rx: number, front: number, back: number, h: number): Point =>
      [u * rx, h, v > 0 ? v * front : v * back]
    return [
      p(4.21 + noise * 0.38, 1.39, 5.86, 3.17),
      p(4.58 + noise * 0.42, 1.47, 6, 3.12 + noise * 0.17),
      p(5.31 + noise * 0.44, 3.43, 6.16, y + 0.14),
      p(5.49, 3.86, 6.21, y),
      p(6.39, 4.84, 6.48, y),
      p(6.79 + noise * 0.49, 5.06, 6.53, y - 0.13),
      p(7.87 + noise * 0.89, 5.91, 6.84, 0.08 + noise * 0.29),
      p(7.93 + noise * 0.86, 6.1, 6.93, -1.92),
    ]
  }
  const rings = ridge.map((_, i) => section(i))
  for (let i = 0; i < n; i++) {
    const a = rings[i], c = rings[(i + 1) % n]
    const grass = ['#7c9a48', '#829d4a', '#769040'][i % 3]
    const earth = ['#967455', '#977b62', '#81695f', '#ae8c67'][i % 4]
    b.tri([0, 3.17, -2.4], a[0], c[0], grass)
    for (let j = 0; j < a.length - 1; j++) {
      if ((i < 2 || i >= n - 2) && j > 1) continue
      const color = j === 3 ? '#c1ab89' : j === 1 || j >= 5 ? earth : grass
      b.quad(a[j], a[j + 1], c[j + 1], c[j], color)
    }
    if (i < 2 || i >= n - 2 || (i > 12 && i < n - 13)) continue
    const [x, y, z] = a[4], [x1, y1, z1] = c[4]
    const width = Math.hypot(x1 - x, z1 - z)
    const yaw = Math.atan2(z - z1, x1 - x)
    const roll = Math.atan2(y1 - y, width)
    for (const [h, d, offset, paint] of [[0.56, 0.15, 0.12, stone], [0.09, 0.22, 0.43, trim]] as const)
      b.box((x + x1) / 2, (y + y1) / 2 + offset, (z + z1) / 2,
        Math.hypot(width, y1 - y) + 0.025, h, d, paint, roll, yaw)
    if (i % 2 === 0) b.box(x, y + 0.17, z, 0.24, 0.77, 0.24, trim, 0, yaw)
  }

  function pine(x: number, y: number, z: number, h: number) {
    b.column(x, y - 0.34, z, 0.1, 0.07, 0.7, 5, '#68472c')
    for (let i = 0; i < 3; i++)
      b.column(x, y + i * h * 0.23, z, h * (0.25 - i * 0.035), 0, h * 0.54, 7,
        ['#284b34', '#365f36', '#4b763d'][i])
  }
  for (let i = 2; i <= n - 2; i++) {
    const row = rings[i]
    const [x, y, z] = row[5]
    const h = Math.max(0.48, y * 0.74)
    b.blob(x, y - h, z, 0.64 + rand() * 0.51, h + rand() * 0.42, z < -6 ? 0.38 : 0.71, 6,
      ['#8c7c75', '#ac9883', '#736964', '#a99076'][i % 4], rand)
    const [dx, dy, dz] = row[2]
    if (i % 4 !== 0) b.blob(dx, dy, dz, 0.48, 0.33, 0.43, 6, i % 2 ? '#567635' : '#3a602f', rand)
    if (i % 5 === 3) pine(x, y - 0.17, Math.max(-6.34, z), 1.35 + rand() * 0.95)
    if (i % 4 === 1) pine(dx, dy - 0.05, dz, 1.2 + rand() * 0.78)
  }
  for (const s of sides) {
    for (let i = 0; i < 6; i++) {
      const x = s * (1.63 + i * 0.49)
      const y = 1.84 - 0.11 * i, z = 2.07 + rand() * 0.63
      b.blob(x, y, z, 0.96, 1.39, 1.04, 7, i % 2 ? '#958270' : '#b39b81', rand)
      if (i % 2) pine(x, y + 0.84, z, 1.1 + rand() * 0.78)
    }
    // Broken rock and turf soften the line where the curtain wall meets the meadow.
    for (let i = 0; i < 13; i++) {
      const a = i * 0.092 + 0.34
      const x = s * (7.4 + rand() * 0.34) * Math.sin(a)
      const z = (s < 0 ? 6.12 : 5.58) * Math.cos(a)
      const h = 0.33 + rand() * 0.85
      if (z > 5 && Math.abs(x) < 5.9) continue
      b.blob(x, -0.07, z, 0.69, h, 0.72, 6, i % 2 ? '#9a8877' : '#756962', rand)
      if (i % 3) b.blob(x, h * 0.65, z, 0.59, 0.31, 0.46, 6, '#63853b', rand)
    }
  }
  pine(-4.1, 0.81, 4.57, 1.68)
  pine(-4.68, 0.67, 4.38, 1.29)
  pine(6.26, 0.74, 3.34, 1.73)
}

export function castle(b: Batch) {
  hillside(b)
  stairs(b)
  flowerBeds(b)
  palace(b)
  // Outlying watch spires and small round gate lodges on the lower approach.
  tower(b, -5.88, 1.18, 0.49, 1.64, 5.89, 2.14)
  tower(b, 4.66, -3.64, 0.46, 2.22, 5.42, 1.94)
  for (const s of sides)
    tower(b, s * 3.55, 3.65, 0.63, 0.52, 2.97, 0.87)
  for (let i = 0; i < 3; i++) {
    const x = 4.39 + 0.7 * i
    const z = 4.43 - i * 0.39
    b.box(x, 0.04, z, 0.88, 2.53, 0.61, shadow, 0, 0.51)
    windowArch(b, x + 0.15, 0.1, z + 0.27, 0.51, 0.7, 1.03)
    b.box(x, 1.31, z, 0.91, 0.14, 0.74, trim, 0, 0.51)
  }
}
