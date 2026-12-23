import { Batch, outer, tau, type Point } from './geometry.ts'
import { clamp, lerp, LIMIT, random, zora } from './field.ts'
import { crescentEnd, crescentFork, crescentRadius, lakeZ, ringFork, ringHeight, ringRadius, towerRadius, towers } from './zoraWalks.ts'

const pearl = '#fff9df', ice = '#c9f4f4', stone = '#73b5d4', cobalt = '#235997'
const gold = '#ffc759', teal = '#069fac', navy = '#193c74', aqua = '#52fff9'
export { ringRadius, ringHeight }
export const landingZ = zora.x - LIMIT - 0.01
export const gapStart = 26.5, gapEnd = 35.5, stones = 6
export const stoneLength = (gapEnd - gapStart) / stones
export function crossingHeight(z: number) {
  return lerp(ringHeight, 1.66, clamp((z - 24.15) / (landingZ - 24.15), 0, 1))
}

const balcony = 8.4
const sides = [-1, 1]

// Local +Z points west along the approach. The beaded edges of the bridges
// and fluted roofs follow the same curves as the stone surfaces.
export function zoraModel() {
  const b = new Batch(), glow = new Batch()
  function jewel(x: number, y: number, z: number, r: number) {
    b.column(x, y, z, r * 1.15, r * 0.6, r * 0.6, 8, gold)
    glow.column(x, y + r * 0.5, z, r * 0.4, r, r * 1.35, 6, '#00dafa')
    glow.column(x, y + r * 1.85, z, r, 0, r * 2.15, 6, aqua)
  }
  function pier(x: number, y: number, z: number, r: number) {
    b.column(x, -0.5, z, r * 1.4, r * 0.77, 1.3, 8, cobalt)
    b.column(x, 0.8, z, r * 0.77, r * 0.6, y - 2, 8, teal)
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6
      b.column(...outer(x, 0.58, z, r * 0.8, a), r * 0.23, r * 0.13, y - 1.6, 5, ice)
    }
    b.column(x, y - 1.7, z, r * 0.72, r * 1.52, 1.25, 10, stone)
    b.column(x, y - 1.5, z, r, r * 1.05, 0.12, 10, gold)
  }
  function dais(x: number, y: number, z: number, r: number) {
    pier(x, y, z, r * 0.49)
    b.column(x, y - 1.45, z, r * 0.55, r, 1.08, 32, cobalt)
    b.column(x, y - 0.4, z, r, r * 1.01, 0.12, 32, gold)
    b.column(x, y - 0.28, z, r * 1.01, r, 0.28, 32, ice)
    b.column(x, y, z, r * 0.93, r * 0.92, 0.035, 32, teal)
    b.column(x, y + 0.035, z, r * 0.86, r * 0.85, 0.035, 32, pearl)
  }

  type Path = (t: number, side: number, lift: number) => Point
  function bridge(path: Path, n: number, width: number, arcade = false) {
    for (let i = 0; i < n; i++) {
      const a = i / n, d = (i + 1) / n
      const depth = (t: number) => arcade ? -0.7 - 2.85 * Math.abs(2 * t - 1) ** 3 : -0.63
      const strip = (x: number, h: number, u: number, k: number, color: string) =>
        b.quad(path(a, x, h), path(a, u, k), path(d, u, k), path(d, x, h), color)
      strip(-width, 0, width, 0, i % 2 ? ice : '#e5f6ea')
      b.quad(path(a, -width, depth(a)), path(a, width, depth(a)),
        path(d, width, depth(d)), path(d, -width, depth(d)), stone)
      for (const s of sides) {
        const w = width * s
        b.quad(path(a, w, depth(a)), path(d, w, depth(d)), path(d, w, 0), path(a, w, 0), stone)
        strip(w, -0.42, w * 1.05, -0.32, gold)
        strip(w * 1.05, -0.32, w * 1.05, 0.15, cobalt)
        strip(w * 1.05, 0.15, w * 0.84, 0.15, pearl)
        strip(w * 0.84, 0.15, w * 0.74, 0, teal)
        if (arcade) {
          const edge = w * 1.012
          b.quad(path(a, edge, depth(a)), path(d, edge, depth(d)),
            path(d, edge, depth(d) + 0.2), path(a, edge, depth(a) + 0.2), ice)
        }
      }
    }
  }
  function span(x: number, y: number, z: number, u: number, h: number, v: number, w: number) {
    const length = Math.hypot(u - x, v - z)
    bridge((t, s, lift) => [
      lerp(x, u, t) + s * (v - z) / length,
      lerp(y, h, t) + lift,
      lerp(z, v, t) - s * (u - x) / length,
    ], Math.ceil(length * 1.6), w)
  }

  // Scalloped, upturned eaves taper into a tall crest. Each bay has a
  // contrasting central panel and a raised ivory rib at either edge.
  function canopy(x: number, y: number, z: number, r: number, h: number, bays: number) {
    const profile = [[1, 0, 0.15], [0.76, 0.12, 0.08], [0.5, 0.4, 0.04], [0.23, 0.64, 0.01], [0.05, 1, 0]]
    for (let i = 0; i < bays; i++) {
      const point = (layer: number, t: number, lift = 0): Point => {
        const [radius, rise, wave] = profile[layer]
        const ridge = (2 * t - 1) ** 2
        return outer(x, y + (rise + wave * ridge) * h + lift, z,
          r * radius * (0.91 + 0.09 * ridge), (i + t) * tau / bays)
      }
      for (let k = 0; k < 4; k++) {
        const a = k / 4, d = a + 0.25
        for (let j = 0; j < profile.length - 1; j++) {
          b.quad(point(j, a), point(j, d), point(j + 1, d), point(j + 1, a),
            k === 0 || k === 3 ? '#1779bb' : j % 2 ? '#0bcccf' : '#12aed2')
        }
        b.quad(point(0, a), point(0, d), point(0, d, -0.18), point(0, a, -0.18), gold)
        b.tri(point(0, a, -0.18), point(0, d, -0.18), [x, y + 0.1, z], cobalt)
      }
      for (let j = 0; j < profile.length - 1; j++) {
        const [u, v, w] = point(j, 0), [p, q, m] = point(j + 1, 0)
        b.column(u, v, w, r * 0.037, r * 0.025, q - v, 6, ice, p - u, m - w)
      }
      jewel(...point(0, 0), r * 0.04)
    }
    jewel(x, y + h - 0.14, z, r * 0.126)
  }

  function pavilion(x: number, y: number, z: number, r: number, h: number, angle = 0) {
    dais(x, y, z, r)
    for (let i = 0; i < 6; i++) {
      const [u, , v] = outer(x, y, z, r * 0.72, angle + i * tau / 6)
      b.column(u, y, v, 0.31, 0.14, h, 7, pearl)
      b.column(u, y + h - 0.72, v, 0.16, 0.46, 0.74, 7, stone)
      b.column(u, y + 0.48, v, 0.3, 0.3, 0.13, 7, gold)
    }
    canopy(x, y + h, z, r * 1.14, r * 1.24, 6)
  }

  for (let i = 0; i < 16; i++) {
    const a = i * tau / 16
    bridge((t, s, h) => outer(0, ringHeight + h, 0, ringRadius + s, a + t * tau / 16), 10, 1.45, true)
    // The crescent branches off through an open landing on either side.
    const fork = i === 3 ? ringFork : i === 13 ? -ringFork : undefined
    const p = outer(0, ringHeight, 0, ringRadius, fork ?? a)
    if (fork !== undefined) {
      dais(p[0], p[1] + 0.055, p[2], 3.1)
    } else if (i === 6 || i === 10) {
      // Place the columns astride the path, leaving room for walkers.
      pavilion(p[0], p[1] + 0.015, p[2], 3.2, 3.25, a)
    } else if (i === 0 || i === 5 || i === 8 || i === 11) {
      dais(p[0], p[1] + 0.055, p[2], 2.45)
    } else {
      pier(...p, 1.28)
      for (const s of sides) {
        const [x, y, z] = outer(0, ringHeight, 0, ringRadius + 1.36 * s, a)
        b.column(x, y, z, 0.38, 0.24, 0.77, 6, cobalt)
        jewel(x, y + 0.77, z, 0.24)
      }
    }
  }

  // The outer district: a wide crescent behind the palace and an avenue across the water.
  for (const s of sides) {
    const bays = 10, bay = (Math.PI - crescentFork) / bays
    for (let i = 0; i < bays; i++) {
      const start = crescentFork + i * bay + (i ? 0 : 0.045), end = crescentFork + (i + 1) * bay
      bridge((t, u, h) => outer(0, ringHeight + h, lakeZ, crescentRadius + u, s * lerp(start, end, t)), 12, 1.45, true)
      if (!i) continue
      const a = s * (crescentFork + i * bay)
      const p = outer(0, ringHeight, lakeZ, crescentRadius, a)
      if (i === 2 || i === 5 || i === 8) pavilion(p[0], p[1] + 0.015, p[2], 2.6, 3.25, a)
      else {
        pier(...p, 1.28)
        for (const u of sides) {
          const [x, y, z] = outer(0, ringHeight, lakeZ, crescentRadius + 1.36 * u, a)
          b.column(x, y, z, 0.38, 0.24, 0.77, 6, cobalt)
          jewel(x, y + 0.77, z, 0.24)
        }
      }
    }
  }
  dais(0, ringHeight + 0.055, crescentEnd, 3.1)
  const plaza = (crescentEnd - ringRadius) / 2
  span(0, ringHeight, -ringRadius - 1.6, 0, ringHeight, plaza, 1.45)
  span(0, ringHeight, plaza, 0, ringHeight, crescentEnd + 1.6, 1.45)
  pavilion(0, ringHeight + 0.055, plaza, 3.6, 4.2)
  for (const z of [(plaza - ringRadius) / 2, (plaza + crescentEnd) / 2]) {
    pier(0, ringHeight, z, 1.28)
    for (const s of sides) jewel(s * 1.36, ringHeight + 0.14, z, 0.26)
  }
  // Slender towers rise above the crescent and frame the palace from the meadow.
  for (const { x, z } of towers) {
    const y = ringHeight + 0.1
    dais(x, y, z, towerRadius)
    b.column(x, y, z, 2.2, 1.7, 1.1, 12, cobalt)
    b.column(x, y + 1.1, z, 1.7, 1.15, 8.4, 12, pearl)
    for (const h of [1.1, 4.2, 7.3]) b.column(x, y + h, z, 1.86 - h * 0.065, 1.8 - h * 0.065, 0.22, 12, gold)
    for (let i = 0; i < 6; i++) {
      const [u, , v] = outer(x, 0, z, 1.36, i * tau / 6)
      glow.column(u, y + 5, v, 0.2, 0.3, 1.3, 6, '#37ecff')
      glow.column(u, y + 6.3, v, 0.3, 0, 0.6, 6, aqua)
    }
    b.column(x, y + 9.5, z, 1.15, 2.2, 0.8, 12, stone)
    b.column(x, y + 10.3, z, 2.2, 2.2, 0.16, 12, gold)
    canopy(x, y + 10.4, z, 2.8, 4.6, 6)
  }

  // Fork around the lower fountain court, then reunite at the palace stairs.
  for (const s of sides) {
    bridge((t, u, lift) => outer(0, ringHeight + lift + 0.08, 10.5, 7.1 + u, s * Math.PI * t), 28, 1.2)
    for (let i = 1; i <= 3; i++) {
      const a = i * Math.PI / 4 * s
      pier(...outer(0, ringHeight, 10.5, 7.1, a), 1.1)
      jewel(...outer(0, ringHeight + 0.2, 10.5, 8.18, a), 0.29)
    }
    span(s * 7.1, balcony, -6.6, s * 20.25, ringHeight + 0.06, -8.38, 1.24)
    pier(s * 15, 6.7, -7.82, 1)
  }
  span(0, ringHeight, 21.9, 0, ringHeight + 0.08, 17.4, 1.54)
  // Leave two solid abutments. The six missing stones share one sloping mesh.
  span(0, ringHeight, 24.15, 0, crossingHeight(gapStart), gapStart, 1.82)
  span(0, crossingHeight(gapEnd), gapEnd, 0, crossingHeight(landingZ), landingZ, 1.82)
  for (const z of [gapStart - 0.45, gapEnd + 0.45]) {
    const y = crossingHeight(z)
    pier(0, y, z, 1.24)
    for (const s of sides) jewel(s * 1.68, y + 0.14, z, 0.29)
  }
  const block = new Batch(), ruins = new Batch(), rand = random(829)
  const half = stoneLength / 2
  const slab = (x: number, y: number, z: number): Point => [x, y + crossingHeight(31 + z) - crossingHeight(31), z]
  const band = (x: number, h: number, u: number, k: number, color: string) =>
    block.quad(slab(x, h, -half), slab(x, h, half), slab(u, k, half), slab(u, k, -half), color)
  band(-1.45, 0, 1.45, 0, pearl)
  band(-1.82, -0.63, 1.82, -0.63, stone)
  for (const s of sides) {
    band(s * 1.45, 0, s * 1.57, 0.15, teal)
    band(s * 1.57, 0.15, s * 1.91, 0.15, pearl)
    band(s * 1.91, 0.15, s * 1.91, -0.32, cobalt)
    band(s * 1.91, -0.32, s * 1.82, -0.42, gold)
    band(s * 1.82, -0.42, s * 1.82, -0.63, stone)
    const z = s * half
    block.quad(slab(-1.82, 0, z), slab(1.82, 0, z), slab(1.82, -0.63, z), slab(-1.82, -0.63, z), stone)
    block.quad(slab(-1.45, 0.008, z), slab(1.45, 0.008, z), slab(1.45, 0.008, z * 0.93), slab(-1.45, 0.008, z * 0.93), ice)
    const lip = s < 0 ? gapEnd : gapStart
    ruins.box(0, crossingHeight(lip) - 0.33, lip, 3.64, 0.62, 0.1, stone)
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * 0.51
      ruins.box(x, crossingHeight(lip) - 0.29, lip + s * rand() * 0.45,
        0.5, 0.54, 0.58, i % 2 ? ice : stone, rand() * 0.25, rand() * 0.35)
    }
  }
  ruins.column(0, -0.5, 31, 1.55, 1.05, 1.65, 8, cobalt)
  for (let i = 0; i < 17; i++) {
    const [x, , z] = outer(0, 0, 31, 0.5 + rand() * 3.25, rand() * tau)
    ruins.box(x, Math.abs(x) + Math.abs(z - 31) < 1.4 ? 1.14 : 0.04, z,
      0.46 + rand(), 0.26 + rand() * 0.47, 0.72, [stone, pearl, cobalt][i % 3], rand() * 1.2, rand() * tau)
  }
  for (const s of sides) {
    b.column(2.2 * s, 0.45, 39.5, 0.72, 0.48, 2.3, 8, cobalt)
    b.column(2.2 * s, 2.75, 39.5, 0.48, 0.67, 0.38, 8, pearl)
    jewel(2.2 * s, 3.13, 39.5, 0.49)
  }
  dais(0, ringHeight + 0.1, 17.6, 2.48)
  dais(0, ringHeight + 0.1, 3.45, 2.48)
  dais(0, 2.2, 10.5, 4.15)
  b.column(0, 2.28, 10.5, 3.7, 3.84, 0.36, 24, cobalt)
  b.column(0, 2.64, 10.5, 3.84, 3.7, 0.15, 24, gold)
  glow.column(0, 2.79, 10.5, 3.54, 3.54, 0.02, 24, '#47e9fb')
  b.column(0, 2.8, 10.5, 1.4, 0.48, 1.1, 10, stone)
  b.column(0, 3.9, 10.5, 0.48, 1.35, 0.66, 10, pearl)
  jewel(0, 4.56, 10.5, 0.89)
  for (let i = 0; i < 10; i++) {
    const jet = (t: number, s: number) =>
      outer(0, 4.52 + t * (2.9 - 4.65 * t), 10.5, 1.22 + 1.92 * t, i * tau / 10 + s * 0.044)
    for (let j = 0; j < 8; j++) {
      const t = j / 8, u = (j + 1) / 8
      glow.quad(jet(t, -1), jet(t, 1), jet(u, 1), jet(u, -1), '#ceffff')
    }
    glow.column(...jet(1, 0), 0.34, 0.24, 0.1, 7, '#ecffff')
  }

  dais(0, balcony, -7.8, 8.15)
  for (let i = 0; i < 17; i++) {
    const y = lerp(balcony + 0.08, ringHeight + 0.18, i / 16)
    b.box(0, y - 0.46, 0.1 + i * 0.24, 4.1, 0.92, 0.25, i % 2 ? pearl : ice)
  }
  for (const s of sides) {
    span(s * 2.12, balcony + 0.25, 0, s * 2.12, ringHeight + 0.38, 4.1, 0.23)
    jewel(s * 2.12, balcony + 0.34, 0, 0.37)
    pavilion(s * 7.45, balcony + 0.02, -8.65, 2.84, 4.35)
  }
  // The royal hall, with a fan of swept fins and a recessed, pointed portal.
  const cz = -8.7
  b.column(0, balcony, cz, 5.84, 5.22, 6.48, 24, cobalt)
  for (let i = 0; i < 12; i++) {
    const a = (i + 0.5) * tau / 12
    const [x, , z] = outer(0, 0, cz, 5.76, a)
    b.column(x, balcony, z, 0.5, 0.24, 6.2, 7, pearl)
    b.column(x, 13.42, z, 0.26, 0.87, 1.47, 7, ice)
    b.column(x, 9.35, z, 0.52, 0.5, 0.24, 7, gold)
    if (i) {
      const [u, , v] = outer(0, 0, cz, 5.53, i * tau / 12)
      glow.column(u, 10, v, 0.24, 0.4, 2.52, 6, '#37ecff')
      glow.column(u, 12.52, v, 0.4, 0, 1.16, 6, aqua)
    }
  }
  b.column(0, 14.54, cz, 5.48, 6.34, 0.53, 24, pearl)
  b.column(0, 15.07, cz, 6.34, 6.34, 0.22, 24, gold)
  canopy(0, 15.25, cz, 7.24, 8.6, 12)
  for (const s of sides) {
    for (let j = 0; j < 3; j++) {
      const x = s * (2.6 + j * 2), z = -12.4 + j * 0.47, h = 16 - j * 2.65
      b.column(x, balcony, z, 1.84, 0.8, h * 0.63, 8, stone, s * 2.5, -2.4)
      b.column(x + s * 2.5, balcony + h * 0.63, z - 2.4, 0.82, 0, h * 0.37, 8, ice, -s * 1.1, -0.64)
    }
    const arch = [[1.94, 8.45], [1.94, 11.28], [1.75, 12.2], [1.23, 13.12], [0, 14.45]]
    for (let i = 1; i < arch.length; i++) {
      const [x, y] = arch[i - 1], [u, h] = arch[i]
      b.quad([0, y, -2.4], [x * s, y, -2.4], [u * s, h, -2.4], [0, h, -2.4], navy)
      b.column(x * s, y, -2.4, 0.32, 0.32, h - y, 7, pearl, (u - x) * s)
      b.column(x * s, y, -2.1, 0.09, 0.09, h - y, 6, gold, (u - x) * s)
    }
    b.box(s * 0.075, 10.8, -2.34, 0.09, 4.6, 0.14, gold)
    for (let j = 0; j < 3; j++) {
      const x = s * (0.32 + 0.34 * j)
      b.column(x, 9.23, -2.33, 0.033, 0.045, 2.2 - j * 0.25, 5, gold)
      b.box(x, 11.46 - j * 0.25, -2.31, 0.22, 0.22, 0.08, teal, Math.PI / 4)
    }
  }
  jewel(0, 11.4, -2.04, 0.44)
  return { city: b.geometry(), lights: glow.geometry(), block: block.geometry(), ruins: ruins.geometry() }
}
