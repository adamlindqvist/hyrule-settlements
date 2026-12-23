import { Batch, type Point, tau } from '../world/geometry.ts'
import { random } from '../world/field.ts'
import { anvil, homes } from '../world/goronLayout.ts'
import type { GoronKind } from './goronPlots.ts'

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

// Each model faces +Z. The same geometry is used in previews and the tray.
export function goronBuilding(kind: GoronKind, variant?: number, embedded = false) {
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
