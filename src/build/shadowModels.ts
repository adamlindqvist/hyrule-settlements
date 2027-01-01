import { random } from '../world/field.ts'
import { Batch, outer, tau, type Point } from '../world/geometry.ts'
import { basalt, bone, brass, horn, pale, stamp, violet } from '../world/shadowLandModel.ts'
import { arch } from './goronModels.ts'
import { catalog, type ShadowKind } from './planning.ts'

export const garnet = '#a81c3a', coal = '#2a2136', wood = '#5f4247', plank = ['#7d5750', '#6f4b4a', '#8a6257'], green = '#8dff9c'
// Pale browns read as smooth leather. Darker ones would be drawn as boards.
const hides = [['#cb9c76', '#bf8f6b'], ['#d0906f', '#c48466'], ['#c6b279', '#beaa70'], ['#c8b09b', '#bea48d'], ['#dab98f', '#cba87e']]
const even = () => 0.5

// Turn an outline of radius and height around a vertical axis.
export function lathe(b: Batch, x: number, y: number, z: number, outline: number[][], n: number, paint: (i: number, j: number) => string, squash = 1) {
  const at = (i: number, j: number): Point => [x + outline[j][0] * Math.sin(i * tau / n), y + outline[j][1], z + squash * outline[j][0] * Math.cos(i * tau / n)]
  for (let j = 1; j < outline.length; j++) for (let i = 0; i < n; i++) {
    if (!outline[j][0]) b.tri(at(i, j - 1), at(i + 1, j - 1), at(i, j), paint(i, j))
    else if (!outline[j - 1][0]) b.tri(at(i, j - 1), at(i + 1, j), at(i, j), paint(i, j))
    else b.quad(at(i, j - 1), at(i + 1, j - 1), at(i + 1, j), at(i, j), paint(i, j))
  }
}
// A row of sharpened stakes between two points.
function stakes(b: Batch, [x, z]: number[], [u, w]: number[], y: number, h: number, seed: number) {
  const rand = random(seed), long = Math.hypot(u - x, w - z), n = Math.max(2, Math.round(long / 0.38))
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, tall = h * (0.93 + 0.14 * rand()), px = x + (u - x) * t, pz = z + (w - z) * t, color = plank[Math.floor(rand() * 3)]
    b.column(px, y, pz, 0.21, 0.19, tall, 6, color)
    b.column(px, y + tall, pz, 0.19, 0, 0.34, 6, '#c7a083')
  }
  const turn = Math.atan2(-(w - z), u - x)
  for (const t of [0.34, 0.76]) b.box((x + u) / 2, y + h * t, (z + w) / 2, long + 0.1, 0.13, 0.5, wood, 0, turn)
}
// Walls of thick planks on a stone foot, with posts in the corners.
function cabin(b: Batch, x: number, y: number, z: number, w: number, h: number, d: number, seed = 5) {
  const rand = random(seed)
  b.box(x, y + 0.25, z, w + 0.24, 0.5, d + 0.24, basalt[0])
  b.box(x, y + h / 2, z, w - 0.1, h, d - 0.1, coal)
  for (const [turn, span, out] of [[0, w, d / 2], [tau / 4, d, w / 2], [tau / 2, w, d / 2], [-tau / 4, d, w / 2]]) {
    const n = Math.round(span / 0.48), c = Math.cos(turn), s = Math.sin(turn)
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) * span / n - span / 2, drop = 0.12 * rand()
      b.box(x + u * c + out * s, y + (h - drop) / 2 + 0.2, z - u * s + out * c, span / n - 0.03, h - 0.4 - drop, 0.13, plank[Math.floor(rand() * 3)], 0, turn)
    }
    b.box(x + out * s, y + h - 0.16, z + out * c, span + 0.2, 0.2, 0.24, wood, 0, turn)
  }
  for (const u of [-1, 1]) for (const v of [-1, 1]) b.column(x + u * w / 2, y, z + v * d / 2, 0.2, 0.17, h + 0.12, 6, wood)
}
// A roof of hides stretched over a sagging ridge. Dark stitches hold the patches together.
function hideRoof(b: Batch, x: number, y: number, z: number, w: number, rise: number, d: number, [light, dark]: string[], seed = 3) {
  const rand = random(seed), n = Math.max(4, Math.round(d / 0.8)), curve = (v: number) => rise + 0.5 * (2 * v - 1) ** 2
  const at = (side: number, t: number, v: number): Point =>
    [x + side * (w / 2) * t, y + curve(v) * (1 - t) ** 1.25 - 0.12 * t * Math.sin(v * n * Math.PI) ** 2, z + (v - 0.5) * d * (1 + 0.06 * (1 - t))]
  for (const side of [-1, 1]) for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
    const color = rand() < 0.16 ? '#ead6b6' : (i + (k >> 1)) % 2 ? light : dark
    b.quad(at(side, k / 4, i / n), at(side, k / 4, (i + 1) / n), at(side, (k + 1) / 4, (i + 1) / n), at(side, (k + 1) / 4, i / n), color)
    if (k === 1 && i % 2) for (const j of [0.25, 0.5, 0.75]) {
      const p = at(side, 0.5, (i + j) / n)
      b.box(p[0], p[1] + 0.03, p[2], 0.34, 0.05, 0.06, coal, -side * Math.atan(rise * 1.2 / (w / 2)))
    }
  }
  for (const v of [0, 1]) {
    for (const side of [-1, 1]) b.tri(at(0, 0, v), at(side, 1, v), [x, y, z + (v - 0.5) * d], dark)
    // Crossed tusks over the gable.
    const top = at(0, 0, v)
    for (const s of [-1, 1]) horn(b, [top[0] - s * 0.35, top[1] - 0.5, top[2]], [top[0] + s * 0.85, top[1] + 0.95, top[2]], [s * 0.3, -0.16, 0], 0.17, bone)
  }
  b.box(x, y + rise + 0.06, z, 0.2, 0.2, d * 0.72, wood)
}
// The skull of a great boar, which looks along +Z.
function skull(b: Batch, light: Batch, [x, y, z]: Point, s: number, turn = 0, lit = true) {
  const k = new Batch(), eyes = new Batch()
  k.blob(0, 0.1, 0, 0.62, 0.54, 0.56, 9, bone[0], even)
  k.box(0, -0.16, 0.56, 0.52, 0.42, 0.72, bone[1])
  k.box(0, -0.06, 0.94, 0.44, 0.24, 0.06, '#8a6f6c')
  for (const u of [-1, 1]) {
    k.blob(u * 0.3, 0.12, 0.42, 0.19, 0.17, 0.14, 7, coal, even)
    eyes.blob(u * 0.3, 0.12, 0.5, 0.1, 0.1, 0.08, 6, pale, even)
    horn(k, [u * 0.24, -0.34, 0.74], [u * 0.52, 0.34, 1], [u * 0.24, -0.1, 0.1], 0.1, bone, 5, 5)
    horn(k, [u * 0.5, 0.3, 0], [u * 1.15, 0.95, 0.05], [u * 0.22, -0.18, 0], 0.17, bone, 6, 6)
  }
  stamp(b, k, [x, y, z], turn, s)
  if (lit) stamp(light, eyes, [x, y, z], turn, s)
}
// A lantern of violet crystal on a hook of bone.
function lantern(b: Batch, light: Batch, x: number, y: number, z: number, s = 1) {
  b.column(x, y + 0.27 * s, z, 0.2 * s, 0.04, 0.2 * s, 6, brass)
  light.column(x, y - 0.06 * s, z, 0.06 * s, 0.17 * s, 0.16 * s, 6, violet)
  light.column(x, y + 0.1 * s, z, 0.17 * s, 0.13 * s, 0.18 * s, 6, pale)
  b.column(x, y - 0.12 * s, z, 0.03, 0.09 * s, 0.07 * s, 6, brass)
}
function post(b: Batch, light: Batch, x: number, z: number, h = 2, lean = 0.45) {
  horn(b, [x, 0.05, z], [x + lean, h, z], [-lean * 0.7, 0, 0], 0.16, bone, 6, 6)
  lantern(b, light, x + lean * 0.96, h - 0.5, z)
}
// A torn banner with the mark of a fang.
export function flag(b: Batch, x: number, y: number, z: number, w: number, h: number, color = garnet, turn = 0) {
  const part = new Batch()
  part.box(0, 0, 0, w * 1.25, 0.1, 0.12, wood)
  for (const f of [-1, 1]) {
    const at = (u: number, t: number, lift = 0): Point => [w * u, -t * h, f * (0.035 + 0.07 * t + lift)]
    for (const [i, [from, to, end]] of [[-0.5, -0.18, 0.86], [-0.18, 0.16, 1], [0.16, 0.5, 0.8]].entries()) {
      part.quad(at(from, 0), at(to, 0), at(to, end - 0.12), at(from, end - 0.12), color)
      part.tri(at(from, end - 0.12), at(to, end - 0.12), at((from + to) / 2 + 0.05 * (i - 1), end), color)
    }
    for (const s of [-1, 1]) part.tri(at(s * 0.06, 0.18, 0.02), at(s * 0.34, 0.22, 0.02), at(s * 0.1, 0.62, 0.02), bone[0])
    part.quad(at(-0.1, 0.34, 0.025), at(0, 0.26, 0.025), at(0.1, 0.34, 0.025), at(0, 0.44, 0.025), brass)
  }
  stamp(b, part, [x, y, z], turn)
}
// A jagged window with light behind it.
function slit(b: Batch, light: Batch, x: number, y: number, z: number, w: number, h: number, turn = 0) {
  const frame = new Batch(), glow = new Batch()
  frame.box(0, 0, 0, w + 0.24, h + 0.1, 0.1, coal)
  glow.quad([-w / 2, -h / 2, 0.08], [w / 2, -h / 2, 0.08], [w / 2, h * 0.28, 0.08], [-w / 2, h * 0.28, 0.08], violet)
  glow.tri([-w / 2, h * 0.28, 0.08], [w / 2, h * 0.28, 0.08], [0, h / 2, 0.08], pale)
  for (const s of [-1, 1]) frame.box(s * (w / 2 + 0.06), 0, 0.07, 0.12, h + 0.2, 0.16, wood)
  frame.box(0, -h / 2 - 0.08, 0.1, w + 0.44, 0.14, 0.24, bone[1])
  stamp(b, frame, [x, y, z], turn)
  stamp(light, glow, [x, y, z], turn)
}
function crystal(light: Batch, x: number, y: number, z: number, h: number, r: number, dx = 0, dz = 0) {
  light.column(x, y, z, r * 0.8, r, h * 0.55, 5, '#9a48ea', dx * 0.55, dz * 0.55)
  light.column(x + dx * 0.55, y + h * 0.55, z + dz * 0.55, r, 0, h * 0.45, 5, pale, dx * 0.45, dz * 0.45)
}
function mushroom(b: Batch, light: Batch, x: number, y: number, z: number, s: number, [cap, spot]: string[] = ['#8a4ab8', green]) {
  b.column(x, y, z, 0.15 * s, 0.1 * s, 0.8 * s, 6, '#e2d3e6')
  lathe(b, x, y + 0.66 * s, z, [[0.5, 0], [0.43, 0.2], [0.24, 0.34], [0, 0.4]].map(([r, h]) => [r * s, h * s]), 9, i => i % 2 ? cap : '#743a9e')
  lathe(light, x, y + 0.64 * s, z, [[0, 0.06], [0.47, 0]].map(([r, h]) => [r * s, h * s]), 9, () => spot)
  for (const a of [0.4, 2.4, 4.5]) light.blob(x + 0.34 * s * Math.sin(a), y + 0.9 * s, z + 0.34 * s * Math.cos(a), 0.07 * s, 0.05 * s, 0.07 * s, 5, spot, even)
}
// A sturdy boar, facing +Z. Hooves, mane and a good mood.
export function boarModel(color = '#7d5d63') {
  const b = new Batch()
  b.blob(0, 0.78, -0.1, 0.5, 0.5, 0.82, 9, color, even)
  b.blob(0, 0.95, 0.5, 0.42, 0.42, 0.45, 9, color, even)
  b.column(0, 0.72, 1.06, 0.22, 0.21, 0.28, 8, '#a67f80')
  b.box(0, 0.85, 1, 0.42, 0.32, 0.42, '#96706f')
  for (const s of [-1, 1]) {
    b.box(s * 0.1, 0.86, 1.22, 0.07, 0.09, 0.03, coal)
    b.box(s * 0.25, 1.1, 0.88, 0.1, 0.1, 0.06, '#fff6e2')
    b.box(s * 0.25, 1.1, 0.92, 0.05, 0.07, 0.04, coal)
    b.tri([s * 0.16, 1.3, 0.5], [s * 0.42, 1.22, 0.5], [s * 0.46, 1.6, 0.4], '#96706f')
    horn(b, [s * 0.2, 0.74, 1.06], [s * 0.36, 1.12, 1.2], [s * 0.1, -0.05, 0.05], 0.07, bone, 5, 4)
    for (const z of [-0.6, 0.4]) { b.column(s * 0.28, 0, z, 0.1, 0.14, 0.5, 6, color); b.column(s * 0.28, -0.01, z, 0.12, 0.11, 0.13, 6, coal) }
  }
  for (let i = 0; i < 6; i++) b.column(0, 1.18 - 0.02 * i, 0.5 - i * 0.24, 0.1, 0, 0.32, 4, '#4c3546', 0, -0.1)
  b.column(0, 0.95, -0.88, 0.04, 0.02, 0.35, 4, color, 0.1, -0.16)
  return b
}
// A great eye with a slit pupil, which looks along +Z. Its centre is the origin.
export const eyeHeight = 7.45
export function eyeModel() {
  const b = new Batch(), light = new Batch(), r = 1.02, n = 14
  const at = (i: number, t: number, k = r): Point => [k * Math.sin(t) * Math.cos(i * tau / n), k * Math.sin(t) * Math.sin(i * tau / n), k * Math.cos(t)]
  const cuts = [0, 0.22, 0.46, 0.62, 1.1, 1.7, 2.4, Math.PI]
  for (let j = 1; j < cuts.length; j++) for (let i = 0; i < n; i++) {
    const quad = [at(i, cuts[j]), at(i + 1, cuts[j]), at(i + 1, cuts[j - 1]), at(i, cuts[j - 1])] as const
    if (j === 2 || j === 1) light.quad(...quad, j === 1 ? '#ffd36a' : '#ff8a2c')
    else b.quad(...quad, j === 3 ? garnet : j > 5 ? '#6c3a68' : ['#f3e2ea', '#ead2de'][i % 2])
  }
  for (const f of [0.5, -0.5]) b.tri([0, 0.43, 0.96], [0.1 * Math.sign(f), 0, 1.07], [0, -0.43, 0.96], coal)
  // A heavy lid of horn plates, which makes it look rather tired.
  for (let i = 0; i < 9; i++) {
    const p = (k: number, t: number): Point => { const a = Math.PI * (k - 4.5) / 9; return [1.12 * Math.sin(a) * Math.sin(t), 1.12 * Math.cos(t), 1.12 * Math.cos(a) * Math.sin(t)] }
    b.quad(p(i, 1.16), p(i + 1, 1.16), p(i + 1, 0.55), p(i, 0.55), ['#54385f', '#63446e'][i % 2])
    b.tri(p(i, 0.55), p(i + 1, 0.55), [0, 1.12, 0], '#463052')
  }
  return { b, light }
}

type Parts = { shell: ReturnType<Batch['geometry']>; glow: ReturnType<Batch['geometry']> | null }
// Every building faces +Z and stands in the middle of its plot. A preview has a single
// material, so there the lights belong to the walls.
export function shadowStructure(kind: ShadowKind, variant?: number, armed = true): Parts {
  const b = new Batch(), light = variant === undefined ? b : new Batch(), rand = random(661)
  const v = variant ?? 0, hide = hides[v % hides.length], { width, depth, relief } = catalog[kind]
  // Rough blocks of basalt reach down a slope, under a floor of trodden earth.
  const corner = (y: number, grow: number): Point[] => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, w]) => [u * (width / 2 - 0.08 + grow), y, w * (depth / 2 - 0.08 + grow)])
  const rings = [corner(0.1, -0.16), corner(0, 0), corner(-0.7, 0.03), corner(-0.7, 0.13), corner(-relief - 0.7, 0.26)]
  b.quad(rings[0][0], rings[0][1], rings[0][2], rings[0][3], '#8f7a92')
  for (let k = 1; k < rings.length; k++) for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, n = Math.round((i % 2 ? depth : width) / 1.3)
    const mix = (a: Point, c: Point, t: number): Point => [a[0] + (c[0] - a[0]) * t, a[1], a[2] + (c[2] - a[2]) * t]
    for (let m = 0; m < n; m++) b.quad(mix(rings[k][i], rings[k][j], m / n), mix(rings[k][i], rings[k][j], (m + 1) / n),
      mix(rings[k - 1][i], rings[k - 1][j], (m + 1) / n), mix(rings[k - 1][i], rings[k - 1][j], m / n), basalt[(m * 3 + k + i) % 4])
  }

  if (kind === 'bokoHut') {
    // A hut in the shape of its owner's head: ears, glowing eyes and a mouth for a door.
    const n = 15
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) * tau / n, [x, , z] = outer(0, 0, -0.35, 1.88, a)
      if (Math.cos(a) > 0.9) continue
      b.column(x, 0.05, z, 0.4, 0.36, 1.45 + 0.12 * rand(), 6, plank[i % 3])
    }
    lathe(b, 0, 1.35, -0.35, [[2.32, -0.12], [2.34, 0.25], [2.1, 1.1], [1.55, 1.9], [0.8, 2.4], [0, 2.55]], 16, (i, j) => (i * 5 + j * 3) % 11 === 0 ? '#ead6b6' : (i + j) % 2 ? hide[0] : hide[1], 0.95)
    b.blob(0, 2, 1.72, 0.95, 0.6, 0.66, 10, '#c48f80', even)
    for (const s of [-1, 1]) {
      b.blob(s * 0.34, 2.06, 2.28, 0.16, 0.2, 0.12, 7, coal, even)
      b.blob(s * 0.95, 2.72, 1.28, 0.44, 0.42, 0.28, 8, coal, even)
      light.blob(s * 0.95, 2.72, 1.44, 0.29, 0.29, 0.2, 8, '#ffcf5a', even)
      b.tri([s * 1.2, 3, 0], [s * 2.05, 2.4, 0.1], [s * 2.55, 3.95, -0.1], hide[1])
      b.tri([s * 1.35, 2.98, 0.08], [s * 1.95, 2.56, 0.18], [s * 2.35, 3.6, 0.02], '#c48f80')
      horn(b, [s * 0.66, 1.5, 1.86], [s * 0.98, 2.28, 2.24], [s * 0.2, -0.05, 0.1], 0.16, bone)
      b.column(s * 0.78, 0.05, 1.5, 0.16, 0.14, 1.5, 6, bone[1])
    }
    horn(b, [0, 3.7, -0.3], [0.18, 5.3, -0.55], [-0.14, 0, -0.2], 0.34, bone)
    b.box(0, 0.75, 1.3, 1.2, 1.4, 0.1, coal)
    light.box(0, 0.62, 1.38, 0.62, 0.9, 0.06, violet)
    b.box(0, 0.13, 2.1, 1.3, 0.06, 0.9, garnet)
    // The evening's loot by the door.
    b.box(-1.75, 0.45, 1.78, 0.7, 0.7, 0.6, plank[0], 0, 0.3)
    b.column(1.8, 0.1, 1.75, 0.34, 0.3, 0.72, 9, plank[2])
    for (const y of [0.25, 0.62]) b.column(1.8, y, 1.75, 0.36, 0.35, 0.09, 9, coal)
  } else if (kind === 'mobHouse') {
    cabin(b, 0, 0.05, -0.35, 4.9, 2.3, 3.7, 12)
    hideRoof(b, 0, 2.2, -0.3, 6, 2.1, 4.5, hide, 31)
    arch(b, light, 0, 0.1, 1.54, 0.68, bone[1], coal)
    skull(b, light, [0, 2.82, 1.95], 0.86)
    for (const s of [-1, 1]) {
      slit(b, light, s * 1.62, 1.35, 1.56, 0.5, 0.8)
      slit(b, light, s * 2.5, 1.35, -0.5, 0.6, 0.85, s * tau / 4)
      for (const z of [-1.7, 0, 1.3]) horn(b, [s * 2.9, 0, z], [s * 1.9, 3.7, z], [s * 0.5, 0.5, 0], 0.17, bone, 5, 7)
    }
    // A chimney of stacked stones, and a club too heavy for anyone else.
    for (let i = 0; i < 6; i++) b.column(-1.3 + 0.06 * (i % 2), 2.6 + i * 0.5, -1.3, 0.46 - i * 0.025, 0.43 - i * 0.025, 0.5, 7, basalt[i % 4])
    light.column(-1.3, 5.56, -1.3, 0.28, 0.24, 0.08, 7, violet)
    b.column(2.45, 0.1, 1.95, 0.1, 0.26, 2.1, 7, plank[2], -0.2, -0.3)
    for (let i = 0; i < 5; i++) b.column(2.27, 1.95, 1.66, 0.09, 0, 0.45, 4, bone[0], 0.42 * Math.sin(i * tau / 5), 0.42 * Math.cos(i * tau / 5))
    post(b, light, -2.6, 2.1, 2.1)
  } else if (kind === 'trollCave') {
    // Boulders heaped into a cave that fits somebody very large.
    for (const [x, y, z, w, h, d, c] of [[-2.1, 1.1, -0.5, 1.25, 1.5, 1.7, 0], [2.1, 1.1, -0.5, 1.25, 1.5, 1.7, 1], [0, 1.4, -1.8, 2.3, 1.7, 1, 2], [-1.15, 3, -0.6, 1.45, 1, 1.6, 3], [1.2, 3, -0.7, 1.5, 1.05, 1.6, 0], [0, 3.9, -1, 1.3, 0.9, 1.25, 1]])
      b.blob(x, y, z, w, h, d, 9, basalt[c], rand)
    b.blob(0, 3.35, 0.45, 1.5, 0.62, 0.9, 9, '#76688c', rand)
    b.box(0, 1.35, -0.1, 2.5, 2.6, 0.3, coal)
    light.box(-0.45, 1.75, 0.12, 0.34, 0.24, 0.05, '#ffcf5a', 0.2)
    light.box(0.45, 1.75, 0.12, 0.34, 0.24, 0.05, '#ffcf5a', -0.2)
    for (const s of [-1, 1]) {
      horn(b, [s * 2, 0, 1.1], [s * 0.35, 3.5, 1], [s * 0.95, 0.7, 0], 0.36, bone, 7, 9)
      crystal(light, s * 2.75, 0.1, 0.9, 1.5, 0.28, s * 0.3, 0.1)
      crystal(light, s * 2.4, 2.1, -0.2, 1, 0.2, s * 0.4, 0.1)
    }
    skull(b, light, [0, 3.75, 1.3], 0.8)
    for (const [x, z, w] of [[-1.8, -0.9, 0.9], [0.8, -1.6, 1.1], [1.9, -0.3, 0.7]]) b.blob(x, 4, z, w, 0.22, w * 0.8, 8, '#8f9a6c', rand)
    // A tree trunk to sit on, and a bone to chew.
    b.column(-2.5, 0.42, 2.25, 0.4, 0.4, 0.01, 8, '#c7a083')
    b.box(-2.3, 0.42, 2.25, 1.5, 0.6, 0.6, wood)
    b.box(2.2, 0.25, 2.3, 1.1, 0.2, 0.2, bone[0], 0, 0.5)
    for (const s of [-1, 1]) for (const q of [-1, 1]) b.blob(2.2 + s * 0.5 + q * 0.06, 0.26, 2.3 - s * 0.27 + q * 0.1, 0.17, 0.15, 0.17, 6, bone[0], even)
  } else if (kind === 'shadowKeep') {
    // Ganondorf's seat in the town. A crown of horns closes around a violet heart.
    const tier = (y: number, r: number, top: number, h: number, c: number) => lathe(b, 0, y, -0.9, [[r, 0], [top, h]], 8, i => basalt[(i + c) % 4], 0.9)
    tier(0.05, 3.9, 3.35, 3.1, 0)
    lathe(b, 0, 3.05, -0.9, [[3.35, 0], [3.7, 0.25], [3.7, 0.55], [2.5, 0.6]], 8, (i, j) => j === 2 ? brass : basalt[(i + 2) % 4], 0.9)
    for (let i = 0; i < 16; i++) { const [x, , z] = outer(0, 0, 0, 3.45, (i + 0.5) * tau / 16); b.column(x, 3.58, z * 0.9 - 0.9, 0.3, i % 2 ? 0 : 0.24, i % 2 ? 0.85 : 0.5, 4, basalt[i % 4]) }
    tier(3.6, 2.45, 1.85, 3.1, 1)
    lathe(b, 0, 6.65, -0.9, [[1.85, 0], [2.3, 0.3], [2.3, 0.55], [1.2, 0.6]], 8, (i, j) => j === 2 ? brass : basalt[(i + 3) % 4], 0.9)
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * tau / 8, foot = outer(0, 7, -0.9, 2, a), tip = outer(0, 10.4 - 0.9 * (i % 2), -0.9, 0.75, a), side = outer(0, 0.3, 0, 0.75, a)
      horn(b, foot, tip, side, 0.4, i % 2 ? basalt : ['#594465', '#6d5578'], 6, 8)
    }
    crystal(light, 0, 7.5, -0.9, 2.6, 0.72)
    light.column(0, 7.5, -0.9, 0.58, 0, -0.5, 5, violet)
    for (const s of [-1, 1]) {
      // Two slender towers flank the gate.
      lathe(b, s * 3.55, 0.05, 1.75, [[1.15, 0], [0.92, 4.3], [1.25, 4.7], [1.25, 5.05], [0.95, 5.1]], 7, (i, j) => j === 3 ? brass : basalt[(i + j) % 4])
      lathe(b, s * 3.55, 5.1, 1.75, [[1.2, 0], [0.5, 1.6], [0.14, 3.3], [0, 3.6]], 7, i => i % 2 ? '#5b2447' : '#6e2c54')
      for (const a of [0, s * tau / 4]) slit(b, light, s * 3.55 + 1.02 * Math.sin(a), 2.9, 1.75 + 1.02 * Math.cos(a), 0.34, 1.2, a)
      flag(b, s * 2.15, 3.25, 2.25, 1.05, 2.15)
      slit(b, light, s * 0.95, 5.15, 1.2, 0.5, 1.3)
      horn(b, [s * 3.55, 4.9, 2.7], [s * 3.9, 6.3, 3.35], [s * 0.1, -0.3, 0.3], 0.24, bone)
      horn(b, [s * 3.1, 0, -3.6], [s * 1.4, 5.2, -2.9], [s * 1.5, 0.6, -0.4], 0.5, basalt, 6, 9)
      post(b, light, s * 1.95, 3.55, 2.1, -s * 0.45)
    }
    // The gate is a mouth, under a skull with a jewel in its brow.
    b.box(0, 1.55, 2, 2.9, 3.1, 1.2, basalt[2])
    arch(b, light, 0, 0.1, 2.66, 0.98, brass, '#7b35bd', true)
    for (const s of [-1, 1]) for (const x of [0.3, 0.72]) b.column(s * x, 2.3 - x * 0.35, 2.78, 0.16, 0, -0.62, 5, bone[0])
    skull(b, light, [0, 3.7, 2.6], 1.28)
    light.column(0, 4.28, 2.95, 0.03, 0.17, 0.2, 4, '#ff4f78')
    light.column(0, 4.48, 2.95, 0.17, 0, 0.26, 4, '#ff8aa6')
    for (let i = 0; i < 3; i++) b.box(0, 0.13 + 0.07 * i, 3.85 - i * 0.34, 3.4 - i * 0.4, 0.16 + 0.13 * i, 0.4, basalt[3])
    b.box(0, 0.4, 3, 1.5, 0.05, 0.9, garnet)
  } else if (kind === 'nightMarket') {
    // Three stalls under hides, with a string of lanterns.
    for (const [i, x] of [-2.6, 0, 2.6].entries()) {
      const cloth = hides[(i * 2 + v) % 5], back = -2.1, front = 0.85
      for (const s of [-1, 1]) {
        horn(b, [x + s * 1.12, 0, back], [x + s * 0.95, 3, back], [s * 0.16, 0, 0], 0.15, bone, 5, 5)
        horn(b, [x + s * 1.12, 0, front], [x + s * 1.02, 2.4, front + 0.1], [s * 0.14, 0, 0], 0.13, bone, 5, 5)
      }
      const at = (u: number, t: number): Point => [x + u * 1.28, 2.95 - 0.75 * t - 0.25 * Math.sin(Math.PI * t) - 0.12 * Math.cos(u * 3), back - 0.15 + (front - back + 0.5) * t]
      for (let k = 0; k < 6; k++) {
        const u = k / 3 - 1, w = u + 1 / 3
        for (const [from, to] of [[0, 0.5], [0.5, 1]]) b.quad(at(u, from), at(w, from), at(w, to), at(u, to), cloth[k % 2])
        b.tri(at(u, 1), at(w, 1), [x + (u + w) * 0.64, 1.82, front + 0.38], k % 2 ? garnet : cloth[1])
      }
      b.box(x, 0.55, 0, 1.95, 0.9, 0.75, plank[i])
      b.box(x, 1.04, 0, 2.15, 0.12, 0.95, wood)
      b.box(x, 1, back + 0.2, 2, 1.9, 0.14, plank[(i + 1) % 3])
    }
    for (let i = 0; i < 4; i++) mushroom(b, light, -3.3 + i * 0.47, 1.08, 0.05 + 0.14 * (i % 2), 0.55 + 0.12 * (i % 3))
    for (let i = 0; i < 4; i++) crystal(light, 1.95 + i * 0.44, 1.1, 0.05, 0.5 + 0.2 * (i % 2), 0.13)
    // Meat on the bone, and bottles of something green.
    for (const x of [-0.62, 0.02]) {
      b.box(x, 1.24, 0.05, 0.62, 0.1, 0.1, bone[0])
      b.blob(x, 1.3, 0.05, 0.25, 0.22, 0.22, 7, '#b5523f', even)
    }
    for (const x of [0.48, 0.76]) { light.column(x, 1.1, 0.05, 0.13, 0.11, 0.24, 7, green); b.column(x, 1.34, 0.05, 0.05, 0.05, 0.14, 6, bone[1]) }
    for (const s of [-1, 1]) horn(b, [s * 3.6, 0, 2.55], [s * 3.3, 3.2, 2.45], [s * 0.3, 0, 0], 0.2, bone, 6, 7)
    const line = (t: number): Point => [3.3 * (2 * t - 1), 3.1 - 0.85 * Math.sin(Math.PI * t), 2.45]
    for (let i = 0; i < 12; i++) { const p = line(i / 12), q = line((i + 1) / 12); b.quad(p, q, [q[0], q[1] - 0.05, q[2]], [p[0], p[1] - 0.05, p[2]], coal) }
    for (let i = 1; i < 6; i++) { const p = line(i / 6); lantern(b, light, p[0], p[1] - 0.5, p[2], 1.1) }
    b.box(0, 0.13, 1.95, 3, 0.05, 1.3, garnet)
    b.column(-3.35, 0.1, 1.55, 0.3, 0.27, 0.65, 8, plank[1])
  } else if (kind === 'witchHut') {
    // The roof is a hat with a bent tip.
    lathe(b, -0.35, 0.05, -0.5, [[1.75, 0], [1.9, 1.1], [1.7, 2.4]], 9, (i, j) => j === 1 ? basalt[i % 4] : plank[i % 3])
    for (let i = 0; i < 9; i++) { const a = i * tau / 9, p = outer(-0.35, 0, -0.5, 1.86, a); b.column(p[0], 0.05, p[2], 0.14, 0.11, 2.4, 5, wood) }
    const cloth = ['#5a3b78', '#3f5f6e', '#7a3558', '#4f5a86'][v % 4], rims = [[2.55, 2.3, 0], [1.72, 2.75, 0], [1.28, 3.8, 0.02], [0.85, 4.9, 0.2], [0.5, 5.8, 0.62], [0.22, 6.35, 1.2], [0, 6.35, 1.75]]
    const at = (i: number, j: number): Point => { const [r, y, lean] = rims[j], p = outer(-0.35 + lean, y, -0.5, r, i * tau / 12); return r > 2 ? [p[0], y + 0.13 * Math.sin(i * 2.1), p[2]] : p }
    for (let j = 1; j < rims.length; j++) for (let i = 0; i < 12; i++)
      b.quad(at(i, j - 1), at(i + 1, j - 1), at(i + 1, j), at(i, j), (i * 7 + j) % 9 === 0 ? '#a58ac0' : j === 1 ? '#3d2a55' : cloth)
    b.column(-0.35, 2.72, -0.5, 1.76, 1.66, 0.34, 12, garnet)
    b.box(-0.35, 2.9, 1.22, 0.5, 0.46, 0.14, brass)
    lantern(b, light, 1.4, 5.75, -0.5, 1.2)
    arch(b, light, -0.35, 0.1, 1.2, 0.6, wood, coal)
    for (const a of [-0.85, 0.9]) { const p = outer(-0.35, 1.5, -0.5, 1.82, a); slit(b, light, ...p, 0.42, 0.66, a) }
    // The cauldron bubbles over a violet fire.
    lathe(b, 1.95, 0.5, 1.55, [[0.25, -0.1], [0.62, 0.1], [0.72, 0.42], [0.58, 0.78], [0.68, 0.86]], 10, i => i % 2 ? '#463a55' : '#3a3048')
    light.column(1.95, 1.22, 1.55, 0.58, 0.58, 0.05, 10, green)
    for (const [x, z, r] of [[-0.2, 0.1, 0.17], [0.2, -0.12, 0.21], [0.1, 0.27, 0.11]]) light.blob(1.95 + x, 1.3, 1.55 + z, r, r, r, 7, '#c9ffca', even)
    for (let i = 0; i < 3; i++) { const a = i * tau / 3; b.column(1.95 + 0.5 * Math.sin(a), 0.05, 1.55 + 0.5 * Math.cos(a), 0.06, 0.06, 0.6, 5, coal) }
    light.column(1.95, 0.1, 1.55, 0.32, 0, 0.42, 6, violet)
    mushroom(b, light, -2.35, 0.1, 1.75, 1.05)
    mushroom(b, light, -1.85, 0.1, 2.15, 0.65)
    b.column(1.05, 0.1, 1.55, 0.05, 0.04, 1.9, 5, plank[2], -0.3, -0.35)
    b.column(1.05, 0.05, 1.55, 0.3, 0.1, 0.6, 7, '#c9a35f')
  } else if (kind === 'boarPen') {
    stakes(b, [-3.5, -2.9], [3.5, -2.9], 0, 1, 41)
    stakes(b, [-3.5, -2.7], [-3.5, 2.8], 0, 0.95, 42)
    stakes(b, [3.5, -2.7], [3.5, 2.8], 0, 0.95, 43)
    stakes(b, [-3.3, 2.9], [-1.25, 2.9], 0, 0.9, 44)
    stakes(b, [1.25, 2.9], [3.3, 2.9], 0, 0.9, 45)
    for (const s of [-1, 1]) horn(b, [s * 1.1, 0, 2.9], [s * 0.1, 2.6, 2.9], [s * 0.75, 0.3, 0], 0.22, bone, 6, 8)
    skull(b, light, [0, 2.5, 2.95], 0.62)
    // A shelter of hides over straw.
    for (const x of [-3, -0.4]) for (const z of [-2.4, -0.6]) b.column(x, 0, z, 0.13, 0.11, z < -1 ? 1.9 : 2.3, 6, wood)
    for (let i = 0; i < 5; i++) b.quad([-3.3 + i * 0.64, 1.9, -2.75], [-2.66 + i * 0.64, 1.9, -2.75], [-2.66 + i * 0.64, 2.42, -0.3], [-3.3 + i * 0.64, 2.42, -0.3], hide[i % 2])
    b.blob(-1.7, 0.2, -1.6, 1.15, 0.26, 0.75, 9, '#cdaa62', rand)
    for (const [x, z, turn, s, c] of [[1.3, 0.1, 0.5, 1.15, '#7d5d63'], [-1.9, 1, -0.5, 1, '#6b5570'], [2.5, 1.3, -0.9, 0.6, '#a17a6c'], [-1.6, -1.3, 1.4, 0.95, '#87655c']] as const)
      stamp(b, boarModel(c), [x, 0.1, z], turn, s)
    b.box(2.2, 0.35, -2, 1.9, 0.5, 0.7, wood)
    b.box(2.2, 0.56, -2, 1.66, 0.12, 0.48, '#a3b06a')
    for (const x of [1.7, 2.3, 2.7]) b.blob(x, 0.64, -2, 0.18, 0.14, 0.18, 6, ['#c9743c', '#a81c3a', '#d9a24a'][Math.round(x) % 3], even)
  } else if (kind === 'gloomGarden') {
    // Beds of glowing mushrooms under ribs of bone.
    for (const [i, x] of [-2.2, 0, 2.2].entries()) {
      for (const s of [-1, 1]) b.box(x + s * 0.72, 0.3, -0.5, 0.14, 0.42, 3.9, plank[i])
      for (const z of [-2.45, 1.45]) b.box(x, 0.3, z, 1.55, 0.42, 0.14, wood)
      b.box(x, 0.32, -0.5, 1.34, 0.28, 3.8, '#4a3348')
      for (let k = 0; k < 6; k++) mushroom(b, light, x + 0.3 * (k % 2 ? 1 : -1), 0.42, -2 + k * 0.6, [0.75, 1.15, 0.9][(k + i) % 3], [['#8a4ab8', green], ['#3f8f78', '#f0b6ff'], ['#b5486e', '#ffd08a']][(i + v) % 3])
    }
    for (const z of [-2.35, -0.5, 1.35]) for (const s of [-1, 1]) horn(b, [s * 3.2, 0, z], [0, 3.7, z], [s * 1.1, 1.1, 0], 0.22, bone, 6, 9)
    b.box(0, 3.66, -0.5, 0.17, 0.17, 4.1, wood)
    for (const z of [-1.5, 0.5]) lantern(b, light, 0, 3.05, z, 1.2)
    b.column(-2.6, 0.1, 2.4, 0.33, 0.4, 0.5, 8, plank[2])
    for (const x of [-2.75, -2.45]) mushroom(b, light, x, 0.4, 2.4, 0.5)
    b.column(2.7, 0.1, 2.35, 0.45, 0.4, 0.72, 9, basalt[1])
    light.column(2.7, 0.78, 2.35, 0.35, 0.35, 0.05, 9, green)
    skull(b, light, [0, 4, 1.45], 0.55)
  } else if (kind === 'darkForge') {
    cabin(b, 1.1, 0.05, -1, 3.9, 2.2, 3.4, 77)
    hideRoof(b, 1.1, 2.1, -1, 4.7, 1.5, 3.9, ['#6b5d74', '#584b63'], 91)
    // The furnace is a horned head with a fire in its mouth.
    lathe(b, -1.75, 0.05, -0.9, [[1.5, 0], [1.55, 1.3], [1.1, 2.7], [0.62, 3.6], [0.52, 5.9], [0.72, 6.1], [0.72, 6.35], [0.4, 6.35]], 9, (i, j) => j === 6 ? brass : basalt[(i * 2 + j) % 4])
    light.column(-1.75, 6.3, -0.9, 0.42, 0.3, 0.2, 7, violet)
    light.column(-1.75, 6.45, -0.9, 0.3, 0, 0.9, 6, pale)
    b.box(-1.75, 0.85, 0.55, 1.35, 1.1, 0.24, coal)
    light.box(-1.75, 0.75, 0.66, 1.05, 0.72, 0.1, '#ff8a2c')
    light.box(-1.75, 0.6, 0.72, 0.7, 0.4, 0.08, '#ffe08a')
    for (const s of [-1, 1]) {
      horn(b, [-1.75 + s * 1.1, 1.9, -0.3], [-1.75 + s * 1.35, 3.5, 0.2], [s * 0.45, -0.2, 0.2], 0.3, bone)
      light.box(-1.75 + s * 0.45, 1.9, 0.36, 0.34, 0.18, 0.1, '#ffb04a', s * 0.35)
      for (const x of [0.18, 0.5]) b.column(-1.75 + s * x, 1.36, 0.74, 0.1, 0, -0.32, 4, bone[0])
    }
    arch(b, light, 1.3, 0.1, 0.74, 0.62, wood, coal)
    slit(b, light, 2.55, 1.35, 0.76, 0.42, 0.7)
    // Anvil, and blades fresh from the fire.
    b.column(0.15, 0.1, 1.9, 0.36, 0.3, 0.42, 8, wood)
    b.box(0.15, 0.62, 1.9, 0.42, 0.24, 0.34, '#6d647c')
    b.box(0.2, 0.82, 1.9, 0.98, 0.2, 0.4, '#857b94')
    light.box(0.15, 0.95, 1.9, 0.9, 0.06, 0.12, '#ffb04a', 0, 0.3)
    b.box(2.3, 1.05, 1.95, 1.5, 0.12, 0.12, wood)
    for (const s of [-1, 1]) b.column(2.3 + s * 0.68, 0.1, 1.95, 0.09, 0.08, 1.1, 6, wood)
    for (let i = 0; i < 3; i++) { b.box(1.85 + i * 0.44, 1, 2.08, 0.16, 1.5, 0.06, '#b9b2ce'); b.box(1.85 + i * 0.44, 0.5, 2.08, 0.38, 0.09, 0.1, brass) }
  } else if (kind === 'crystalMine') {
    for (const [x, y, z, w, h, d, c] of [[-1.7, 1, -1, 1.3, 1.5, 1.3, 0], [1.75, 0.9, -1, 1.25, 1.4, 1.3, 1], [0, 1.9, -1.45, 1.9, 1.75, 1, 2], [-0.7, 3.1, -1.2, 1.2, 0.85, 1, 3], [0.9, 2.9, -1.1, 1.1, 0.8, 1, 0]])
      b.blob(x, y, z, w, h, d, 9, basalt[c], rand)
    for (const [x, y, z, h, r, dx, dz] of [[-1.3, 2.9, -0.7, 2, 0.34, -0.5, 0.4], [-0.5, 3.6, -1, 2, 0.38, -0.1, 0.1], [0.5, 3.4, -0.9, 1.5, 0.28, 0.4, 0.3], [2.2, 1.6, -0.4, 1.3, 0.26, 0.7, 0.3], [-2.4, 1.3, -0.2, 1.2, 0.25, -0.5, 0.4], [1.5, 2.6, -0.5, 1.1, 0.2, 0.5, 0.5]])
      crystal(light, x, y, z, h, r, dx, dz)
    b.box(0, 1.05, -0.05, 1.7, 2, 0.5, coal)
    light.box(0, 0.8, 0.22, 0.8, 1.2, 0.05, '#7b35bd')
    for (const s of [-1, 1]) b.box(s * 0.92, 1.1, 0.25, 0.28, 2.1, 0.34, plank[0], s * 0.06)
    b.box(0, 2.18, 0.28, 2.3, 0.3, 0.4, plank[2])
    skull(b, light, [0, 2.62, 0.42], 0.55)
    // A short track, with a full cart on it.
    for (const s of [-1, 1]) b.box(s * 0.42, 0.16, 1.25, 0.09, 0.1, 2.3, '#857b94')
    for (let i = 0; i < 5; i++) b.box(0, 0.11, 0.35 + i * 0.46, 1.2, 0.07, 0.18, wood)
    b.box(0, 0.68, 1.5, 1.05, 0.6, 1.1, plank[1])
    b.box(0, 0.98, 1.5, 1.16, 0.1, 1.2, coal)
    for (const s of [-1, 1]) for (const z of [1.15, 1.85]) b.box(s * 0.48, 0.32, z, 0.12, 0.34, 0.34, coal)
    for (const [x, z, h] of [[-0.25, 1.3, 0.75], [0.22, 1.4, 0.95], [0, 1.75, 0.7], [-0.28, 1.75, 0.5]]) crystal(light, x, 0.92, z, h, 0.17, x * 0.6, 0)
    for (const s of [-1, 1]) b.blob(s * 2.35, 0.25, 1.6, 0.55, 0.42, 0.5, 7, basalt[s > 0 ? 3 : 0], rand)
    crystal(light, 2.3, 0.5, 1.55, 0.6, 0.15, 0.2, 0)
  } else if (kind === 'warCamp') {
    cabin(b, 0, 0.05, -0.9, 5.4, 2.5, 3.4, 15)
    hideRoof(b, 0, 2.4, -0.9, 6.4, 1.9, 4, [garnet, '#8a1a36'], 58)
    for (const s of [-1, 1]) {
      // Watch-posts with tusks, and a rack of spears.
      lathe(b, s * 2.75, 0.05, 1, [[0.72, 0], [0.55, 2.7], [0.78, 2.95], [0.78, 3.2], [0.5, 3.2]], 7, (i, j) => j === 3 ? brass : basalt[(i + j) % 4])
      horn(b, [s * 2.75, 3.1, 1.3], [s * 3.1, 4.5, 1.7], [s * 0.15, -0.2, 0.2], 0.24, bone)
      light.column(s * 2.75, 3.2, 1, 0.3, 0.22, 0.12, 7, violet)
      light.column(s * 2.75, 3.3, 1, 0.24, 0, 0.85, 6, pale)
      flag(b, s * 1.62, 2.55, 0.98, 0.9, 1.75, garnet)
      b.box(s * 2.3, 0.8, 2.25, 1.5, 0.1, 0.1, wood)
      for (const x of [-0.65, 0.65]) b.column(s * 2.3 + x, 0.1, 2.25, 0.08, 0.07, 0.85, 5, wood)
      for (let i = 0; i < 4; i++) {
        b.column(s * 2.3 - 0.48 + i * 0.32, 0.1, 2.45, 0.045, 0.04, 2.1, 5, plank[2], 0, -0.3)
        b.column(s * 2.3 - 0.48 + i * 0.32, 2.2, 2.15, 0.12, 0, 0.45, 4, '#b9b2ce', 0, -0.06)
      }
    }
    arch(b, light, 0, 0.1, 0.9, 0.78, brass, coal)
    light.box(0, 0.75, 0.96, 0.7, 1.1, 0.04, '#7b35bd')
    skull(b, light, [0, 2.9, 1.2], 1)
    for (const s of [-1, 1]) { const shield = new Batch(); shield.column(0, 0, 0, 0.5, 0.42, 0.14, 8, garnet); shield.column(0, 0.14, 0, 0.18, 0, 0.3, 6, bone[0]); stamp(b, shield, [s * 2.72, 1.5, -0.9], 0, 1, [0, -s * tau / 4]) }
    b.box(0, 0.13, 1.95, 2.2, 0.05, 1.5, '#6e5a74')
  } else {
    // The tower is a fist of claws that holds up the eye.
    lathe(b, 0, 0.05, 0, [[2.05, 0], [1.75, 1.3], [1.15, 2.6], [0.92, 4.8], [1.5, 5.7], [1.5, 6.05], [0.7, 6.1]], 9, (i, j) => j === 5 ? brass : basalt[(i * 2 + j) % 4])
    for (let i = 0; i < 5; i++) {
      const a = (i + 0.5) * tau / 5, foot = outer(0, 5.5, 0, 1.25, a), tip = outer(0, 8.5, 0, 0.95, a), side = outer(0, -0.1, 0, 0.72, a)
      horn(b, foot, tip, side, 0.3, ['#594465', '#6d5578'], 6, 8)
      const root = outer(0, 0, 0, 2.15, a), knee = outer(0, 2.7, 0, 1.02, a)
      horn(b, root, knee, [0, -0.1, 0], 0.34, basalt, 6, 5)
    }
    arch(b, light, 0, 0.1, 1.78, 0.62, bone[1], coal)
    for (const a of [0.3, 2.3, 4.3]) { const p = outer(0, 3.7, 0, 1.02, a); slit(b, light, ...p, 0.3, 1.1, a) }
    skull(b, light, [0, 2.15, 1.5], 0.62)
    light.column(0, 6.08, 0, 0.6, 0.5, 0.1, 9, violet)
    // In pictures and previews the eye belongs to the tower.
    if (armed) {
      const eye = eyeModel()
      stamp(b, eye.b, [0, eyeHeight, 0])
      stamp(light, eye.light, [0, eyeHeight, 0])
    }
  }
  return { shell: b.geometry(), glow: light !== b && light.positions.length ? light.geometry() : null }
}
