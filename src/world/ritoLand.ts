import { clamp, fieldEdge, lerp, random, smooth, type Feature, type Ground } from './field.ts'
import { passCentre, passGround } from './fieldPass.ts'

export const RITO_SEED = 62483
export const mill = { x: -30, z: 15 }
export const bell = { x: 16, y: 40, z: -171 }
export const regions = [
  { name: 'Kvarnvallen', ...mill, radius: 34 },
  { name: 'Vindberget', x: -71, z: 9, radius: 33 },
  { name: 'Blåisen', x: -58, z: -74, radius: 40 },
  { name: 'Klockpasset', x: 11, z: -86, radius: 29 },
  { name: 'Örnryggen', x: 72, z: -62, radius: 40 },
  { name: 'Spegeln', x: 54, z: 9, radius: 32 },
  { name: 'Lärkdalen', x: -80, z: 50, radius: 32 },
  { name: 'Vindön', x: -1, z: 82, radius: 30 },
  { name: 'Stenporten', x: -53, z: 114, radius: 37 },
  { name: 'Söderskogen', x: 67, z: 124, radius: 38 },
]
export function regionAt(x: number, z: number) {
  let best = regions[0], near = Infinity
  for (const r of regions) {
    const d = Math.hypot(x - r.x, z - r.z) / r.radius
    if (d < near) [best, near] = [r, d]
  }
  return best
}

// A glacier feeds the main channel and a hanging valley from the west.
// The river forks around a grassy island before it reaches the southern pass.
export function iceGap(x: number, z: number) {
  const centre = 7 + 10 * Math.sin(z * 0.053) + 4 * Math.cos(z * 0.093)
  const split = 18 * (1 - smooth(8, 41, Math.abs(z - 82)))
  const main = Math.abs(Math.abs(x - centre) - split) - 5.2 - Math.sin(z * 0.12)
  const branch = Math.max(x - centre, Math.abs(z + 28 + 7 * Math.sin(0.074 * x)) - 3.8)
  const lake = Math.hypot((x - 55) * 0.76, z - 10) - 15
  const glacier = Math.hypot(x + 57, (z + 75) * 1.4) - 12
  return Math.min(main, branch, lake, glacier) + 0.38 * Math.sin(x * 0.6 + z * 0.47) + 0.24 * Math.sin(z * 0.72 - x * 0.38)
}

// Vindberget rises west of the mill. Its shelves climb in a loop around the peak, with
// open air between them, so that every road from one to the next becomes a hanging bridge.
// Only a bird reaches the last one.
export type Ledge = { x: number; z: number; y: number; r: number }
export const ledges = {
  stair: { x: -51, z: 14, y: 8, r: 7.5 },
  south: { x: -60, z: 36, y: 12.5, r: 8.5 },
  west: { x: -86, z: 30, y: 18, r: 8.5 },
  hall: { x: -70, z: 11, y: 23, r: 9.5 },
  north: { x: -77.5, z: -17.5, y: 18.5, r: 8 },
  falls: { x: -55, z: -9, y: 13.5, r: 7.8 },
  eyrie: { x: -83.5, z: 1, y: 34, r: 5.2 },
} satisfies Record<string, Ledge>
const shelves: Ledge[] = Object.values(ledges)
export const summit = { x: -90, z: -6, y: 57 }
export const ramp = { from: { x: -40, z: 27 }, to: { x: -47, z: 18.5 }, half: 2.4 }
const ring = [ledges.stair, ledges.south, ledges.west, summit, ledges.north, ledges.falls]

// How far a place lies outside a shelf. The rim is a little uneven.
export function rim(l: Ledge, x: number, z: number) {
  const a = Math.atan2(x - l.x, z - l.z)
  return Math.hypot(x - l.x, z - l.z) - l.r - 0.28 * Math.sin(3 * a + l.y) - 0.14 * Math.sin(7 * a)
}
function ridge(x: number, z: number) {
  const a = Math.atan2(x - summit.x, z - summit.z)
  return Math.hypot(x - summit.x, z - summit.z) * (1 + 0.13 * Math.sin(5 * a + 1) + 0.06 * Math.sin(11 * a))
}
function onRamp(x: number, z: number) {
  const { from, to } = ramp, u = to.x - from.x, v = to.z - from.z
  const t = clamp(((x - from.x) * u + (z - from.z) * v) / (u * u + v * v), 0, 1)
  return { t, d: Math.hypot(x - from.x - t * u, z - from.z - t * v) }
}
const away = (x: number, z: number) => (x + 73) ** 2 + (z - 9) ** 2 > 48 ** 2

// Firm ground is positive, as on the bank of a river. The faces of the cliffs and
// everything between the shelves are negative.
export function cliffGap(x: number, z: number) {
  if (away(x, z)) return Infinity
  // The higher the shelf, the further out its foot.
  let nearest = Infinity, base = Infinity
  for (const l of shelves) {
    const d = rim(l, x, z)
    nearest = Math.min(nearest, d)
    base = Math.min(base, d - Math.min(6, 2.9 + 0.25 * (l.y - 3.6)))
  }
  let side = Infinity, inside = false
  for (const [i, a] of ring.entries()) {
    const b = ring[(i + 1) % ring.length], u = b.x - a.x, v = b.z - a.z
    const t = clamp(((x - a.x) * u + (z - a.z) * v) / (u * u + v * v), 0, 1)
    side = Math.min(side, Math.hypot(x - a.x - t * u, z - a.z - t * v))
    if (a.z > z !== b.z > z && x < a.x + (z - a.z) * u / v) inside = !inside
  }
  const foot = Math.min((inside ? -side : side) - 5, base, ridge(x, z) - 20)
  return Math.max(0.6 - nearest, foot, ramp.half + 0.6 - onRamp(x, z).d)
}
function mountain(x: number, z: number, y: number) {
  if (away(x, z)) return y
  const plain = y, r = ridge(x, z)
  y += 1.6 * (1 - smooth(6, 42, Math.hypot(x + 76, z - 7)))
  // Steep below the summit, with a shoulder about halfway down.
  if (r < 21) y = Math.max(y, lerp(y, 20, 1 - smooth(9, 20, r)), summit.y - 3.1 * r + 0.8 * Math.sin(r * 2.1))
  for (const l of shelves) {
    const d = rim(l, x, z)
    if (d > 7) continue
    y = Math.max(y, lerp(y, l.y, 0.24 * (1 - smooth(1.6, 6.4, d))))
    y = lerp(y, l.y + 0.1 * Math.sin(x * 0.9) * Math.cos(z * 0.8), 1 - smooth(0.3, 2.8, d))
  }
  const { t, d } = onRamp(x, z)
  return lerp(lerp(plain, ledges.stair.y, smooth(0, 1, t) * 0.5 + t * 0.5), y, smooth(ramp.half, ramp.half + 1.8, d))
}

const hills = [[-87, -72, 12, 14], [-27, -81, 8, 16], [68, -62, 12, 21], [84, -44, 7, 16],
  [48, -83, 7, 13], [-90, 2, 6, 14], [87, 52, 7, 18], [-56, 70, 5, 14], [-88, 130, 9, 17], [66, 131, 6, 20]]
export function landHeight(x: number, z: number, gap = iceGap(x, z)) {
  let y = 3.5 + 0.9 * Math.sin(x * 0.07 + z * 0.031) + 0.6 * Math.sin(z * 0.09) + 0.13 * Math.sin(x * 0.32) * Math.cos(z * 0.37)
  for (const [u, v, h, r] of hills) {
    const d = ((x - u) ** 2 + (z - v) ** 2) / (r * r)
    if (d < 8) y += h * Math.exp(-d)
  }
  y = lerp(3.6, y, smooth(14, 33, Math.hypot(x - mill.x, z - mill.z)))
  y = mountain(x, z, y)
  const edge = fieldEdge(x, z)
  if (edge > 0) {
    const pass = z > 150 ? smooth(20, 52, Math.abs(x - passCentre.rito)) : 1
    y += pass * smooth(0, 35, edge) * (12 + 6 * Math.cos(x * 0.13 + z * 0.07))
    gap += smooth(3, 26, edge) * 20
  }
  return passGround(lerp(clamp(gap * 0.46, -1.6, 0.42), y, smooth(0.25, 4, gap)), z, x - passCentre.rito)
}

export const gatePiers = [-59, -47].map(x => ({ x, z: 114 }))
export const ritoGround: Ground = {
  paving: { road: [0.46, 0.29, 0.17], edge: [0.25, 0.16, 0.12], bridge: 'cedar' },
  height: landHeight,
  bank: (x, z) => Math.min(iceGap(x, z) - 2.8, cliffGap(x, z)),
  gorge: (x, z) => cliffGap(x, z) < 0,
  fixtures: [
    { ...mill, room: 6.2, road: 4.1, problem: 'Lämna plats för kvarnvingarna' },
    ...gatePiers.map(p => ({ ...p, room: 3.5, road: 3, problem: 'Stenporten är i vägen' })),
  ],
}

export type Growth = { id: number; x: number; z: number; size: number; turn: number; tint: number; kind: 'fir' | 'larch' | 'ice' | 'rock' }
export function landGrowth(): Growth[] {
  const rand = random(RITO_SEED), all: Omit<Growth, 'id'>[] = []
  function add(x: number, z: number, kind: Growth['kind'], size: number) {
    if (fieldEdge(x, z) > -1 || iceGap(x, z) < 3.8 || Math.hypot(x + 30, z - 15) < 19 ||
      Math.hypot(x + 53, z - 114) < 10 || all.some(g => (g.x - x) ** 2 + (g.z - z) ** 2 < 5 * size)) return
    all.push({ kind, x, z, size, turn: rand() * 6.28, tint: rand() })
  }
  for (const [u, v, r, count] of [[-80, 46, 27, 128], [-58, 60, 12, 30], [-80, -7, 18, 60], [-48, -52, 20, 55],
    [76, -69, 26, 88], [74, 47, 21, 68], [59, 126, 28, 155], [87, 105, 18, 55], [-76, 134, 20, 60], [36, -22, 14, 28]]) {
    for (let i = 0; i < count; i++) {
      const a = rand() * 6.28, d = r * Math.sqrt(rand())
      add(u + d * Math.sin(a), v + d * Math.cos(a), rand() < (v === 46 || v === 60 ? 0.85 : 0.15) ? 'larch' : 'fir', 0.55 + rand() * 0.85)
    }
  }
  for (let i = 0; i < 80; i++) {
    const a = rand() * 6.28, r = 16 + 10 * rand()
    add(-57 + r * Math.sin(a), -75 + r * Math.cos(a) * 0.82, 'ice', 0.65 + rand() * 1.7)
  }
  for (let i = 0; i < 550; i++) {
    const x = rand() * 198 - 99, z = rand() * 248 - 99
    if (i < 245) add(x, z, rand() < 0.78 ? 'fir' : 'larch', 0.48 + 0.74 * rand())
    else add(x, z, 'rock', 0.3 + 1.7 * rand() ** 3)
  }
  // Nothing takes root on the cliffs. Number everything first, since saves refer to it.
  return all.map((g, id) => ({ ...g, id })).filter(g => cliffGap(g.x, g.z) > 0.9)
}
const names = { fir: 'Snögran', larch: 'Guldlärk', ice: 'Iskristall', rock: 'Fjällsten' }
let grown: Feature[] | undefined
export function landFeatures() {
  return grown ??= landGrowth().map(({ id, x, z, size, kind }): Feature => ({
    id, x, z, scale: size, name: names[kind], kind: kind === 'fir' || kind === 'larch' ? 'Pine' : 'Boulder',
  }))
}

// A short flurry about every two minutes. Visibility recovers gradually.
export function blizzard(time: number) {
  return 1 - smooth(4, 15, Math.abs(time % 120 - 85))
}
