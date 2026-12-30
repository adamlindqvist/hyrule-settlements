import { Batch, outer, tau, type Point } from '../world/geometry.ts'
import { random } from '../world/field.ts'
import { dome } from '../world/desertLandModel.ts'
import { arch } from './goronModels.ts'
import { catalog, type DesertKind } from './planning.ts'

export const clay = ['#e6b981', '#dca970', '#f0c995', '#d39c62', '#e9bf8a']
export const plaster = '#f6e2bd', shade = '#a9643f', wood = '#7d4a2b', teal = '#2f8f93', gilt = '#ffcb52', night = '#3c2530'
const lit = '#ffc861', roofs = ['#2f8f93', '#c4553c', '#3f6fa8', '#d08a2e', '#a8433a', '#8d5597']
const cloths = [['#c94f3d', '#f7e2b8'], ['#2f8f93', '#f7e2b8'], ['#d99a2b', '#fff0cf'], ['#7a4f94', '#f4d9b0'], ['#3f6fa8', '#f7e2b8']]

// Walls of clay that lean inwards a little, with a line of paler plaster at the top.
function walls(b: Batch, x: number, y: number, z: number, w: number, h: number, d: number, color = clay[0], lean = 0.12) {
  const ring = (t: number, grow = 0): Point[] => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, v]) => [x + u * (w / 2 - lean * t + grow), y + h * t, z + v * (d / 2 - lean * t + grow)])
  const foot = ring(0), top = ring(1)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    b.quad(foot[i], foot[j], top[j], top[i], color)
  }
  b.quad(top[0], top[1], top[2], top[3], '#efd2a2')
  for (const [u, v, p, q] of [[0, 1, w, 0.26], [0, -1, w, 0.26], [1, 0, 0.26, d], [-1, 0, 0.26, d]])
    b.box(x + u * (w / 2 - lean - 0.02), y + h + 0.08, z + v * (d / 2 - lean - 0.02), p - 2 * lean + 0.2, 0.36, q - (q > 1 ? 2 * lean - 0.2 : 0), plaster)
}
// The ends of the roof beams stick out in a row.
function beams(b: Batch, x: number, y: number, z: number, w: number, n: number) {
  for (let i = 0; i < n; i++) b.box(x + w * ((i + 0.5) / n - 0.5), y, z, 0.16, 0.16, 0.5, wood)
}
function lattice(b: Batch, light: Batch, x: number, y: number, z: number, w: number, h: number, turn = 0) {
  const at = (u: number, v: number) => ({ x: x + u * Math.cos(turn) + v * Math.sin(turn), z: z - u * Math.sin(turn) + v * Math.cos(turn) })
  light.box(x, y, z, w, h, 0.1, lit, 0, turn)
  for (const u of [-0.5, -0.17, 0.17, 0.5]) { const p = at(u * w, 0.06); b.box(p.x, y, p.z, 0.07, h + 0.14, 0.12, wood, 0, turn) }
  for (const v of [-0.5, 0, 0.5]) { const p = at(0, 0.07); b.box(p.x, y + v * h, p.z, w + 0.18, 0.08, 0.12, wood, 0, turn) }
}
// Striped cloth stretched between poles.
function canopy(b: Batch, x: number, y: number, z: number, w: number, d: number, drop: number, [a, c]: string[], poles = true) {
  const n = Math.max(3, Math.round(w / 0.55))
  for (let i = 0; i < n; i++) {
    const u = x + w * (i / n - 0.5), v = x + w * ((i + 1) / n - 0.5), color = i % 2 ? c : a
    const sag = (t: number) => y - drop * t - 0.2 * Math.sin(Math.PI * t)
    for (let k = 0; k < 4; k++) b.quad([u, sag(k / 4), z + d * k / 4], [v, sag(k / 4), z + d * k / 4], [v, sag((k + 1) / 4), z + d * (k + 1) / 4], [u, sag((k + 1) / 4), z + d * (k + 1) / 4], color)
    b.tri([u, sag(1), z + d], [v, sag(1), z + d], [(u + v) / 2, sag(1) - 0.32, z + d + 0.03], color)
  }
  if (poles) for (const s of [-1, 1]) {
    b.column(x + s * (w / 2 - 0.08), 0, z + d - 0.06, 0.07, 0.06, y - drop + 0.12, 6, wood)
    b.column(x + s * (w / 2 - 0.08), y - drop + 0.12, z + d - 0.06, 0.12, 0, 0.24, 6, gilt)
  }
}
function jar(b: Batch, x: number, z: number, s: number, color: string, y = 0) {
  b.column(x, y, z, 0.2 * s, 0.34 * s, 0.36 * s, 9, color)
  b.column(x, y + 0.36 * s, z, 0.34 * s, 0.14 * s, 0.32 * s, 9, color)
  b.column(x, y + 0.68 * s, z, 0.14 * s, 0.2 * s, 0.13 * s, 9, plaster)
}
function lantern(b: Batch, light: Batch, x: number, y: number, z: number) {
  b.column(x, y + 0.34, z, 0.2, 0, 0.2, 6, gilt)
  light.column(x, y, z, 0.13, 0.17, 0.34, 6, '#ffb545')
}
export function smallPalm(b: Batch, x: number, z: number, h: number, y = 0, lean = 0.2) {
  b.column(x, y, z, 0.15, 0.11, h, 7, '#a9764a', lean, 0.05)
  for (let i = 0; i < 9; i++) {
    const a = i * tau / 9, long = 1.15 + 0.2 * (i % 2)
    const at = (t: number, side: number): Point => {
      const [u, , v] = outer(x + lean, 0, z + 0.05, long * t, a)
      return [u + side * 0.2 * Math.sin(Math.PI * Math.min(1, t + 0.1)) * Math.cos(a), y + h + 0.45 * Math.sin(t * 2.5) - 0.75 * t * t, v - side * 0.2 * Math.sin(Math.PI * Math.min(1, t + 0.1)) * Math.sin(a)]
    }
    for (let k = 0; k < 3; k++) b.quad(at(k / 3, -1), at(k / 3, 1), at((k + 1) / 3, 1), at((k + 1) / 3, -1), ['#5f9f3c', '#7cb748', '#4c8b3a'][i % 3])
  }
  for (const s of [-1, 1]) b.blob(x + lean + s * 0.16, y + h - 0.14, z + 0.2, 0.12, 0.17, 0.12, 6, '#d9772c', () => 0.5)
}
// A dromedary at rest, facing +Z.
export function restingCamel(b: Batch, x: number, z: number, turn: number, color: string) {
  const p = (u: number, v: number) => ({ x: x + u * Math.cos(turn) + v * Math.sin(turn), z: z - u * Math.sin(turn) + v * Math.cos(turn) }), half = () => 0.5
  const body = p(0, 0), chest = p(0, 0.62), head = p(0, 1.42)
  b.blob(body.x, 0.5, body.z, 0.46, 0.46, 0.78, 9, color, half)
  b.blob(body.x, 0.96, body.z, 0.3, 0.4, 0.36, 8, color, half)
  b.column(chest.x, 0.56, chest.z, 0.23, 0.15, 0.85, 7, color, 0.5 * Math.sin(turn), 0.5 * Math.cos(turn))
  b.blob(head.x, 1.52, head.z, 0.17, 0.17, 0.32, 8, color, half)
  b.box(body.x, 0.86, body.z, 0.98, 0.1, 0.62, '#c4553c', 0, turn)
}

export function mirrorModel() {
  const b = new Batch(), light = new Batch(), n = 14
  // A shallow dish of polished bronze around a piece of amber. It looks along +Z.
  for (const [i, [r, z, color]] of ([[1.5, 0.34, gilt], [1.05, 0.12, '#fff0c4'], [0.6, 0, '#ffe3a0']] as const).entries()) {
    const next = [1.05, 0.6, 0][i], back = [0.12, 0, 0][i]
    for (let k = 0; k < n; k++) {
      const at = (j: number, radius: number, depth: number): Point => [radius * Math.sin(j * tau / n), 7.7 + radius * Math.cos(j * tau / n), depth]
      ;(i ? light : b).quad(at(k, r, z), at(k + 1, r, z), at(k + 1, next, back), at(k, next, back), color)
      if (!i) b.quad(at(k, 1.56, 0.34), at(k + 1, 1.56, 0.34), at(k + 1, 1.3, -0.24), at(k, 1.3, -0.24), shade)
      if (!i) b.tri(at(k, 1.3, -0.24), at(k + 1, 1.3, -0.24), [0, 7.7, -0.3], '#8c5236')
    }
  }
  light.blob(0, 7.7, 0.85, 0.27, 0.27, 0.27, 8, '#ffb02e', () => 0.5)
  for (let i = 0; i < 3; i++) b.box(0.62 * Math.sin(i * tau / 3), 7.7 + 0.62 * Math.cos(i * tau / 3), 0.5, 0.06, 1.2, 0.06, wood, -i * tau / 3)
  for (const s of [-1, 1]) {
    b.box(s * 1.62, 6.9, 0, 0.2, 1.8, 0.34, wood)
    b.blob(s * 1.62, 7.7, 0, 0.24, 0.24, 0.24, 7, gilt, () => 0.5)
  }
  b.box(0, 6.04, 0, 3.4, 0.2, 0.5, wood)
  return { shell: b.geometry(), glow: light.geometry() }
}

type Parts = { shell: ReturnType<Batch['geometry']>; glow: ReturnType<Batch['geometry']> | null }
// Every building faces +Z and stands in the middle of its plot. A preview has a single
// material, so there the lights belong to the walls.
export function desertStructure(kind: DesertKind, variant?: number, armed = true): Parts {
  const b = new Batch(), light = variant === undefined ? b : new Batch(), rand = random(905)
  const v = variant ?? 0, roof = roofs[v % roofs.length], cloth = cloths[v % cloths.length]
  const { width, depth, relief } = catalog[kind]
  // A terrace of clay brick reaches down a slope.
  const corner = (y: number, grow: number): Point[] => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, w]) => [u * (width / 2 - 0.08 + grow), y, w * (depth / 2 - 0.08 + grow)])
  const rings = [corner(0.1, -0.12), corner(0, 0), corner(-0.8, 0.02), corner(-0.8, 0.14), corner(-relief - 0.7, 0.26)]
  b.quad(rings[0][0], rings[0][1], rings[0][2], rings[0][3], '#eccb99')
  for (let k = 1; k < rings.length; k++) for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    b.quad(rings[k][i], rings[k][j], rings[k - 1][j], rings[k - 1][i], ['', '#f3d9ad', '#c98d58', '#efc892', '#b87848'][k])
  }

  if (kind === 'domeHome') {
    walls(b, -0.5, 0.1, -0.5, 3.7, 2.5, 3.4)
    dome(b, -0.5, 2.7, -0.5, 1.5, 14, roof)
    walls(b, 1.75, 0.1, -0.7, 1.7, 1.8, 2.6, clay[3])
    canopy(b, 1.75, 2.35, 0.5, 1.7, 1.7, 0.5, cloth)
    arch(b, light, -0.5, 0.1, 1.24, 0.56, shade, night)
    for (const x of [-1.72, 0.72]) lattice(b, light, x, 1.55, 1.2, 0.5, 0.72)
    beams(b, -0.5, 2.36, 1.26, 3.2, 6)
    jar(b, 1.3, 1.5, 0.9, '#c4623c')
    jar(b, 2.1, 1.3, 0.7, teal)
    lantern(b, light, 0.42, 1.95, 1.5)
  } else if (kind === 'windHome') {
    walls(b, 0.4, 0.1, -0.4, 4.6, 2.7, 3.6, clay[1])
    walls(b, 1.3, 2.9, -0.9, 2.5, 1.7, 2.4, clay[2])
    // The tall shaft catches the breeze and leads it down into the rooms.
    walls(b, -1.75, 0.1, -1, 1.9, 6.4, 1.9, clay[0], 0.18)
    for (const turn of [0, 1, 2, 3]) for (const u of [-0.42, 0, 0.42]) {
      const a = turn * tau / 4, [x, , z] = outer(-1.75, 0, -1, 0.78, a)
      b.box(x + u * Math.cos(a), 5.4, z - u * Math.sin(a), 0.24, 1.5, 0.12, night, 0, a)
    }
    b.box(-1.75, 6.85, -1, 2, 0.24, 2, roof)
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.column(-1.75 + x * 0.78, 6.95, -1 + z * 0.78, 0.16, 0, 0.72, 5, gilt)
    arch(b, light, 0.3, 0.1, 1.46, 0.6, shade, night)
    for (const x of [-1.1, 1.65]) lattice(b, light, x, 1.6, 1.4, 0.62, 0.86)
    lattice(b, light, 1.3, 3.85, 0.28, 0.9, 0.7)
    canopy(b, 1.3, 4.35, 0.3, 2.2, 1.2, 0.35, cloth, false)
    beams(b, 0.4, 2.55, 1.4, 4, 7)
    smallPalm(b, 2.5, 1.9, 1.7, 0.1, 0.1)
    lantern(b, light, 1.02, 2.05, 1.75)
  } else if (kind === 'travelTent') {
    // Three peaks of striped cloth over a carpet.
    for (const [x, z, r, h] of [[-0.9, -0.5, 1.75, 3.1], [1.1, -0.7, 1.45, 2.6], [0.2, 0.6, 1.3, 2.3]]) {
      const n = 12
      for (let i = 0; i < n; i++) {
        const at = (k: number, t: number): Point => outer(x, 0.1 + h * (1 - t) ** 1.5 + 0.9 * t * (z > 0 ? 1.25 : 1), z, r * t, k * tau / n)
        for (let k = 0; k < 3; k++) b.quad(at(i, (k + 1) / 3), at(i + 1, (k + 1) / 3), at(i + 1, k / 3 + 0.02), at(i, k / 3 + 0.02), cloth[i % 2])
        // Leave the side towards the door open.
        const middle = (i + 0.5) * tau / n
        if (z < 0 && Math.cos(middle) < 0.4) b.quad([at(i, 1)[0], 0.1, at(i, 1)[2]], [at(i + 1, 1)[0], 0.1, at(i + 1, 1)[2]], at(i + 1, 1), at(i, 1), cloth[(i + 1) % 2])
      }
      b.column(x, h - 0.1, z, 0.05, 0.04, 0.7, 5, wood)
      b.tri([x, h + 0.58, z], [x, h + 0.26, z], [x + 0.6, h + 0.42, z + 0.1], gilt)
    }
    for (const s of [-1, 1]) b.column(0.2 + s * 1, 0.1, 1.5, 0.05, 0.05, 1.25, 5, wood)
    b.box(0.2, 0.14, 1.1, 2.3, 0.06, 1.8, '#b03f3a')
    b.box(0.2, 0.17, 1.1, 1.7, 0.05, 1.25, gilt)
    b.box(0.2, 0.19, 1.1, 1.3, 0.05, 0.9, teal)
    for (const [x, z, c] of [[-0.35, 0.7, '#c94f3d'], [0.8, 0.8, '#d99a2b'], [0.15, 0.45, '#7a4f94']] as const) b.blob(x, 0.32, z, 0.26, 0.15, 0.24, 7, c, () => 0.5)
    jar(b, 2.2, 1.2, 0.9, '#c4623c', 0.1)
    b.box(-2.1, 0.42, 1.5, 0.8, 0.62, 0.6, wood)
    b.box(-2.1, 0.76, 1.5, 0.86, 0.1, 0.66, gilt)
    lantern(b, light, -0.78, 1.0, 1.55)
  } else if (kind === 'sunHall') {
    walls(b, 0, 0.1, -0.7, 7.4, 3.3, 5.4, clay[2])
    walls(b, 0, 3.5, -1, 4.8, 2.1, 4, clay[0])
    dome(b, 0, 5.8, -1, 2, 18, teal, gilt, 1.1)
    for (const s of [-1, 1]) {
      walls(b, s * 3.7, 0.1, 1.3, 1.7, 4.8, 1.7, clay[1], 0.1)
      dome(b, s * 3.7, 5.1, 1.3, 0.86, 12, '#c4553c')
      dome(b, s * 2.9, 3.6, -2.4, 0.9, 12, teal)
      lattice(b, light, s * 3.7, 3.2, 2.12, 0.66, 1.2)
      lattice(b, light, s * 2.15, 1.9, 1.96, 0.8, 1.3)
      b.column(s * 1.35, 0.1, 2.5, 0.24, 0.2, 2.9, 9, plaster)
      b.column(s * 1.35, 3, 2.5, 0.22, 0.36, 0.3, 9, gilt)
      b.box(s * 2.5, 2.3, 2.2, 0.8, 2.6, 0.08, '#b03f3a')
      b.box(s * 2.5, 2.5, 2.26, 0.44, 0.44, 0.06, gilt, Math.PI / 4)
      smallPalm(b, s * 2.5, 3.2, 1.5, 0.1, s * 0.1)
    }
    b.box(0, 3.45, 2.35, 3.6, 0.4, 1.1, plaster)
    arch(b, light, 0, 0.1, 2.02, 0.98, gilt, lit, true)
    b.box(0, 1.2, 2.16, 0.14, 2.1, 0.12, wood)
    // A smaller sibling of the great ring crowns the gate.
    for (let i = 0; i < 16; i++) {
      const a = i * tau / 16, c = (i + 1) * tau / 16, at = (t: number, r: number, z: number): Point => [r * Math.sin(t), 4.75 + r * Math.cos(t), z]
      for (const z of [2.05, 2.35]) b.quad(at(a, 0.62, z), at(c, 0.62, z), at(c, 0.95, z), at(a, 0.95, z), i % 2 ? gilt : '#e8a93c')
      b.quad(at(a, 0.95, 2.05), at(c, 0.95, 2.05), at(c, 0.95, 2.35), at(a, 0.95, 2.35), shade)
      if (i % 2) b.tri(at(a - 0.1, 0.92, 2.2), at(a + 0.1, 0.92, 2.2), at(a, 1.35, 2.2), gilt)
    }
    light.blob(0, 4.75, 2.2, 0.36, 0.36, 0.24, 8, '#ffb02e', () => 0.5)
    for (let i = 0; i < 3; i++) b.box(0, 0.12 + 0.07 * i, 3.6 - i * 0.36, 4.2 - i * 0.5, 0.16 + 0.14 * i, 0.4, '#f3d9ad')
  } else if (kind === 'bazaar') {
    walls(b, 0, 0.1, -2, 7.2, 2.7, 1.7, clay[1])
    for (const [i, x] of [-2.5, 0, 2.5].entries()) {
      canopy(b, x, 2.75, -1.1, 2.3, 2.3, 0.6, cloths[(i + v) % 5])
      b.box(x, 0.55, 0.2, 1.9, 0.9, 0.7, wood)
      b.box(x, 1.03, 0.2, 2.05, 0.1, 0.86, plaster)
      arch(b, light, x, 0.1, -1.18, 0.46, shade, i === 1 ? lit : night, i === 1)
    }
    // Spices in cones, bolts of cloth and glazed jars.
    for (const [i, c] of ['#e0632b', '#e8b52c', '#9c3b33', '#7f9b3a'].entries()) {
      b.column(-3.15 + i * 0.44, 1.08, 0.2, 0.2, 0.2, 0.1, 8, wood)
      b.column(-3.15 + i * 0.44, 1.18, 0.2, 0.18, 0, 0.32, 8, c)
    }
    for (let i = 0; i < 5; i++) b.box(-0.7 + i * 0.35, 1.2, 0.2, 0.26, 0.26, 0.7, cloths[i][0])
    for (let i = 0; i < 4; i++) jar(b, 1.8 + i * 0.46, 0.2, 0.52, [teal, '#c4623c', '#3f6fa8', gilt][i], 1.08)
    for (const [x, z, c] of [[-3.3, 2, '#b03f3a'], [3.2, 2.1, teal]] as const) {
      b.box(x, 0.14, z, 1.2, 0.05, 1.4, c)
      b.box(x, 0.17, z, 0.8, 0.05, 1, gilt)
    }
    for (const x of [-1.25, 1.25]) lantern(b, light, x, 1.95, 1.1)
    jar(b, -1.7, 2.2, 1, '#c4623c', 0.1)
    dome(b, 0, 3, -2, 0.8, 12, roof)
    for (const s of [-1, 1]) dome(b, s * 2.5, 3, -2, 0.55, 10, roof)
  } else if (kind === 'camelYard') {
    walls(b, -1.9, 0.1, -1.9, 3.2, 2.3, 2, clay[3])
    arch(b, light, -1.9, 0.1, -0.86, 0.56, shade, night)
    canopy(b, 1.7, 2.6, -2.8, 3.6, 2.6, 0.5, cloth)
    for (const [x, z, w, d] of [[0, -3, 7.3, 0.22], [-3.6, 0, 0.22, 6], [3.6, 0, 0.22, 6], [-2.45, 3, 2.4, 0.22], [2.45, 3, 2.4, 0.22]]) {
      b.box(x, 0.45, z, w, 0.7, d, clay[0])
      b.box(x, 0.85, z, w + 0.06, 0.12, d + 0.08, plaster)
    }
    for (const s of [-1, 1]) {
      b.column(s * 1.3, 0.1, 3, 0.2, 0.17, 1.7, 7, clay[1])
      light.column(s * 1.3, 1.8, 3, 0.15, 0.12, 0.3, 6, '#ffb545')
    }
    restingCamel(b, 1.2, -1.2, 0.5, '#cf9a5f')
    restingCamel(b, 2.6, -1.6, -0.3, '#e2b57d')
    restingCamel(b, -1.9, 1, 1.2, '#b98350')
    // The trough and the hay.
    b.box(1.6, 0.36, 1.5, 1.9, 0.5, 0.62, wood)
    b.box(1.6, 0.58, 1.5, 1.66, 0.08, 0.42, '#3fb0bd')
    for (const [x, y] of [[-3, 0.36], [-2.5, 0.36], [-2.75, 0.8]]) b.box(x, y, 2.2, 0.48, 0.44, 0.8, gilt)
  } else if (kind === 'dateGarden') {
    b.box(0, 0.2, 0, 6.2, 0.24, 5.2, '#8a5a38')
    // Water runs in a cross between four beds.
    b.box(0, 0.33, 0, 6.2, 0.05, 0.5, '#3fb0bd')
    b.box(0, 0.335, -0.3, 0.5, 0.05, 4.6, '#3fb0bd')
    for (const s of [-1, 1]) {
      b.box(0, 0.34, s * 0.36, 6.2, 0.14, 0.16, plaster)
      b.box(s * 0.36, 0.345, -0.3, 0.16, 0.14, 4.6, plaster)
    }
    for (const [i, [x, z]] of [[-2.2, -1.6], [2.1, -1.7], [-2.1, 1.5], [2.2, 1.6], [-0.95, -2.1], [0.95, 2]].entries()) smallPalm(b, x, z, 2.7 + (i % 3) * 0.5, 0.2, i % 2 ? 0.25 : -0.25)
    for (let i = 0; i < 26; i++) {
      const x = (rand() - 0.5) * 5.4, z = (rand() - 0.5) * 4.4
      if (Math.abs(x) < 0.7 || Math.abs(z) < 0.7) continue
      b.blob(x, 0.42, z, 0.24, 0.24, 0.24, 6, i % 3 ? '#7cab43' : '#e06c4a', rand)
    }
    b.column(0, 0.2, 0, 0.95, 0.9, 0.42, 12, plaster)
    b.column(0, 0.62, 0, 0.72, 0.72, 0.03, 12, '#5ad0d4')
    for (const [x, z] of [[1.4, 2.3], [1.9, 2.35]]) {
      b.column(x, 0.3, z, 0.22, 0.27, 0.3, 8, wood)
      b.blob(x, 0.64, z, 0.22, 0.15, 0.22, 7, '#b5522a', rand)
    }
  } else if (kind === 'glassHouse') {
    walls(b, -0.8, 0.1, -0.5, 4, 2.6, 3.8, clay[1])
    dome(b, -0.8, 2.8, -0.6, 1.35, 14, '#7fcfc0', gilt)
    // The furnace, a beehive of brick with a tall flue.
    b.column(1.95, 0.1, -0.7, 1.35, 1.2, 1.3, 12, '#b9673f')
    dome(b, 1.95, 1.4, -0.7, 1.2, 12, '#a9563a', '#6d3a2c')
    b.column(1.95, 2.6, -1, 0.44, 0.34, 3.2, 8, '#8c4a33')
    b.column(1.95, 5.8, -1, 0.48, 0.48, 0.22, 8, plaster)
    arch(b, light, 1.95, 0.1, 0.56, 0.52, '#6d3a2c', '#ff7a1f', true)
    light.blob(1.95, 0.32, 0.66, 0.4, 0.26, 0.2, 7, '#ffd34d', rand)
    arch(b, light, -0.8, 0.1, 1.42, 0.6, shade, night)
    for (const x of [-2.1, 0.5]) lattice(b, light, x, 1.55, 1.36, 0.6, 0.9)
    // Finished glass stands on a shelf in the sun.
    b.box(-1.5, 0.75, 2.2, 2.2, 0.1, 0.6, wood)
    for (const s of [-1, 1]) b.box(-1.5 + s * 0.95, 0.42, 2.2, 0.12, 0.62, 0.5, wood)
    for (const [i, c] of ['#58d2c4', '#ffb545', '#e06c8a', '#6fa8e8', '#9adf7a'].entries()) {
      const x = -2.35 + i * 0.43
      light.column(x, 0.8, 2.2, 0.13, 0.15, 0.3 + 0.1 * (i % 2), 7, c)
      light.column(x, 1.1 + 0.1 * (i % 2), 2.2, 0.07, 0.09, 0.2, 7, c)
    }
    b.box(1.5, 0.3, 2.1, 1.1, 0.4, 0.8, wood)
    b.blob(1.5, 0.54, 2.1, 0.5, 0.18, 0.34, 8, plaster, rand)
  } else if (kind === 'amberMine') {
    for (const [x, z, w, h] of [[-2, -1.4, 1.5, 2.9], [0, -1.7, 1.9, 4.1], [2, -1.4, 1.5, 3.2], [-1, -0.9, 1.3, 2.7], [1.1, -0.9, 1.3, 2.9]])
      b.blob(x, 0.2, z, w, h, 1.15, 9, ['#c06a45', '#b45a3c', '#d58b58'][Math.floor(rand() * 3)], rand)
    arch(b, light, 0, 0.1, 0.35, 0.95, wood, night)
    for (const s of [-1, 1]) {
      b.box(s * 1.42, 1.35, 0.7, 0.3, 2.6, 0.36, wood)
      for (let i = 0; i < 3; i++) light.column(s * (1.9 + rand() * 0.6), 0.5 + i * 0.75, 0.25 - i * 0.12, 0.24, 0, 0.85, 6, i % 2 ? '#ffc45a' : '#f08c22', s * 0.35, 0.25)
    }
    b.box(0, 2.72, 0.7, 3.5, 0.34, 0.46, wood)
    b.box(0, 2.78, 0.96, 0.7, 0.7, 0.12, gilt, Math.PI / 4)
    // A hoist lifts baskets of amber out of the shaft.
    b.box(2.35, 1.5, 1.4, 0.18, 2.8, 0.18, wood)
    b.box(1.85, 2.85, 1.4, 1.5, 0.16, 0.16, wood)
    b.box(1.25, 2.25, 1.4, 0.04, 1.1, 0.04, plaster)
    b.column(1.25, 1.35, 1.4, 0.26, 0.36, 0.36, 8, wood)
    light.blob(1.25, 1.74, 1.4, 0.28, 0.17, 0.28, 6, '#ffb02e', rand)
    for (const [x, z] of [[-2.2, 1.6], [-1.6, 1.95], [-2, 2.1]]) light.blob(x, 0.28, z, 0.32, 0.26, 0.3, 6, '#f5a02c', rand)
    b.box(-2.7, 0.5, 1.9, 0.12, 1, 0.12, wood, 0.4)
  } else if (kind === 'wellHouse') {
    // A tiled basin under a dome on four pillars.
    b.column(0, 0.1, 0, 1.75, 1.7, 0.62, 16, plaster)
    b.column(0, 0.72, 0, 1.5, 1.5, 0.03, 16, '#38b2c2')
    for (let i = 0; i < 16; i++) b.box(1.72 * Math.sin((i + 0.5) * tau / 16), 0.42, 1.72 * Math.cos((i + 0.5) * tau / 16), 0.34, 0.34, 0.08, i % 2 ? teal : '#3f6fa8', Math.PI / 4, (i + 0.5) * tau / 16)
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      b.column(x * 1.72, 0.1, z * 1.72, 0.24, 0.18, 2.5, 8, clay[2])
      b.column(x * 1.72, 2.6, z * 1.72, 0.2, 0.34, 0.24, 8, gilt)
    }
    b.box(0, 2.98, 0, 4.1, 0.34, 4.1, clay[0])
    b.box(0, 3.2, 0, 4.3, 0.14, 4.3, plaster)
    dome(b, 0, 3.26, 0, 1.55, 16, roof === teal ? '#3f6fa8' : roof)
    light.column(0, 0.74, 0, 0.3, 0.2, 0.8, 8, '#8ff0f0')
    light.column(0, 1.54, 0, 0.2, 0, 0.4, 8, '#d6ffff')
    jar(b, 1.9, 0, 0.8, '#c4623c', 0.1)
  } else if (kind === 'spearHall') {
    walls(b, 0, 0.1, -1, 5.8, 3, 3.4, clay[3])
    walls(b, 0, 3.2, -1.3, 3, 1.3, 2.4, clay[1])
    for (const s of [-1, 1]) {
      walls(b, s * 2.75, 0.1, 0.7, 1.1, 3.9, 1.1, clay[1], 0.08)
      b.column(s * 2.75, 4.2, 0.7, 0.78, 0, 1.1, 4, '#c4553c')
      b.box(s * 1.6, 1.9, 0.78, 0.8, 1.9, 0.08, '#b03f3a')
      b.box(s * 1.6, 2, 0.85, 0.42, 0.42, 0.06, gilt, Math.PI / 4)
      // Racks of spears flank the yard.
      b.box(s * 2.7, 0.75, 2.1, 0.14, 0.14, 1.3, wood)
      for (let i = 0; i < 4; i++) {
        b.column(s * 2.7, 0.1, 1.6 + i * 0.32, 0.04, 0.04, 2, 5, wood, -s * 0.12)
        b.column(s * 2.58, 2.1, 1.6 + i * 0.32, 0.1, 0, 0.42, 4, '#d8dde0')
      }
      light.column(s * 2.75, 2.7, 1.28, 0.14, 0.14, 0.5, 6, '#ffb545')
    }
    arch(b, light, 0, 0.1, 0.72, 0.74, shade, night)
    // Two crossed blades over the door.
    for (const s of [-1, 1]) b.box(s * 0.1, 3.75, -0.02, 0.18, 1.7, 0.1, '#d8dde0', s * 0.8)
    b.column(0, 3.6, 0.02, 0.3, 0.3, 0.28, 8, gilt)
    b.box(0, 0.13, 1.9, 3.4, 0.05, 1.5, '#d9b483')
  } else if (kind === 'mirrorTower') {
    walls(b, 0, 0.1, 0, 3.7, 2.2, 3.7, clay[3], 0.2)
    b.column(0, 2.2, 0, 1.55, 1.2, 3, 10, clay[0])
    for (const y of [2.5, 4.6]) b.column(0, y, 0, 1.64 - (y - 2.5) * 0.12, 1.6 - (y - 2.5) * 0.12, 0.24, 10, teal)
    b.column(0, 5.1, 0, 1.25, 1.95, 0.6, 10, clay[1])
    b.column(0, 5.7, 0, 1.95, 1.95, 0.2, 10, plaster)
    arch(b, light, 0, 0.1, 1.84, 0.66, shade, night)
    for (const a of [0, tau / 3, -tau / 3]) light.box(1.36 * Math.sin(a), 3.6, 1.36 * Math.cos(a), 0.3, 0.9, 0.16, lit, 0, a)
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.column(x * 1.55, 2.3, z * 1.55, 0.3, 0, 0.8, 4, gilt)
  }
  const shell = b.geometry(), glow = light !== b && light.positions.length ? light.geometry() : null
  return armed && kind === 'mirrorTower' ? withMirror(shell, glow) : { shell, glow }
}
// In pictures and previews the mirror belongs to the tower.
function withMirror(shell: Parts['shell'], glow: Parts['glow']): Parts {
  const mirror = mirrorModel(), join = (a: Parts['shell'], ...more: Parts['shell'][]) => {
    for (const name of ['position', 'color', 'normal', 'grain']) {
      const all = [a, ...more].map(g => g.getAttribute(name)), data = new (all[0].array.constructor as typeof Float32Array)(all.reduce((n, x) => n + x.array.length, 0))
      let at = 0
      for (const x of all) {
        data.set(x.array as Float32Array, at)
        at += x.array.length
      }
      a.setAttribute(name, new (all[0].constructor as new (data: Float32Array, size: number) => typeof all[0])(data, all[0].itemSize))
    }
    for (const g of more) g.dispose()
    return a
  }
  return glow ? { shell: join(shell, mirror.shell), glow: join(glow, mirror.glow) } : { shell: join(shell, mirror.shell, mirror.glow), glow }
}
