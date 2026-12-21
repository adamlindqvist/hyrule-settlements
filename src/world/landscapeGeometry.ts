import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { Batch, outer, tau, type Point } from './geometry.ts'
import { bank, beacon, citadel, desert, height, LIMIT, random, riverBank, smooth, waterSize } from './field.ts'

const lime = new Color('#b5d752'),
  lawn = new Color('#91c440'),
  deep = new Color('#57ac52')
const dune = new Color('#f4ba61')
const sand = new Color('#efd387'),
  edge = new Color('#dfefae')

function groundColor(paint: Color, x: number, z: number, y: number, d: number) {
  const light =
    0.5 +
    0.24 * Math.cos(x * 0.18 + z * 0.135) +
    0.17 * Math.sin(z * 0.39 - x * 0.21) +
    0.09 * Math.cos(x * 0.6 - z * 0.5)
  return paint
    .copy(lawn)
    .lerp(lime, light * 0.87)
    .lerp(deep, smooth(1, 8, y) * 0.76 + 0.18 * smooth(20, 65, Math.hypot(x, z)))
    .lerp(sand, 1 - smooth(0.5, 1.42, d))
    .lerp(edge, 1 - smooth(-0.32, 0.19, d))
    .lerp(dune, desert(x, z))
}

export function editGround(geometry: BufferGeometry, keys: number[], lake: (x: number, z: number) => number) {
  const pos = geometry.getAttribute('position'), color = geometry.getAttribute('color')
  const stride = Math.sqrt(pos.count)
  const margin = (stride - waterSize) / 2
  const indices = new Set<number>()
  for (const key of keys) {
    const center = (Math.floor(key / waterSize) + margin) * stride + key % waterSize + margin
    for (let dz = -3; dz <= 3; dz++)
      for (let dx = -3; dx <= 3; dx++) indices.add(center + dz * stride + dx)
  }
  const normal = geometry.getAttribute('normal')
  const original = new Float32Array(indices.size * 7)
  const paint = new Color()
  let offset = 0
  for (const i of indices) {
    original[offset++] = pos.getY(i)
    original[offset++] = color.getX(i)
    original[offset++] = color.getY(i)
    original[offset++] = color.getZ(i)
    original[offset++] = normal.getX(i)
    original[offset++] = normal.getY(i)
    original[offset++] = normal.getZ(i)
    const x = pos.getX(i), z = pos.getZ(i), distance = lake(x, z)
    const y = height(x, z, distance)
    groundColor(paint, x, z, y, Math.min(distance, riverBank(x, z)))
    pos.setY(i, y)
    color.setXYZ(i, paint.r, paint.g, paint.b)
  }
  for (const i of indices) {
    const dx = pos.getY(i - 1) - pos.getY(i + 1)
    const dz = pos.getY(i - stride) - pos.getY(i + stride)
    const length = Math.hypot(dx, 1, dz)
    normal.setXYZ(i, dx / length, 1 / length, dz / length)
  }
  pos.needsUpdate = color.needsUpdate = normal.needsUpdate = true
  return () => {
    let j = 0
    for (const i of indices) {
      pos.setY(i, original[j++])
      color.setXYZ(i, original[j++], original[j++], original[j++])
      normal.setXYZ(i, original[j++], original[j++], original[j++])
    }
    pos.needsUpdate = color.needsUpdate = normal.needsUpdate = true
  }
}

export function ground() {
  const pos: number[] = [],
    colors: number[] = [],
    index: number[] = []
  const rand = random(1498),
    paint = new Color()
  const axis: number[] = []
  // Match painted half-unit samples and retain the outer scenery's extent.
  const fine = (LIMIT + 2) * 2
  const extent = fine + 28
  for (let i = -extent; i <= extent; i++) {
    const u = Math.abs(i)
    axis.push(Math.sign(i) * (u <= fine ? u * 0.5 : fine * 0.5 + (u - fine) * 3.4))
  }
  const len = axis.length
  for (let j = 0; j < len; j++)
    for (let i = 0; i < len; i++) {
      const jitter = Math.max(Math.abs(axis[i]), Math.abs(axis[j])) <= LIMIT + 2 ? 0 : 0.34
      const x = axis[i] + (rand() - 0.5) * jitter,
        z = axis[j] + (rand() - 0.5) * jitter
      const y = height(x, z),
        d = bank(x, z)
      groundColor(paint, x, z, y, d).multiplyScalar(0.976 + rand() * 0.048)
      pos.push(x, y, z)
      colors.push(paint.r, paint.g, paint.b)
      const a = j * len + i
      if (i && j) index.push(a - len - 1, a - 1, a - len, a - 1, a, a - len)
    }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

export function landscapeArt() {
  const b = new Batch(),
    light = new Batch(),
    volcano = new Batch(),
    rand = random(6234)
  // Layer irregular rock shelves and ridges, sharing edges between successive rings.
  function hill(x: number, z: number, n: number, layers: [number, number, string][], rough = 0.14) {
    const offsets = Array.from({ length: n }, () => 1 + (rand() - 0.5) * rough * 2)
    let prev: Point[] = []
    for (const [radius, y, color] of layers) {
      const ring = offsets.map((o, i) =>
        outer(x, y + (rand() - 0.5) * rough * radius * 0.44, z, radius * o, (i * tau) / n),
      )
      if (prev.length)
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n
          b.quad(prev[i], prev[j], ring[j], ring[i], color)
        }
      prev = ring
    }
    return prev
  }
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 55; i++) {
      const a = (i / 55) * tau + j * 0.09
      const d = (j ? 161 : 218) + rand() * 23
      const x = d * Math.sin(a),
        z = d * Math.cos(a)
      // Even the roughest part of a ridge must clear the corners of the field.
      const gap = Math.hypot(Math.max(0, Math.abs(x) - LIMIT), Math.max(0, Math.abs(z) - LIMIT))
      const r = Math.min(28 + rand() * 36, gap / 1.44),
        h = (j ? 10 : 17) + rand() * (j ? 10 : 20)
      const mesa = x < -106 && Math.abs(z - 10) < 96
      hill(
        x,
        z,
        9,
        [
          [r, -4, ''],
          [r * 0.51, h * 0.54, mesa ? '#cb7047' : j ? '#448878' : '#466291'],
          [r * 0.29, h * 0.77, mesa ? '#eb9a58' : j ? '#628b83' : '#6385ac'],
          [0, h, mesa ? '#efb366' : j ? '#549b78' : h > 32 ? '#e4f6fd' : '#6084ac'],
        ],
        0.44,
      )
    }
  }

  // Walled citadel with clustered spires, lanterns and swallowtail pennants.
  const { x: cx, z: cz } = citadel
  hill(cx, cz, 23, [
    [39, 0, ''],
    [27, 10, '#4e7870'],
    [23, 11, '#70a548'],
    [15, 16, '#566473'],
    [0, 16.3, '#59914d'],
  ])
  // Buttresses, clustered pines and a gate break up the two cliff profiles.
  const ledges = random(826)
  function promontory(x: number, z: number, r: number, y: number) {
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * tau
      const top = y - 1.6 - ledges() * 3.2
      const w = 2.3 + ledges() * 1.75
      const [u, , v] = outer(x, 0, z, r + ledges() * 1.75, a)
      b.column(u, 0, v, w * 1.6, w * 0.61, top, 5, i % 2 ? '#516579' : '#546d70')
      b.column(u, top, v, w * 0.65, w * 0.61, 0.38, 5, '#77ad43')
      if (i % 3 === 0) continue
      const [tx, , tz] = outer(x, y, z, r - 1.3 - ledges() * 1.8, a)
      const h = 1.1 + ledges() * 2.2
      b.column(tx, y - 1.65, tz, h * 0.43, 0, h + 1.6, 6, '#245a49')
      b.column(tx + 0.83, y - 1.65, tz + 0.46, h * 0.36, 0, h + 0.84, 6, '#2d7052')
    }
  }
  promontory(cx, cz, 16, 16)
  function spire(x: number, y: number, z: number, r: number, h: number, flag = false) {
    b.column(x, y - 2, z, r, r * 0.81, h + 2, 8, '#888195')
    b.column(x, y + h - 0.75, z, r * 0.85, r * 1.13, 0.64, 8, '#55587a')
    b.column(x, y + h - 0.12, z, r * 1.11, r * 1.11, 0.58, 8, '#bdb3ac')
    b.column(x, y + h + 0.44, z, r * 1.44, r * 0.73, r * 0.78, 8, '#324373')
    b.column(x, y + h + 0.44 + r * 0.78, z, r * 0.74, 0.035, r * 2.7, 8, '#273666')
    const tip = y + h + 0.44 + r * 3.48
    b.column(x, tip - 0.3, z, 0.095, 0, flag ? 2.16 : 0.94, 6, '#ffd583')
    if (flag) {
      light.tri([x, tip + 1.79, z], [x + 2.6, tip + 1.27, z], [x, tip + 0.93, z], '#f0485e')
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8
      const p = outer(x, y + h - 2, z, r * 0.88, a)
      light.column(...p, r * 0.102, r * 0.082, 1.08, 4, '#ffb06e')
    }
  }
  for (let i = 0; i < 14; i++) {
    const a = (i * tau) / 14
    spire(
      cx + Math.sin(a) * 12,
      12,
      cz + Math.cos(a) * 8,
      0.53 + rand() * 0.45,
      3 + rand() * 2.2,
      i % 5 === 0,
    )
  }
  b.column(cx, 12, cz, 12, 11, 4.6, 14, '#5d6481')
  b.column(cx, 16, cz, 7, 6, 4.6, 9, '#767897')
  for (let i = 0; i < 9; i++) {
    const a = (i * tau) / 9
    spire(
      cx + Math.sin(a) * 6,
      16,
      cz + Math.cos(a) * 4,
      1.04 + rand() * 0.43,
      3.8 + rand() * 3,
      i % 4 === 0,
    )
  }
  spire(cx - 2.6, 18, cz, 1.47, 5.2)
  spire(cx + 2, 18, cz - 1, 1.24, 5.4)
  spire(cx, 18, cz, 1.84, 7.85, true)
  spire(cx, 16, cz + 5, 1.29, 5.23)
  b.column(cx, 13, cz + 10, 2.4, 2.16, 4.4, 6, '#777994')
  b.column(cx, 17.4, cz + 10, 2.68, 0.03, 2.9, 6, '#344064')
  b.column(cx, 14.4, cz + 12, 0.8, 0.78, 2.13, 7, '#222a4a')

  // Grassy promontory with a copper lattice around a luminous blue core.
  const { x: tx, z: tz } = beacon
  hill(tx - 6, tz - 3, 18, [
    [31, 0, ''],
    [21, 6, '#457669'],
    [17, 13, '#6e777c'],
    [17, 13.7, '#86bd47'],
    [0, 14, '#82ba43'],
  ])
  promontory(tx - 6, tz - 3, 16, 13.8)
  b.column(tx, 13, tz, 2.1, 1.32, 2.1, 8, '#545368')
  light.column(tx, 15, tz, 0.63, 0.66, 7, 8, '#4bffff')
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6
    const p = outer(tx, 14, tz, 1.56, a)
    b.column(...p, 0.33, 0.23, 7.8, 5, '#4c4655', -0.7 * Math.sin(a), -0.7 * Math.cos(a))
  }
  for (let j = 0; j < 4; j++)
    b.column(tx, 15 + 2 * j, tz, 1.34 - j * 0.07, 1.22 - j * 0.07, 0.39, 8, '#ad6936')
  b.column(tx, 21.2, tz, 1, 2.48, 1.42, 8, '#413d53')
  light.column(tx, 22.58, tz, 2.56, 2.56, 0.36, 8, '#ffad4d')
  b.column(tx, 22.92, tz, 2.51, 2.32, 0.42, 8, '#544960')
  b.column(tx, 23.32, tz, 1.24, 0.14, 3, 7, '#3c465e')
  light.column(tx, 26.24, tz, 0.16, 0, 1.12, 6, '#50faff')
  for (let i = 0; i < 8; i++)
    b.column(...outer(tx, 22.8, tz, 2.38, (i * tau) / 8), 0.23, 0.06, 1.37, 5, '#755335')

  // Shared jagged rings keep each glowing lava stream on the face of the cone.
  const vx = 88,
    vz = -173
  let last: Point[] = []
  const n = 48
  const offsets = Array.from({ length: n }, () => 0.89 + rand() * 0.21)
  const flows = Array.from({ length: n }, (_, i) => (i % 4 === 0 ? 2 + Math.floor(rand() * 6) : 0))
  const rings = [
    [8, 36],
    [10, 34.4],
    [13, 30],
    [17, 26],
    [22, 22],
    [29, 18],
    [36, 14],
    [46, 10],
    [66, -2],
  ]
  for (const [j, [radius, y]] of rings.entries()) {
    const layer = offsets.map((o, i) => {
      const bend = Math.sin(i * 3.35 + j * 2.7) * 0.043
      return outer(vx, y + (rand() - 0.5) * (j === 0 ? 1.7 : 2.6), vz, radius * o, (i * tau) / n + bend)
    })
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n
      const a = layer[i],
        d = layer[k]
      if (!j) {
        light.tri(a, d, [vx, 36.1, vz], '#ffb266')
        continue
      }
      const c = last[k],
        p = last[i]
      const rock = ['#5b506b', '#3e455d', '#464965', '#3b3e50'][i % 4]
      const lava = j === 1 ? '#ff9651' : '#ff6953'
      const flow = flows[i] || (j === 1 && rand() < 0.52 ? 1 : 0)
      if (j <= flow) {
        const width = 1 - j / flow
        const l: Point = [
          a[0] + (d[0] - a[0]) * width,
          a[1] + (d[1] - a[1]) * width,
          a[2] + (d[2] - a[2]) * width,
        ]
        const w = 1 - (j - 1) / flow
        const r: Point = [p[0] + (c[0] - p[0]) * w, p[1] + (c[1] - p[1]) * w, p[2] + (c[2] - p[2]) * w]
        light.quad(a, l, r, p, lava)
        volcano.quad(l, d, c, r, rock)
      } else volcano.quad(a, d, c, p, rock)
    }
    last = layer
  }
  for (let j = 0; j < 20; j++) {
    const w = 1.0 + rand() * 2.8 + j * 0.07
    volcano.blob(
      vx + j * 1.04 + rand() * 3,
      37 + j * 0.72 + rand() * 3,
      vz,
      w * 1.28,
      w * 0.81,
      w,
      6,
      j < 6 ? '#71526e' : '#575275',
      rand,
    )
  }
  return { stone: b.geometry(), glow: light.geometry(), volcano: volcano.geometry() }
}
