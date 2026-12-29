import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { Batch, outer, tau, type Point } from './geometry.ts'
import { bank, basinDistance, beacon, fortress, northBluff, desert, height, LIMIT, SOUTH, fieldEdge, random, riverBank, smooth, waterSize, zoraBasin, volcano as crater, goron } from './field.ts'

const lime = new Color('#b5d752'),
  lawn = new Color('#91c440'),
  deep = new Color('#57ac52')
const hay = new Color('#dfd45a')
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
    .lerp(hay, smooth(98, 120, z) * (0.32 + 0.34 * light))
    .lerp(sand, 1 - smooth(0.5, 1.42, d))
    .lerp(edge, 1 - smooth(-0.32, 0.19, d))
    .lerp(dune, desert(x, z))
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
      const mesa = x < -106 && Math.abs(z - 10) < 96
      // Leave open desert around the floating island as well.
      if (Math.hypot(x - fortress.x, z - fortress.z) < r * 1.44 + 30) {
        const wide = 1.44 * (r = Math.min(r, 27)) + 30
        const along = fortress.x * Math.sin(a) + fortress.z * Math.cos(a)
        const half = wide ** 2 - fortress.x ** 2 - fortress.z ** 2 + along ** 2
        if (half > 0) reach = Math.max(reach, along + Math.sqrt(half))
      }
      hill(
        reach * Math.sin(a),
        reach * Math.cos(a) + shift,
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

  // A distant gate cut into the volcanic bowl. The playable city is
  // generated separately, so only this approach belongs to the field.
  const gate = goron.z + 5
  for (let i = 0; i < 21; i++) {
    const t = i / 20
    const x = goron.x + 1.4 * Math.sin(t * Math.PI)
    const z = gate + 19 - i * 0.9
    const y = 16.4 - 9 * (1 - t) ** 2
    b.box(x, y - 2, z, 5.2, 4, 1, i % 2 ? '#c5754e' : '#dd945e')
    if (i % 5 === 0) for (const side of [-1, 1]) {
      b.column(x + side * 2.7, y - 4, z, 0.8, 0.56, 5, 6, '#593941')
      light.column(x + side * 2.7, y + 1, z, 0.47, 0, 1.1, 6, '#ffb535')
    }
  }
  for (const side of [-1, 1]) {
    const x = goron.x + side * 5
    b.column(x, 12, gate, 3.8, 2.65, 12, 8, '#934635')
    b.column(x, 24, gate, 3.1, 2.6, 1.1, 8, '#d98145')
    b.column(x, 25, gate, 2.7, 0.8, 2.8, 7, '#5c3941')
    b.box(x, 20, gate + 3.1, 2.4, 5.3, 0.16, '#ae291d')
    light.box(x, 20.7, gate + 3.24, 1, 1, 0.1, '#ffbb37', Math.PI / 4)
    for (let i = 0; i < 6; i++)
      b.column(x + side * (3 + 2.5 * i), 10, gate - 2 + i * 1.3, 4.1, 2.6, 10 + Math.sin(i * 3.7) * 2, 7, '#974b40')
  }
  b.box(goron.x, 23.6, gate, 12, 2.2, 4.2, '#623b3e')
  b.box(goron.x, 20, gate - 1, 6.6, 8, 0.5, '#311f2b')
  light.box(goron.x, 24.5, gate + 2.3, 2.45, 2.45, 0.8, '#ffad28', Math.PI / 4)
  return mountain(b, light, rand)
}

// The mountain is visible from both maps. The surrounding terrain is unique.
export function mountain(b: Batch, light = new Batch(), rand = random(3817)) {
  const volcano = new Batch()
  // Shared jagged rings keep each glowing lava stream on the face of the cone.
  const { x: vx, z: vz } = crater
  let last: Point[] = []
  const layers: Point[][] = []
  const n = 48
  const offsets = Array.from({ length: n }, () => 0.89 + rand() * 0.21)
  const flows = Array.from({ length: n }, (_, i) => (i % 4 === 0 ? 2 + Math.floor(rand() * 6) : 0))
  // Broaden the shoulders above the inhabited face. Carve the same
  // horseshoe as the terraces, keeping a continuous slope outside the rim.
  const rings = [
    [11, 42], [13, 40.5], [16, 38], [20, 35], [24, 32], [27, 29.5], [30, 27],
    [33, 25], [36, 23], [39, 21], [42, 19], [46, 16], [50, 13], [54, 10], [59, 6], [65, -2],
  ]
  for (const [j, [radius, y]] of rings.entries()) {
    const layer = offsets.map((o, i) => {
      const bend = Math.sin(i * 3.35 + j * 2.7) * 0.029
      const point = outer(vx, y + (rand() - 0.5) * 2, vz, radius * o, (i * tau) / n + bend)
      const width = 1 + 0.64 * smooth(10, 28, radius) * (1 - smooth(34, 64, radius))
      point[0] = vx + (point[0] - vx) * width
      const x = point[0] - goron.x, z = point[2] - goron.z
      const r = Math.hypot(x, (z - 4) / 0.86)
      const bowl = 15 + 3.4 * smooth(14, 17, r) + 3.5 * smooth(20, 23, r)
      const channel = 1 - smooth(5.2, 9, Math.abs(x - 22))
      const crown = 1 - smooth(11, 15, radius)
      const bank = bowl + (point[1] - bowl) * Math.max(crown, smooth(26.75, 35, r))
      const chute = 12 - 11 * smooth(4, 21, z) + 27 * smooth(6, 23, -z)
      // Set the crater lip back from the hall, especially on the steep
      // southeast side where a single face could otherwise cross the doorway.
      const hall = 21.2 + 22 * Math.max(smooth(18.5, 22, -z), smooth(5, 11, Math.abs(x - 1)))
      point[1] = Math.min(point[1], bank, point[1] + (chute - point[1]) * channel, hall)
      return point
    })
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n
      const a = layer[i],
        d = layer[k]
      if (!j) {
        light.tri(a, d, [vx, 42.1, vz], '#ffb266')
        light.quad(a, d, [d[0], d[1] - 0.45, d[2]], [a[0], a[1] - 0.45, a[2]], '#ff8b20')
        continue
      }
      const c = last[k],
        p = last[i]
      const rock = (j < 5 ? ['#5d4352', '#493844', '#574452', '#634552'] :
        j < 10 ? ['#79474a', '#593f4b', '#74474a', '#67404a'] :
        ['#93534d', '#7c4845', '#814447', '#71454b'])[(i + Math.floor(j / 3)) % 4]
      const lava = j === 1 ? '#ff9651' : '#ff6953'
      const flow = i < 7 || i > n - 6 ? 0 : flows[i] || (j === 1 && rand() < 0.52 ? 1 : 0)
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
    layers.push(layer)
  }
  return { stone: b.geometry(), glow: light.geometry(), volcano: volcano.geometry(), flood: flood(layers) }
}

// Streams that only run during an eruption. Row counts the rings below the
// crater, and column the ribs around it. The town keeps to columns 43 to 6.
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
    const upper = layers[j], lower = layers[j + 1], k = (i + 1) % n
    const s = column - i, t = row - j
    const [p, c, a, d] = [upper[i % n], upper[k], lower[i % n], lower[k]]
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
      const middle = column + bend * (Math.sin(row * 1.15 + column) - Math.sin(column))
      const center = face(row, middle)
      if (before) run += Math.hypot(center[0] - before[0], center[1] - before[1], center[2] - before[2])
      before = center
      const radius = Math.hypot(center[0] - crater.x, center[2] - crater.z)
      const half = width * (0.8 + 0.2 * Math.sin(row * 2.1 + column * 3)) * (1 - 0.65 * smooth(0.6, 1, j / count)) / (radius * tau / 48)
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
