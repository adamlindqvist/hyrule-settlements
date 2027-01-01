import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { fieldEdge, LIMIT, lerp, random, smooth, SOUTH } from './field.ts'
import { passCentre, terrainAxis, tintPass } from './fieldPass.ts'
import { Batch, outer, tau, type Point } from './geometry.ts'
import { bankWidth, dial, drift, dunes, landGrowth, landHeight, mesas, oases, obelisk, plateau, poolGap, regions, relics, sandfall, sandGap, sunRing, uplift, type Growth } from './desertLand.ts'

const columns = terrainAxis(-LIMIT, LIMIT, 'east'), rows = terrainAxis(-LIMIT, SOUTH)

const sand = new Color('#e6b878'), pale = new Color('#f3d39a'), rose = new Color('#d99a6c'), rust = new Color('#c4704a')
const olive = new Color('#a9ac55'), green = new Color('#7fa94a'), wet = new Color('#b98f5c'), mint = new Color('#cfd9b4')
const strata = ['#b45a3c', '#cf7d4e', '#e0a067', '#a94f3a', '#d58b58', '#c06a45'].map(c => new Color(c))
const near = (x: number, z: number, name: typeof regions[number]['name']) => {
  const r = regions.find(r => r.name === name)!
  return 1 - smooth(r.radius * 0.55, r.radius * 1.15, Math.hypot(x - r.x, z - r.z))
}
// Bands of coloured rock show wherever the ground is steep.
const band = (y: number, wave = 0) => strata[((Math.floor(y * 0.95 + wave) % 6) + 6) % 6]
export function landColor(paint: Color, x: number, z: number, y: number, gap: number, pool: number, slope: number) {
  const patch = 0.5 + 0.5 * Math.sin(x * 0.12 + 1.7 * Math.sin(z * 0.08)) * Math.cos(z * 0.1 + Math.sin(x * 0.07))
  paint.copy(sand).lerp(pale, 0.55 * patch)
  paint.lerp(rose, 0.65 * near(x, z, 'Röda mesorna')).lerp(rust, 0.4 * near(x, z, 'Bärnstenskullarna')).lerp(mint, 0.5 * near(x, z, 'Glasfältet'))
  paint.lerp(pale, 0.75 * dunes(x, z)).lerp(olive, 0.3 * near(x, z, 'Kaktusdalen'))
  // The wind draws fine ripples across the dunes.
  if (dunes(x, z) > 0.1) paint.multiplyScalar(1 + 0.035 * dunes(x, z) * Math.sin(z * 2.1 + x * 0.5 + 1.4 * Math.sin(x * 0.4)))
  for (const m of mesas) paint.lerp(rose, 0.7 * (1 - smooth(m.radius - 1, m.radius + 6, Math.hypot(x - m.x, z - m.z))))
  paint.lerp(rust, 0.4 * smooth(4, 40, fieldEdge(x, z)))
  const steep = smooth(0.5, 0.95, slope)
  if (steep) paint.lerp(band(y, 0.5 * Math.sin(x * 0.2 + z * 0.13)), 0.9 * steep)
  // Everything turns green around the water.
  if (pool < 14) paint.lerp(olive, 0.7 * (1 - smooth(6, 14, pool + 2 * patch))).lerp(green, 0.85 * (1 - smooth(3.4, 8, pool + 2 * patch))).lerp(wet, 1 - smooth(0.6, 2.2, pool))
  if (uplift(x, z) === 0) paint.lerp(band(y * 1.5), 0.85 * (1 - smooth(0.9, bankWidth - 0.4 + 0.6 * patch, gap)))
  // Height reads as light, as if the sun had bleached the ridges.
  return paint.multiplyScalar(0.93 + 0.012 * Math.min(12, y))
}

export function landGround() {
  const width = columns.length, rand = random(6180), paint = new Color()
  const positions: number[] = [], colors: number[] = [], index: number[] = [], gaps: number[] = [], pools: number[] = []
  for (const [j, z] of rows.entries()) for (const [i, x] of columns.entries()) {
    const gap = sandGap(x, z), pool = poolGap(x, z), y = landHeight(x, z, gap, pool), k = positions.length
    // Read the slope from the vertices already placed to the west and north.
    const west = i ? (y - positions[k - 2]) / (x - columns[i - 1]) : 0, north = j ? (y - positions[k - 3 * width + 1]) / (z - rows[j - 1]) : 0
    landColor(paint, x, z, y, gap, pool, Math.hypot(west, north)).multiplyScalar(0.97 + rand() * 0.06)
    tintPass(paint, x, passCentre.desert - z)
    positions.push(x, y, z)
    colors.push(paint.r, paint.g, paint.b)
    gaps.push(uplift(x, z) > 0.4 ? Infinity : gap)
    pools.push(pool)
    const a = j * width + i
    if (i && j) index.push(a - width - 1, a - 1, a - width, a - 1, a, a - width)
  }
  const ground = new BufferGeometry()
  ground.setAttribute('position', new Float32BufferAttribute(positions, 3))
  ground.setAttribute('color', new Float32BufferAttribute(colors, 3))
  ground.setIndex(index)
  ground.computeVertexNormals()

  // The sand and the water are level sheets that share the grid. The ground itself
  // cuts out their banks.
  function sheet(gap: number[]) {
    const slot = new Int32Array(gap.length).fill(-1), points: number[] = [], depth: number[] = [], faces: number[] = []
    const vertex = (k: number) => {
      if (slot[k] < 0) {
        slot[k] = depth.length
        points.push(positions[3 * k], 0, positions[3 * k + 2])
        depth.push(-gap[k])
      }
      return slot[k]
    }
    for (let i = 0; i < index.length; i += 3) {
      const tri = [index[i], index[i + 1], index[i + 2]]
      if (tri.some(k => gap[k] < 0.6) && tri.every(k => gap[k] < 40)) faces.push(...tri.map(vertex))
    }
    return { points, depth, faces }
  }
  const river = sheet(gaps), lake = sheet(pools)
  const flow: number[] = [], place: number[] = []
  for (let i = 0; i < river.points.length; i += 3) {
    const x = river.points[i], z = river.points[i + 2], d = drift(x, z)
    place.push(x, z)
    flow.push(d.x, d.z)
  }
  const water = new BufferGeometry(), blue = new Color(), shallow = new Color('#7fe0cf'), deep = new Color('#1d8fa8')
  water.setAttribute('position', new Float32BufferAttribute(lake.points, 3))
  water.setAttribute('normal', new Float32BufferAttribute(lake.depth.flatMap(() => [0, 1, 0]), 3))
  water.setAttribute('color', new Float32BufferAttribute(lake.depth.flatMap(d => blue.copy(shallow).lerp(deep, smooth(0.2, 4, d)).toArray()), 3))
  water.setIndex(lake.faces)
  return { ground, water, river: stream(river.points, river.depth, place, flow, river.faces) }
}
function stream(points: number[], depth: number[], place: number[], flow: number[], faces: number[]) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(points, 3))
  g.setAttribute('depth', new Float32BufferAttribute(depth, 1))
  g.setAttribute('place', new Float32BufferAttribute(place, 2))
  g.setAttribute('flow', new Float32BufferAttribute(flow, 2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

// The sand runs along a groove on the plateau and pours over its edge.
export function sandfallModel() {
  const { x, top, foot, half } = sandfall, points: number[] = [], depth: number[] = [], place: number[] = [], flow: number[] = [], faces: number[] = []
  const path: [number, number][] = [[plateau.height + 0.5, top - 42], [plateau.height + 0.5, top - 20], [plateau.height + 0.5, top - 5], [plateau.height + 0.1, top - 1.5], [plateau.height - 2.4, top + 0.8]]
  for (let i = 1; i <= 9; i++) path.push([lerp(plateau.height - 2.4, -0.2, i / 9), lerp(top + 0.8, foot, (i / 9) ** 0.7)])
  let run = 0
  for (const [i, [y, z]] of path.entries()) {
    if (i) run += Math.hypot(y - path[i - 1][0], z - path[i - 1][1])
    const w = half * (0.8 + 0.2 * smooth(0, 6, i))
    for (let j = 0; j <= 6; j++) {
      const s = j / 3 - 1
      points.push(x + s * w, y - 0.5 * s * s, z)
      depth.push(3 * (1 - Math.abs(s)) + 0.2)
      place.push(s * w, run)
      flow.push(0, i > 3 ? 2.4 : 1)
      const k = i * 7 + j
      if (i && j) faces.push(k - 8, k - 1, k - 7, k - 1, k, k - 7)
    }
  }
  return stream(points, depth, place, flow, faces)
}

const bricks = ['#dba56a', '#cf935b', '#e6b67c', '#c98a55', '#edc48c'], dark = '#9d5a3e'
// The ring of stone. Rays point outwards, and a great piece of amber hangs in the middle.
export function ringModel(detailed = true) {
  const b = new Batch(), light = new Batch(), rand = random(3307), { x, y, z, radius } = sunRing
  const n = detailed ? 72 : 36, inner = radius * 0.74, thick = 5
  const at = (a: number, r: number, d: number): Point => [x + r * Math.sin(a), y + r * Math.cos(a), z + d]
  for (let i = 0; i < n; i++) {
    const a = i * tau / n, c = (i + 1) * tau / n
    // Two courses of blocks, each a little out of line.
    for (const [from, to] of [[inner, radius * 0.86], [radius * 0.9, radius]]) {
      const color = bricks[Math.floor(rand() * 5)], bump = 0.5 * rand()
      for (const s of [-1, 1]) b.quad(at(a, from, s * (thick + bump)), at(c, from, s * (thick + bump)), at(c, to, s * (thick + bump)), at(a, to, s * (thick + bump)), color)
      for (const r of [from, to]) b.quad(at(a, r, -thick - bump), at(c, r, -thick - bump), at(c, r, thick + bump), at(a, r, thick + bump), bricks[Math.floor(rand() * 5)])
    }
    // An inlay of amber shines in the groove between them.
    for (const s of [-1, 1]) (i % 4 === 3 ? b : light).quad(at(a, radius * 0.86, s * (thick - 0.7)), at(c, radius * 0.86, s * (thick - 0.7)), at(c, radius * 0.9, s * (thick - 0.7)), at(a, radius * 0.9, s * (thick - 0.7)), i % 4 === 3 ? dark : '#ffb545')
  }
  for (let i = 0; i < 16; i++) {
    const a = i * tau / 16, long = i % 2 ? 6 : 11, w = i % 2 ? 0.055 : 0.08
    // The rays at the bottom are buried in the base.
    if (Math.cos(a) < -0.8) continue
    const tip = at(a, radius + long, 0)
    for (const s of [-1, 1]) {
      b.tri(at(a - w, radius - 0.6, s * 3), at(a + w, radius - 0.6, s * 3), tip, bricks[i % 5])
      b.tri(at(a + s * w, radius - 0.6, -3), at(a + s * w, radius - 0.6, 3), tip, bricks[(i + 2) % 5])
    }
  }
  // Four slender arms carry the amber.
  const core = 7.5
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * tau / 4
    for (const [w, d] of [[0.03, 1.2]]) for (const s of [-1, 1]) {
      b.quad(at(a - w * 3, core * 0.8, s * d), at(a + w * 3, core * 0.8, s * d), at(a + w, inner + 0.5, s * d), at(a - w, inner + 0.5, s * d), dark)
      b.quad(at(a + s * w * 3, core * 0.8, -d), at(a + s * w * 3, core * 0.8, d), at(a + s * w, inner + 0.5, d), at(a + s * w, inner + 0.5, -d), '#b8704a')
    }
  }
  // Its facets run from deep honey at the bottom to pale gold at the top.
  const facets = 14, cut = [[0, -1], [0.62, -0.78], [0.96, -0.3], [1, 0.12], [0.74, 0.62], [0.34, 0.92], [0, 1]]
  for (let j = 1; j < cut.length; j++) for (let i = 0; i < facets; i++) {
    const p = (k: number, [w, h]: number[]): Point => [x + core * w * Math.sin((k + j % 2 / 2) * tau / facets), y + core * h, z + 0.75 * core * w * Math.cos((k + j % 2 / 2) * tau / facets)]
    light.quad(p(i, cut[j - 1]), p(i + 1, cut[j - 1]), p(i + 1, cut[j]), p(i, cut[j]), ['#c9560f', '#e2761a', '#f0932b', '#ffb545', '#ffcc66', '#ffe29a'][Math.max(0, Math.min(5, j - 1 + (i % 3 ? 0 : i % 2 ? 1 : -1)))])
  }
  // A stepped base, with stairs up the middle and domed shrines on its corners.
  const foot = plateau.height
  for (const [w, d, from, to] of [[56, 34, -3, 3.4], [44, 27, 3.4, 7.2], [32, 20, 7.2, 11.5], [22, 15, 11.5, 17]])
    b.box(x, foot + (from + to) / 2, z, w, to - from, d, bricks[Math.round(w) % 5])
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) if (s > 0) b.box(x, foot + 0.9 * i + 0.4, z + 23 - i * 1.25, 9, 0.9, 1.6, i % 2 ? '#f3d3a0' : '#e6b67c')
    for (const [u, v, r, h] of [[23, 11, 3.6, 8], [23, -10, 3.4, 11], [16, 8, 2.6, 13]]) {
      b.column(x + s * u, foot + 2, z + v, r, r * 0.94, h - 2, 10, bricks[(Math.round(h)) % 5])
      b.column(x + s * u, foot + h, z + v, r * 1.12, r * 1.12, 0.7, 10, dark)
      dome(b, x + s * u, foot + h + 0.7, z + v, r, 12, '#2f8f93')
      light.box(x + s * u, foot + h * 0.62, z + v + r * 0.95, 1, 2.2, 0.5, '#ffd27a')
    }
    // Obelisks flank the fall.
    b.column(x + s * 13, foot - 2, z + 58, 2.2, 1.5, 17, 4, '#dba56a')
    light.column(x + s * 13, foot + 15, z + 58, 1.5, 0, 2.8, 4, '#ffbb4a')
  }
  return { stone: b.geometry(), glow: light.geometry() }
}
// A smooth dome with a gilded tip.
export function dome(b: Batch, x: number, y: number, z: number, r: number, n: number, color: string, tip = '#ffcb52', tall = 1) {
  const profile = [[1, 0], [1.06, 0.24], [0.98, 0.5], [0.76, 0.78], [0.42, 1.02], [0.12, 1.2]]
  for (let j = 1; j < profile.length; j++) for (let i = 0; i < n; i++) {
    const at = (k: number, [w, h]: number[]): Point => outer(x, y + h * r * tall, z, w * r, k * tau / n)
    b.quad(at(i, profile[j - 1]), at(i + 1, profile[j - 1]), at(i + 1, profile[j]), at(i, profile[j]), color)
  }
  b.column(x, y + 1.18 * r * tall, z, 0.13 * r, 0, 0.5 * r, 6, tip)
}

// Layers of rock, each set back a little from the one below.
function butte(b: Batch, x: number, y: number, z: number, radius: number, height: number, rand: () => number) {
  const sides = 13, spurs = Array.from({ length: sides }, () => 0.78 + 0.44 * rand())
  const layers = [[1.5, -0.1], [1.12, 0.3], [1.04, 0.34], [0.98, 0.62], [0.9, 0.66], [0.86, 0.97], [0.8, 1]]
  let below: Point[] = []
  for (const [k, [r, t]] of layers.entries()) {
    const ring = spurs.map((spur, i): Point => outer(x, y + height * t, z, radius * r * spur * (0.97 + 0.06 * rand()), (i + 0.3 * spur) * tau / sides))
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      if (k) b.quad(below[i], below[j], ring[j], ring[i], strata[(k + (i % 5 === 0 ? 1 : 0)) % 6].getStyle())
      if (k === layers.length - 1) b.tri(ring[i], ring[j], [x, y + height, z], '#dd9c68')
    }
    below = ring
  }
}
// Table mountains beyond the map. The way back to Hyrule is open in the east.
export function landHorizon() {
  const b = new Batch(), rand = random(4410)
  for (let i = 0; i < 74; i++) {
    const a = i * tau / 74 + rand() * 0.06, far = i % 3 === 0, r = (far ? 236 : 176) + rand() * 34
    const x = 1.02 * r * Math.sin(a), z = 25 + 1.1 * r * Math.cos(a), width = 12 + rand() * 20, h = (far ? 32 : 17) + rand() * 24
    if (Math.abs(x) < 84 + width && z < -100) continue
    if (x > LIMIT && Math.abs(z - passCentre.desert) < 30 + 1.4 * width) continue
    butte(b, x, 2, z, width, h, rand)
    if (rand() < 0.5) butte(b, x + width * 1.5, 2, z + width, width * 0.4, h * 0.6, rand)
  }
  // Two tall needles frame the ring.
  for (const s of [-1, 1]) {
    butte(b, s * 82, 8, -196, 13, 52, rand)
    butte(b, s * 104, 6, -172, 9, 34, rand)
  }
  return b.geometry()
}

// Palms, cacti and stones. Each stands at the origin and is one unit in scale.
export function palmModel(variant: number) {
  const b = new Batch(), rand = random(70 + variant * 13), tall = 4.7 + variant * 0.8, lean = 0.5 + 0.5 * variant
  const trunk = (t: number): Point => [lean * t * t * 1.5, tall * t, 0.25 * Math.sin(t * 3)]
  for (let i = 0; i < 8; i++) {
    const [x, y, z] = trunk(i / 8), [u, v, w] = trunk((i + 1) / 8), r = 0.27 - 0.013 * i
    b.column(x, y - (i ? 0 : 0.6), z, r * 0.86, r * 1.08, v - y + (i ? 0 : 0.6), 7, i % 2 ? '#a9764a' : '#94633e', u - x, w - z)
  }
  const [x, y, z] = trunk(1)
  // Every leaf arches out and droops, with a fold along the middle.
  for (let i = 0; i < 11; i++) {
    const a = i * tau / 11 + rand() * 0.3, long = 2.2 + rand() * 0.7, rise = i % 2 ? 0.95 : 0.45, color = ['#5f9f3c', '#7cb748', '#4c8b3a'][i % 3]
    const at = (t: number, side: number): Point => {
      const r = long * t, w = side * 0.42 * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.12))
      return [x + r * Math.sin(a) + w * Math.cos(a), y + rise * Math.sin(t * 2.4) - 1.5 * t ** 2.4 - Math.abs(side) * 0.16, z + r * Math.cos(a) - w * Math.sin(a)]
    }
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) b.quad(at(k / 5, 0), at(k / 5, s), at((k + 1) / 5, s), at((k + 1) / 5, 0), color)
  }
  for (let i = 0; i < 5; i++) b.blob(x + 0.3 * Math.sin(i * 1.3), y - 0.3, z + 0.3 * Math.cos(i * 1.3), 0.17, 0.24, 0.17, 6, i % 2 ? '#c4622c' : '#e08a34', rand)
  return b.geometry()
}
export function cactusModel(variant: number) {
  const b = new Batch(), green = ['#5d9a55', '#4c8a52', '#6ca85a'], tall = [2.7, 1.9, 3.3][variant]
  const stem = (x: number, y: number, z: number, r: number, h: number) => {
    // Ribs of alternating green.
    for (let i = 0; i < 10; i++) {
      const at = (k: number, v: number): Point => outer(x, y + v, z, r * (k % 2 ? 0.84 : 1), k * tau / 10)
      b.quad(at(i, 0), at(i + 1, 0), at(i + 1, h), at(i, h), green[(i + variant) % 2])
      b.tri(at(i, h), at(i + 1, h), [x, y + h + r * 0.75, z], green[2])
    }
  }
  stem(0, -0.3, 0, 0.4, tall + 0.3)
  for (const [s, y, h] of [[1, 0.75, 1.1], [-1, 1.15, 0.8]].slice(0, variant === 1 ? 1 : 2)) {
    b.column(s * 0.3, y, 0, 0.2, 0.2, 0.42, 8, green[1], s * 0.42)
    stem(s * 0.78, y + 0.18, 0, 0.23, h)
    b.blob(s * 0.78, y + 0.34 + h, 0, 0.17, 0.15, 0.17, 6, '#f2647a', () => 0.5)
  }
  b.blob(0, tall + 0.34, 0, 0.23, 0.17, 0.23, 7, variant === 1 ? '#ffd04f' : '#f2647a', () => 0.5)
  return b.geometry()
}
export function shrubModel() {
  const b = new Batch(), rand = random(12)
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4, out = 0.35 + rand() * 0.6, h = 0.6 + rand() * 0.6, x = out * Math.sin(a), z = out * Math.cos(a), w = 0.08
    b.tri([w * Math.cos(a), -0.1, -w * Math.sin(a)], [-w * Math.cos(a), -0.1, w * Math.sin(a)], [x, h, z], ['#a8a050', '#8d9147', '#c0ac5c'][i % 3])
  }
  return b.geometry()
}
export function spireModel(variant: number) {
  const b = new Batch(), rand = random(210 + variant * 7), tall = [6.4, 4.6, 8][variant]
  let y = -0.8, k = variant
  // Soft layers have worn away faster than the hard ones, and a boulder balances on top.
  while (y < tall) {
    const h = 0.6 + rand() * 0.75, t = Math.max(0, y) / tall, r = (1.25 - 0.62 * t) * (k % 2 ? 0.86 : 1.06) * (0.94 + 0.12 * rand())
    b.column(0.14 * Math.sin(k), y, 0.14 * Math.cos(k), r, r * 0.95, h, 9, strata[k % 6])
    y += h
    k++
  }
  b.blob(0.1, tall + 0.5, 0, 1.05, 0.62, 0.95, 9, '#a94f3a', rand)
  return b.geometry()
}
export function boulderModel(variant: number) {
  const b = new Batch(), rand = random(33 + variant * 9)
  b.blob(0, 0.2, 0, 1.2, 0.8 + 0.25 * variant, 1, 8, ['#c98659', '#b8704a'][variant % 2], rand)
  b.blob(0.95, 0, 0.5, 0.55, 0.42, 0.5, 7, ['#dba06c', '#cf8a5b'][variant % 2], rand)
  return b.geometry()
}
// Pointed crystals on a foot of rock. `glow` holds what shines.
export function cluster(seed: number, foot: string, colors: [string, string], list: number[][], sides: number) {
  const b = new Batch(), light = new Batch(), rand = random(seed)
  b.blob(0, 0.1, 0, 1.1, 0.7, 0.95, 8, foot, rand)
  for (const [x, z, h, r, u, v] of list) {
    light.column(x, 0.2, z, r, r * 0.84, h * 0.66, sides, colors[0], u * 0.66, v * 0.66)
    light.column(x + u * 0.66, 0.2 + h * 0.66, z + v * 0.66, r * 0.84, 0, h * 0.34, sides, colors[1], u * 0.34, v * 0.34)
  }
  return { stone: b.geometry(), glow: light.geometry() }
}
export const amberModel = () => cluster(801, '#8f5238', ['#e8861f', '#ffc45a'],
  [[0, 0.1, 2.5, 0.42, 0.25, 0.2], [0.55, 0, 1.7, 0.3, 0.7, 0.1], [-0.5, 0.1, 1.8, 0.32, -0.6, 0.15], [0.1, -0.5, 1.4, 0.27, 0.1, -0.6], [-0.2, 0.6, 1.1, 0.24, -0.2, 0.55]], 6)
export const glassModel = () => cluster(802, '#c9b894', ['#6fc7b4', '#d2fff0'],
  [[0, 0, 3.3, 0.2, 0.3, 0.1], [0.4, 0.2, 2.2, 0.15, 0.9, 0.3], [-0.35, 0.1, 2.5, 0.16, -0.7, 0.4], [0, -0.35, 1.7, 0.14, 0.2, -0.8], [-0.4, -0.3, 1.2, 0.12, -0.8, -0.4], [0.3, 0.5, 1.3, 0.12, 0.3, 0.7]], 4)

const turned = (x: number, z: number, turn: number, u: number, v: number) => ({ x: x + u * Math.cos(turn) + v * Math.sin(turn), z: z - u * Math.sin(turn) + v * Math.cos(turn) })
// The sundial, the obelisk and the sunken city.
export function landmarksModel() {
  const b = new Batch(), light = new Batch(), rand = random(1212)
  const { x, z, radius } = dial, y = landHeight(x, z)
  for (let ring = 0; ring < 5; ring++) {
    const r = 2 + ring * 1.75, count = 10 + ring * 7
    for (let i = 0; i < count; i++) {
      const a = (i + 0.03) * tau / count, c = (i + 0.97) * tau / count, color = ring === 3 ? ['#2f8f93', '#3ba5a2'][i % 2] : bricks[(i * 2 + ring) % 5]
      const at = (t: number, k: number, h: number): Point => { const p = outer(x, 0, z, k, t); return [p[0], landHeight(p[0], p[2]) + h, p[2]] }
      b.quad(at(a, r, 0.12), at(c, r, 0.12), at(c, r + 1.66, 0.12), at(a, r + 1.66, 0.12), color)
      if (ring === 4) b.quad(at(a, r + 1.66, 0.12), at(c, r + 1.66, 0.12), at(c, r + 1.7, -0.4), at(a, r + 1.7, -0.4), dark)
    }
  }
  // Twelve hours of amber around the edge, the quarters taller than the rest.
  for (let i = 0; i < 12; i++) {
    const [u, , v] = outer(x, 0, z, radius - 0.9, i * tau / 12), base = landHeight(u, v), h = i % 3 ? 0.45 : 1.5
    b.box(u, base + h / 2, v, 0.9, h + 0.3, 0.7, bricks[i % 5], 0, i * tau / 12)
    light.box(u, base + h + 0.24, v, 0.6, 0.18, 0.45, '#ffbb4a', 0, i * tau / 12)
  }
  // The blade that casts the shadow leans north, like the needle of any sundial.
  const blade = (s: number, v: number, h: number): Point => [x + s, y + h, z + v]
  b.column(x, y - 0.4, z, 2.5, 2.2, 1.1, 12, dark)
  for (const s of [-1, 1]) {
    b.tri(blade(s * 0.42, 3.4, 0.6), blade(s * 0.42, -2.4, 0.6), blade(s * 0.16, -3.6, 9.4), s > 0 ? '#e6b67c' : '#dba56a')
    light.tri(blade(s * 0.46, 1.7, 2), blade(s * 0.46, -2.3, 2), blade(s * 0.24, -3.2, 7.4), '#f39b2b')
  }
  b.quad(blade(-0.42, 3.4, 0.6), blade(0.42, 3.4, 0.6), blade(0.16, -3.6, 9.4), blade(-0.16, -3.6, 9.4), '#f3d3a0')
  b.quad(blade(0.42, -2.4, 0.6), blade(-0.42, -2.4, 0.6), blade(-0.16, -3.6, 9.4), blade(0.16, -3.6, 9.4), '#c98a55')

  const o = obelisk, ground = landHeight(o.x, o.z)
  b.column(o.x, ground - 1.5, o.z, 2.6, 2.4, 2.4, 4, dark)
  b.column(o.x, ground + 0.9, o.z, 1.55, 1, o.height - 3, 4, '#e0ab70')
  light.column(o.x, ground + o.height - 2.1, o.z, 1, 0, 2.1, 4, '#ffbb4a')
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.box(o.x, ground + 3 + i * 1.8, o.z + s * (1.03 - 0.07 * i), 0.7, 0.5, 0.12, '#2f8f93', Math.PI / 4)

  for (const r of relics) {
    const base = landHeight(r.x, r.z), s = r.size
    // Everything leans to one side, half swallowed by the sand.
    const tilt = (u: number, h: number, v: number): Point => {
      const q = turned(r.x, r.z, r.turn, u + h * Math.sin(r.lean), v)
      return [q.x, base + h * Math.cos(r.lean) - u * Math.sin(r.lean), q.z]
    }
    if (r.kind === 'dome') {
      const profile = [[1.02, -0.4], [1.04, 0.1], [0.98, 0.4], [0.78, 0.74], [0.44, 0.98], [0.1, 1.12]]
      for (let j = 1; j < profile.length; j++) for (let i = 0; i < 18; i++) {
        // A piece of the roof has fallen in.
        if (j > 2 && i > 3 && i < 7 && s > 3.5) continue
        const at = (k: number, [w, h]: number[]) => tilt(s * w * Math.sin(k * tau / 18), s * h, s * w * Math.cos(k * tau / 18))
        b.quad(at(i, profile[j - 1]), at(i + 1, profile[j - 1]), at(i + 1, profile[j]), at(i, profile[j]), j === 2 ? '#2b7f86' : ['#58a8a0', '#4a9a98', '#e0b27a'][(i + j * 2) % 3])
      }
    } else if (r.kind === 'column') {
      const h = 5.2 * s
      for (let j = 0; j < 6; j++) for (let i = 0; i < 9; i++) {
        const at = (k: number, t: number) => tilt(0.62 * Math.sin(k * tau / 9), t, 0.62 * Math.cos(k * tau / 9))
        b.quad(at(i, h * j / 6 - 0.6), at(i + 1, h * j / 6 - 0.6), at(i + 1, h * (j + 0.95) / 6 - 0.6), at(i, h * (j + 0.95) / 6 - 0.6), bricks[(i + j) % 5])
        if (j === 5) b.tri(at(i, h - 0.65), at(i + 1, h - 0.65), tilt(0, h - 0.5, 0), '#f3d3a0')
      }
    } else if (r.kind === 'tower') {
      const h = 11 * s, w = 1.7
      for (let j = 0; j < 7; j++) for (let i = 0; i < 8; i++) {
        if (j > 4 && i > 4) continue
        const at = (k: number, t: number) => tilt(w * (1 - 0.03 * j) * Math.sin(k * tau / 8), t, w * (1 - 0.03 * j) * Math.cos(k * tau / 8))
        b.quad(at(i, h * j / 7 - 1), at(i + 1, h * j / 7 - 1), at(i + 1, h * (j + 1) / 7 - 1), at(i, h * (j + 1) / 7 - 1), j === 3 ? '#2f8f93' : bricks[(i * 3 + j) % 5])
      }
    } else {
      for (const side of [-1, 1]) for (let j = 0; j < 6; j++) {
        const q = turned(r.x, r.z, r.turn, side * 4.4, 0)
        b.box(q.x, base - 0.6 + j * 1.25, q.z, 2.3 - 0.06 * j, 1.2, 2.5, bricks[(j * 2 + side + 1) % 5], 0, r.turn)
      }
      const q = turned(r.x, r.z, r.turn, 0.4, 0)
      b.box(q.x, base + 7.3, q.z, 11.6, 1.3, 2.7, '#e6b67c', 0.03, r.turn)
      b.box(q.x, base + 8.3, q.z, 8, 0.8, 2.2, '#cf935b', 0.03, r.turn)
      light.blob(q.x, base + 7.4, q.z, 0.8, 0.8, 1.7, 8, '#ffbb4a', rand)
    }
  }
  return { stone: b.geometry(), glow: light.geometry() }
}
// Reeds and lilies by the water.
export function reedsModel() {
  const b = new Batch(), rand = random(640)
  for (const p of oases) for (let i = 0; i < 26 + p.rx * 7; i++) {
    const a = rand() * tau, x = p.x + (p.rx + 0.2) * Math.sin(a), z = p.z + (p.rz + 0.2) * Math.cos(a), gap = poolGap(x, z)
    if (gap < -1.4 || gap > 1.3) continue
    const y = Math.max(0, landHeight(x, z)) - 0.1
    for (let k = 0; k < 5; k++) {
      const t = rand() * tau, h = 0.8 + rand() * 0.9, u = 0.4 * rand() * Math.sin(t), v = 0.4 * rand() * Math.cos(t)
      b.tri([x + u - 0.05, y, z + v], [x + u + 0.05, y, z + v + 0.03], [x + u * 2, y + h, z + v * 2], ['#7fae45', '#5f9440', '#9dbb55'][k % 3])
    }
    if (i % 5 === 0) b.column(x, y, z, 0.05, 0.04, 1.35, 5, '#8a5a2c')
  }
  return b.geometry()
}

const tall = { palm: 7.2, cactus: 3.6, shrub: 1, spire: 8.4, boulder: 1.4, amber: 2.6, glass: 3.4 }
// How high things stand at a point, for the camera.
export function landSurface(growth: Growth[]) {
  const cells = new Map<string, (Growth & { id: number })[]>(), hidden = new Set<number>()
  for (const [id, g] of growth.entries()) if (g.size > 0.6 && g.kind !== 'shrub') {
    const key = Math.floor(g.x / 8) + ',' + Math.floor(g.z / 8)
    cells.set(key, [...cells.get(key) ?? [], { ...g, id }])
  }
  const blocks = [{ x: dial.x, z: dial.z, r: 5, h: 13.5 }, { x: obelisk.x, z: obelisk.z, r: 2.5, h: obelisk.height + 5 },
    ...relics.map(r => ({ x: r.x, z: r.z, r: r.kind === 'dome' ? r.size : r.kind === 'gate' ? 7 : 3, h: landHeight(r.x, r.z) + (r.kind === 'dome' ? r.size * 1.2 : r.kind === 'tower' ? 11 : r.kind === 'gate' ? 9 : 6) }))]
  return {
    // Palms and stones that have been taken away.
    hidden,
    treeBase: () => undefined,
    top(x: number, z: number) {
      let y = landHeight(x, z)
      const u = Math.floor(x / 8), v = Math.floor(z / 8)
      for (let i = u - 1; i <= u + 1; i++) for (let j = v - 1; j <= v + 1; j++) for (const g of cells.get(i + ',' + j) ?? []) {
        if (hidden.has(g.id)) continue
        const wide = g.size * (g.kind === 'palm' ? 2.4 : 1.4)
        y = Math.max(y, landHeight(g.x, g.z) + g.size * tall[g.kind] * (1 - smooth(wide, wide + 3, Math.hypot(g.x - x, g.z - z))))
      }
      for (const b of blocks) y = Math.max(y, b.h * (1 - smooth(b.r, b.r + 4, Math.hypot(x - b.x, z - b.z))))
      return y
    },
  }
}

export function desertLandModel() {
  const growth = landGrowth()
  return { growth, ...landGround(), sandfall: sandfallModel(), ring: ringModel(), horizon: landHorizon(), landmarks: landmarksModel(), reeds: reedsModel(), surface: landSurface(growth) }
}
