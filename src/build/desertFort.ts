import { height, random } from '../world/field.ts'
import { Batch, tau, type Point } from '../world/geometry.ts'
import { banner, madder, clay, gilt, night, plaster, shade, teal, wood } from './desertModels.ts'
import { platform } from './goronFort.ts'
import { arch } from './goronModels.ts'
import { footprint, transform, type Structure } from './planning.ts'

// Walls, towers and gates share the rules and measures of the other maps, but are built of
// sun-dried brick with a band of glazed tiles, and set with pieces of amber.
const amber = '#ffb02e', brick = ['#dfaf83', '#dcab81', '#e7bf91', '#d29a73']
type Parts = { shell: ReturnType<Batch['geometry']>; glow: ReturnType<Batch['geometry']> | null }
const lamp = (b: Batch, single: boolean) => single ? b : new Batch()
const finish = (b: Batch, light: Batch): Parts => ({ shell: b.geometry(), glow: light !== b && light.positions.length ? light.geometry() : null })

// The wall follows the ground. Its foot is wider than its top, as clay walls have to be.
export function sunWall(item: Structure, single = false): Parts {
  const { width } = footprint(item), b = new Batch(), light = lamp(b, single)
  const n = Math.max(1, Math.round(width / 1.1)), step = width / n
  // Keep the pattern of a wall in place while its other end is being drawn.
  const start = transform(item, item.rotation, -width / 2, 0), rand = random(Math.floor(Math.abs(start.x * 97 + start.z * 31)) + 11)
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * step - width / 2, p = transform(item, item.rotation, x, 0), y = height(p.x, p.z) - 0.1
    const [l, r] = [x - step / 2, x + step / 2], color = brick[Math.floor(rand() * 4)]
    for (const s of [-1, 1]) {
      b.quad([l, y - 1.5, s * 0.62], [r, y - 1.5, s * 0.62], [r, y + 1.75, s * 0.44], [l, y + 1.75, s * 0.44], color)
      b.quad([l, y + 1.75, s * 0.44], [r, y + 1.75, s * 0.44], [r, y + 2.2, s * 0.42], [l, y + 2.2, s * 0.42], clay[2])
    }
    for (const [u, s] of [[l, -1], [r, 1]]) b.quad([u, y - 1.5, -0.62], [u, y - 1.5, 0.62], [u, y + 2.2, 0.42], [u, y + 2.2, -0.42], s > 0 ? brick[1] : brick[3])
    for (const s of [-1, 1]) {
      b.box(x, y + 1.72, s * 0.46, step, 0.29, 0.1, madder)
      b.tri([l, y + 1.87, s * 0.52], [r, y + 1.87, s * 0.52], [x, y + 1.58, s * 0.52], plaster)
    }
    b.box(x, y + 2.26, 0, step, 0.14, 1.02, plaster)
    // Stepped merlons in pairs, every other one a little taller.
    const w = Math.min(0.62, step * 0.62), tall = 0.5 + 0.12 * (i % 2)
    b.box(x, y + 2.33 + tall / 2, 0, w, tall, 0.62, clay[i % 3])
    b.box(x, y + 2.43 + tall, 0, w * 0.65, 0.2, 0.58, plaster)
    if (i % 4 === 2) for (const s of [-1, 1]) {
      b.box(x, y + 1, s * 0.52, 0.56, 0.56, 0.12, shade, Math.PI / 4)
      light.box(x, y + 1, s * 0.59, 0.32, 0.32, 0.08, amber, Math.PI / 4)
    }
  }
  return finish(b, light)
}

export function sunTower(single = false): Parts {
  const b = new Batch(), light = lamp(b, single), n = 12
  b.column(0, -2.9, 0, 1.85, 1.6, 3.2, n, brick[3])
  // Courses of brick narrow upwards to the platform.
  for (let i = 0; i < 6; i++) for (let k = 0; k < n; k++) {
    const r = 1.52 - i * 0.06, at = (j: number, radius: number, y: number): Point => [radius * Math.sin(j * tau / n), y, radius * Math.cos(j * tau / n)]
    b.quad(at(k, r, 0.3 + i * 0.7), at(k + 1, r, 0.3 + i * 0.7), at(k + 1, r - 0.06, 0.98 + i * 0.7), at(k, r - 0.06, 0.98 + i * 0.7), [...brick, clay[2]][(k * 2 + i * 3) % 5])
  }
  for (const y of [1.6, 3.7]) b.column(0, y, 0, 1.5 - y * 0.075, 1.48 - y * 0.075, 0.26, n, teal)
  b.column(0, 4.4, 0, 1.12, 1.7, 0.52, n, clay[1])
  b.column(0, 4.92, 0, 1.76, 1.76, 0.13, n, plaster)
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * tau / 8, x = 1.5 * Math.sin(a), z = 1.5 * Math.cos(a)
    b.box(x, platform + 0.28, z, 0.62, 0.56, 0.3, clay[i % 3], 0, a)
    b.column(x, platform + 0.56, z, 0.28, 0, 0.26, 6, clay[i % 3])
  }
  arch(b, light, 0, 0.1, 1.38, 0.58, shade, night)
  for (const a of [0, 2.2, 4.1]) {
    b.box(1.26 * Math.sin(a), 3, 1.26 * Math.cos(a), 0.46, 0.92, 0.16, wood, 0, a)
    light.box(1.33 * Math.sin(a), 3, 1.33 * Math.cos(a), 0.24, 0.66, 0.12, '#ffc861', 0, a)
  }
  for (const s of [-1, 1]) banner(b, 0, 4.86, s * 1.65, 1.14, 1.88, madder, s)
  // A cloth on four poles shades the lookout, under a lantern of amber.
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.column(x * 0.98, platform, z * 0.98, 0.07, 0.06, 2.3, 6, wood)
  for (let i = 0; i < 4; i++) {
    const at = (k: number): Point => [1.75 * Math.sin((k + 0.5) * tau / 4), platform + 2.2, 1.75 * Math.cos((k + 0.5) * tau / 4)]
    b.tri(at(i), at(i + 1), [0, platform + 3.15, 0], i % 2 ? madder : '#d65537')
  }
  light.column(0, platform + 3.1, 0, 0.14, 0.26, 0.28, 6, amber)
  light.column(0, platform + 3.38, 0, 0.26, 0, 0.36, 6, '#ffd77a')
  return finish(b, light)
}

export function sunGate(single = false): Parts {
  const b = new Batch(), light = lamp(b, single)
  for (const s of [-1, 1]) {
    const x = s * 1.74
    b.box(x, -1.3, 0, 1.14, 3.2, 1.76, brick[3])
    for (let i = 0; i < 6; i++) b.box(x, 0.58 + i * 0.6, 0, 1.08 - i * 0.015, 0.58, 1.64 - i * 0.03, [...brick, clay[2]][(i * 2 + (s > 0 ? 1 : 0)) % 5])
    b.box(x, 1.42, 0, 1.13, 0.24, 1.7, teal)
    b.box(x, 3.95, 0, 1.22, 0.2, 1.78, plaster)
    b.box(x, 4.35, 0, 1.04, 0.6, 1.46, clay[1])
    b.box(x, 4.75, 0, 0.76, 0.2, 1.12, plaster)
    b.column(x, 4.85, 0, 0.29, 0, 0.68, 4, gilt)
    for (const z of [-1, 1]) {
      banner(b, x, 4.05, z * 0.9, 0.91, 1.29, madder, z)
      b.box(x, 2.5, z * 0.83, 0.62, 0.62, 0.12, shade, Math.PI / 4)
      light.box(x, 2.5, z * 0.9, 0.36, 0.36, 0.08, amber, Math.PI / 4)
    }
  }
  // A pointed arch over the road.
  for (const z of [-0.62, 0.62]) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const at = (k: number): [number, number] => [s * 1.22 * Math.cos(k * Math.PI / 10), 2.62 + 1 * Math.sin(k * Math.PI / 10) ** 0.9]
    const [a, c] = [at(i), at(i + 1)]
    b.quad([a[0], a[1], z], [c[0], c[1], z], [c[0], 4.05, z], [a[0], 4.05, z], clay[(i + 1) % 5])
    if (z > 0) b.quad([a[0], a[1], -0.62], [c[0], c[1], -0.62], [c[0], c[1], 0.62], [a[0], a[1], 0.62], shade)
  }
  b.box(0, 4.16, 0, 2.5, 0.24, 1.42, plaster)
  for (const x of [-0.8, 0, 0.8]) {
    b.box(x, 4.5, 0, 0.5, 0.46, 0.6, clay[x ? 0 : 2])
    b.column(x, 4.73, 0, 0.27, 0, 0.3, 6, clay[x ? 0 : 2])
  }
  // A small sun over the keystone on both sides.
  for (const z of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const a = i * tau / 8, at = (t: number, r: number): Point => [r * Math.sin(t), 3.88 + r * Math.cos(t), z * 0.72]
      b.tri(at(a - 0.3, 0.26), at(a + 0.3, 0.26), at(a, 0.6), gilt)
    }
    light.blob(0, 3.88, z * 0.74, 0.26, 0.26, 0.12, 8, amber, () => 0.5)
  }
  return finish(b, light)
}

export function sunGrille() {
  const b = new Batch()
  for (let i = -3; i <= 3; i++) {
    b.box(i * 0.36, 1.55, 0, 0.13, 3.1, 0.13, i % 2 ? '#8a5632' : wood)
    b.column(i * 0.36, 0.02, 0, 0.09, 0, -0.26, 5, gilt)
  }
  for (const y of [0.45, 1.35, 2.25, 2.95]) b.box(0, y, 0, 2.4, 0.13, 0.18, '#a2683d')
  for (const x of [-0.72, 0, 0.72]) for (const y of [0.45, 1.35, 2.25]) b.box(x, y, 0, 0.17, 0.17, 0.25, gilt, Math.PI / 4)
  return b.geometry()
}
