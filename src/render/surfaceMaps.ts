import {
  DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType,
} from 'three'

// Every material samples one array texture, so the whole world shares a single
// binding. Channels: normal x, normal y, roughness, albedo variation.
export const kinds = [
  'ground', 'stone', 'wood', 'plaster', 'roof', 'metal', 'foliage', 'cloth', 'rock', 'water', 'noise', 'soil', 'marble',
] as const
export type SurfaceKind = (typeof kinds)[number]

const size = 256
const wrap = (i: number, n: number) => ((i % n) + n) % n
const fade = (t: number) => t * t * (3 - 2 * t)
const step = (lo: number, hi: number, x: number) => fade(Math.min(1, Math.max(0, (x - lo) / (hi - lo))))

function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x + 374761, 668265263) ^ Math.imul(y + 1274126, 2147483647 & 1911520717) ^ Math.imul(seed + 97, 974634571)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// Tileable value noise with a separate period on each axis.
function noise(u: number, v: number, px: number, py: number, seed: number) {
  const x = u * px, y = v * py
  const i = Math.floor(x), j = Math.floor(y)
  const a = fade(x - i), b = fade(y - j)
  const x0 = wrap(i, px), x1 = wrap(i + 1, px), y0 = wrap(j, py), y1 = wrap(j + 1, py)
  const top = hash(x0, y0, seed) * (1 - a) + hash(x1, y0, seed) * a
  const bottom = hash(x0, y1, seed) * (1 - a) + hash(x1, y1, seed) * a
  return top * (1 - b) + bottom * b
}
function fbm(u: number, v: number, px: number, py: number, seed: number, octaves = 4) {
  let sum = 0, weight = 0.5, total = 0
  for (let o = 0; o < octaves; o++) {
    sum += weight * noise(u, v, px << o, py << o, seed + o)
    total += weight
    weight *= 0.5
  }
  return sum / total
}
// Distances to the nearest and second nearest feature point, plus the cell's id.
function cells(u: number, v: number, n: number, seed: number): [number, number, number] {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y)
  let first = 9, second = 9, id = 0
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const cx = wrap(i + dx, n), cy = wrap(j + dy, n)
      const px = i + dx + 0.12 + 0.76 * hash(cx, cy, seed), py = j + dy + 0.12 + 0.76 * hash(cx, cy, seed + 1)
      const d = Math.hypot(px - x, py - y)
      if (d < first) {
        second = first
        first = d
        id = hash(cx, cy, seed + 2)
      } else if (d < second) second = d
    }
  return [first, second, id]
}

// height, roughness, albedo variation (0.5 leaves the vertex colour unchanged)
type Texel = [number, number, number]
type Recipe = { relief: number; at: (u: number, v: number) => Texel }

// Paint overlapping blades or leaves back to front, each with its own tone.
function strokes(u: number, v: number, n: number, reach: number, width: number, spread: number, seed: number) {
  let best = -1, edge = 1, along = 0
  for (let pass = 0; pass < 2; pass++) {
    const x = u * n + pass * 0.5, y = v * n + pass * 0.5, i = Math.floor(x), j = Math.floor(y)
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const cx = wrap(i + dx, n), cy = wrap(j + dy, n), id = seed + pass * 5
        const order = hash(cx, cy, id)
        if (order < best) continue
        const angle = Math.PI / 2 + (hash(cx, cy, id + 1) - 0.5) * spread
        const px = x - (i + dx + 0.1 + 0.8 * hash(cx, cy, id + 2)), py = y - (j + dy + 0.1 + 0.8 * hash(cx, cy, id + 3))
        const t = (px * Math.cos(angle) + py * Math.sin(angle)) / reach
        if (Math.abs(t) >= 1) continue
        const e = Math.abs(py * Math.cos(angle) - px * Math.sin(angle)) / (width * (1 - t * t) * (1 - 0.3 * t))
        if (e >= 1) continue
        best = order
        edge = e
        along = t
      }
  }
  return { best, edge, along }
}
function leaves(u: number, v: number): Texel {
  const { best, edge, along } = strokes(u, v, 15, 0.86, 0.43, 6.283, 81)
  if (best < 0) return [0.05, 0.9, 0.12]
  const rib = 1 - step(0, 0.16, edge)
  return [0.25 + 0.42 * best + 0.24 * (1 - edge * edge) - 0.05 * rib + 0.12 * along,
    0.88 - 0.3 * best, 0.3 + 0.34 * best + 0.13 * (1 - edge) + 0.07 * rib]
}
function turf(u: number, v: number): Texel {
  const clump = fbm(u, v, 4, 4, 11), under = noise(u, v, 60, 60, 13)
  const { best, edge, along } = strokes(u, v, 26, 1.05, 0.2, 2.5, 21)
  if (best < 0) return [0.1 + 0.1 * under, 0.98, 0.16 + 0.12 * under + 0.12 * clump]
  return [0.2 + 0.4 * best + 0.15 * (1 - edge) + 0.12 * along + 0.1 * clump,
    0.94 - 0.18 * best, 0.27 + 0.27 * best + 0.13 * along + 0.24 * clump]
}
// Packed dirt with embedded pebbles in two sizes.
function soil(u: number, v: number): Texel {
  const broad = fbm(u, v, 4, 4, 121), grit = fbm(u, v, 48, 48, 123, 2)
  const [a, , id] = cells(u, v, 16, 125), [c, , other] = cells(u, v, 37, 129)
  const large = id > 0.72 ? 1 - step(0.18, 0.36, a) : 0, small = other > 0.6 ? 1 - step(0.2, 0.36, c) : 0
  return [0.4 * broad + 0.18 * grit + 0.34 * large + 0.16 * small, 0.96 - 0.2 * large,
    0.24 + 0.26 * broad + 0.24 * grit + (id - 0.72) * 1.1 * large + 0.1 * small]
}

const recipes: Record<Exclude<SurfaceKind, 'noise'>, Recipe> = {
  ground: { relief: 4, at: turf },
  soil: { relief: 4.5, at: soil },
  // Honed slabs with faint veins.
  marble: { relief: 0.8, at: (u, v) => {
    const cloud = fbm(u, v, 3, 3, 141), warp = fbm(u, v, 4, 4, 143)
    const vein = 1 - step(0, 0.055, Math.abs(noise(u + 0.3 * warp, v + 0.3 * warp, 4, 4, 145) - 0.5))
    return [0.3 * cloud, 0.24 + 0.14 * cloud + 0.1 * vein, 0.42 + 0.16 * cloud - 0.1 * vein]
  } },
  // Hand-dressed blocks: chisel marks, pits and a few hairline cracks.
  stone: { relief: 5, at: (u, v) => {
    const broad = fbm(u, v, 4, 4, 31), grain = fbm(u, v, 34, 34, 35, 3)
    const [a, b] = cells(u, v, 5, 37)
    const crack = 1 - step(0.012, 0.06, b - a + 0.1 * (broad - 0.35))
    const pit = step(0.67, 0.8, noise(u, v, 40, 40, 39))
    const h = 0.55 * broad + 0.35 * grain - 0.3 * crack - 0.2 * pit
    return [h, 0.74 + 0.2 * grain + 0.08 * crack, 0.2 + 0.32 * broad + 0.34 * grain - 0.2 * crack - 0.11 * pit]
  } },
  // Boards run along v, with long grain, knots and dark joints.
  wood: { relief: 6, at: (u, v) => {
    const board = Math.floor(u * 6), across = u * 6 - board
    const joint = 1 - step(0, 0.075, Math.min(across, 1 - across))
    const warp = 0.02 * Math.sin(v * 12.566 + board * 2.1) + 0.025 * fbm(u, v, 5, 3, 41)
    const grain = noise(u + warp, v, 88, 4, 43) * 0.6 + noise(u + warp, v, 168, 9, 44) * 0.4
    const tone = hash(board, 3, 45)
    return [0.45 * grain - 0.7 * joint + 0.12 * tone, 0.7 + 0.22 * grain, 0.23 + 0.38 * grain + 0.2 * tone - 0.3 * joint]
  } },
  plaster: { relief: 2.6, at: (u, v) => {
    const trowel = fbm(u + 0.05 * Math.sin(v * 6.283), v, 6, 11, 51), grit = noise(u, v, 100, 100, 53)
    const stain = fbm(u, v, 3, 3, 55)
    return [0.75 * trowel + 0.16 * grit, 0.87 + 0.1 * grit, 0.27 + 0.2 * trowel + 0.11 * grit + 0.2 * stain]
  } },
  // Overlapping clay tiles, five courses of seven per repeat.
  roof: { relief: 6.5, at: (u, v) => {
    const y = v * 7, row = Math.floor(y), t = y - row
    const x = u * 6 + (row % 2) * 0.5, column = Math.floor(x), s = x - column
    const id = hash(wrap(column, 6), row, 61)
    // The exposed lower edge of each tile is rounded.
    const lip = 0.15 * (2 * s - 1) ** 2
    const inside = step(lip, lip + 0.11, t)
    const side = step(0, 0.075, Math.min(s, 1 - s))
    const grit = fbm(u, v, 22, 22, 63, 3)
    const h = (1.02 - 0.72 * t) * inside * (0.55 + 0.45 * side) + 0.1 * grit + 0.12 * id
    return [h, 0.52 + 0.24 * grit + 0.2 * (1 - inside * side), 0.12 + 0.2 * id + 0.18 * grit + 0.22 * inside * side + 0.1 * (1 - t)]
  } },
  metal: { relief: 1.4, at: (u, v) => {
    const dents = fbm(u, v, 8, 8, 71), brush = noise(u, v, 8, 150, 73)
    return [0.9 * dents + 0.1 * brush, 0.2 + 0.3 * dents + 0.13 * brush, 0.34 + 0.2 * dents + 0.1 * brush]
  } },
  // Overlapping pointed leaves with their own angle, tilt, tone and midrib.
  foliage: { relief: 6, at: leaves },
  cloth: { relief: 1.5, at: (u, v) => {
    const weave = 0.5 + 0.25 * Math.sin(u * 402.1) + 0.25 * Math.sin(v * 402.1), fold = fbm(u, v, 5, 5, 91)
    return [0.2 * weave + 0.7 * fold, 0.86 + 0.1 * weave, 0.3 + 0.14 * weave + 0.24 * fold]
  } },
  // Weathered cliff: horizontal strata broken by fractures.
  rock: { relief: 9, at: (u, v) => {
    const bend = fbm(u, v, 3, 3, 101)
    const strata = noise(u + 0.1 * bend, v + 0.12 * bend, 3, 15, 103)
    const [a, b] = cells(u + 0.16 * bend + 0.02 * strata, v + 0.2 * bend, 3, 105)
    const fracture = (1 - step(0.01, 0.13, b - a)) * step(0.35, 0.6, noise(u, v, 7, 7, 109))
    const grain = fbm(u, v, 18, 18, 107, 4)
    const h = 0.6 * strata + 0.35 * bend + 0.4 * grain - 0.24 * fracture
    return [h, 0.79 + 0.18 * grain, 0.11 + 0.27 * strata + 0.18 * bend + 0.34 * grain - 0.17 * fracture]
  } },
  water: { relief: 4, at: (u, v) => {
    const h = fbm(u + 0.05 * Math.sin(v * 6.283), v + 0.05 * Math.sin(u * 6.283), 5, 5, 111, 4)
    const ridge = 1 - Math.abs(2 * h - 1)
    return [0.6 * h + 0.4 * ridge * ridge, 0.05, h]
  } },
}

function build() {
  const data = new Uint8Array(size * size * 4 * kinds.length)
  const heights = new Float32Array(size * size)
  kinds.forEach((kind, layer) => {
    const start = layer * size * size * 4
    if (kind === 'noise') {
      // Four independent octaves for clouds, their shadows and ground variation.
      for (let j = 0, k = start; j < size; j++)
        for (let i = 0; i < size; i++) {
          const u = i / size, v = j / size
          data[k++] = 255 * fbm(u, v, 4, 4, 201, 6)
          data[k++] = 255 * fbm(u, v, 7, 7, 211, 5)
          data[k++] = 255 * fbm(u, v, 13, 13, 221, 4)
          data[k++] = 255 * (1 - cells(u, v, 9, 231)[0])
        }
      return
    }
    const { relief, at } = recipes[kind]
    let mean = 0
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const [h, rough, tone] = at(i / size, j / size)
        heights[j * size + i] = h
        const k = start + (j * size + i) * 4
        data[k + 2] = 255 * Math.min(1, Math.max(0, rough))
        const shade = Math.min(1, Math.max(0, tone))
        data[k + 3] = 255 * shade
        mean += shade / (size * size)
      }
    // Centre every map on 0.5 so detail never darkens the artist's palette.
    for (let k = start + 3; k < start + size * size * 4; k += 4) data[k] = Math.min(255, (data[k] * 0.5) / mean)
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const dx = heights[j * size + wrap(i - 1, size)] - heights[j * size + wrap(i + 1, size)]
        const dy = heights[wrap(j - 1, size) * size + i] - heights[wrap(j + 1, size) * size + i]
        const x = dx * relief, y = dy * relief, inverse = 1 / Math.hypot(x, y, 1)
        const k = start + (j * size + i) * 4
        data[k] = 127.5 + 127.5 * x * inverse
        data[k + 1] = 127.5 + 127.5 * y * inverse
      }
  })
  const texture = new DataArrayTexture(data, size, size, kinds.length)
  texture.format = RGBAFormat
  texture.type = UnsignedByteType
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

let maps: DataArrayTexture | undefined
export const surfaceMaps = () => (maps ??= build())
