import { fortress, fortressPeaks, random, stairs, stairHeight } from './field.ts'
import { Batch, outer, tau, type Point } from './geometry.ts'

const basalt = '#30293b'
const stone = '#49394a'
const trim = '#776074'
const brass = '#db9141'
const garnet = '#af213a'

// Local +Z points towards the village. The lookout and the guards share the
// flat, eastern end of the terrace, nine units from the centre of the keep.
export function fortressModel() {
  const b = new Batch(),
    lights = new Batch(),
    rock = new Batch()
  const rand = random(294)
  const base = fortress.y
  for (let i = 0; i < 32; i++) {
    const a = (i * tau) / 32
    const [x, , z] = outer(0, 0, 0, 10.1 + rand() * 1.4, a)
    const h = base - 1 - rand() * 3
    const r = 1.7 + rand() * 1.4
    rock.column(x, -base, z, r * 1.4, r, h * 0.53, 6, '#904638')
    rock.column(x, -base + h * 0.53, z, r, r * 0.93, h * 0.47, 6, '#bf6141')
    rock.column(x, -base + h, z, r * 0.96, r * 0.9, 0.55, 6, '#f4a155')
  }
  rock.column(0, -base, 0, 14, 11.6, base - 1, 16, '#9d513e')
  b.column(0, -1.02, 0, 11.5, 12, 0.7, 16, basalt)
  b.column(0, -0.32, 0, 12, 12, 0.3, 16, trim)
  b.column(0, -0.02, 0, 11.82, 11.82, 0.02, 16, stone)
  // The eastern staircase connects the desert pass to the terrace.
  const depth = (stairs.foot - stairs.top) / stairs.count
  for (let i = 0; i < stairs.count; i++) {
    const x = stairs.foot - (i + 0.5) * depth
    const z = x - fortress.x
    const h = stairHeight(x - depth / 2)
    b.box(0, h / 2 - base, z, 3.8, h, depth, i % 2 ? stone : basalt)
    for (const side of [-1, 1]) b.box(side * 1.8, h - base + 0.07, z, 0.24, 0.14, depth, trim)
  }
  // Large paving stones, brass bands and a carpet descending from the gate.
  for (let i = -4; i <= 4; i++)
    for (let j = 0; j < 4; j++) {
      const z = 5.76 + j * 1.6
      if (Math.hypot(i * 1.55, z) > 10.7) continue
      b.box(i * 1.55, 0, z, 1.51, 0.038, 1.56, (i + j) % 2 ? '#7b6872' : '#88747a')
    }
  b.box(0, 0.024, 7.7, 3.3, 0.028, 6.4, '#842339')
  for (const s of [-1, 1]) b.box(s * 1.48, 0.04, 7.7, 0.076, 0.01, 6.4, brass)
  for (let i = 0; i < 42; i++) {
    const a = (i * tau) / 42
    if (Math.cos(a) > 0.84) continue
    const p = outer(0, 0, 0, 11.27, a)
    b.box(...p, 1.73, 1.54, 0.83, basalt, 0, a)
    b.box(p[0], 1, p[2], 0.98, 0.67, 0.9, stone, 0, a)
    b.box(p[0], 1.35, p[2], 1.05, 0.12, 1, trim, 0, a)
  }

  function tower(x: number, z: number, r: number, h: number) {
    b.column(x, 0, z, r * 1.16, r, h, 8, basalt)
    for (const y of [0.2, h * 0.53, h - 0.7]) {
      b.column(x, y, z, r * 1.11, r * 1.18, 0.46, 8, stone)
      b.column(x, y + 0.45, z, r * 1.18, r * 1.18, 0.11, 8, brass)
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8
      const [u, , v] = outer(x, 0, z, r, a)
      lights.box(u, h * 0.766, v, r * 0.16, h * 0.226, 0.18, '#ffb357', 0, a)
      const [dx, , dz] = outer(0, 0, 0, r * 0.48, a)
      b.column(u, h - 0.35, v, r * 0.24, 0, r * 1.28, 5, stone, dx, dz)
    }
    b.column(x, h - 0.16, z, r * 1.14, r * 0.6, r * 0.82, 8, '#5b233b')
    b.column(x, h - 0.16 + r * 0.82, z, r * 0.62, 0, r * 2.26, 8, '#241c31')
    b.column(x, h + r * 2.61, z, r * 0.13, 0, r, 6, brass)
  }
  tower(0, -3.4, 3.87, 13.4)
  for (const s of [-1, 1]) {
    tower(s * 6.2, -4.7, 2.43, 10.8)
    tower(s * 8.32, 2.93, 1.85, 7.3)
    b.box(s * 5.2, 2.44, 1, 4.77, 4.88, 6.13, stone)
    tower(s * 4.02, 3.39, 1.86, 8.25)
    // Pointed garnet standards suspended from the gate towers.
    const x = s * 4.02
    b.box(x, 4.01, 5.45, 1.33, 3.96, 0.085, garnet)
    b.tri([x - 0.67, 2.04, 5.5], [x, 1.14, 5.5], [x + 0.67, 2.04, 5.5], garnet)
    b.box(x, 6.06, 5.45, 1.95, 0.135, 0.22, brass)
    b.box(x, 4.31, 5.52, 0.77, 0.77, 0.05, brass, Math.PI / 4)
    b.box(x, 4.31, 5.56, 0.44, 0.44, 0.05, garnet, Math.PI / 4)
    b.column(x, 2.55, 5.54, 0.018, 0.145, 1.48, 4, brass)
    // Braziers flank the lookout.
    b.column(s * 5.25, 0, 8.25, 0.56, 0.31, 1.28, 7, basalt)
    b.column(s * 5.25, 1.28, 8.25, 0.32, 0.68, 0.46, 7, brass)
    for (let i = -1; i < 2; i++)
      lights.column(
        s * 5.25 + i * 0.263,
        1.74,
        8.25,
        0.29,
        0,
        i ? 0.73 : 1.25,
        5,
        i ? '#ff6628' : '#ffcb47',
        i * 0.21,
        -0.14,
      )
  }
  b.box(0, 3.94, 1.95, 6.58, 7.88, 5.88, basalt)
  b.box(0, 7.78, 2.17, 7.21, 0.56, 6.37, trim)
  for (let i = -2; i <= 2; i++) b.column(i * 1.2, 8, 4.94, 0.49, 0, 1.68 - Math.abs(i) * 0.32, 4, basalt)
  // Recessed, pointed arch and a gilded portcullis.
  for (const [radius, z, color] of [
    [2.67, 4.92, trim],
    [2.39, 4.95, brass],
    [2.28, 4.98, '#1b1423'],
  ] as const) {
    b.box(0, 1.86, z, radius * 2, 3.72, 0.05, color)
    b.tri([-radius, 3.72, z + 0.025], [radius, 3.72, z + 0.025], [0, 3.72 + radius * 0.88, z + 0.025], color)
  }
  for (let i = -4; i <= 4; i++) {
    const h = 5.58 - Math.abs(i) * 0.418
    b.box(i * 0.48, h / 2, 5.03, 0.092, h, 0.105, i ? stone : brass)
  }
  for (const y of [0.35, 2.16, 3.6]) b.box(0, y, 5.11, 4.6, 0.135, 0.14, '#996344')
  b.box(0, 6.58, 5.15, 1.32, 1.32, 0.19, brass, Math.PI / 4)
  lights.box(0, 6.58, 5.28, 0.96, 0.96, 0.12, '#ff703a', Math.PI / 4)
  b.box(0, 6.58, 5.37, 0.19, 0.82, 0.075, basalt)

  // Wind-carved sandstone buttes beyond the dunes.
  for (let i = 0; i < 13; i++) {
    const x = (rand() - 0.5) * 123
    const z = -38 - rand() * 39
    const r = 2.7 + rand() * 6
    const h = 4 + rand() * 10
    let previous: Point[] = []
    const profile = Array.from({ length: 9 }, () => 0.74 + rand() * 0.47)
    for (const [y, radius, color] of [
      [-base, 1.9, ''],
      [h - 6, 1.04, '#c9683b'],
      [h - 3, 1, '#e78d4b'],
      [h - 2.4, 1.06, '#f4b162'],
      [h, 0.92, '#c8603a'],
      [h, 0, '#faa959'],
    ] as const) {
      const ring = profile.map((v, j) => outer(x, y, z, r * v * radius, (j * tau) / 9))
      if (previous.length)
        ring.forEach((p, j) => {
          const k = (j + 1) % ring.length
          rock.quad(previous[j], previous[k], ring[k], p, color)
        })
      previous = ring
    }
  }
  // Carry the same folds through the strata, narrowing to broken, sunlit peaks.
  for (const [x, z, radius, summit] of fortressPeaks) {
    const folds = Array.from({ length: 10 }, () => ({
      width: 0.72 + rand() * 0.37,
      rise: (rand() - 0.5) * 0.1,
    }))
    const lean = (rand() - 0.5) * radius * 0.45
    const crown = 0.1 + rand() * 0.17
    let previous: Point[] = []
    for (const [level, scale, color] of [
      [0, 1, ''],
      [0.34, 0.69, '#a6543c'],
      [0.56, 0.55, '#bd6040'],
      [0.61, 0.54, '#ef9955'],
      [0.74, 0.46, '#b2573b'],
      [0.78, crown + 0.09, '#db8048'],
      [0.93, crown, '#b65b39'],
      [0.97, crown * 1.04, '#e99754'],
      [1, 0, '#fbae63'],
    ] as const) {
      const ring = folds.map(({ width, rise }, i) =>
        outer(
          x + lean * level,
          summit * (level + rise * Math.min(1.6, scale * 4)) - base,
          z,
          radius * width * scale,
          (i * tau) / folds.length,
        ),
      )
      if (previous.length)
        ring.forEach((p, i) => {
          const j = (i + 1) % ring.length
          if (scale) rock.quad(previous[i], previous[j], ring[j], p, color)
          else rock.tri(previous[i], previous[j], p, color)
        })
      previous = ring
    }
  }
  return { walls: b.geometry(), lights: lights.geometry(), rock: rock.geometry() }
}
