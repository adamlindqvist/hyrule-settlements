import { height, random } from '../world/field.ts'
import { Batch, outer, tau } from '../world/geometry.ts'
import { basalt, bone, brass, horn, pale, violet } from '../world/shadowLandModel.ts'
import { platform } from './goronFort.ts'
import { arch } from './goronModels.ts'
import { footprint, transform, type Structure } from './planning.ts'
import { coal, flag, lathe, plank, wood } from './shadowModels.ts'

// Walls, towers and gates share the rules and measures of the other maps. Black stone
// carries a crest of sharpened stakes and tusks, with violet runes.
type Parts = { shell: ReturnType<Batch['geometry']>; glow: ReturnType<Batch['geometry']> | null }
const lamp = (b: Batch, single: boolean) => single ? b : new Batch()
const finish = (b: Batch, light: Batch): Parts => ({ shell: b.geometry(), glow: light !== b && light.positions.length ? light.geometry() : null })

export function shadowWall(item: Structure, single = false): Parts {
  const { width } = footprint(item), b = new Batch(), light = lamp(b, single)
  const n = Math.max(1, Math.round(width / 1.1)), step = width / n
  // Keep the pattern of a wall in place while its other end is being drawn.
  const start = transform(item, item.rotation, -width / 2, 0), rand = random(Math.floor(Math.abs(start.x * 97 + start.z * 31)) + 17)
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * step - width / 2, p = transform(item, item.rotation, x, 0), y = height(p.x, p.z) - 0.1
    b.box(x, y - 0.35, 0, step, 2.1, 1.14, basalt[2])
    for (const [row, depth] of [1.04, 0.96, 0.88].entries()) {
      const split = 0.3 + 0.4 * rand()
      for (const [from, to] of [[0, split], [split, 1]])
        b.box(x + ((from + to) / 2 - 0.5) * step, y + 0.95 + row * 0.5, 0, (to - from) * step - 0.03, 0.47, depth + 0.05 * rand(), basalt[Math.floor(rand() * 4)])
    }
    b.box(x, y + 2.26, 0, step, 0.16, 1.06, wood)
    for (const u of [-0.25, 0.25]) {
      const tall = 0.5 + 0.2 * rand()
      b.column(x + u * step, y + 2.32, 0, 0.23, 0.2, tall, 6, plank[Math.floor(rand() * 3)])
      b.column(x + u * step, y + 2.32 + tall, 0, 0.2, 0, 0.3, 6, '#c7a083')
    }
    // Tusks point outwards on both sides, since nobody knows where trouble comes from.
    if (i % 2) for (const s of [-1, 1]) horn(b, [x, y + 1.55, s * 0.42], [x, y + 2.25, s * 0.86], [0, -0.16, s * 0.16], 0.13, bone, 5, 4)
    else if (i % 4 === 2) for (const s of [-1, 1]) {
      b.box(x, y + 1.35, s * 0.5, 0.56, 0.56, 0.12, coal, Math.PI / 4)
      light.box(x, y + 1.35, s * 0.57, 0.32, 0.32, 0.07, violet, Math.PI / 4)
    }
  }
  return finish(b, light)
}

export function shadowTower(single = false): Parts {
  const b = new Batch(), light = lamp(b, single)
  b.column(0, -2.9, 0, 1.85, 1.65, 3.1, 9, basalt[2])
  lathe(b, 0, 0.1, 0, [[1.62, 0], [1.4, 0.8], [1.3, 1.6], [1.2, 2.5], [1.12, 3.4], [1.12, 4.2], [1.74, 4.72]], 9, (i, j) => basalt[(i * 3 + j) % 4])
  for (const y of [1.7, 3.9]) b.column(0, y, 0, 1.36 - y * 0.045, 1.34 - y * 0.045, 0.16, 9, brass)
  b.column(0, 4.82, 0, 1.8, 1.8, platform - 4.82, 9, wood)
  for (let i = 0; i < 12; i++) {
    const p = outer(0, platform, 0, 1.58, (i + 0.5) * tau / 12), tall = 0.5 + 0.14 * (i % 3)
    b.column(...p, 0.22, 0.19, tall, 6, plank[i % 3])
    b.column(p[0], platform + tall, p[2], 0.19, 0, 0.28, 6, '#c7a083')
  }
  arch(b, light, 0, 0.1, 1.4, 0.58, bone[1], coal)
  for (const a of [0, 2.2, 4.1]) {
    const x = Math.sin(a), z = Math.cos(a)
    b.box(1.14 * x, 3, 1.14 * z, 0.46, 0.96, 0.16, coal, 0, a)
    light.box(1.22 * x, 3, 1.22 * z, 0.2, 0.7, 0.1, pale, 0, a)
  }
  for (const s of [-1, 1]) flag(b, 0, 4.66, s * 1.62, 1.05, 1.7)
  // Four claws shelter a violet fire over the lookout.
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * tau / 4
    horn(b, outer(0, platform, 0, 1.3, a), outer(0, platform + 3.6, 0, 0.42, a), outer(0, 0.3, 0, 0.5, a), 0.2, bone, 6, 8)
  }
  b.column(0, platform + 2.1, 0, 0.1, 0.48, 0.4, 7, brass)
  light.column(0, platform + 2.48, 0, 0.4, 0.28, 0.14, 7, violet)
  light.column(0, platform + 2.6, 0, 0.3, 0, 0.95, 6, pale)
  return finish(b, light)
}

export function shadowGate(single = false): Parts {
  const b = new Batch(), light = lamp(b, single)
  for (const s of [-1, 1]) {
    const x = s * 1.74
    b.box(x, -1.3, 0, 1.16, 3.2, 1.78, basalt[2])
    for (let i = 0; i < 6; i++) b.box(x, 0.58 + i * 0.6, 0, 1.08 - i * 0.02, 0.58, 1.66 - i * 0.04, basalt[(i * 2 + (s > 0 ? 1 : 0)) % 4])
    b.box(x, 3.95, 0, 1.2, 0.2, 1.74, brass)
    lathe(b, x, 4.05, 0, [[0.78, 0], [0.34, 0.75], [0, 1.5]], 6, i => i % 2 ? '#5b2447' : '#6e2c54')
    // Great tusks rise from the ground and meet above the road.
    for (const z of [-1, 1]) {
      horn(b, [s * 2.1, 0.1, z * 0.95], [s * 0.22, 4.85, z * 0.82], [s * 0.72, 0.9, z * 0.1], 0.3, bone, 7, 10)
      b.box(x, 2.35, z * 0.83, 0.58, 0.58, 0.12, coal, Math.PI / 4)
      light.box(x, 2.35, z * 0.9, 0.34, 0.34, 0.07, violet, Math.PI / 4)
    }
  }
  b.box(0, 3.72, 0, 2.5, 0.62, 1.3, basalt[1])
  b.box(0, 4.08, 0, 2.6, 0.14, 1.4, wood)
  for (const x of [-0.84, -0.42, 0, 0.42, 0.84]) {
    b.column(x, 4.12, 0, 0.18, 0, 0.62, 5, plank[Math.round(Math.abs(x) * 5) % 3])
    // Teeth hang down over anyone who walks through.
    for (const z of [-0.5, 0.5]) b.column(x, 3.44, z, 0.13, 0, -0.36, 5, bone[0])
  }
  for (const z of [-1, 1]) {
    for (const s of [-1, 1]) light.box(s * 0.4, 3.78, z * 0.68, 0.38, 0.19, 0.08, '#ffcf5a', s * 0.35)
    b.box(0, 3.58, z * 0.72, 0.34, 0.24, 0.16, bone[1])
  }
  return finish(b, light)
}

export function shadowGrille() {
  const b = new Batch()
  for (let i = -3; i <= 3; i++) {
    b.box(i * 0.36, 1.55, 0, 0.14, 3.1, 0.14, i % 2 ? '#5a4d6e' : coal)
    b.column(i * 0.36, 0.02, 0, 0.1, 0, -0.26, 5, brass)
  }
  for (const y of [0.45, 1.35, 2.25, 2.95]) b.box(0, y, 0, 2.4, 0.13, 0.19, '#4b3f5e')
  for (const x of [-0.72, 0, 0.72]) for (const y of [0.45, 1.35, 2.25]) b.column(x, y, 0.08, 0.1, 0, 0.01, 5, brass, 0, 0.3)
  return b.geometry()
}
