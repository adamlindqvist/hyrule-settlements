import { clamp, fieldEdge, lerp, random, smooth, type Feature, type Ground } from './field.ts'
import { passCentre, passGround } from './fieldPass.ts'

// Gerudo. A map of its own within the meadow's bounds, so that roads, bridges
// and buildings can follow the same rules here. A river of drifting sand runs through it,
// sunk into the rock, and the oases lie at the same level.
type Spot = { x: number; z: number }
// A colossal ring of stone on a plateau in the north.
export const sunRing = { x: 0, y: 59, z: -206, radius: 33 }
export const plateau = { x: 0, z: -190, half: 62, edge: -127, height: 19 }
export const sandfall = { x: 0, top: -128, foot: -118, half: 7 }
// The great sundial, where the first homes stand.
export const dial = { x: -50, z: 14, radius: 10.5 }
export const regions = [
  { name: 'Soluret', x: -50, z: 14, radius: 28 },
  { name: 'Röda mesorna', x: -58, z: -70, radius: 38 },
  { name: 'Bärnstenskullarna', x: 58, z: -64, radius: 40 },
  { name: 'Stora oasen', x: 54, z: 0, radius: 27 },
  { name: 'Glasfältet', x: 86, z: 38, radius: 22 },
  { name: 'Palmviken', x: -44, z: 52, radius: 17 },
  { name: 'Kaktusdalen', x: -86, z: 50, radius: 24 },
  { name: 'Sjunkna staden', x: -60, z: 106, radius: 36 },
  { name: 'Sjungande dynerna', x: 48, z: 116, radius: 42 },
] as const

// The sand pours down from the plateau, meets a second stream from the west and parts
// into two on its way south.
const courses = [
  { width: 5, points: [[0, -122], [2, -108], [-6, -92], [1, -72], [8, -54], [3, -36], [-4, -22]] },
  { width: 4, points: [[-134, -26], [-106, -33], [-84, -27], [-64, -32], [-44, -23], [-24, -27], [-4, -22]] },
  { width: 4.8, points: [[-4, -22], [6, -8], [12, 8], [10, 26]] },
  { width: 4, points: [[10, 26], [-4, 40], [-12, 58], [-4, 78], [-14, 98], [-8, 120], [-16, 142], [-12, 168], [-16, 212]] },
  { width: 3.9, points: [[10, 26], [26, 42], [44, 52], [60, 67], [78, 72], [96, 84], [116, 88], [146, 98]] },
]
export type Reach = Spot & { width: number }
export const smoothed = (points: number[][], width: number): Reach[] => points.slice(1).flatMap((_, i) => Array.from({ length: 7 }, (_, k) => {
  const p = (j: number) => points[clamp(i + j, 0, points.length - 1)], t = k / 7
  const at = (n: number) => 0.5 * (2 * p(0)[n] + (p(1)[n] - p(-1)[n]) * t + (2 * p(-1)[n] - 5 * p(0)[n] + 4 * p(1)[n] - p(2)[n]) * t * t +
    (3 * p(0)[n] - p(-1)[n] - 3 * p(1)[n] + p(2)[n]) * t ** 3)
  return { x: at(0), z: at(1), width: width * (1 + 0.16 * Math.sin(i * 2.1 + t * 2.1)) }
})).concat({ x: points.at(-1)![0], z: points.at(-1)![1], width })
export const streams = courses.map(c => smoothed(c.points, c.width))

const ripple = (x: number, z: number) => 0.32 * Math.sin(x * 0.42 - z * 0.31) + 0.22 * Math.cos(x * 0.23 + z * 0.57)
// Distance to the nearest bank of any of the streams, negative between the banks.
export function streamGap(streams: Reach[][], x: number, z: number) {
  let best = Infinity
  for (const line of streams) for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b.x - a.x, dz = b.z - a.z
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1)
    const px = a.x + t * dx - x, pz = a.z + t * dz - z, w = a.width + t * (b.width - a.width)
    // Skip the root for reaches that cannot matter.
    const square = px * px + pz * pz, limit = best + w
    if (square < limit * limit) best = Math.min(best, Math.sqrt(square) - w)
  }
  return best
}
// Distance to the nearest edge of the drifting sand, negative in it.
export const sandGap = (x: number, z: number) => streamGap(streams, x, z) + ripple(x, z)
// Which way the sand drifts. Nearby reaches share the say, so that streams merge smoothly.
export function drift(x: number, z: number) {
  let u = 0, v = 0
  for (const line of streams) for (let i = 1; i < line.length; i += 2) {
    const a = line[i - 1], b = line[i], dx = b.x - a.x, dz = b.z - a.z
    const weight = 1 / (4 + (a.x - x) ** 2 + (a.z - z) ** 2) ** 2 / Math.hypot(dx, dz)
    u += dx * weight
    v += dz * weight
  }
  const length = Math.hypot(u, v) || 1
  return { x: u / length, z: v / length }
}

export const oases = [
  { x: 54, z: 0, rx: 17, rz: 11 }, { x: 41, z: 8, rx: 8, rz: 6 }, { x: -44, z: 52, rx: 10.5, rz: 6.5 },
  { x: -28, z: -80, rx: 4.4, rz: 3.4 }, { x: 78, z: 120, rx: 5.4, rz: 4 }, { x: -86, z: 128, rx: 5.6, rz: 4.4 },
]
export function shoreGap(pools: typeof oases, x: number, z: number) {
  let best = Infinity
  for (const p of pools) {
    const u = (x - p.x) / p.rx, v = (z - p.z) / p.rz, k = Math.hypot(u, v)
    best = Math.min(best, k < 0.05 ? -Math.min(p.rx, p.rz) : k * (k - 1) / Math.hypot(u / p.rx, v / p.rz))
  }
  return best
}
// Distance to the nearest shore of an oasis, negative in the water.
export function poolGap(x: number, z: number) {
  const best = shoreGap(oases, x, z)
  return best < 30 ? best + 1.4 * ripple(x, z) : best
}

// A flat-topped mesa with a ramp on the side that `door` faces, raised from the ground at `h`.
export type Mesa = Spot & { radius: number; top: number; door: number }
export function raiseMesa(h: number, c: Mesa, x: number, z: number) {
  const dx = x - c.x, dz = z - c.z, r = Math.hypot(dx, dz)
  if (r > c.radius + 24) return h
  const turn = Math.atan2(dx, dz) - c.door, open = Math.exp(-((Math.atan2(Math.sin(turn), Math.cos(turn)) / 0.6) ** 2))
  const edge = c.radius + 0.7 * Math.sin(5 * turn) + 0.45 * Math.sin(11 * turn)
  return lerp(c.top + 0.1 * Math.sin(x * 0.7 + z * 0.5), h, smooth(edge, edge + lerp(3.2, 21, open), r))
}
export const mesas: Mesa[] = [
  { x: -70, z: -78, radius: 13, top: 12, door: 0.9 },
  { x: -36, z: -56, radius: 7.5, top: 8.6, door: -2.2 },
  { x: -90, z: -52, radius: 7, top: 9.4, door: 1.7 },
  { x: 30, z: -84, radius: 8.5, top: 9, door: 2.6 },
  { x: 26, z: 72, radius: 8, top: 7.4, door: 2.9 },
  { x: -88, z: 82, radius: 8.5, top: 8.4, door: 1.3 },
  { x: 86, z: 138, radius: 8, top: 8, door: -2.3 },
]
const hills = [
  [54, -66, 7, 15], [80, -80, 10.5, 17], [88, -62, 6.5, 13], [42, -44, 3.8, 11], [64, -34, 3, 11],
  [-92, 8, 4.4, 14], [-24, 14, 2.4, 12], [-28, 84, 3.4, 13], [-34, 134, 4.4, 14], [90, 10, 3.6, 12], [96, 62, 4, 12], [-62, 134, 3, 12], [-20, -104, 6, 13],
]
const bell = (x: number, z: number, r: number) => Math.exp(-(x * x + z * z) / (r * r))
export const dunes = (x: number, z: number) => smooth(8, 26, x) * smooth(82, 100, z)

export const bankWidth = 3.5
// How far up on the plateau a point lies, from 0 at its foot to 1.
export const uplift = (x: number, z: number) => {
  const wave = 3 * Math.sin(x * 0.17) + 1.6 * Math.sin(x * 0.41 + 1)
  return smooth(0, 7, plateau.edge + wave - z) * (1 - smooth(plateau.half, plateau.half + 26, Math.abs(x - plateau.x)))
}
export function landHeight(x: number, z: number, sand = sandGap(x, z), pool = poolGap(x, z)) {
  let h = 3.4 + 0.95 * Math.sin(x * 0.047 + 0.4) * Math.cos(z * 0.041 + 1) + 0.55 * Math.sin(x * 0.083 + z * 0.061) + 0.14 * Math.sin(x * 0.31) * Math.cos(z * 0.27)
  for (const [u, v, rise, radius] of hills) h += rise * bell(x - u, z - v, radius)
  // Long dunes with a steeper lee side roll through the south, and die out towards the shore.
  const crest = z * 0.16 - 0.06 * x + 1.2 * Math.sin(x * 0.055)
  h += dunes(x, z) * smooth(2, 16, pool) * 4.2 * (0.5 + 0.5 * Math.sin(crest + 0.55 * Math.sin(crest))) ** 1.5
  // The ground around the sundial and the great oasis is nearly level.
  h = lerp(h, 3.2, 0.9 * (1 - smooth(16, 32, Math.hypot(x - dial.x, z - dial.z))))
  h = lerp(h, 2.6, 0.85 * (1 - smooth(8, 22, pool)))
  for (const c of mesas) h = raiseMesa(h, c, x, z)
  // Highlands close off the map, except for a valley in the east that leads back to Hyrule.
  // The plateau of the ring rises in the north.
  const edge = fieldEdge(x, z)
  if (edge > 0) {
    h += smooth(0, 26, edge) * (8 + 4 * Math.sin(x * 0.075 + z * 0.05) + 3 * Math.sin(x * 0.13 - z * 0.11)) *
      (x > 0 ? 1 - 0.9 * (1 - smooth(16, 42, Math.abs(z - passCentre.desert))) : 1)
    h = lerp(h, plateau.height, uplift(x, z))
  }
  h = passGround(h, x, passCentre.desert - z)
  if (pool < 5) h = lerp(clamp(0.42 * pool, -1.3, 0.8), h, smooth(0.4, 5, pool))
  // The sand has cut a channel into the rock. The land runs level up to its rim.
  if (sand > bankWidth || uplift(x, z) > 0) return h
  return lerp(clamp(0.5 * sand, -1.2, 0.4), h, smooth(0.15, bankWidth, sand))
}

// Half-buried remains of an older city.
export type Relic = Spot & { kind: 'dome' | 'tower' | 'gate' | 'column'; size: number; turn: number; lean: number }
export const relics: Relic[] = [
  { kind: 'dome', x: -62, z: 106, size: 6, turn: 0.4, lean: 0.16 }, { kind: 'dome', x: -44, z: 114, size: 3.8, turn: 2.1, lean: -0.24 },
  { kind: 'dome', x: -78, z: 114, size: 3.2, turn: 1.1, lean: 0.3 },
  { kind: 'tower', x: -70, z: 92, size: 1, turn: 0.9, lean: 0.2 }, { kind: 'tower', x: -46, z: 96, size: 0.72, turn: 3.6, lean: 0.27 },
  { kind: 'gate', x: -58, z: 124, size: 1, turn: 0.15, lean: 0 },
  ...[[-53, 100, 0.1], [-50, 105, 0.24], [-74, 101, -0.2], [-68, 117, 0.12], [-52, 121, -0.08], [-36, 106, 0.3], [-80, 104, 0.05]].map(([x, z, lean], i) =>
    ({ kind: 'column' as const, x, z, size: [1, 0.6, 0.9, 1.1, 0.5, 0.8, 1.2][i], turn: i * 1.3, lean })),
]
const relicRoom = { dome: 1, tower: 2.7, gate: 6.4, column: 1.1 }
// A lone obelisk with an amber tip rises from the dunes.
export const obelisk = { x: 46, z: 118, height: 15 }

export type Growth = Spot & { size: number; turn: number; tint: number; kind: 'palm' | 'cactus' | 'shrub' | 'spire' | 'boulder' | 'amber' | 'glass' }
const clear = (x: number, z: number, room: number) => sandGap(x, z) > room + 2 && poolGap(x, z) > Math.min(room, 1.5) && fieldEdge(x, z) < -1.5 &&
  Math.hypot(x - dial.x, z - dial.z) > dial.radius + 3 + room && Math.hypot(x - obelisk.x, z - obelisk.z) > 5 + room &&
  relics.every(r => Math.hypot(x - r.x, z - r.z) > relicRoom[r.kind] * (r.kind === 'dome' ? r.size : 1) + room)
// Everything that grows or stands on the ground. The order never changes, so that each
// palm and stone can be identified in a save later on.
export function landGrowth(): Growth[] {
  const rand = random(5521), all: Growth[] = []
  const add = (kind: Growth['kind'], x: number, z: number, size: number, room: number) => {
    const g = { kind, x, z, size, turn: rand() * 6.28, tint: rand() }
    const space = kind === 'boulder' || kind === 'shrub' ? 0 : kind === 'spire' ? 2.6 : 1.9
    if (clear(x, z, room) && (!space || all.every(o => Math.hypot(o.x - x, o.z - z) > space))) all.push(g)
  }
  const grove = (kind: Growth['kind'], u: number, v: number, radius: number, count: number, size: number, room = 3) => {
    for (let i = 0; i < count; i++) {
      const a = rand() * 6.28, r = Math.sqrt(rand()) * radius
      add(kind, u + r * Math.sin(a), v + r * Math.cos(a), size * (0.75 + 0.5 * rand()), room)
    }
  }
  // Palms lean out over every oasis.
  for (const p of oases) for (let i = 0; i < 6 + p.rx * 3.4; i++) {
    const a = rand() * 6.28, out = 1.5 + 6 * rand() ** 1.6
    add('palm', p.x + (p.rx + out) * Math.sin(a), p.z + (p.rz + out) * Math.cos(a), 0.8 + 0.5 * rand(), 1.4)
  }
  for (const [u, v, r, n] of [[-70, 30, 7, 7], [-30, 34, 5, 5], [24, 14, 6, 6], [90, -18, 7, 7], [30, 100, 5, 5], [-24, 106, 4, 4]]) grove('palm', u, v, r, n, 0.95)
  for (const [u, v, r, n] of [[-88, 52, 15, 46], [-78, 66, 10, 18], [-92, 30, 8, 14], [14, 96, 6, 8], [-24, -6, 8, 10], [72, -14, 8, 9], [34, 32, 6, 8], [-34, 118, 7, 9]]) grove('cactus', u, v, r, n, 1)
  // Needles of rock gather around the mesas.
  for (const [u, v, r, n] of [[-52, -76, 10, 16], [-86, -88, 9, 14], [-50, -92, 9, 12], [-86, -66, 8, 11], [-54, -50, 8, 9], [18, -98, 8, 9], [46, -94, 8, 9], [40, 82, 7, 8], [94, 112, 8, 9], [-94, 96, 7, 8]]) grove('spire', u, v, r, n, 1, 4)
  for (const [u, v, , radius] of hills.slice(0, 5)) for (let i = 0; i < 9; i++) {
    const a = rand() * 6.28, r = radius * (0.2 + 0.75 * rand())
    add('amber', u + r * Math.sin(a), v + r * Math.cos(a), 0.75 + rand() * 0.9, 3.5)
  }
  for (let i = 0; i < 22; i++) add('amber', (rand() - 0.5) * 190, -95 + rand() * 235, 0.45 + rand() * 0.4, 3)
  // Lightning has melted the sand into spikes of glass.
  grove('glass', 86, 38, 15, 46, 1)
  grove('glass', 70, 48, 7, 10, 0.7)
  for (let i = 0; i < 46; i++) add('boulder', (rand() - 0.5) * 192, -94 + rand() * 236, 1.5 + 1.6 * rand(), 4)
  for (let i = 0; i < 300; i++) {
    const x = (rand() - 0.5) * 198, z = -98 + rand() * 246, size = 0.3 + 0.9 * rand() ** 2.4
    if (dunes(x, z) < 0.5 || rand() < 0.2) add('boulder', x, z, size, 1.6)
  }
  for (let i = 0; i < 330; i++) {
    const x = (rand() - 0.5) * 198, z = -98 + rand() * 246
    if (dunes(x, z) < 0.5 || poolGap(x, z) < 12) add('shrub', x, z, 0.55 + 0.6 * rand(), 1.8)
  }
  return all
}

export const desertGround: Ground = {
  paving: { road: [0.6, 0.31, 0.17], edge: [0.4, 0.19, 0.1], bridge: 'timber' },
  height: (x, z) => landHeight(x, z),
  // Firm ground begins at the rim of the channel, and at the shore of an oasis.
  bank: (x, z) => Math.min(sandGap(x, z) - bankWidth + 1.2, poolGap(x, z)),
  fixtures: [
    { x: dial.x, z: dial.z, room: dial.radius + 1.2, road: 2.6, problem: 'Lämna plats kring soluret' },
    { x: obelisk.x, z: obelisk.z, room: 3.4, road: 2.6, problem: 'Obelisken är i vägen' },
    ...relics.flatMap(r => r.kind === 'gate'
      // A road may pass through the old gateway.
      ? [-1, 1].map(side => ({ x: r.x + side * 4.4 * Math.cos(r.turn), z: r.z - side * 4.4 * Math.sin(r.turn), room: 2, road: 1.7 }))
      : [{ x: r.x, z: r.z, room: relicRoom[r.kind] * (r.kind === 'dome' ? r.size : 1) + 0.4, road: relicRoom[r.kind] * (r.kind === 'dome' ? r.size : 1) }])
      .map(p => ({ ...p, problem: 'Ruinen är i vägen' })),
  ],
}

export const DESERT_SEED = 52363
const names = { palm: 'Palm', cactus: 'Kaktus', shrub: 'Buske', spire: 'Klippnål', boulder: 'Sten', amber: 'Bärnsten', glass: 'Ökenglas' }
const scales = { palm: 1, cactus: 0.55, shrub: 0.7, spire: 1.5, boulder: 1.05, amber: 1.3, glass: 1 }
let grown: Feature[] | undefined
// Palms and stones as obstacles for roads and buildings, which clear them out of the way.
export function landFeatures() {
  return grown ??= landGrowth().map(({ x, z, size, kind }, id): Feature =>
    ({ id, x, z, kind: kind === 'palm' ? 'Oak' : 'Boulder', scale: size * scales[kind], name: names[kind] }))
}
