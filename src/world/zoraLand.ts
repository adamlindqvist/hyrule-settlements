import { clamp, fieldEdge, lerp, LIMIT, random, smooth, type Feature, type Ground } from './field.ts'
import { passGround } from './fieldPass.ts'

// Zora's land of lakes. A map of its own within the meadow's bounds, so that roads,
// bridges and buildings can follow the same rules here. The water lies at level 0.
type Spot = { x: number; z: number }
export const palace = { x: 0, z: -168, scale: 1.65 }
// A basin above the northern edge. It spills over its lip into the pool on the map.
export const basin = { x: 0, z: -172, radius: 52, level: 13 }
export const lowerFall = { x: 0, top: -121, foot: -113, half: 12.5 }
export const wall = { radius: 59, reach: 1.95, height: 66 }
// The cascades around the basin. Angles are measured from due north.
export const greatFalls = [
  { angle: 0, half: 21, height: 63 },
  { angle: 0.72, half: 7.5, height: 54 }, { angle: -0.72, half: 7.5, height: 54 },
  { angle: 1.3, half: 4.6, height: 43 }, { angle: -1.3, half: 4.6, height: 43 },
]
export const pearl = { x: 0, z: 8 }
export const regions = [
  { name: 'Fallens fot', x: 0, z: -90, radius: 30 },
  { name: 'Näckrosviken', x: -60, z: -48, radius: 30 },
  { name: 'Kristallkullarna', x: 70, z: -62, radius: 38 },
  { name: 'Pärlön', x: 0, z: 8, radius: 24 },
  { name: 'Strandängarna', x: 80, z: 24, radius: 30 },
  { name: 'Regnskogen', x: -82, z: 28, radius: 34 },
  { name: 'Dränkta ruinerna', x: 55, z: 88, radius: 28 },
  { name: 'Blomsterkullen', x: 26, z: 126, radius: 24 },
  { name: 'Korallagunen', x: -48, z: 108, radius: 36 },
] as const

type Lake = Spot & { rx: number; rz: number }
const greatLake: Lake[] = [{ x: 0, z: 8, rx: 50, rz: 37 }, { x: 39, z: -2, rx: 23, rz: 24 }, { x: -34, z: 20, rx: 24, rz: 26 }]
export const lagoon = { x: -47, z: 108, rx: 36, rz: 23 }
export const ruins = { x: 55, z: 88, rx: 26, rz: 21 }
export const lilyBay = { x: -57, z: -46, rx: 25, rz: 18 }
const lakes: Lake[] = [...greatLake, { x: 0, z: -95, rx: 25, rz: 17 }, lagoon, ruins, lilyBay, { x: 87, z: 48, rx: 5.5, rz: 4.2 }, { x: -30, z: 86, rx: 4.6, rz: 3.6 }, { x: 34, z: -60, rx: 5, rz: 4 }]
const courses = [
  { width: 12, points: [[0, -118], [0, -96]] },
  { width: 7.6, points: [[0, -96], [5, -76], [-5, -58], [-4, -42], [2, -24]] },
  { width: 5.4, points: [[-52, -42], [-40, -34], [-34, -22], [-28, -8]] },
  { width: 7.4, points: [[-2, 32], [-8, 50], [2, 68], [4, 86], [-6, 106], [2, 126], [-4, 146], [2, 170], [-6, 210]] },
  { width: 5.6, points: [[34, 12], [42, 32], [40, 48], [50, 62], [56, 80]] },
  { width: 4.6, points: [[-24, 108], [-14, 104], [-5, 105]] },
  // A stream from the crystal hills, and one from the rain forest.
  { width: 2.4, points: [[122, -30], [100, -34], [84, -26], [68, -26], [54, -16], [44, -6]] },
  { width: 2.2, points: [[-108, 58], [-92, 52], [-78, 56], [-64, 48], [-50, 38], [-38, 26]] },
]
const smoothed = (points: number[][], width: number) => points.slice(1).flatMap((_, i) => Array.from({ length: 7 }, (_, k) => {
  const p = (j: number) => points[clamp(i + j, 0, points.length - 1)], t = k / 7
  const at = (n: number) => 0.5 * (2 * p(0)[n] + (p(1)[n] - p(-1)[n]) * t + (2 * p(-1)[n] - 5 * p(0)[n] + 4 * p(1)[n] - p(2)[n]) * t * t +
    (3 * p(0)[n] - p(-1)[n] - 3 * p(1)[n] + p(2)[n]) * t ** 3)
  return { x: at(0), z: at(1), width: width * (1 + 0.15 * Math.sin(i * 2.1 + t * 2.1)) }
})).concat({ x: points.at(-1)![0], z: points.at(-1)![1], width })
export const streams = courses.map(c => smoothed(c.points, c.width))

export const isles = [
  { ...pearl, radius: 17 }, { x: 33, z: -9, radius: 6 }, { x: 25, z: 24, radius: 4.6 }, { x: -33, z: 27, radius: 6.5 }, { x: -29, z: 3, radius: 4 },
  { x: -61, z: -47, radius: 4.6 }, { x: -56, z: 104, radius: 5.4 }, { x: -36, z: 114, radius: 4.2 }, { x: 55, z: 88, radius: 5 },
]
// Join two shores in a soft curve instead of a sharp corner.
function blend(a: number, b: number, k: number) {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k / 4
}

// Distance to the nearest shore, negative on the water.
export function shoreGap(x: number, z: number) {
  let best = Infinity
  for (const l of lakes) {
    const u = (x - l.x) / l.rx, v = (z - l.z) / l.rz, k = Math.hypot(u, v)
    const d = k < 0.05 ? -Math.min(l.rx, l.rz) : k * (k - 1) / Math.hypot(u / l.rx, v / l.rz)
    best = best === Infinity ? d : blend(best, d, 7)
  }
  for (const line of streams) {
    let near = Infinity
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], dx = b.x - a.x, dz = b.z - a.z
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1)
      const px = a.x + t * dx - x, pz = a.z + t * dz - z, w = a.width + t * (b.width - a.width)
      // Skip the root for reaches that cannot matter.
      const square = px * px + pz * pz, limit = Math.min(near, best + 7) + w
      if (limit > 0 && square < limit * limit) near = Math.min(near, Math.sqrt(square) - w)
    }
    if (near < Infinity) best = blend(best, near, 7)
  }
  for (const i of isles) best = -blend(-best, Math.hypot(x - i.x, z - i.z) - i.radius, 3)
  return best + 0.55 * Math.sin(x * 0.31 - z * 0.23) + 0.35 * Math.cos(x * 0.19 + z * 0.47)
}
export function regionAt(x: number, z: number): { name: string } {
  let best: { name: string } = regions[0], near = Infinity
  for (const r of regions) {
    const d = Math.hypot(x - r.x, z - r.z) / r.radius
    if (d < near) [best, near] = [r, d]
  }
  const lake = greatLake.some(l => Math.hypot((x - l.x) / l.rx, (z - l.z) / l.rz) < 1)
  return lake && shoreGap(x, z) < 0 ? { name: 'Stora sjön' } : best
}

// Pools of clear water step down the slopes on either side of the fall.
export const terraces = [
  { x: -29, z: -75, radius: 4.6, level: 3.1 }, { x: -37, z: -83, radius: 4.3, level: 4.8 }, { x: -39, z: -94, radius: 4, level: 6.6 },
  { x: 29, z: -77, radius: 4.4, level: 3.1 }, { x: 36, z: -86, radius: 4.2, level: 4.9 }, { x: 35, z: -97, radius: 3.8, level: 6.8 },
]
// Flat-topped cliffs with a gentle ramp on the side that `door` faces.
export const bluffs = [
  { x: -80, z: -12, radius: 10, top: 9.5, door: -2.2 },
  { x: 86, z: 100, radius: 10, top: 9, door: 2.4 },
  { x: -32, z: 66, radius: 7.5, top: 7.6, door: -2.6 },
  { x: 70, z: 50, radius: 6.5, top: 6.4, door: 1.2 },
]
const hills = [
  [56, -62, 7, 14], [82, -78, 11, 17], [44, -88, 4, 10], [90, -50, 6.5, 13], [66, -42, 3.4, 10],
  [-48, -90, 5.5, 13], [-82, -86, 8, 16], [-94, -58, 5, 12],
  [-94, 14, 5.5, 14], [-72, 30, 2.6, 12], [-94, 78, 6, 13], [-64, 68, 3, 11],
  [26, 126, 6.5, 15], [40, 104, 2.6, 9], [96, 22, 4, 11], [92, 62, 3.4, 12], [86, 134, 5.5, 15], [-90, 138, 6, 15], [-24, 138, 3, 11], [20, 66, 2.4, 9],
]
const bell = (x: number, z: number, r: number) => Math.exp(-(x * x + z * z) / (r * r))

export function landHeight(x: number, z: number, gap = shoreGap(x, z)) {
  if (gap < -1.6) return -1.3
  let h = 3 + 0.95 * Math.sin(x * 0.047 + 2) * Math.cos(z * 0.041) + 0.6 * Math.sin(x * 0.083 + z * 0.061) + 0.13 * Math.sin(x * 0.31) * Math.cos(z * 0.27)
  for (const [u, v, rise, radius] of hills) h += rise * bell(x - u, z - v, radius)
  // The meadows by the shore and the pearl's island are nearly level.
  h = lerp(h, 2.5, 0.85 * (1 - smooth(16, 30, Math.hypot(x - 80, z - 24))))
  h = lerp(h, 2.4 + 1.3 * bell(x - pearl.x, z - pearl.z, 9), 1 - smooth(16, 22, Math.hypot(x - pearl.x, z - pearl.z)))
  for (const c of bluffs) {
    const dx = x - c.x, dz = z - c.z, r = Math.hypot(dx, dz)
    if (r > c.radius + 22) continue
    const turn = Math.atan2(dx, dz) - c.door, open = Math.exp(-((Math.atan2(Math.sin(turn), Math.cos(turn)) / 0.6) ** 2))
    const rough = 0.8 * Math.sin(5 * turn) + 0.5 * Math.sin(11 * turn)
    h = lerp(c.top + 0.12 * Math.sin(x * 0.7 + z * 0.5), h, smooth(c.radius + rough, c.radius + rough + lerp(3.4, 20, open), r))
  }
  for (const s of terraces) {
    const r = Math.hypot(x - s.x, z - s.z) + 0.3 * Math.sin(3 * Math.atan2(x - s.x, z - s.z) + s.x)
    if (r > s.radius + 4.5) continue
    h = lerp(s.level - 0.9, lerp(s.level + 0.36, h, smooth(s.radius + 1, s.radius + 4.5, r)), smooth(s.radius - 1.3, s.radius + 0.6, r))
  }
  // Highlands close off the map. A valley in the west leads back to Hyrule.
  const edge = fieldEdge(x, z)
  if (edge > 0) {
    h += smooth(0, 26, edge) * (9 + 4 * Math.sin(x * 0.075 + z * 0.05) + 3 * Math.sin(x * 0.13 - z * 0.11)) *
      (x < -LIMIT ? 1 - 0.9 * (1 - smooth(16, 40, Math.abs(z - 20))) : 1)
    const r = Math.hypot(x - basin.x, z - basin.z)
    h = lerp(basin.level + 0.9, h, smooth(basin.radius + 1, basin.radius + 26, r))
    h = lerp(basin.level - 2, h, smooth(basin.radius - 4, basin.radius + 1, r))
  }
  h = passGround(h, -x, z - 20)
  // Beaches slope gently into the water, as along the river in Hyrule. They are widest
  // around the coral lagoon.
  const beach = lerp(5.5, 11, sandy(x, z))
  return lerp(clamp(0.4 * gap, -1.3, 0.75), h, smooth(0.4, beach, gap))
}
export const sandy = (x: number, z: number) => 1 - smooth(0.9, 1.7, Math.hypot((x - lagoon.x) / (lagoon.rx + 8), (z - lagoon.z) / (lagoon.rz + 8)))

// Tall stacks of rock in the lake, with their heights and widths.
export const stacks = [[50, -10, 9, 2.7], [54.5, -6, 6, 2.1], [46, -15, 4.4, 1.8], [-20, 32, 5, 2], [-17, 35, 3.2, 1.5]]
export const clams = [[-78, 122, 0.8], [-30, 128, 2.4], [-66, 86, -0.6], [-88, 104, 1.6]]
export const dome = { x: 72, z: 76 }
// A natural arch spans the river south of the lake. Its feet stand on either bank.
export const arch = { x: -1, z: 121, half: 13.5, rise: 13 }

export type Growth = Spot & { size: number; turn: number; tint: number; kind: 'oak' | 'pine' | 'rain' | 'willow' | 'boulder' | 'crystal' }
const shrine = 10.5
const clear = (x: number, z: number, room: number) => shoreGap(x, z) > room && fieldEdge(x, z) < -1.5 &&
  Math.hypot(x - pearl.x, z - pearl.z) > shrine + room &&
  Math.abs(Math.abs(x - arch.x) - arch.half) + Math.abs(z - arch.z) > 5 + room &&
  terraces.every(s => Math.hypot(x - s.x, z - s.z) > s.radius + room + 0.5)
// Everything that grows or stands on the ground. The order never changes, so that each
// tree and stone can be identified in a save later on.
export function landGrowth(): Growth[] {
  const rand = random(9127), all: Growth[] = []
  const add = (kind: Growth['kind'], x: number, z: number, size: number, room: number) => {
    const g = { kind, x, z, size, turn: rand() * 6.28, tint: rand() }
    // Trunks need some room, so that no two trees stand inside each other.
    const space = kind === 'rain' ? 3.3 : kind === 'boulder' ? 0 : 2
    if (clear(x, z, room) && (!space || all.every(o => o.kind === 'boulder' || Math.hypot(o.x - x, o.z - z) > space))) all.push(g)
  }
  const grove = (kind: Growth['kind'], u: number, v: number, radius: number, count: number, size: number, room = 3) => {
    for (let i = 0; i < count; i++) {
      const a = rand() * 6.28, r = Math.sqrt(rand()) * radius
      add(kind, u + r * Math.sin(a), v + r * Math.cos(a), size * (0.75 + 0.5 * rand()), room)
    }
  }
  // The rain forest stands in groves with glades between them.
  for (const [u, v, r, n] of [[-87, 30, 12, 60], [-73, 14, 9, 28], [-86, 66, 12, 60], [-68, 66, 9, 30], [-92, 6, 9, 24], [-58, 78, 8, 20]]) grove('rain', u, v, r, n, 1)
  grove('oak', -78, 44, 26, 34, 0.8)
  for (const [u, v, r, n] of [[-78, -56, 9, 9], [-52, -64, 9, 9], [-40, -52, 7, 7], [-66, -28, 8, 7], [-12, -64, 5, 4], [16, 46, 7, 5], [18, 92, 7, 5]]) grove('willow', u, v, r, n, 0.95, 1.8)
  for (const [u, v, r, n] of [[-82, -84, 15, 34], [-56, -90, 9, 14], [60, -90, 10, 14], [94, -88, 10, 16], [92, -14, 9, 13], [54, -44, 7, 7], [-88, 132, 12, 22], [90, 138, 10, 16], [94, 82, 7, 8]]) grove('pine', u, v, r, n, 1.05)
  for (const [u, v, r, n] of [[62, 6, 7, 8], [96, 40, 8, 10], [64, 54, 8, 10], [34, 74, 6, 8], [40, 112, 8, 10], [-20, 78, 9, 10], [-22, 132, 8, 9], [54, 134, 9, 12], [-70, 134, 8, 8], [14, -58, 6, 6], [-18, -46, 6, 6]]) grove('oak', u, v, r, n, 0.95)
  // A pair of trees gives every islet some shade.
  for (const i of isles.slice(1)) grove('oak', i.x, i.z, i.radius * 0.5, 2, 0.8, 1.6)
  // Crystals break out of the hills, and a few elsewhere.
  for (const [u, v, , radius] of hills.slice(0, 5)) for (let i = 0; i < 10; i++) {
    const a = rand() * 6.28, r = radius * (0.2 + 0.75 * rand())
    add('crystal', u + r * Math.sin(a), v + r * Math.cos(a), 0.75 + rand() * 0.95, 3)
  }
  for (let i = 0; i < 26; i++) add('crystal', (rand() - 0.5) * 190, -95 + rand() * 235, 0.45 + rand() * 0.4, 2.5)
  for (let i = 0; i < 40; i++) add('boulder', (rand() - 0.5) * 192, -94 + rand() * 236, 1.5 + 1.5 * rand(), 3)
  for (let i = 0; i < 380; i++) {
    const x = (rand() - 0.5) * 198, z = -98 + rand() * 246, size = 0.3 + 0.8 * rand() ** 2.4
    // Pebbles gather along the shores.
    if (shoreGap(x, z) < 5 || rand() < 0.35) add('boulder', x, z, size, 0.8)
  }
  return all
}

// Columns that still stand in the shallows.
export const columns = [
  ...Array.from({ length: 6 }, (_, i) => ({ x: 45 + i * 4.2, z: 80, tall: [5.2, 2.1, 6, 6, 3.4, 1.4][i] })),
  ...Array.from({ length: 6 }, (_, i) => ({ x: 45 + i * 4.2, z: 95.5, tall: [1.2, 5.4, 5.4, 2.6, 6, 4.4][i] })),
]
export const zoraGround: Ground = {
  height: (x, z) => landHeight(x, z),
  bank: shoreGap,
  pier: 1.7,
  fixtures: [
    ...[-1, 1].map(side => ({ x: arch.x + side * arch.half, z: arch.z, room: 4.6, road: 3.8, problem: 'Stenbågen är i vägen' })),
    { ...pearl, room: shrine, road: 5, problem: 'Lämna plats kring pärlan' },
    ...terraces.map(({ x, z, radius }) => ({ x, z, room: radius + 1, road: radius + 1, problem: 'Källan är i vägen' })),
    ...stacks.map(([x, z, , width]) => ({ x, z, room: width * 1.2, road: width * 1.2, problem: 'Klippan är i vägen' })),
    ...clams.map(([x, z]) => ({ x, z, room: 1.8, road: 1.6, problem: 'Musslan är i vägen' })),
    { ...dome, room: 5.2, road: 4.8, problem: 'Ruinen är i vägen' },
    ...columns.map(({ x, z }) => ({ x, z, room: 1.3, road: 1.2, problem: 'En pelare är i vägen' })),
  ],
}

export const ZORA_SEED = 41093
let grown: Feature[] | undefined
// Trees and stones as obstacles for roads and buildings, which clear them out of the way.
export function landFeatures() {
  return grown ??= landGrowth().map(({ x, z, size, kind }, id): Feature =>
    ({ id, x, z, kind: kind === 'pine' ? 'Pine' : kind === 'boulder' || kind === 'crystal' ? 'Boulder' : 'Oak', scale: size * (kind === 'rain' ? 1.6 : kind === 'crystal' ? 1.3 : 1) }))
}
