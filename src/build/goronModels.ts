import { BufferAttribute, BufferGeometry } from 'three'
import { Batch, type Point, tau } from '../world/geometry.ts'
import { random } from '../world/field.ts'
import { anvil, homes } from '../world/goronLayout.ts'
import { catalog, type GoronModel } from './planning.ts'

const wood = '#66372d', timber = '#a6603c', iron = '#453540', gold = '#ffb444'
const stone = ['#b95646', '#cb644c', '#9d4541', '#dc7955', '#ae5147']

export function arch(b: Batch, light: Batch, x: number, y: number, z: number, r: number, frame: string, inside: string, lit = false) {
  const panel = lit ? light : b
  const point = (i: number, radius: number, depth: number): Point => {
    const a = (i * Math.PI) / 6
    return [x + radius * Math.cos(a), y + 1.24 * r + radius * Math.sin(a), z + depth]
  }
  panel.box(x, y + 0.62 * r, z, 2 * r, 1.24 * r, 0.08, inside)
  for (let i = 0; i < 6; i++) {
    panel.tri([x, y + 1.24 * r, z + 0.04], point(i, r, 0.04), point(i + 1, r, 0.04), inside)
    const outer = 1.36 * r,
      d = (i % 2 ? 0.33 : 0.29) * r
    b.quad(point(i, r, d), point(i, outer, d), point(i + 1, outer, d), point(i + 1, r, d), frame)
    for (const w of [outer, r])
      b.quad(point(i, w, -0.32), point(i + 1, w, -0.32), point(i + 1, w, d), point(i, w, d), frame)
  }
  for (const s of [-1, 1]) b.box(x + s * 1.18 * r, y + 0.62 * r, z, 0.36 * r, 1.24 * r, r * 0.64, frame)
}

// The gun on the tower turns on its own once the tower is built.
function cannon(b: Batch) {
  b.box(0, 5.95, -0.1, 1.3, 0.8, 1.7, wood)
  // The barrel tilts towards the mountain pass.
  for (const [z, y, r] of [[-0.9, 6.35, 0.62], [-0.2, 6.6, 0.6], [0.5, 6.85, 0.55], [1.2, 7.1, 0.5], [1.9, 7.35, 0.52]])
    b.blob(0, y, z, r, r, 0.52, 10, iron, () => 0.5)
  b.blob(0, 7.44, 2.25, 0.62, 0.62, 0.2, 10, gold, () => 0.5)
}
export function cannonModel() {
  const b = new Batch()
  cannon(b)
  return b.geometry().scale(scale, scale, scale)
}
export function cannonball() {
  const b = new Batch()
  b.blob(0, 0, 0, 0.36, 0.36, 0.36, 10, '#2c2128', () => 0.5)
  return b.geometry()
}

// Each model faces +Z. The same geometry is used in previews and the tray.
export function goronBuilding(kind: GoronModel, variant?: number, embedded = false, armed = true) {
  const b = new Batch(), light = variant === undefined ? b : new Batch()
  const rand = random(407)
  function awning(x: number, y: number, z: number, w: number, color: string) {
    for (const s of [-1, 1]) {
      b.column(x + s * w, y, z + 1.46, 0.105, 0.105, 3.32, 6, wood)
      b.column(x + s * w, y + 2.98, z + 1.46, 0.13, 0.13, 0.18, 6, gold)
    }
    for (let i = 0; i < 5; i++) {
      const u = x + w * (i * 0.4 - 1),
        v = u + w * 0.4
      const cloth = i === 1 || i === 3 ? '#ffda93' : color
      b.quad([u, y + 3.99, z - 0.18], [v, y + 3.99, z - 0.18], [v, y + 3.3, z + 1.6], [u, y + 3.3, z + 1.6], cloth)
      b.tri([u, y + 3.3, z + 1.6], [v, y + 3.3, z + 1.6], [(u + v) / 2, y + 2.92, z + 1.65], cloth)
    }
  }
  function house(x: number, y: number, z: number, color: string, shop = false) {
    // Faceted stone hoods with a recessed, flat face for the doors and windows.
    const depth = embedded ? [0, 0.65, 2.09] : [0, 1.7, 4.3]
    const profile = embedded ? [0.86, 0.88, 0.54] : [0.86, 1, 0.74]
    const edge = [
      [-3.85, 0],
      [-3.61, 2.44],
      [-2.25, 4.36],
      [-0.5, 5.17],
      [1.41, 4.87],
      [3.1, 3.54],
      [3.72, 1.3],
      [3.75, 0],
    ]
    for (let i = 1; i < edge.length; i++) {
      const p = ([u, v]: number[], layer: number): Point => [
        x + u * [0.8, 1, 0.82][layer],
        y + v * profile[layer],
        z - depth[layer],
      ]
      const a = edge[i - 1],
        c = edge[i]
      b.tri([x, y, z], p(a, 0), p(c, 0), '#bd5d4c')
      for (let k = 0; k < 2; k++) b.quad(p(a, k), p(c, k), p(c, k + 1), p(a, k + 1), stone[(i + k) % 5])
      b.tri([x, y, z - depth[2]], p(a, 2), p(c, 2), '#a45247')
    }
    arch(b, light, x, y, z + 0.06, 1.14, '#774039', '#361f2b')
    awning(x, y, z, shop ? 2.65 : 1.65, color)
    if (shop) {
      light.column(x, y + 0.35, z + 0.25, 0.95, 0.79, 0.22, 8, '#ff6314')
      for (let i = -1; i <= 1; i++)
        light.blob(x + i * 0.45, y + 0.7, z + 0.56, 0.43, 0.6 - Math.abs(i) * 0.22, 0.48, 6, '#ffcf24', rand)
      b.column(x, y, z + 0.46, 1.23, 1.3, 0.48, 9, iron)
      b.column(x + 1.45, y + 3, z - 1.6, 0.65, 0.52, 3.2, 6, iron)
      b.column(x + 1.45, y + 6, z - 1.6, 0.65, 0.65, 0.34, 6, '#744a42')
    } else {
      for (const s of [-1, 1]) {
        const u = x + s * 2.15
        arch(b, light, u, y + 1.07, z + 0.05, 0.43, wood, '#ffc24a', true)
        b.box(u, y + 1.55, z + 0.16, 0.068, 1, 0.12, wood)
        b.box(u, y + 1.54, z + 0.16, 0.9, 0.085, 0.12, wood)
      }
      b.box(x, y + 0.09, z + 0.28, 2.55, 0.18, 0.77, '#f3aa72')
    }
  }
  if (kind === 'rockHouse' || kind === 'guardHall') {
    const guard = kind === 'guardHall'
    house(0, 0, 0, guard ? '#7d2633' : homes[(variant ?? 0) % homes.length].cloth)
    if (guard) {
      // Crossed hammers and a bronze crest over the training yard.
      for (const s of [-1, 1]) {
        b.box(s * 0.52, 4.52, 0.56, 0.17, 2.66, 0.16, wood, -s * 0.72)
        b.box(s * 1.31, 5.42, 0.56, 1.24, 0.58, 0.62, iron, -s * 0.72)
        b.box(s * 1.31, 5.42, 0.56, 0.23, 0.62, 0.67, gold, -s * 0.72)
        b.column(s * 2.4, 0, 1.09, 0.3, 0.26, 2.9, 7, iron)
        b.box(s * 2.4, 2.1, 1.4, 0.81, 0.81, 0.14, gold, Math.PI / 4)
      }
      b.box(0, 4.23, 1.1, 1.26, 1.26, 0.31, gold, Math.PI / 4)
      b.box(0, 4.23, 1.28, 0.83, 0.83, 0.14, '#d83c27', Math.PI / 4)
    }
  } else if (kind === 'lavaForge') {
    house(0, 0, 0, '#e4452c', true)
    const { x, z } = anvil
    b.column(x, 0, z, 0.67, 0.4, 0.78, 7, wood)
    b.box(x, 0.89, z, 1.44, 0.34, 0.72, iron)
    light.box(x, 1.09, z, 0.59, 0.09, 0.25, '#ff9d22')
  } else if (kind === 'stoneMine' || kind === 'ironMine') {
    const ore = kind === 'ironMine' ? '#ff9c36' : '#e5c4a4'
    const frame = kind === 'ironMine' ? iron : timber
    for (let i = -2; i <= 2; i++) {
      b.blob(i * 1.16, 0.45, -1.55, 1.73, 4.9 - Math.abs(i) * 0.68, 1.83, 7, stone[i + 2], rand)
    }
    arch(b, light, 0, 0, 0.23, 1.34, wood, '#291f2c')
    for (const s of [-1, 1]) {
      b.box(s * 1.84, 1.8, 0.65, 0.44, 3.65, 0.52, frame, s * 0.1)
      for (const y of [0.51, 3.2]) b.box(s * (2.02 - 0.1 * y), y, 0.65, 0.55, 0.22, 0.58, gold)
      for (let i = 0; i < 4; i++) {
        b.blob(s * (2.43 + rand() * 0.44), 0.41 + i * 0.4, 0.32, 0.57, 0.54, 0.64, 6, '#514051', rand)
        light.column(s * (2.4 + rand() * 0.5), 0.35 + i * 0.4, 0.89, 0.22, 0, 0.58, 5, ore, s * 0.23)
      }
    }
    b.box(0, 3.64, 0.62, 5, 0.46, 0.58, frame)
    b.box(0, 3.68, 0.95, 1.04, 1.04, 0.2, wood, Math.PI / 4)
    light.box(0, 3.68, 1.09, 0.72, 0.72, 0.16, ore, Math.PI / 4)
  } else if (kind === 'caveHome') {
    // A hollow mound of its own, with a rounded front.
    for (const [x, z, w, h] of [[-1.9, -2.4, 1.9, 4.2], [1.9, -2.5, 1.9, 4.5], [0, -2.7, 2.6, 5.9]])
      b.blob(x, 0, z, w, h, 1.75, 9, stone[Math.floor(rand() * 5)], rand)
    for (const [x, y, w, h] of [[-2.35, 0.6, 1.35, 2.5], [2.4, 0.5, 1.3, 2.7], [-1.35, 2.9, 1.5, 1.5], [1.3, 3, 1.55, 1.45], [0, 3.5, 1.5, 1.2]])
      b.blob(x, y, -0.95, w, h, 1.25, 8, stone[Math.floor(rand() * 5)], rand)
    b.box(0, 1.6, -0.75, 4.6, 3.3, 0.9, '#9d4541')
    arch(b, light, 0, 0, -0.1, 1.2, '#774039', '#2b1a26')
    for (const s of [-1, 1]) {
      arch(b, light, s * 2.05, 1.25, -0.2, 0.4, wood, '#ffc24a', true)
      b.column(s * 1.75, 0, 1.15, 0.1, 0.08, 2.5, 6, wood)
      light.column(s * 1.75, 2.5, 1.15, 0.2, 0.26, 0.42, 6, '#ffb444')
    }
    for (let i = 0; i < 3; i++) b.box(0, 0.05 + 0.07 * i, 1.2 - i * 0.42, 2.5 - i * 0.2, 0.1 + 0.14 * i, 0.42, '#f3aa72')
    for (let i = 0; i < 5; i++) light.column(-0.8 + i * 0.42, 3.05 + (i % 2) * 0.28, 0.12, 0.12, 0, 0.5, 5, i % 2 ? '#52ddd9' : '#ffbc25', 0, 0.1)
  } else if (kind === 'chiefHall') {
    b.column(0, 0, -1.5, 5, 4.85, 0.3, 16, '#ae5147')
    for (const [x, z, w, h] of [[-2.9, -2.6, 2.2, 5.6], [2.9, -2.6, 2.2, 5.6], [0, -3.3, 2.9, 7.2], [-1.6, -1.7, 1.9, 6.2], [1.6, -1.7, 1.9, 6.2]])
      b.blob(x, 0.2, z, w, h, 2, 9, stone[Math.floor(rand() * 5)], rand)
    arch(b, light, 0, 0.3, 0.05, 1.75, '#774039', '#432632')
    arch(b, light, 0, 0.3, 0.32, 1.25, wood, '#ffb229', true)
    b.box(0, 1.7, 0.72, 0.2, 2.7, 0.16, wood)
    for (const s of [-1, 1]) {
      // Tusks frame the crest, and banners hang beside the door.
      b.box(s * 2.55, 4.1, 0.1, 0.62, 5.2, 0.62, '#f3e0c0', s * 0.32)
      b.box(s * 2.35, 7, 0.1, 0.44, 2.2, 0.44, '#fff2d6', -s * 0.62)
      b.box(s * 3.5, 3.2, 0.55, 1.05, 3.1, 0.12, '#d83c27')
      b.box(s * 3.5, 3.3, 0.64, 0.6, 0.6, 0.08, gold, Math.PI / 4)
      b.column(s * 3.3, 0.3, 1.5, 0.42, 0.55, 0.9, 8, iron)
      light.column(s * 3.3, 1.2, 1.5, 0.42, 0, 1.1, 7, '#ff9d22')
    }
    b.box(0, 5.9, 0.35, 1.9, 1.9, 0.5, iron, Math.PI / 4)
    light.box(0, 5.9, 0.64, 1.15, 1.15, 0.2, '#ffb30c', Math.PI / 4)
    for (let i = 0; i < 3; i++) b.box(0, 0.1 + 0.05 * i, 2 - i * 0.4, 4.6 - i * 0.4, 0.2 + 0.1 * i, 0.42, '#e1a071')
  } else if (kind === 'oreMill') {
    house(0, 0, -0.4, '#2798b7')
    // Two toothed rollers grind the ore over a glowing trough.
    b.box(0, 4.9, -2.2, 2.6, 1.3, 2, timber)
    for (const y of [4.35, 5.5]) b.box(0, y, -2.2, 2.75, 0.18, 2.15, iron)
    for (let i = 0; i < 9; i++) b.blob((rand() - 0.5) * 1.9, 5.65 + rand() * 0.25, -2.2 + (rand() - 0.5) * 1.3, 0.4, 0.36, 0.4, 6, i % 2 ? '#ff9732' : '#705a61', rand)
    for (const s of [-1, 1]) {
      const x = s * 2.75
      b.column(x, 0, 0.9, 0.2, 0.16, 2.6, 7, wood)
      for (let i = 0; i < 10; i++) {
        const a = i * tau / 10
        b.box(x, 1.7 + 0.85 * Math.sin(a), 0.5 + 0.85 * Math.cos(a), 0.62, 0.42, 0.42, i % 2 ? iron : '#75696a')
      }
      b.box(x, 1.7, 0.5, 0.72, 0.5, 0.5, gold)
    }
    b.box(2.6, 0.2, 1.5, 1.5, 0.4, 0.7, iron)
    light.box(2.6, 0.42, 1.5, 1.25, 0.08, 0.45, '#ff9d22')
    for (let i = 0; i < 5; i++) b.box(-2.9 + (i % 3) * 0.55, 0.16 + Math.floor(i / 3) * 0.26, 1.55, 0.48, 0.24, 0.3, gold)
  } else if (kind === 'cannonTower') {
    b.column(0, 0, 0, 2.65, 2.3, 1.1, 12, '#73515a')
    b.column(0, 1.1, 0, 2.15, 1.8, 3.6, 12, '#b95646')
    for (const y of [1.1, 2.8, 4.5]) b.column(0, y, 0, 2.3 - y * 0.085, 2.26 - y * 0.085, 0.24, 12, iron)
    b.column(0, 4.7, 0, 1.8, 2.45, 0.7, 12, '#9d4541')
    b.column(0, 5.4, 0, 2.45, 2.45, 0.16, 12, '#dc7955')
    for (let i = 0; i < 9; i++) {
      const a = (i + 0.5) * tau / 9
      // Leave a gap for the barrel.
      if (Math.cos(a) > 0.86) continue
      b.box(2.12 * Math.sin(a), 5.9, 2.12 * Math.cos(a), 0.85, 0.75, 0.5, '#b95646', 0, a)
    }
    arch(b, light, 0, 0.15, 2.2, 0.85, wood, '#311f2b')
    light.box(0, 3.3, 1.98, 0.42, 0.8, 0.14, '#ffc24a')
    if (armed) cannon(b)
    for (const [x, z] of [[1.15, -1], [1.35, -0.45], [1.25, -0.7]]) b.blob(x, 5.8 + (z === -0.7 ? 0.36 : 0), z, 0.26, 0.26, 0.26, 7, '#311f2b', () => 0.5)
  } else if (kind === 'hotSpring') {
    b.column(0, -0.46, -0.13, 2.24, 1.99, 0.94, 18, '#764449')
    light.column(0, 0.48, -0.13, 1.91, 1.91, 0.14, 18, '#4ed9db')
    for (let i = 0; i < 16; i++) {
      const a = i * tau / 16
      const x = Math.sin(a), z = Math.cos(a)
      b.blob(x * 2.04, 0.42, z * 2.04 - 0.13, 0.55, 0.52 + rand() * 0.23, 0.54, 6, stone[i % 5], rand)
      if (i % 3) light.box(1.38 * x, 0.64, 1.38 * z - 0.13, 0.49, 0.02, 0.09, '#beffff', 0, a)
    }
    for (const s of [-1, 1]) {
      b.column(2.4 * s, 0, -0.72, 0.14, 0.14, 3.23, 7, wood)
      light.column(2.4 * s, 2.63, -0.72, 0.28, 0.28, 0.53, 8, '#ffd759')
    }
    b.box(0, 3.27, -0.72, 5.5, 0.22, 0.26, wood)
    for (let i = -2; i <= 2; i++) b.box(i * 0.76, 2.81, -0.7, 0.74, 0.84, 0.11, i % 2 ? '#f9e3ac' : '#12808e')
  }
  return { shell: b.geometry(), glow: light !== b && light.positions.length ? light.geometry() : null }
}

// Where the middle of each model lies behind its door, and how much smaller it is built.
const middles: Record<GoronModel, number> = {
  rockHouse: -1.25, caveHome: -1.5, chiefHall: -1.55, hotSpring: -0.1, stoneMine: -1.1, ironMine: -1.1,
  lavaForge: -0.75, oreMill: -1.3, guardHall: -1.25, cannonTower: 0,
}
const scale = 0.88
// A point beside the door, in the coordinates of the finished building.
export const besideDoor = (kind: GoronModel, x: number, z: number) => ({ x: x * scale, z: (z - middles[kind]) * scale })

// The building centred on its plot, on a plinth that reaches down a slope.
export function goronStructure(kind: GoronModel, variant?: number, armed = true) {
  const { shell, glow } = goronBuilding(kind, variant, false, armed)
  const { width, depth, relief } = catalog[kind], plinth = new Batch()
  const corner = (u: number, v: number, y: number, grow: number): Point => [u * (width / 2 - 0.25 + grow), y, v * (depth / 2 - 0.2 + grow)]
  const ring = (y: number, grow: number) => [[-0.86, -1], [0.86, -1], [1, -0.82], [1, 0.82], [0.86, 1], [-0.86, 1], [-1, 0.82], [-1, -0.82]].map(([u, v]) => corner(u, v, y, grow))
  const top = ring(0.09, -0.12), lip = ring(0, 0), foot = ring(-relief - 0.7, 0.22)
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8
    plinth.tri([0, 0.09, 0], top[i], top[j], '#8a5a52')
    plinth.quad(top[i], lip[i], lip[j], top[j], '#a06a5c')
    plinth.quad(lip[i], foot[i], foot[j], lip[j], i % 2 ? '#5d454d' : '#6b4d50')
  }
  for (const g of [shell, glow]) g?.scale(scale, scale, scale).translate(0, 0, -middles[kind] * scale)
  const base = plinth.geometry(), merged = new BufferGeometry()
  for (const name of ['position', 'color', 'normal', 'grain']) {
    const a = shell.getAttribute(name), b = base.getAttribute(name)
    const data = new (a.array.constructor as typeof Float32Array)(a.array.length + b.array.length)
    data.set(a.array as Float32Array)
    data.set(b.array as Float32Array, a.array.length)
    merged.setAttribute(name, new BufferAttribute(data, a.itemSize))
  }
  shell.dispose()
  base.dispose()
  return { shell: merged, glow }
}
