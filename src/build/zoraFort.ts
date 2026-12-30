import { bank } from '../world/field.ts'
import { Batch, outer, tau, type Point } from '../world/geometry.ts'
import { floorAt, footprint, transform, type Structure } from './planning.ts'

// Walls, towers and gates share Hyrule's rules and measures. The Zora build them of pearl
// stone with shells for battlements, and carry them over the water on arches.
const white = '#fff9e6', cream = '#efe9d3', ice = '#c4ebf2', blue = '#245898', ink = '#143965', sea = '#0895ab'
const gold = '#ffbf4c', pink = '#ff9fb0', aqua = '#13b6ca', mint = '#47eee2', tip = '#b5fff6'
type Parts = { shell: ReturnType<Batch['geometry']>; glow: ReturnType<Batch['geometry']> | null }
// A preview has a single material, so there the crystals belong to the stone.
const finish = (b: Batch, light: Batch): Parts => ({ shell: b.geometry(), glow: light !== b && light.positions.length ? light.geometry() : null })
const lamp = (b: Batch, single: boolean) => single ? b : new Batch()

function crystal(b: Batch, light: Batch, x: number, y: number, z: number, size: number) {
  b.column(x, y, z, 0.1 * size, 0.26 * size, 0.2 * size, 6, gold)
  light.column(x, y + 0.2 * size, z, 0.12 * size, 0.24 * size, 0.42 * size, 6, mint)
  light.column(x, y + 0.62 * size, z, 0.24 * size, 0, 0.6 * size, 6, tip)
}
// A scallop on edge: ribs fan out from its foot. `turn` is the way it faces.
function scallop(b: Batch, x: number, y: number, z: number, r: number, depth: number, turn: number, colors: string[]) {
  const ribs = 8, c = Math.cos(turn), s = Math.sin(turn)
  const at = (i: number, k: number, side: number): Point => {
    const a = Math.PI * (i / ribs) * 1.06 - 0.09, reach = r * k * (i % 2 ? 1 : 0.9), u = -Math.cos(a) * reach, d = side * depth * (1 - 0.35 * k)
    return [x + u * c + d * s, y + Math.max(-0.02, Math.sin(a) * reach * 1.12), z - u * s + d * c]
  }
  for (let i = 0; i < ribs; i++) {
    for (const side of [-1, 1]) b.quad(at(i, 0, side), at(i, 1, side), at(i + 1, 1, side), at(i + 1, 0, side), colors[i % colors.length])
    b.quad(at(i, 1, -1), at(i, 1, 1), at(i + 1, 1, 1), at(i + 1, 1, -1), gold)
  }
}

// The wall follows the ground, and stays level with the bridges over water.
export function pearlWall(item: Structure, single = false, floor = floorAt, water = (x: number, z: number) => bank(x, z) < 0.3): Parts {
  const { width } = footprint(item), b = new Batch(), light = lamp(b, single)
  const n = Math.max(1, Math.round(width / 1.15)), step = width / n
  // Arches of about the same width, wherever the wall happens to be cut.
  const bays = Math.max(1, Math.round(width / 3.4)), bay = width / bays
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * step - width / 2, p = transform(item, item.rotation, x, 0), y = floor(p.x, p.z) - 0.06
    if (water(p.x, p.z)) for (let k = 0; k < 3; k++) {
      const u = x + ((k + 0.5) / 3 - 0.5) * step, t = ((u + width / 2) % bay) / bay, deep = 0.42 + 1.5 * Math.abs(2 * t - 1) ** 3.2
      b.box(u, y + 0.06 - deep / 2, 0, step / 3 + 0.01, deep, 1.02, k % 2 ? '#2f69a8' : blue)
    }
    else b.box(x, y - 0.8, 0, step, 1.75, 1.08, '#8fa9b5')
    b.box(x, y + 0.24, 0, step, 0.4, 1.06, blue)
    b.box(x, y + 0.47, 0, step, 0.09, 1.1, gold)
    b.box(x, y + 1.3, 0, step, 1.58, 0.86, i % 2 ? white : cream)
    // A shallow panel in every other field.
    if (i % 2) for (const s of [-1, 1]) b.box(x, y + 1.28, s * 0.44, step * 0.56, 1.02, 0.05, ice)
    b.box(x, y + 2.16, 0, step, 0.16, 1.02, sea)
    b.box(x, y + 2.28, 0, step, 0.1, 1.08, white)
    scallop(b, x, y + 2.33, 0, Math.min(0.56, step * 0.47), 0.2, 0, i % 2 ? [aqua, '#2473bd'] : ['#2473bd', aqua])
    if (i % 4 === 2) for (const s of [-1, 1]) crystal(b, light, x, y + 1.02, s * 0.56, 0.46)
  }
  // Slender piers between the arches.
  for (let k = 0; k <= bays; k++) {
    const x = Math.min(width / 2 - 0.3, Math.max(-width / 2 + 0.3, k * bay - width / 2)), p = transform(item, item.rotation, x, 0)
    if (!water(p.x, p.z)) continue
    const y = floor(p.x, p.z)
    b.column(x, -2, 0, 0.92, 0.72, y + 1.6, 8, cream)
    b.column(x, y - 0.4, 0, 0.78, 0.6, 0.22, 8, sea)
  }
  return finish(b, light)
}

function footing(b: Batch, r: number, water: boolean, x = 0) {
  if (water) {
    b.column(x, -3.6, 0, r * 0.62, r * 0.42, 2.3, 9, sea)
    b.column(x, -1.4, 0, r * 0.5, r, 1, 14, blue)
  } else b.column(x, -2.9, 0, r * 1.05, r, 2.5, 12, '#8fa9b5')
  b.column(x, -0.42, 0, r, r * 1.02, 0.14, 16, gold)
  b.column(x, -0.28, 0, r * 1.02, r, 0.3, 16, ice)
}

// The lookout stands at the same height as on the other maps.
export function pearlTower(water: boolean, single = false): Parts {
  const b = new Batch(), light = lamp(b, single)
  footing(b, 1.56, water)
  b.column(0, 0, 0, 1.44, 1.26, 0.85, 14, blue)
  b.column(0, 0.85, 0, 1.3, 1.26, 0.12, 14, gold)
  b.column(0, 0.95, 0, 1.18, 0.96, 3.35, 14, white)
  // Fluted ribs, and bands like the rings of a shell.
  for (let i = 0; i < 7; i++) {
    const a = (i + 0.5) * tau / 7, [x, , z] = outer(0, 0, 0, 1.14, a)
    b.column(x, 0.95, z, 0.14, 0.09, 3.3, 6, ice, -x * 0.17, -z * 0.17)
  }
  for (const y of [2.05, 3.2]) b.column(0, y, 0, 1.2 - y * 0.05, 1.18 - y * 0.05, 0.13, 14, gold)
  b.column(0, 4.12, 0, 1, 1.66, 0.62, 14, sea)
  b.column(0, 4.74, 0, 1.66, 1.72, 0.14, 16, gold)
  b.column(0, 4.88, 0, 1.72, 1.7, 0.17, 16, white)
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * tau / 8, [x, , z] = outer(0, 0, 0, 1.52, a)
    scallop(b, x, 5.04, z, 0.52, 0.13, a, i % 2 ? [aqua, '#2473bd'] : [pink, white])
  }
  b.box(0, 0.78, 1.28, 0.9, 1.5, 0.36, ink)
  b.box(0, 0.76, 1.47, 0.68, 1.32, 0.05, sea)
  scallop(b, 0, 1.55, 1.34, 0.62, 0.2, 0, [pink, white])
  for (const a of [2.1, 4.2]) {
    const [x, , z] = outer(0, 0, 0, 1.06, a)
    b.box(x, 2.7, z, 0.5, 0.86, 0.14, blue, 0, a)
    light.box(x * 1.05, 2.7, z * 1.05, 0.28, 0.62, 0.1, mint, 0, a)
  }
  // The crystal can be seen across the whole lake.
  b.column(-0.78, 5.04, -0.78, 0.34, 0.16, 0.7, 7, blue)
  crystal(b, light, -0.78, 5.7, -0.78, 1.5)
  return finish(b, light)
}

export function pearlGate(water: boolean, single = false): Parts {
  const b = new Batch(), light = lamp(b, single)
  // Over water there is a floor to walk on, just below the paving of a bridge.
  if (water) {
    b.box(0, -0.27, 0, 2.7, 0.42, 1.7, blue)
    b.box(0, -0.06, 0, 2.7, 0.06, 1.7, ice)
  }
  for (const s of [-1, 1]) {
    const x = s * 1.74
    footing(b, 0.62, water, x)
    b.box(x, 0.24, 0, 1.08, 0.5, 1.66, blue)
    b.box(x, 0.53, 0, 1.12, 0.1, 1.7, gold)
    b.box(x, 1.85, 0, 0.78, 2.6, 1.16, white)
    for (const z of [-1, 1]) {
      b.column(x, 0.56, z * 0.6, 0.29, 0.21, 2.5, 8, cream)
      b.column(x, 3, z * 0.6, 0.21, 0.38, 0.34, 8, aqua)
      crystal(b, light, x, 1.45, z * 0.86, 0.6)
    }
    b.box(x, 3.4, 0, 1.12, 0.18, 1.7, gold)
    b.box(x, 3.6, 0, 1, 0.24, 1.56, sea)
    b.column(x, 3.72, 0, 0.52, 0.3, 0.5, 8, white)
    crystal(b, light, x, 4.2, 0, 1.25)
  }
  // A lintel and the great shell above the road.
  b.box(0, 3.5, 0, 2.7, 0.42, 1.16, white)
  b.box(0, 3.76, 0, 2.7, 0.13, 1.28, gold)
  b.box(0, 3.24, 0, 2.5, 0.12, 1.22, sea)
  scallop(b, 0, 3.82, 0, 1.32, 0.5, 0, [pink, white, '#ffc7cf', white])
  for (const z of [-1, 1]) light.blob(0, 4.02, z * 0.52, 0.3, 0.3, 0.16, 10, '#e9fbff', () => 0.52)
  return finish(b, light)
}

// A lattice of gilded waves, which slides up behind the shell.
export function pearlGrille() {
  const b = new Batch()
  for (let i = -3; i <= 3; i++) {
    b.box(i * 0.36, 1.62, 0, 0.1, 3.3, 0.1, i % 2 ? sea : blue)
    b.column(i * 0.36, 0.02, 0, 0.08, 0, -0.24, 5, gold)
  }
  for (const y of [0.45, 1.35, 2.25, 3.05]) for (let i = 0; i < 8; i++)
    b.box((i - 3.5) * 0.3, y + 0.07 * (i % 2 ? 1 : -1), 0, 0.33, 0.11, 0.15, gold, i % 2 ? -0.3 : 0.3)
  b.box(0, 1.8, 0, 0.5, 0.5, 0.2, gold, Math.PI / 4)
  b.box(0, 1.8, 0, 0.3, 0.3, 0.26, mint, Math.PI / 4)
  return b.geometry()
}
