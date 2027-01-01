import { volcanoModel } from './goronLandModel.ts'
import { ritoView, desertView, projectGeometry, toMountain } from './travel.ts'
import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { Batch, outer, tau, type Point } from './geometry.ts'
import { bank, basinDistance, beacon, fortress, northBluff, meadowDesert, westMalice, height, LIMIT, SOUTH, fieldEdge, random, riverBank, smooth, waterSize, zoraBasin, volcano as crater } from './field.ts'

const lime = new Color('#b5d752'),
  lawn = new Color('#91c440'),
  deep = new Color('#57ac52')
const hay = new Color('#dfd45a')
const straw = new Color('#b8a468'), ash = new Color('#8d7a8c'), gloom = new Color('#57486a'), char = new Color('#33273f')
const sand = new Color('#efd387'),
  edge = new Color('#dfefae')

export function groundColor(paint: Color, x: number, z: number, y: number, d: number) {
  const light =
    0.5 +
    0.24 * Math.cos(x * 0.18 + z * 0.135) +
    0.17 * Math.sin(z * 0.39 - x * 0.21) +
    0.09 * Math.cos(x * 0.6 - z * 0.5)
  paint
    .copy(lawn)
    .lerp(lime, light * 0.87)
    .lerp(deep, smooth(1, 8, y) * 0.76 + 0.18 * smooth(20, 65, Math.hypot(x, z)))
    .lerp(hay, smooth(98, 120, z) * (0.32 + 0.34 * light))
    .lerp(sand, 1 - smooth(0.5, 1.42, d))
    .lerp(edge, 1 - smooth(-0.32, 0.19, d))
  const dead = meadowDesert(x, z)
  if (!dead) return paint
  // The grass dries out, and then there is only ash, darker the closer it lies to the castle.
  paint.lerp(straw, smooth(0, 0.45, dead)).lerp(ash, smooth(0.35, 1, dead) * (0.86 + 0.14 * light))
    .lerp(gloom, smooth(98, 138, -x) * (0.5 + 0.4 * light))
  return x < -102 ? paint.lerp(char, 0.85 * (1 - smooth(0.5, 4, westMalice(x, z)))) : paint
}

const fine = (LIMIT + 2) * 2
const extent = fine + 46
export const terrainStride = extent * 2 + 1
export const terrainMargin = (terrainStride - waterSize) / 2

export function editGround(geometry: BufferGeometry, keys: number[], lake: (x: number, z: number) => number) {
  const pos = geometry.getAttribute('position'), color = geometry.getAttribute('color')
  const stride = terrainStride, margin = terrainMargin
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
  // The added half-unit rows share the original grid's origin and stride.
  const extra = (SOUTH - LIMIT) * 2
  function coordinate(i: number, extension: number) {
    if (i < -fine) return -fine * 0.5 + (i + fine) * 3.4
    const end = fine + extension
    return i > end ? end * 0.5 + (i - end) * 3.4 : i * 0.5
  }
  const len = terrainStride
  for (let j = 0; j < len + extra; j++)
    for (let i = 0; i < len; i++) {
      const u = coordinate(i - extent, 0), v = coordinate(j - extent, extra)
      const jitter = fieldEdge(u, v) <= 2 ? 0 : 0.34
      const x = u + (rand() - 0.5) * jitter, z = v + (rand() - 0.5) * jitter
      const y = height(x, z),
        d = x > LIMIT ? basinDistance(x, z) - zoraBasin.radius - 1 : bank(x, z)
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
    light = new Batch()
  let rand = random(6234)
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
      // Move the southern horizon out with the field, tapering at the sides.
      const shift = (SOUTH - LIMIT) * smooth(0, 95, z)
      const gap = Math.hypot(Math.max(0, Math.abs(x) - LIMIT), Math.max(0, Math.abs(z) - LIMIT))
      let r = Math.min(28 + rand() * 36, gap / 1.44)
      const h = (j ? 10 : 17) + rand() * (j ? 10 : 20)
      // Push the old ridges behind the lake without changing the seeded skyline elsewhere.
      // Follow the ray from the meadow so that no ridge can cross the field.
      const clear = zoraBasin.radius + r * 1.44
      const middle = zoraBasin.x * Math.sin(a) + zoraBasin.z * Math.cos(a)
      const chord = clear ** 2 - zoraBasin.x ** 2 - zoraBasin.z ** 2 + middle ** 2
      let reach = basinDistance(x, z) < clear ? middle + Math.sqrt(chord) : d
      // Keep the lava valley and its summit clear of the old ridges.
      if (x > 18 && z < -100 && Math.abs(x - crater.x) < 47 + r)
        reach = Math.max(reach, 236 + r)
      const dark = x < -106 && Math.abs(z - 10) < 96
      // Leave open desert around the floating island as well.
      if (Math.hypot(x - fortress.x, z - fortress.z) < r * 1.44 + 30) {
        const wide = 1.44 * (r = Math.min(r, 27)) + 30
        const along = fortress.x * Math.sin(a) + fortress.z * Math.cos(a)
        const half = wide ** 2 - fortress.x ** 2 - fortress.z ** 2 + along ** 2
        if (half > 0) reach = Math.max(reach, along + Math.sqrt(half))
      }
      // Let the ridges close in behind the bell in the north-west and the ring in the south-west.
      const northWest = Math.atan2(Math.sin(a), Math.cos(a)) - Math.atan2(ritoView.x, ritoView.z)
      if (Math.abs(northWest) * reach < 38 + r) reach = Math.max(reach, 273 + r)
      const aside = Math.atan2(reach * Math.sin(a), reach * Math.cos(a) + shift) - Math.atan2(desertView.x, desertView.z)
      if (Math.abs(aside) * reach < 30 + r) reach = Math.max(reach, Math.hypot(desertView.x, desertView.z) + 40 + r)
      hill(
        reach * Math.sin(a),
        reach * Math.cos(a) + shift,
        9,
        [
          [r, -4, ''],
          [r * 0.51, h * 0.54, dark ? '#51436a' : j ? '#448878' : '#466291'],
          [r * 0.29, h * 0.77, dark ? '#63527f' : j ? '#628b83' : '#6385ac'],
          [0, h, dark ? '#7a679a' : j ? '#549b78' : h > 32 ? '#e4f6fd' : '#6084ac'],
        ],
        0.44,
      )
    }
  }

  // Wooded bluff above the northern river bend.
  const { x: cx, z: cz } = northBluff
  hill(cx, cz, 23, [
    [39, 0, ''],
    [27, 10, '#4e7870'],
    [23, 11, '#70a548'],
    [15, 16, '#566473'],
    [0, 16.3, '#59914d'],
  ])
  // Buttresses and clustered pines break up the two cliff profiles.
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

  // Keep the beacon and volcano independent of changes to the northern skyline.
  rand = random(4287347794)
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

  // Keep the summit at the spell's target. The temporary streams ride on
  // the same rings as the miniature of Goron's volcano.
  let layers: Point[][] = []
  const { cone, glow, fall } = volcanoModel(rings => {
    layers = rings.map(ring => ring.map(p => toMountain(...p)))
  })
  // Just the warm centre of the lava stream shows through the mist.
  const depth = fall.getAttribute('depth'), position = fall.getAttribute('position')
  const colors = new Float32BufferAttribute(new Float32Array(depth.count * 3), 3)
  const rock = new Color('#684b4c'), ember = new Color('#ff8038'), paint = new Color()
  for (let i = 0; i < depth.count; i++) {
    const heat = smooth(0, 2.8, depth.getX(i)) * smooth(9, 50, position.getY(i))
    paint.copy(rock).lerp(ember, heat)
    colors.setXYZ(i, paint.r, paint.g, paint.b)
  }
  fall.setAttribute('color', colors)
  projectGeometry(glow, toMountain)
  light.positions.push(...glow.getAttribute('position').array)
  light.colors.push(...glow.getAttribute('color').array)
  glow.dispose()
  return {
    stone: b.geometry(), glow: light.geometry(), volcano: projectGeometry(cone, toMountain),
    fall: projectGeometry(fall, toMountain), flood: flood(layers),
  }
}

// Eruption paths are authored in 48 angular divisions around the summit.
const streams = [
  { column: 45.4, rows: 2.3, width: 1.1, bend: 0.2 },
  { column: 43.2, rows: 4.2, width: 1.5, bend: 0.4 },
  { column: 41, rows: 6, width: 1.9, bend: 0.5 },
  { column: 38.5, rows: 12.5, width: 2.5, bend: 0.8 },
  { column: 35.6, rows: 9, width: 1.9, bend: 0.6 },
  { column: 32, rows: 13, width: 2.3, bend: 0.8 },
  { column: 25, rows: 11, width: 2.2, bend: 0.8 },
  { column: 17, rows: 12, width: 2.3, bend: 0.8 },
  { column: 12.6, rows: 13, width: 2.4, bend: 0.7 },
  { column: 9.3, rows: 8, width: 1.8, bend: 0.5 },
  { column: 1.6, rows: 2.1, width: 1.1, bend: 0.2 },
]
function flood(layers: Point[][]) {
  const mix = (a: Point, b: Point, c: Point, s: number, t: number): Point =>
    [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * s + (c[i] - a[i]) * t) as Point
  // The same two triangles as the rock, so the lava never sinks into a facet.
  function face(row: number, column: number): Point {
    const j = Math.min(layers.length - 2, Math.floor(row)), i = Math.floor(column), n = layers[0].length
    const upper = layers[j], lower = layers[j + 1], start = (i + n) % n, k = (start + 1) % n
    const s = column - i, t = row - j
    const [p, c, a, d] = [upper[start], upper[k], lower[start], lower[k]]
    const add = (o: Point, u: Point, v: Point): Point => [o[0] + u[0] - v[0], o[1] + u[1] - v[1], o[2] + u[2] - v[2]]
    return t >= s ? mix(p, add(p, d, a), a, s, t) : mix(p, c, add(p, d, c), s, t)
  }
  const position: number[] = [], stream: number[] = [], index: number[] = []
  const steps = 6, lanes = 6
  for (const { column, rows, width, bend } of streams) {
    let run = 0
    let before: Point | undefined
    const count = Math.ceil(rows * steps)
    for (let j = 0; j <= count; j++) {
      const row = rows * j / count
      const middle = (column + bend * (Math.sin(row * 1.15 + column) - Math.sin(column))) * layers[0].length / 48
      const center = face(row, middle)
      if (before) run += Math.hypot(center[0] - before[0], center[1] - before[1], center[2] - before[2])
      before = center
      const radius = Math.hypot(center[0] - crater.x, center[2] - crater.z)
      const half = width * (0.8 + 0.2 * Math.sin(row * 2.1 + column * 3)) * (1 - 0.65 * smooth(0.6, 1, j / count)) / (radius * tau / layers[0].length)
      for (let lane = 0; lane <= lanes; lane++) {
        const across = lane / lanes * 2 - 1
        const [x, y, z] = face(row, middle + across * half)
        // Raise the middle, and tuck both banks into the rock.
        const lift = 0.42 * (1 - across ** 4) - 0.06
        const out = lift * 0.6 / Math.max(1, Math.hypot(x - crater.x, z - crater.z))
        position.push(x + (x - crater.x) * out, y + lift, z + (z - crater.z) * out)
        stream.push(across, run)
        const i = position.length / 3 - 1
        if (j && lane) index.push(i - lanes - 2, i - 1, i - lanes - 1, i - 1, i, i - lanes - 1)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('stream', new Float32BufferAttribute(stream, 2))
  geometry.setIndex(index)
  return geometry
}
