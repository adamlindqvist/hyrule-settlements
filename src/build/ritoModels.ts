import { height, random } from '../world/field.ts'
import { Batch, outer, tau, type Point } from '../world/geometry.ts'
import { sails } from '../world/ritoLandModel.ts'
import { platform } from './goronFort.ts'
import { catalog, footprint, transform, type RitoKind, type Structure } from './planning.ts'

const timber = '#67362b', plank = '#ad6137', honey = '#d7924c', cream = '#f9dea1'
const spruce = '#17545b', red = '#b73335', snow = '#e0f6ff', brass = '#ffc04f'
const roofs = [spruce, red, '#256492', '#874775', '#286860']
function finish(b: Batch, light: Batch) {
  return { shell: b.geometry(), glow: b !== light && light.positions.length ? light.geometry() : null }
}

function lantern(b: Batch, light: Batch, x: number, y: number, z: number) {
  b.column(x, y, z, 0.13, 0.21, 0.13, 6, timber)
  light.column(x, y + 0.13, z, 0.175, 0.175, 0.32, 6, '#ffb338')
  b.column(x, y + 0.45, z, 0.26, 0.06, 0.18, 6, spruce)
  b.column(x, y + 0.63, z, 0.069, 0, 0.13, 6, brass)
}

function bunting(b: Batch, x: number, y: number, z: number, span: number) {
  const count = Math.ceil(span / 0.5), w = span / count
  const point = (t: number, dy = 0): Point => [x + w * t, y - 0.42 * Math.sin(Math.PI * t / count) + dy, z]
  for (let i = 0; i < count; i++) {
    b.quad(point(i), point(i + 1), point(i + 1, 0.05), point(i, 0.05), timber)
    b.tri(point(i + 0.05), point(i + 0.95), point(i + 0.5, -0.53), [red, brass, spruce, cream][i % 4])
  }
}

// Flared eaves, overlapping shingles, a blanket of snow and a gilt ridge cap.
function canopy(b: Batch, x: number, y: number, z: number, r: number, h: number, color: string) {
  b.column(x, y, z, r, r, 0.15, 10, timber)
  for (const [t, radius, next, rise, paint] of [[0, 1, 0.71, 0.23, color], [0.2, 0.81, 0.46, 0.35, color],
    [0.32, 0.72, 0.4, 0.32, snow], [0.61, 0.45, 0.04, 0.4, snow]] as const)
    b.column(x, y + 0.15 + t * h, z, r * radius, r * next, rise * h, 10, paint)
  b.column(x, y + 0.155, z, r * 1.005, r * 0.96, h * 0.038, 10, brass)
  b.column(x, y + h + 0.1, z, 0.27, 0.22, 0.15, 8, color)
  b.column(x, y + h + 0.25, z, 0.2, 0, 0.58, 6, brass)
  for (let i = 0; i < 10; i++) {
    const a = i * tau / 10
    const edge = (t: number, offset: number, radius: number) =>
      outer(x, y + 0.15 + h * t, z, r * radius, a + offset)
    // Raised ribs at the joints, with scallops of snow sliding down the tiles.
    b.quad(edge(0, 0.296, 1.01), edge(0, 0.333, 1.01), edge(0.34, 0.33, 0.72), edge(0.34, 0.3, 0.72), timber)
    b.tri(edge(0.32, -0.27, 0.72), edge(0.32, 0.27, 0.72), edge(i % 2 ? 0.23 : 0.17, 0, i % 2 ? 0.78 : 0.822), snow)
    b.tri(outer(x, y, z, r, a - 0.11), outer(x, y, z, r, a + 0.11), outer(x, y - 0.38, z, r * 0.95, a), i % 2 ? brass : cream)
  }
}

function lodge(b: Batch, light: Batch, x: number, z: number, r: number, y: number, h: number, color: string, roof = true) {
  b.column(x, y, z, r, r, h, 10, cream)
  for (const dy of [0, h * 0.72, h - 0.15]) b.column(x, y + dy, z, r + 0.07, r + 0.07, 0.15, 10, dy === 0 ? color : plank)
  for (let i = 0; i < 10; i++) {
    const a = i * tau / 10
    b.column(...outer(x, y, z, r, a + tau / 20), 0.11, 0.09, h, 5, timber)
    if (!i) {
      b.box(x, y + 0.99, z + r * 0.95, 1.16, 1.98, 0.16, timber)
      b.box(x, y + 0.93, z + r * 0.95 + 0.09, 0.92, 1.86, 0.08, color)
      for (const s of [-1, 1]) {
        b.box(x + s * 0.26, y + 0.48, z + r * 0.95 + 0.145, 0.12, 0.69, 0.04, honey, -s * 0.43)
        b.box(x + s * 0.39, y + 2.062, z + r * 0.95, 0.96, 0.15, 0.52, timber, -s * 0.285)
      }
      b.box(x, y + 0.1, z + r * 0.95 + 0.41, 1.25, 0.155, 0.59, plank)
      light.box(x, y + 1.38, z + r * 0.95 + 0.15, 0.4, 0.4, 0.04, brass, Math.PI / 4)
    } else {
      b.box(...outer(x, y + h * 0.51 - 0.51, z, r * 0.95 + 0.075, a), r * 0.52, 0.112, 0.29, plank, 0, a)
      b.box(...outer(x, y + h * 0.51 + 0.46, z, r * 0.95 + 0.075, a), r * 0.52, 0.09, 0.27, color, 0, a)
      b.box(...outer(x, y + h * 0.51, z, r * 0.95, a), r * 0.43, 0.94, 0.12, timber, 0, a)
      light.box(...outer(x, y + h * 0.51, z, r * 0.95 + 0.08, a), r * 0.34, 0.72, 0.06, '#ffb444', 0, a)
      b.box(...outer(x, y + h * 0.51, z, r * 0.95 + 0.13, a), 0.065, 0.85, 0.08, timber, 0, a)
    }
  }
  if (roof) canopy(b, x, y + h, z, r * 1.37, 1.2 + 0.57 * r, color)
}

function deck(b: Batch, r: number, y: number, rim = true) {
  b.column(0, y - 0.28, 0, r * 0.88, r, 0.23, 12, timber)
  b.column(0, y - 0.05, 0, r, r, 0.1, 12, honey)
  for (let i = 0; i < 12; i++) {
    const a = tau * i / 12
    if (!i && y > 1) continue
    b.column(...outer(0, -3, 0, r * 0.78, a), 0.19, 0.16, 3 + y, 6, plank)
    if (!rim || i === 0) continue
    b.column(...outer(0, y, 0, r * 0.96, a), 0.1, 0.09, 0.91, 6, timber)
    b.column(...outer(0, y + 0.9, 0, r * 0.96, a), 0.128, 0.091, 0.102, 6, brass)
    if (i < 11) b.box(...outer(0, y + 0.78, 0, r * 0.93, a + tau / 24), r * 0.52, 0.1, 0.11, plank, 0, a + tau / 24)
  }
}
export const millAxis: Point = [0, 5.2, 2.2]
export function smallRotor() {
  return sails().scale(0.42, 0.42, 0.42)
}

export function ritoStructure(kind: RitoKind, variant = 0, single = true) {
  const b = new Batch(), light = single ? b : new Batch(), r = catalog[kind].depth / 2
  const color = roofs[variant % roofs.length]
  deck(b, r, 0.12, kind !== 'wingHall' && kind !== 'skyMarket')
  if (kind !== 'skyMarket' && kind !== 'wingHall') for (const s of [-1, 1]) {
    const p = outer(0, 1.11, 0, r * 0.96, s * tau / 12)
    lantern(b, light, ...p)
    b.box(p[0], 0.47, p[2] + 0.13, 0.42, 0.56, 0.06, color)
    b.box(p[0], 0.47, p[2] + 0.17, 0.21, 0.21, 0.04, cream, Math.PI / 4)
  }
  switch (kind) {
    case 'nestHome':
      lodge(b, light, 0, -0.22, 1.8, 0.17, 2.55, color)
      break
    case 'loftHome':
    case 'windHall': {
      const grand = kind === 'windHall', h = grand ? 4.1 : 3.1
      lodge(b, light, 0, 0, r * 0.7, 0.17, h - 0.4, grand ? red : color, false)
      deck(b, r * 0.88, h, true)
      lodge(b, light, 0, 0, r * 0.54, h + 0.05, grand ? 2.8 : 2.25, grand ? spruce : color)
      if (grand) {
        bunting(b, -3.4, h, 2.74, 6.8)
        for (const s of [-1, 1]) {
          b.column(s * 3.4, -1.6, 2.74, 0.147, 0.12, h + 1.65, 6, timber)
          lantern(b, light, s * 3.4, h, 2.74)
          // A pair of carved wings crest the council chamber.
          for (let j = 0; j < 5; j++) {
            const w = 3.64 - j * 0.36, lift = 1.54 - j * 0.38
            b.box(s * w * 0.49, 7.08 + lift / 2 - j * 0.156, 2.23,
              Math.hypot(w, lift), 0.31, 0.18, j % 2 ? cream : brass, s * Math.atan2(lift, w))
          }
        }
        b.box(0, 7.05, 2.39, 0.95, 0.95, 0.216, red, Math.PI / 4)
        b.box(0, 7.05, 2.53, 0.56, 0.56, 0.115, brass, Math.PI / 4)
      }
      if (grand) for (const side of [-1, 1]) {
        b.column(side * 3.5, -2.9, 0, 0.18, 0.14, 10.4, 6, timber)
        b.box(side * 3.5, 6.3, 0, 1.1, 2.6, 0.11, red)
        b.box(side * 3.5, 6.1, 0.1, 0.6, 0.6, 0.06, brass, Math.PI / 4)
      }
      break
    }
    case 'skyMarket': {
      const rand = random(55)
      for (const s of [-1, 1]) {
        const x = 1.68 * s
        for (const u of [-1, 1]) b.column(x + u, 0, 0, 0.12, 0.1, 2.6, 6, timber)
        canopy(b, x, 2.6, 0, 1.66, 1.52, s > 0 ? red : spruce)
        const cloth = s > 0 ? red : spruce
        b.box(x, 0.64, 0.56, 2.6, 1, 1, plank)
        b.box(x, 1.106, 0.56, 2.68, 0.1, 1.12, honey)
        b.box(x, 0.79, 1.102, 2.54, 0.61, 0.08, cloth)
        for (let j = -2; j <= 2; j++) {
          b.box(x + j * 0.48, 0.82, 1.151, 0.23, 0.23, 0.04, cream, Math.PI / 4)
          b.box(x + j * 0.51, 2.49, 1.23, 0.51, 0.16, 1.25, j % 2 ? cream : cloth)
          b.box(x + j * 0.51, 2.25, 1.81, 0.51, 0.36, 0.09, j % 2 ? cream : cloth)
        }
        for (const u of [-1, 1]) {
          b.column(x + u * 1.26, -0.67, 1.69, 0.086, 0.069, 3.23, 6, timber)
          lantern(b, light, x + u * 1.26, 1.38, 1.79)
        }
        for (let i = 0; i < 15; i++) b.blob(x - 1 + (i % 5) * 0.5, 1.22, 0.19 + Math.floor(i / 5) * 0.34, 0.2, 0.21, 0.18, 5, [brass, red, '#82af48'][i % 3], rand)
      }
      break
    }
    case 'postRoost':
      lodge(b, light, 0, 0, 1.65, 0.16, 4.2, red, false)
      deck(b, 2.1, 4.6)
      for (const s of [-1, 1]) b.column(1.48 * s, 4.6, 0, 0.14, 0.13, 2, 6, timber)
      canopy(b, 0, 6.6, 0, 2.12, 1.45, red)
      b.box(0, 5.65, -0.55, 1.68, 0.98, 0.12, cream)
      b.tri([-0.84, 6.14, -0.46], [0.84, 6.14, -0.46], [0, 5.38, -0.46], red)
      break
    case 'grainMill':
      lodge(b, light, 0, 0, 1.86, 0.16, 5.9, spruce)
      if (single) {
        const rotor = smallRotor().translate(...millAxis)
        b.positions.push(...rotor.attributes.position.array)
        b.colors.push(...rotor.attributes.color.array)
        rotor.dispose()
      }
      break
    case 'herbLodge':
    case 'fletcher':
    case 'wingHall': {
      const hall = kind === 'wingHall', herb = kind === 'herbLodge'
      lodge(b, light, 0, -0.74, hall ? 2.13 : 1.76, 0.17, hall ? 3.05 : 2.5, herb ? '#52834d' : hall ? red : '#275b92')
      for (const s of [-1, 1]) {
        const x = s * (hall ? 2.42 : 1.56)
        b.box(x, 0.53, 1.2, 1, 0.78, 0.72, plank)
        if (hall) {
          b.column(x, 0.6, 1.2, 0.09, 0.08, 3.5, 6, timber)
          b.box(x, 3.42, 1.2, 1.1, 1.6, 0.1, red)
          b.box(x, 3.42, 1.28, 0.6, 0.6, 0.1, brass, Math.PI / 4)
        } else for (let i = -2; i <= 2; i++) {
          const u = x + i * 0.18
          b.column(u, 0.8, 1.2, herb ? 0.15 : 0.035, 0.045, herb ? 0.58 : 1.5, 5, herb ? '#608735' : timber, i * 0.08)
          b.box(u + i * 0.08, herb ? 1.4 : 2.2, 1.2, 0.15, 0.28, 0.14, herb ? '#c878b5' : red, 0.34)
        }
      }
      break
    }
    case 'frostSpire':
      b.column(0, 0.12, 0, 1.5, 0.8, 5, 8, spruce)
      for (let i = 0; i < 6; i++) b.column(0, i * 0.86 + 0.52, 0, 1.6 - i * 0.11, 1.5 - i * 0.11, 0.22, 8, i % 2 ? snow : brass)
      light.column(0, 5, 0, 0.15, 1.22, 1.6, 6, '#2badff')
      light.column(0, 6.6, 0, 1.22, 0, 2.25, 6, '#79eaff')
  }
  return finish(b, light)
}

export function snowWall(item: Structure) {
  const { width } = footprint(item), b = new Batch(), n = Math.ceil(width / 0.54)
  for (let i = 0; i < n; i++) {
    const x = width * ((i + 0.5) / n - 0.5), p = transform(item, item.rotation, x, 0)
    const y = height(p.x, p.z), h = y + 2.35 + (i % 2) * 0.23
    b.column(x, y - 1.3, 0, 0.43, 0.36, h - y + 1.3, 8, i % 2 ? plank : timber)
    b.column(x, h, 0, 0.38, 0, 0.48, 8, snow)
    for (const s of [-1, 1]) b.box(x, y + 1.7, s * 0.36, width / n, 0.38, 0.14, spruce)
  }
  return finish(b, b)
}
export function snowTower() {
  const b = new Batch()
  b.column(0, -2.9, 0, 1.5, 1, 7.8, 8, spruce)
  for (let i = 0; i < 5; i++) b.column(0, 0.27 + i, 0, 1.5 - 0.08 * i, 1.42 - 0.08 * i, 0.22, 8, plank)
  deck(b, 1.76, platform)
  for (const x of [-1.22, 1.22]) b.column(x, platform, 0, 0.13, 0.1, 2.4, 6, timber)
  canopy(b, 0, 7.45, 0, 1.97, 1.34, red)
  return finish(b, b)
}
export function snowGrille() {
  const b = new Batch()
  for (let i = -3; i <= 3; i++) b.box(i * 0.37, 1.25, 0, 0.19, 2.6, 0.22, timber)
  for (const y of [0.55, 1.95]) b.box(0, y, 0, 2.66, 0.21, 0.27, brass)
  return b.geometry()
}
export function snowGate() {
  const b = new Batch()
  for (const s of [-1, 1]) {
    b.box(s * 1.8, 0.67, 0, 0.95, 5.7, 1.8, plank)
    for (const y of [0.5, 2.7]) b.box(s * 1.8, y, 0, 1.02, 0.35, 1.92, spruce)
  }
  b.box(0, 3.2, 0, 5.3, 1.4, 1.8, timber)
  b.box(0, 3.6, 0, 5.54, 0.47, 2.28, red)
  b.box(0, 3.98, 0, 5.68, 0.3, 2.4, snow)
  for (const s of [-1, 1]) {
    lantern(b, b, s * 1.8, 4.13, 0)
    b.box(s * 1.8, 1.65, 0.928, 0.67, 1.64, 0.098, red)
    for (const h of [1.32, 1.92]) b.box(s * 1.8, h, 1, 0.36, 0.36, 0.075, cream, Math.PI / 4)
  }
  for (const s of [-1, 1]) b.box(0, 3.34, s * 1.19, 0.84, 0.84, 0.14, brass, Math.PI / 4)
  return finish(b, b)
}
