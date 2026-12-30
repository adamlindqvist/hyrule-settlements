import { clamp, fieldEdge, lerp, LIMIT, random, smooth, SOUTH, type Feature, type Ground } from './field.ts'
import { passGround } from './fieldPass.ts'

// A volcanic landscape as large as Hyrule Field. It is a map of its own and shares
// the meadow's bounds, so the two can use the same rules for roads and buildings.
type Spot = { x: number; z: number }
export const crater = { x: 14, z: -222, y: 88, radius: 15 }
export const hearthPlace = { x: -46, z: 14 }
export const standingStones = Array.from({ length: 7 }, (_, i): Spot => {
  const a = (i + 0.5) * 2 * Math.PI / 7
  return { x: hearthPlace.x + 11.6 * Math.sin(a), z: hearthPlace.z + 11.6 * Math.cos(a) }
})
export const regions = [
  { name: 'Eldslätten', x: -48, z: 14, radius: 34 },
  { name: 'Lavaön', x: 1, z: 15, radius: 20 },
  { name: 'Basaltskogen', x: -56, z: -64, radius: 38 },
  { name: 'Malmkullarna', x: 58, z: -56, radius: 40 },
  { name: 'Varma källorna', x: 62, z: 32, radius: 32 },
  { name: 'Gamla kratrar', x: -56, z: 98, radius: 42 },
  { name: 'Askdynerna', x: 56, z: 108, radius: 44 },
] as const
// The region whose middle is relatively closest.
export function regionAt(x: number, z: number) {
  let best: typeof regions[number] = regions[0], near = Infinity
  for (const r of regions) {
    const d = Math.hypot(x - r.x, z - r.z) / r.radius
    if (d < near) [best, near] = [r, d]
  }
  return best
}

// Old craters with a wall around a level floor. Each has one way in.
export const hollows = [
  { x: -62, z: 86, radius: 17, rim: 5.6, door: 0.9 },
  { x: -30, z: 122, radius: 13, rim: 4.6, door: 2.6 },
  { x: -80, z: 128, radius: 11, rim: 4, door: 1.6 },
]
export const springs = [
  { x: 50, z: 22, radius: 5.2 }, { x: 72, z: 28, radius: 6.6 }, { x: 58, z: 43, radius: 4.4 },
  { x: 80, z: 46, radius: 4.1 }, { x: 40, z: 38, radius: 3.1 }, { x: 66, z: 12, radius: 3 },
]
export const springLevel = 2.4
const hills = [
  [46, -74, 7.5, 15], [72, -56, 10.5, 18], [44, -44, 4.6, 12], [84, -82, 9, 16], [66, -30, 4, 12], [90, -36, 6, 13],
  [-86, -88, 6, 16], [-22, -88, 3.6, 13], [-92, -30, 4.4, 15], [-86, 46, 3.4, 15], [-18, 78, 2.6, 13], [28, 74, 2.8, 12], [92, 74, 3.6, 14],
]

// The lava comes down from the volcano, parts around an island and runs on south.
const courses = [
  { width: 4.6, points: [[3, -132], [1, -116], [4, -100], [-1, -80], [-8, -60], [-7, -42], [0, -26]] },
  { width: 3.5, points: [[0, -26], [-14, -17], [-24, -2], [-25, 16], [-18, 34], [-7, 46], [2, 54]] },
  { width: 3.7, points: [[0, -26], [15, -18], [26, -3], [28, 16], [22, 33], [12, 45], [2, 54]] },
  { width: 4.7, points: [[2, 54], [6, 72], [2, 90], [10, 108], [6, 126], [12, 144], [8, 166], [16, 200]] },
  // A side stream from the ore hills.
  { width: 2.3, points: [[122, -8], [100, -12], [82, -8], [64, -12], [46, -8], [34, -12], [25, -5]] },
]
export type Reach = Spot & { width: number }
const smoothed = (points: number[][], width: number): Reach[] => points.slice(1).flatMap((_, i) => Array.from({ length: 7 }, (_, k) => {
  const p = (j: number) => points[clamp(i + j, 0, points.length - 1)], t = k / 7
  const at = (n: number) => 0.5 * (2 * p(0)[n] + (p(1)[n] - p(-1)[n]) * t + (2 * p(-1)[n] - 5 * p(0)[n] + 4 * p(1)[n] - p(2)[n]) * t * t +
    (3 * p(0)[n] - p(-1)[n] - 3 * p(1)[n] + p(2)[n]) * t ** 3)
  return { x: at(0), z: at(1), width: width * (1 + 0.16 * Math.sin(i * 2.1 + t * 2.1)) }
})).concat({ x: points.at(-1)![0], z: points.at(-1)![1], width })
export const streams = courses.map(c => smoothed(c.points, c.width))
const pools = [{ x: -74, z: -50, radius: 5 }, { x: -40, z: -84, radius: 3.6 }, { x: 82, z: 122, radius: 4.4 }]

// Distance to the nearest bank, negative in the lava.
export function lavaGap(x: number, z: number) {
  let best = Infinity
  for (const line of streams) for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b.x - a.x, dz = b.z - a.z
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1)
    const px = a.x + t * dx - x, pz = a.z + t * dz - z, w = a.width + t * (b.width - a.width)
    // Skip the root for reaches that cannot matter.
    const square = px * px + pz * pz, limit = best + w
    if (square < limit * limit) best = Math.min(best, Math.sqrt(square) - w)
  }
  for (const p of pools) best = Math.min(best, Math.hypot(x - p.x, z - p.z) - p.radius)
  return best + 0.32 * Math.sin(x * 0.42 - z * 0.31) + 0.22 * Math.cos(x * 0.23 + z * 0.57)
}
// The lava is level on the map itself, and climbs towards the volcano beyond it.
export const bankWidth = 3.6
export const lavaLevel = (z: number) => 7 * (1 - smooth(-LIMIT - 30, -LIMIT - 2, z))

const bell = (x: number, z: number, r: number) => Math.exp(-(x * x + z * z) / (r * r))
export function dunes(x: number, z: number) {
  return smooth(16, 34, x) * smooth(72, 92, z)
}

export function landHeight(x: number, z: number, gap = lavaGap(x, z)) {
  let h = 3.5 + 0.95 * Math.sin(x * 0.047 + 1) * Math.cos(z * 0.041) + 0.5 * Math.sin(x * 0.083 + z * 0.061) + 0.16 * Math.sin(x * 0.31) * Math.cos(z * 0.27)
  for (const [u, v, rise, radius] of hills) h += rise * bell(x - u, z - v, radius)
  // Long, soft dunes of ash with a steeper lee side.
  const crest = z * 0.17 + 0.05 * x + 1.1 * Math.sin(x * 0.06)
  h += dunes(x, z) * 3.4 * (0.5 + 0.5 * Math.sin(crest + 0.5 * Math.sin(crest))) ** 1.5
  // The start, the island and the shore of the springs are nearly level.
  h = lerp(h, 3.1, 0.88 * (1 - smooth(16, 34, Math.hypot(x - hearthPlace.x, z - hearthPlace.z))))
  h = lerp(h, 3.4 + 2 * bell(x - 1, z - 10, 13), 1 - smooth(19, 30, Math.hypot(x - 1, (z - 15) * 0.7)))
  h = lerp(h, 3, 0.75 * (1 - smooth(20, 38, Math.hypot(x - 62, z - 31))))
  for (const c of hollows) {
    const dx = x - c.x, dz = z - c.z, r = Math.hypot(dx, dz) / c.radius
    if (r > 2) continue
    const turn = Math.atan2(dx, dz) - c.door
    const wall = c.rim * (1 - 0.93 * Math.exp(-((Math.atan2(Math.sin(turn), Math.cos(turn)) / 0.42) ** 2)))
    h = lerp(2.5, h, smooth(0.95, 1.75, r)) + wall * Math.exp(-(((r - 1.08) / (r < 1.08 ? 0.17 : 0.3)) ** 2))
  }
  for (const s of springs) {
    const r = Math.hypot(x - s.x, z - s.z) + 0.35 * Math.sin(3 * Math.atan2(x - s.x, z - s.z) + s.x)
    if (r > s.radius + 5) continue
    h = lerp(springLevel - 1.1, lerp(springLevel + 0.42, h, smooth(s.radius + 1, s.radius + 5, r)), smooth(s.radius - 1.7, s.radius + 0.7, r))
  }
  // Rugged highlands close off the map. The north rises to the foot of the volcano.
  const edge = fieldEdge(x, z)
  if (edge > 0) h += smooth(0, 26, edge) * (9 + 4 * Math.sin(x * 0.075 + z * 0.05) + 3 * Math.sin(x * 0.13 - z * 0.11)) * (z > SOUTH ? 1 - 0.85 * (1 - smooth(18, 42, Math.abs(x - 38))) : 1)
  h = passGround(h, z, x - 38)
  // The lava has cut a channel into the rock. The land runs level up to its edge and
  // then drops steeply, like the banks of the river in Hyrule.
  if (gap > bankWidth) return h
  const level = lavaLevel(z)
  return lerp(level + clamp(0.5 * gap, -1.2, 0.4), h, smooth(0.15, bankWidth, gap))
}

// Things to find: the skeleton of a Dodongo in the ash, and a natural arch.
export const bones = { x: 64, z: 104, turn: 0.7 }
export const archway = { x: -12, z: 104 }

export type Rock = Spot & { size: number; turn: number; kind: 'pillar' | 'boulder' | 'ore'; tint: number }
const clear = (x: number, z: number, room: number) => lavaGap(x, z) > room && fieldEdge(x, z) < -1.5 &&
  Math.hypot(x - hearthPlace.x, z - hearthPlace.z) > 17 + room &&
  Math.hypot(x - bones.x, z - bones.z) > 15 + room && Math.hypot(x - archway.x, z - archway.z) > 9 + room &&
  springs.every(s => Math.hypot(x - s.x, z - s.z) > s.radius + room + 0.6)
// Everything that stands on the ground. The order never changes, so that each stone can
// be identified in a save later on.
export function landRocks(): Rock[] {
  const rand = random(7741), rocks: Rock[] = []
  const add = (kind: Rock['kind'], x: number, z: number, size: number, room: number) => {
    const rock = { kind, x, z, size, turn: rand() * 6.28, tint: rand() }
    if (clear(x, z, room)) rocks.push(rock)
  }
  // Groves of basalt with glades between them.
  for (const [u, v, radius, count] of [[-66, -74, 15, 40], [-42, -58, 12, 32], [-78, -34, 10, 20], [-28, -76, 10, 20], [-60, -44, 9, 18], [-88, -66, 9, 18], [-90, 20, 7, 11], [36, 92, 7, 9], [92, 98, 8, 10]])
    for (let i = 0; i < count; i++) {
      const a = rand() * 6.28, r = Math.sqrt(rand()) * radius
      // Tallest in the middle of each grove.
      add('pillar', u + r * Math.sin(a), v + r * Math.cos(a), (0.75 + 0.5 * rand()) * (1.35 - 0.65 * r / radius), 5)
    }
  // Veins of ore break out of the hills, and a few elsewhere.
  for (const [u, v, , radius] of hills.slice(0, 6)) for (let i = 0; i < 7; i++) {
    const a = rand() * 6.28, r = radius * (0.25 + 0.7 * rand())
    add('ore', u + r * Math.sin(a), v + r * Math.cos(a), 0.8 + rand() * 0.8, 5)
  }
  for (let i = 0; i < 14; i++) add('ore', (rand() - 0.5) * 190, -95 + rand() * 235, 0.55 + rand() * 0.4, 4.6)
  // Large outcrops give the open ground some shelter and landmarks.
  for (let i = 0; i < 46; i++) add('boulder', (rand() - 0.5) * 192, -94 + rand() * 236, 1.9 + 1.9 * rand(), 5)
  // Loose stones, thinning out in the ash and around the start.
  for (let i = 0; i < 620; i++) {
    const x = (rand() - 0.5) * 198, z = -98 + rand() * 246, size = 0.35 + 1.1 * rand() ** 2.4
    if (dunes(x, z) < 0.5 || rand() < 0.25) add('boulder', x, z, size, bankWidth + size * 0.6)
  }
  return rocks
}

// Firm ground begins at the edge of the channel, not at the lava itself. Bridges then
// reach from rim to rim, and houses keep clear of the slope.
export const goronGround: Ground = {
  height: (x, z) => landHeight(x, z),
  bank: (x, z) => lavaGap(x, z) - bankWidth + 1.2,
  fixtures: [
    { ...hearthPlace, room: 12.7, road: 2.8, problem: 'Lämna plats kring elden' },
    ...standingStones.map(p => ({ ...p, room: 1, road: 1, problem: 'En rest sten är i vägen' })),
    ...springs.map(({ x, z, radius }) => ({ x, z, room: radius + 1, road: radius + 1, problem: 'Källan är i vägen' })),
    ...[-14, -10.5, -7, -3.5, 0, 3.5, 7].map((u, i) => ({
      x: bones.x + u * Math.cos(bones.turn), z: bones.z - u * Math.sin(bones.turn), room: i < 5 ? 3.6 : 1.8, road: i < 5 ? 3.4 : 1.4, problem: 'Skelettet är i vägen',
    })),
    // A road may pass under the arch.
    ...[-1, 1].map(side => ({ x: archway.x + side * 7.8, z: archway.z + side * 1.7, room: 2.8, road: 2.4, problem: 'Stenbågen är i vägen' })),
  ],
}

export const GORON_SEED = 30127
let stones: Feature[] | undefined
// The stones as obstacles for roads and buildings, which clear them out of the way.
export function landFeatures() {
  return stones ??= landRocks().map(({ x, z, size, kind }, id): Feature =>
    ({ id, x, z, kind: 'Boulder', scale: size * (kind === 'pillar' ? 1.75 : kind === 'ore' ? 1.35 : 1.05) }))
}
