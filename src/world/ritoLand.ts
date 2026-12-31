import { clamp, fieldEdge, lerp, random, smooth, type Feature, type Ground } from './field.ts'
import { passCentre, passGround } from './fieldPass.ts'

export const RITO_SEED = 62483
export const mill = { x: -30, z: 15 }
export const bell = { x: 16, y: 40, z: -171 }
export const regions = [
  { name: 'Kvarnvallen', ...mill, radius: 34 },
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
const hills = [[-87, -72, 12, 14], [-27, -81, 8, 16], [68, -62, 12, 21], [84, -44, 7, 16],
  [48, -83, 7, 13], [-90, 2, 6, 14], [87, 52, 7, 18], [-56, 70, 5, 14], [-88, 130, 9, 17], [66, 131, 6, 20]]
export function landHeight(x: number, z: number, gap = iceGap(x, z)) {
  let y = 3.5 + 0.9 * Math.sin(x * 0.07 + z * 0.031) + 0.6 * Math.sin(z * 0.09) + 0.13 * Math.sin(x * 0.32) * Math.cos(z * 0.37)
  for (const [u, v, h, r] of hills) {
    const d = ((x - u) ** 2 + (z - v) ** 2) / (r * r)
    if (d < 8) y += h * Math.exp(-d)
  }
  y = lerp(3.6, y, smooth(14, 33, Math.hypot(x - mill.x, z - mill.z)))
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
  bank: (x, z) => iceGap(x, z) - 2.8,
  fixtures: [
    { ...mill, room: 6.2, road: 4.1, problem: 'Lämna plats för kvarnvingarna' },
    ...gatePiers.map(p => ({ ...p, room: 3.5, road: 3, problem: 'Stenporten är i vägen' })),
  ],
}

export type Growth = { x: number; z: number; size: number; turn: number; tint: number; kind: 'fir' | 'larch' | 'ice' | 'rock' }
export function landGrowth() {
  const rand = random(RITO_SEED), all: Growth[] = []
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
  return all
}
const names = { fir: 'Snögran', larch: 'Guldlärk', ice: 'Iskristall', rock: 'Fjällsten' }
let grown: Feature[] | undefined
export function landFeatures() {
  return grown ??= landGrowth().map(({ x, z, size, kind }, id): Feature => ({
    id, x, z, scale: size, name: names[kind], kind: kind === 'fir' || kind === 'larch' ? 'Pine' : 'Boulder',
  }))
}

// A short flurry about every two minutes. Visibility recovers gradually.
export function blizzard(time: number) {
  return 1 - smooth(4, 15, Math.abs(time % 120 - 85))
}
