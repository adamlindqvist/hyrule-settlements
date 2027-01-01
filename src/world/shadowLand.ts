import { raiseMesa, shoreGap, smoothed, streamGap, type Mesa } from './desertLand.ts'
import { clamp, fieldEdge, lerp, random, smooth, type Feature, type Ground } from './field.ts'
import { passCentre, passGround } from './fieldPass.ts'

// Ganondorf's own land, west of Hyrule Field. It lies within the same bounds as the meadow,
// so that roads, bridges and buildings follow the same rules. Malice wells up under his
// floating castle in the north and runs through the land in a channel, like a river.
type Spot = { x: number; z: number }
export const castle = { x: -6, y: 37, z: -188, scale: 1.35, pit: 27 }
// The violet fire on the square where the town begins.
export const pyre = { x: -22, z: 18, radius: 8 }
// A giant once drove its sword into the ground between the two arms of the river.
export const sword = { x: -8, z: 92 }
// Stone boars watch the road that leads east to Hyrule.
export const guardians = [14, 30].map((z, i) => ({ x: 74, z, turn: i ? Math.PI : 0 }))
export const regions = [
  { name: 'Skuggelden', x: pyre.x, z: pyre.z, radius: 30 },
  { name: 'Törnskogen', x: -68, z: -72, radius: 40 },
  { name: 'Kristallhöjden', x: 62, z: -66, radius: 40 },
  { name: 'Giftträsket', x: 64, z: -12, radius: 26 },
  { name: 'Döda skogen', x: -78, z: 34, radius: 32 },
  { name: 'Jättesvärdet', x: sword.x, z: sword.z, radius: 30 },
  { name: 'Gravkullarna', x: -84, z: 114, radius: 34 },
  { name: 'Spetsfältet', x: 72, z: 108, radius: 42 },
] as const

const courses = [
  { width: 5.4, points: [[-6, -176], [-6, -140], [-2, -118], [6, -100], [-5, -82], [4, -62], [20, -46], [25, -26], [14, -8], [11, 12], [12, 32]] },
  { width: 3.8, points: [[-134, -44], [-106, -36], [-84, -43], [-60, -36], [-38, -46], [-18, -54], [4, -62]] },
  { width: 4.2, points: [[12, 32], [2, 47], [-16, 56], [-36, 58], [-54, 70], [-61, 92], [-53, 116], [-60, 148], [-56, 176], [-60, 212]] },
  { width: 4.2, points: [[12, 32], [27, 44], [35, 62], [29, 84], [41, 106], [36, 130], [45, 160], [44, 212]] },
]
export const streams = courses.map(c => smoothed(c.points, c.width))
const ripple = (x: number, z: number) => 0.34 * Math.sin(x * 0.44 + z * 0.33) + 0.2 * Math.cos(x * 0.27 - z * 0.61)
// Distance to the nearest edge of the malice, negative in it.
export const maliceGap = (x: number, z: number) =>
  Math.min(streamGap(streams, x, z), Math.hypot(x - castle.x, z - castle.z) - castle.pit) + ripple(x, z)

// Green, bubbling pools.
export const pools = [
  { x: 64, z: -12, rx: 14, rz: 9 }, { x: 77, z: -3, rx: 8, rz: 6 }, { x: 52, z: -20, rx: 7, rz: 5 },
  { x: -82, z: 78, rx: 6, rz: 4.6 }, { x: -30, z: -86, rx: 5.4, rz: 4 }, { x: 82, z: 84, rx: 5, rz: 4 },
]
export function poolGap(x: number, z: number) {
  const best = shoreGap(pools, x, z)
  return best < 30 ? best + 1.3 * ripple(x, z) : best
}

// Black crags with a way up, for those who like to look down on others.
export const crags: Mesa[] = [
  { x: -58, z: -74, radius: 12, top: 12, door: 1.5 },
  { x: -88, z: -84, radius: 8, top: 16, door: 1.2 },
  { x: -66, z: 4, radius: 7.5, top: 8.4, door: 1.1 },
  { x: 54, z: -84, radius: 11, top: 11.5, door: 0.3 },
  { x: 84, z: -58, radius: 8, top: 14, door: -1.9 },
  { x: 60, z: 44, radius: 7.5, top: 8, door: 0.1 },
  { x: -82, z: 128, radius: 8, top: 9, door: 2.3 },
]
// Where pieces of the floating island have come down.
export const hollows = [{ x: 76, z: 116, r: 9 }, { x: 58, z: 132, r: 6 }, { x: 44, z: -42, r: 5.5 }, { x: -34, z: -22, r: 5.5 }, { x: -20, z: 130, r: 7 }]
const hills = [
  [-40, -92, 5, 14], [-90, -20, 5, 16], [72, -76, 6, 18], [36, -70, 4, 12], [-92, 52, 4, 14], [-70, 104, 4.6, 12], [-92, 108, 6, 13],
  [88, 62, 5, 15], [90, 132, 6, 15], [12, 76, 2.4, 12], [-26, 102, 2.6, 11], [6, 128, 3.4, 13], [92, 8, 2, 10],
]
const bell = (x: number, z: number, r: number) => Math.exp(-(x * x + z * z) / (r * r))

export const bankWidth = 3.5
export function landHeight(x: number, z: number, gap = maliceGap(x, z), pool = poolGap(x, z)) {
  let h = 3.5 + 0.9 * Math.sin(x * 0.052 + 1.2) * Math.cos(z * 0.046) + 0.6 * Math.sin(x * 0.079 - z * 0.066) + 0.15 * Math.sin(x * 0.34) * Math.cos(z * 0.29)
  for (const [u, v, rise, radius] of hills) h += rise * bell(x - u, z - v, radius)
  h = lerp(h, 3.3, 0.94 * (1 - smooth(20, 36, Math.hypot(x - pyre.x, z - pyre.z))))
  h = lerp(h, 2.5, 0.85 * (1 - smooth(6, 18, pool)))
  for (const c of hollows) {
    const r = Math.hypot(x - c.x, z - c.z) / c.r
    if (r < 2.4) h += 1.9 * Math.exp(-(((r - 1.1) / 0.34) ** 2)) - 1.5 * (1 - smooth(0.3, 1.05, r))
  }
  for (const c of crags) h = raiseMesa(h, c, x, z)
  // Ridges close off the land, except in the east, where the road leads down to Hyrule.
  const edge = fieldEdge(x, z)
  if (edge > 0) h += smooth(0, 28, edge) * (0.12 + 0.88 * smooth(2, 26, gap)) * (9 + 4 * Math.sin(x * 0.08 + z * 0.06) + 3 * Math.sin(x * 0.14 - z * 0.1)) *
    (x > 0 ? 1 - 0.9 * (1 - smooth(16, 42, Math.abs(z - passCentre.shadow))) : 1)
  h = passGround(h, x, passCentre.shadow - z)
  if (pool < 5) h = lerp(clamp(0.42 * pool, -1.3, 0.8), h, smooth(0.4, 5, pool))
  if (gap > bankWidth) return h
  return lerp(clamp(0.5 * gap, -1.3, 0.4), h, smooth(0.15, bankWidth, gap))
}

export type Growth = Spot & { size: number; turn: number; tint: number; kind: 'snag' | 'thorn' | 'shroom' | 'shard' | 'spike' | 'boulder' | 'grave' }
const fixed = [{ ...pyre, room: 12 }, { ...sword, room: 6 }, ...guardians.map(g => ({ ...g, room: 4.5 }))]
const clear = (x: number, z: number, room: number) => maliceGap(x, z) > room + 2 && poolGap(x, z) > Math.min(room, 1.4) &&
  fieldEdge(x, z) < -1.5 && fixed.every(f => Math.hypot(x - f.x, z - f.z) > f.room + room)
// Everything that grows or stands on the ground. The order never changes, since saves refer to it.
export function landGrowth(): Growth[] {
  const rand = random(66613), all: Growth[] = []
  const space = { snag: 2.6, thorn: 2.5, shroom: 1.3, shard: 1.7, spike: 2.2, boulder: 0, grave: 1.7 }
  const add = (kind: Growth['kind'], x: number, z: number, size: number, room = 2) => {
    const g = { kind, x, z, size, turn: kind === 'grave' ? (rand() - 0.5) * 0.9 : rand() * 6.28, tint: rand() }
    if (clear(x, z, room) && (!space[kind] || all.every(o => Math.hypot(o.x - x, o.z - z) > space[kind]))) all.push(g)
  }
  const grove = (kind: Growth['kind'], u: number, v: number, radius: number, count: number, size: number) => {
    for (let i = 0; i < count; i++) {
      const a = rand() * 6.28, r = Math.sqrt(rand()) * radius
      add(kind, u + r * Math.sin(a), v + r * Math.cos(a), size * (0.7 + 0.6 * rand()))
    }
  }
  for (const [u, v, r, n] of [[-78, 32, 20, 74], [-88, 58, 12, 26], [-62, 48, 9, 14], [-88, -8, 11, 22], [-46, -14, 9, 12], [16, 70, 8, 12], [-36, 134, 10, 16], [64, 62, 9, 12]]) grove('snag', u, v, r, n, 1)
  for (const [u, v, r, n] of [[-74, -66, 21, 46], [-40, -72, 11, 17], [-88, -56, 10, 15], [-22, -94, 9, 11], [-96, -92, 8, 8], [28, -86, 7, 8]]) grove('thorn', u, v, r, n, 1)
  // Mushrooms crowd around the pools, and a few have found their way into the dead forest.
  for (const p of pools) for (let i = 0; i < 9 + p.rx * 3; i++) {
    const a = rand() * 6.28, out = 1 + 6.5 * rand() ** 1.5
    add('shroom', p.x + (p.rx + out) * Math.sin(a), p.z + (p.rz + out) * Math.cos(a), 0.45 + 0.95 * rand() ** 1.6, 1.4)
  }
  grove('shroom', -74, 30, 18, 26, 0.6)
  for (const [u, v, r, n] of [[62, -66, 20, 52], [84, -84, 11, 20], [40, -58, 9, 14], [-4, 112, 10, 10], [-90, 92, 7, 7]]) grove('shard', u, v, r, n, 1)
  for (const c of hollows) for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + rand() * 0.4, r = c.r * (1.05 + 0.3 * rand())
    add('shard', c.x + r * Math.sin(a), c.z + r * Math.cos(a), 0.5 + 0.6 * rand(), 1.6)
  }
  for (const [u, v, r, n] of [[72, 104, 22, 56], [90, 142, 10, 16], [56, 92, 9, 14], [88, 40, 9, 12], [-94, 16, 7, 8], [10, -92, 7, 7]]) grove('spike', u, v, r, n, 1)
  // The graves stand in uneven rows.
  for (let i = -4; i <= 4; i++) for (let j = -3; j <= 3; j++)
    if (rand() < 0.72) add('grave', -84 + i * 3.3 + rand() * 1.1, 112 + j * 4 + rand(), 0.8 + 0.45 * rand())
  for (let i = 0; i < 130; i++) add(rand() < 0.55 ? 'snag' : 'spike', (rand() - 0.5) * 196, -96 + rand() * 242, 0.5 + 0.55 * rand())
  for (let i = 0; i < 340; i++) add('boulder', (rand() - 0.5) * 198, -98 + rand() * 246, 0.3 + 1.4 * rand() ** 3, 1.5)
  return all
}

export const shadowGround: Ground = {
  paving: { road: [0.52, 0.42, 0.5], edge: [0.27, 0.2, 0.31], bridge: 'bone' },
  height: (x, z) => landHeight(x, z),
  bank: (x, z) => Math.min(maliceGap(x, z) - bankWidth + 1.2, poolGap(x, z)),
  fixtures: [
    { ...pyre, room: 6.4, road: 4.6, problem: 'Lämna plats kring skuggelden' },
    { ...sword, room: 4.4, road: 3.4, problem: 'Jättesvärdet är i vägen' },
    ...guardians.map(g => ({ x: g.x, z: g.z, room: 3.8, road: 3, problem: 'Stenvakten är i vägen' })),
  ],
}

export const SHADOW_SEED = 66613
const names = { snag: 'Dött träd', thorn: 'Törnsnår', shroom: 'Lyssvamp', shard: 'Skuggkristall', spike: 'Stenspets', boulder: 'Sten', grave: 'Gravsten' }
const scales = { snag: 1, thorn: 1.5, shroom: 0.8, shard: 1, spike: 1, boulder: 1, grave: 0.7 }
let grown: Feature[] | undefined
// The same things as obstacles for roads and buildings, which clear them out of the way.
export function landFeatures() {
  return grown ??= landGrowth().map(({ x, z, size, kind }, id): Feature =>
    ({ id, x, z, kind: kind === 'snag' ? 'Oak' : 'Boulder', scale: size * scales[kind], name: names[kind] }))
}
