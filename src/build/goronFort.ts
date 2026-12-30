import { height, random } from '../world/field.ts'
import { Batch, tau, type Point } from '../world/geometry.ts'
import { arch } from './goronModels.ts'
import { footprint, transform, type Structure } from './planning.ts'

// Walls, towers and gates share Hyrule's rules and measures, but are built of basalt
// and red rock, with iron bands, tusks and runes that glow like embers.
const basalt = ['#5b4a55', '#685561', '#4e404b', '#74606a'], red = ['#a9523f', '#94483a', '#b75f48', '#863f36']
const iron = '#3b3039', bone = '#f3e0c0', cap = '#8d7780', ember = '#ffb12e'
type Parts = { shell: ReturnType<Batch['geometry']>; glow: ReturnType<Batch['geometry']> | null }
// A preview has a single material, so there the runes belong to the stone.
function finish(b: Batch, light: Batch): Parts {
  return { shell: b.geometry(), glow: light !== b && light.positions.length ? light.geometry() : null }
}
const lamp = (b: Batch, single: boolean) => single ? b : new Batch()

function tusk(b: Batch, x: number, y: number, z: number, lean: number, size: number) {
  b.column(x, y, z, 0.24 * size, 0.17 * size, 0.85 * size, 7, bone, lean * 0.5 * size)
  b.column(x + lean * 0.5 * size, y + 0.85 * size, z, 0.17 * size, 0, 0.95 * size, 7, '#fff2d6', lean * 0.12 * size)
}

// The wall follows the ground. Its foot reaches deep enough to close the steps on a slope.
export function fortWall(item: Structure, single = false): Parts {
  const { width } = footprint(item), b = new Batch(), light = lamp(b, single)
  const n = Math.max(1, Math.round(width / 1.1)), step = width / n
  // Keep the pattern of a wall in place while its other end is being drawn.
  const start = transform(item, item.rotation, -width / 2, 0), rand = random(Math.floor(Math.abs(start.x * 97 + start.z * 31)) + 5)
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * step - width / 2, p = transform(item, item.rotation, x, 0), y = height(p.x, p.z) - 0.1
    b.box(x, y - 0.35, 0, step, 2.1, 1.12, basalt[2])
    for (const [row, depth] of [1.02, 0.96, 0.9].entries()) {
      const split = 0.35 + 0.3 * rand(), level = y + 0.96 + row * 0.55
      for (const [from, to] of [[0, split], [split, 1]])
        b.box(x + ((from + to) / 2 - 0.5) * step, level, 0, (to - from) * step - 0.03, 0.52, depth + 0.05 * rand(), red[Math.floor(rand() * 4)])
    }
    b.box(x, y + 2.4, 0, step, 0.16, 1.04, iron)
    // Six-sided merlons of different heights, like the pillars in the basalt forest.
    const tall = 0.5 + 0.3 * rand(), r = Math.min(0.42, step * 0.42)
    b.column(x, y + 2.46, 0, r, r * 0.92, tall, 6, basalt[i % 4])
    b.column(x, y + 2.46 + tall, 0, r * 0.86, r * 0.6, 0.12, 6, cap)
    if (i % 3 === 1) for (const s of [-1, 1]) {
      b.box(x, y + 1.5, s * 0.5, 0.62, 0.62, 0.1, iron, Math.PI / 4)
      light.box(x, y + 1.5, s * 0.56, 0.34, 0.34, 0.06, ember, Math.PI / 4)
    }
  }
  return finish(b, light)
}

export const platform = 5.05
export function fortTower(single = false): Parts {
  const b = new Batch(), light = lamp(b, single), rand = random(731)
  const ring = (y: number, r: number, h: number, top: number, colors: string[], blocks: number) => {
    for (let i = 0; i < blocks; i++) {
      const a = i * tau / blocks, c = (i + 0.96) * tau / blocks
      const at = (t: number, k: number, v: number): Point => [k * Math.sin(t), y + v, k * Math.cos(t)]
      const color = colors[Math.floor(rand() * colors.length)]
      b.quad(at(a, r, 0), at(c, r, 0), at(c, top, h), at(a, top, h), color)
    }
  }
  // A dark core shows in the joints between the blocks.
  b.column(0, -2.9, 0, 1.72, 1.62, 3.1, 10, basalt[2])
  b.column(0, 0.2, 0, 1.36, 1.12, 4.3, 12, '#2f262e')
  for (let i = 0; i < 6; i++) ring(0.2 + i * 0.7, 1.46 - i * 0.045, 0.67, 1.42 - i * 0.045, i < 2 ? basalt : red, 9)
  for (const y of [0.85, 2.95, 4.32]) b.column(0, y, 0, 1.52 - y * 0.05, 1.5 - y * 0.05, 0.17, 12, iron)
  b.column(0, 4.4, 0, 1.24, 1.74, 0.5, 10, basalt[1])
  b.column(0, 4.9, 0, 1.78, 1.78, 0.15, 10, cap)
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * tau / 8, tall = 0.55 + 0.22 * (i % 2)
    b.column(1.5 * Math.sin(a), platform, 1.5 * Math.cos(a), 0.31, 0.28, tall, 6, basalt[i % 4])
    b.column(1.5 * Math.sin(a), platform + tall, 1.5 * Math.cos(a), 0.27, 0.18, 0.1, 6, cap)
  }
  arch(b, light, 0, 0.1, 1.36, 0.62, '#66372d', '#2b1a26')
  for (const a of [0, 2.2, 4.1]) {
    const x = Math.sin(a), z = Math.cos(a)
    b.box(1.24 * x, 3.55, 1.24 * z, 0.5, 0.86, 0.14, iron, 0, a)
    light.box(1.3 * x, 3.55, 1.3 * z, 0.26, 0.6, 0.12, '#ffc24a', 0, a)
  }
  for (const s of [-1, 1]) tusk(b, s * 0.98, 4.2, 1.18, s * 0.75, 0.9)
  // The beacon can be seen across the whole map.
  b.column(-0.75, platform, -0.75, 0.2, 0.42, 0.95, 7, iron)
  light.column(-0.75, platform + 0.85, -0.75, 0.38, 0.3, 0.16, 8, '#ff6314')
  light.column(-0.75, platform + 0.98, -0.75, 0.33, 0, 1.15, 7, '#ff9d22')
  light.column(-0.68, platform + 0.98, -0.7, 0.18, 0, 0.7, 6, '#ffe27a')
  return finish(b, light)
}

export function fortGate(single = false): Parts {
  const b = new Batch(), light = lamp(b, single), rand = random(419)
  for (const s of [-1, 1]) {
    const x = s * 1.74
    b.box(x, -1.3, 0, 1.12, 3.2, 1.74, basalt[2])
    for (let i = 0; i < 5; i++) {
      const w = 1.06 - i * 0.02
      b.box(x, 0.62 + i * 0.68, 0, w, 0.65, 1.62 - i * 0.05 + 0.06 * rand(), i < 1 ? basalt[1] : red[(i + (s > 0 ? 2 : 0)) % 4])
    }
    for (const y of [0.34, 2.32]) b.box(x, y, 0, 1.16, 0.15, 1.74, iron)
    b.column(x, 3.68, 0, 0.72, 0.6, 0.62, 6, basalt[0])
    b.column(x, 4.3, 0, 0.6, 0.36, 0.2, 6, cap)
    for (const z of [-1, 1]) {
      tusk(b, x - s * 0.1, 2.55, z * 0.86, -s * 0.62, 1.15)
      b.box(x, 1.5, z * 0.84, 0.6, 0.6, 0.12, iron, Math.PI / 4)
      light.box(x, 1.5, z * 0.91, 0.34, 0.34, 0.08, ember, Math.PI / 4)
      b.column(x + s * 0.3, 3.78, z * 0.66, 0.13, 0.22, 0.34, 6, iron)
      light.column(x + s * 0.3, 4.08, z * 0.66, 0.18, 0, 0.5, 6, '#ff9d22')
    }
  }
  // Slabs across the opening, with the crest of the Gorons over the road.
  b.box(0, 3.62, 0, 2.6, 0.5, 1.3, basalt[0])
  b.box(0, 3.98, 0, 2.9, 0.24, 1.46, cap)
  b.box(0, 3.33, 0, 2.5, 0.14, 1.36, iron)
  for (const x of [-0.8, 0, 0.8]) b.column(x, 4.08, 0, 0.32, 0.27, x ? 0.42 : 0.62, 6, basalt[x ? 3 : 1])
  for (const z of [-1, 1]) {
    b.box(0, 3.78, z * 0.72, 1, 1, 0.2, iron, Math.PI / 4)
    light.box(0, 3.78, z * 0.84, 0.62, 0.62, 0.1, '#ffb30c', Math.PI / 4)
  }
  return finish(b, light)
}

// The grille slides up between the slabs when somebody comes along.
export const grilleTravel = 2.35
export function fortGrille() {
  const b = new Batch()
  for (let i = -3; i <= 3; i++) {
    b.box(i * 0.36, 1.62, 0, 0.12, 3.3, 0.12, i % 2 ? '#4a3c46' : iron)
    b.column(i * 0.36, 0.02, 0, 0.09, 0, -0.28, 5, '#75696a')
  }
  for (const y of [0.45, 1.35, 2.25, 3.05]) b.box(0, y, 0, 2.4, 0.14, 0.17, '#5a4852')
  for (const x of [-0.72, 0, 0.72]) for (const y of [0.45, 1.35, 2.25]) b.box(x, y, 0, 0.2, 0.2, 0.24, '#a98474', Math.PI / 4)
  return b.geometry()
}
