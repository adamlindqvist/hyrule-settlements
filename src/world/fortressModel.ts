import { fortress, fortressPeaks, meadowHeight, random } from './field.ts'
import { Batch, outer, tau, type Point } from './geometry.ts'

const basalt = '#2b2438'
const stone = '#443750'
const trim = '#6d5a78'
const brass = '#c9853c'
const garnet = '#a81c3a'
const violet = '#9a45f0'
const pale = '#c182ff'

// Above the terrace, in the grip of the claws on the keep.
export const heart = { y: 36.6, z: -5 }

// Local +Z points towards the village. Ganondorf and the guards share the
// flat, eastern end of the terrace, in front of the gate.
export function fortressModel() {
  const b = new Batch(),
    lights = new Batch(),
    rock = new Batch()
  const rand = random(294)
  const base = fortress.y
  const edge = fortress.radius
  // The ground under a local point, relative to the terrace.
  const ground = (x: number, z: number) => meadowHeight(fortress.x + z, fortress.z - x) - base

  function shard(x: number, y: number, z: number, r: number, h: number, dx = 0, dz = 0) {
    lights.column(x, y, z, r * 0.72, r, h * 0.3, 5, violet, dx * 0.3, dz * 0.3)
    lights.column(x + dx * 0.3, y + h * 0.3, z + dz * 0.3, r, 0, h * 0.7, 5, pale, dx * 0.7, dz * 0.7)
  }

  // The island hangs from its rim in broken pillars, longest in the middle.
  for (const [radius, n, long, wide] of [
    [17.4, 26, 3.6, 2.5],
    [13.4, 17, 7, 3.3],
    [8.4, 11, 10, 3.6],
    [3.4, 6, 13, 3.4],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const [x, , z] = outer(0, 0, 0, radius + rand() * 0.9, ((i + rand() * 0.5) * tau) / n)
      const h = long + rand() * 3.4
      const w = wide * (0.82 + rand() * 0.34)
      rock.column(x, -1.6 - h, z, w * 0.16, w * 0.78, h * 0.6, 6, i % 2 ? '#352b42' : '#3f3249')
      rock.column(x, -1.6 - h * 0.4, z, w * 0.78, w, h * 0.4, 6, i % 2 ? '#4a3a50' : '#54404f')
      // A torn layer of the red desert is left under the rim.
      if (long < 7) rock.column(x, -1.9, z, w * 1.02, w * 0.98, 1.1, 6, i % 2 ? '#9a5040' : '#b06247')
    }
  }
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4, r = 2 + 11.5 * Math.sqrt((i + 0.5) / 13)
    const [x, , z] = outer(0, 0, 0, r, a)
    const w = 0.5 + rand() * 0.55, h = 3 + rand() * 2.6
    // Crystals point down between the pillars.
    const top = -4.2 - (14 - r) * 0.78
    lights.column(x, top - h * 0.7, z, 0.02, w, h * 0.7, 5, pale)
    lights.column(x, top, z, w, w * 0.6, h * 0.5, 5, violet)
  }

  // Slabs of the desert floor lean away from the crater, with magic seeping out.
  for (let i = 0; i < 24; i++) {
    const a = ((i + rand() * 0.6) * tau) / 24, r = 23 + rand() * 5
    const [x, , z] = outer(0, 0, 0, r, a)
    const w = 1.2 + rand() * 1.7, h = 2.8 + rand() * 3.4
    const y = ground(x, z) - 1.2
    rock.column(x, y, z, w * 1.25, w * 0.72, h, 5, i % 2 ? '#a4523c' : '#b9613f', 0.3 * h * Math.sin(a), 0.3 * h * Math.cos(a))
    if (i % 3) continue
    const [u, , v] = outer(0, 0, 0, 10 + rand() * 7, a)
    shard(u, ground(u, v) - 0.4, v, 0.45 + rand() * 0.4, 2.4 + rand() * 2.2, 0.5 * Math.sin(a), 0.5 * Math.cos(a))
  }

  b.column(0, -1.35, 0, edge - 0.5, edge, 0.95, 28, basalt)
  b.column(0, -0.4, 0, edge, edge, 0.34, 28, trim)
  b.column(0, -0.06, 0, edge - 0.2, edge - 0.2, 0.05, 28, stone)
  rock.column(0, -1.9, 0, edge - 1.6, edge - 0.6, 1.8, 28, '#54404f')
  // Large paving stones, and a carpet from the gate to the head of the bridge.
  for (let i = -6; i <= 6; i++)
    for (let j = 0; j < 5; j++) {
      const x = i * 1.75, z = 10.2 + j * 1.8
      if (Math.hypot(x, z) > edge - 1.6) continue
      b.box(x, 0, z, 1.7, 0.05, 1.75, (i + j) % 2 ? '#5c4a69' : '#665374')
    }
  b.box(0, 0.03, 13.7, 4.7, 0.03, 9.2, '#7d1a35')
  for (const s of [-1, 1]) b.box(s * 2.12, 0.047, 13.7, 0.12, 0.012, 9.2, brass)

  // A ring wall with teeth along the top. The front is an open balcony, so
  // Ganondorf and the sleeping guard can be seen from below.
  for (let i = 0; i < 62; i++) {
    const a = (i * tau) / 62
    const p = outer(0, 0, 0, edge - 0.8, a)
    if (Math.cos(a) > 0.7) {
      if (Math.cos(a) < 0.95) b.box(p[0], 0.16, p[2], 1.86, 0.32, 0.5, trim, 0, a)
      continue
    }
    b.box(...p, 1.86, 2.1, 0.95, basalt, 0, a)
    b.box(p[0], 1.12, p[2], 1.9, 0.16, 1.16, trim, 0, a)
    if (i % 2) b.column(p[0], 1.18, p[2], 0.5, 0, 1.75, 4, stone, 0.35 * Math.sin(a), 0.35 * Math.cos(a))
  }

  function tower(x: number, z: number, r: number, h: number, spire = 3.4) {
    b.column(x, 0, z, r * 1.18, r, h, 8, basalt)
    for (const y of [0.2, h * 0.53, h - 0.7]) {
      b.column(x, y, z, r * 1.11, r * 1.18, 0.55, 8, stone)
      b.column(x, y + 0.55, z, r * 1.18, r * 1.18, 0.12, 8, brass)
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8
      const [u, , v] = outer(x, 0, z, r, a)
      const tall = Math.min(3.6, h * 0.2)
      lights.box(u, h * 0.76, v, r * 0.17, tall, 0.2, violet, 0, a)
      lights.box(u, h * 0.76 + tall / 2, v, r * 0.12, r * 0.12, 0.2, violet, Math.PI / 4, a)
      const [dx, , dz] = outer(0, 0, 0, r * 0.62, a)
      b.column(u, h - 0.35, v, r * 0.25, 0, r * 1.45, 5, stone, dx, dz)
    }
    b.column(x, h - 0.16, z, r * 1.14, r * 0.58, r * 0.86, 8, '#4c1c3c')
    b.column(x, h - 0.16 + r * 0.86, z, r * 0.6, 0, r * spire, 8, '#201a30')
    b.column(x, h + r * (spire + 0.3), z, r * 0.12, 0, r * 0.9, 6, brass)
  }

  // Tapering segments along a curve make the horns and claws.
  function horn(points: Point[], radius: number, color: string) {
    for (let i = 1; i < points.length; i++) {
      const [x, y, z] = points[i - 1], [u, v, w] = points[i]
      const n = points.length - 1
      b.column(x, y, z, radius * (1 - (i - 1) / n), i === n ? 0 : radius * (1 - i / n), v - y, 6, color, u - x, w - z)
    }
  }

  // The keep. Four claws close around the heart above its crown.
  const kz = heart.z
  b.column(0, 0, kz, 7.4, 6.2, 15, 10, basalt)
  b.column(0, 15, kz, 6.2, 5.3, 11, 10, basalt)
  for (const [y, r] of [[0.2, 7.5], [9.6, 6.75], [15, 6.4], [22.6, 5.7]] as const) {
    b.column(0, y, kz, r, r + 0.45, 0.8, 10, stone)
    b.column(0, y + 0.8, kz, r + 0.45, r + 0.45, 0.17, 10, brass)
  }
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10
    for (const [y, r, tall] of [[18.9, 5.86, 4.4], [12.4, 6.45, 2.5]] as const) {
      const [u, , v] = outer(0, 0, kz, r, a)
      lights.box(u, y, v, 0.86, tall, 0.34, violet, 0, a)
      lights.box(u, y + tall / 2, v, 0.61, 0.61, 0.34, violet, Math.PI / 4, a)
    }
    const [u, , v] = outer(0, 0, kz, 5.9, a)
    b.column(u, 25.6, v, 0.85, 0, 4.4, 5, stone, 1.9 * Math.sin(a), 1.9 * Math.cos(a))
  }
  b.column(0, 26, kz, 6.4, 7.2, 1.5, 10, stone)
  b.column(0, 27.5, kz, 7.2, 7.2, 0.25, 10, brass)
  b.column(0, 27.75, kz, 5.2, 1.6, 3.1, 10, '#4c1c3c')
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) * tau) / 4
    const curve = ([[5.6, 27], [7.8, 30.6], [8.5, 34.6], [7.6, 38.6], [5.2, 42], [2, 44.6]] as const)
      .map(([r, y]) => outer(0, y, kz, r, a))
    horn(curve, 1.65, '#241d34')
    const [x, , z] = outer(0, 0, kz, 7.9, a)
    b.column(x, 30.2, z, 1.42, 1.38, 0.5, 8, brass)
  }

  for (const s of [-1, 1]) {
    tower(s * 6.6, -12.2, 2.9, 23)
    tower(s * 11.4, -5.6, 3.5, 18.5)
    tower(s * 13.6, 4.2, 2.8, 12)
    tower(s * 6.9, 6.4, 2.55, 14.5)
    // Flying buttresses tie the outer towers to the keep.
    b.column(s * 10.2, 11, -4.8, 0.8, 0.55, 8, 5, stone, -s * 5, 0)
    b.column(s * 11.6, 7.4, 3.2, 0.75, 0.55, 6.2, 5, stone, -s * 6, -4.6)
    b.box(s * 10.4, 3.6, 4.2, 5.2, 7.2, 3.6, stone)
    b.box(s * 10.4, 7.3, 4.2, 5.5, 0.35, 3.9, trim)

    // Pointed garnet standards on the gate towers.
    const x = s * 6.9, z = 9.45
    b.box(x, 6.5, z, 2.1, 6.6, 0.1, garnet)
    b.tri([x - 1.05, 3.2, z + 0.05], [x, 1.8, z + 0.05], [x + 1.05, 3.2, z + 0.05], garnet)
    b.box(x, 9.85, z, 2.9, 0.2, 0.34, brass)
    b.box(x, 7.2, z + 0.08, 1.15, 1.15, 0.07, brass, Math.PI / 4)
    b.box(x, 7.2, z + 0.13, 0.66, 0.66, 0.07, garnet, Math.PI / 4)
    b.column(x, 4.3, z + 0.12, 0.02, 0.2, 2.3, 4, brass)

    // Braziers with violet fire flank the carpet.
    const u = s * 6.4, v = 14.2
    b.column(u, 0, v, 0.72, 0.4, 1.7, 7, basalt)
    b.column(u, 1.7, v, 0.42, 0.95, 0.62, 7, brass)
    for (let i = -1; i < 2; i++)
      lights.column(u + i * 0.36, 2.32, v, 0.4, 0, i ? 1 : 1.75, 5, i ? violet : pale, i * 0.28, -0.18)
    // Curved horns rise beside the head of the bridge.
    const foot = [s * 5.1, 0, 17] as const
    horn(([[0, -0.4, 0], [1, 1.9, 0.3], [1.3, 4, 0.2], [0.7, 5.9, -0.2], [-0.5, 7.2, -0.7]] as const)
      .map(([dx, y, dz]): Point => [foot[0] + s * dx, y, foot[2] + dz]), 0.62, stone)
  }

  // The gatehouse, crowned with spikes, with a tall pointed arch.
  b.box(0, 6.6, 4.6, 11.4, 13.2, 8.4, basalt)
  b.box(0, 13.2, 4.8, 12.2, 0.8, 9, trim)
  for (let i = -3; i <= 3; i++) b.column(i * 1.65, 13.5, 8.6, 0.66, 0, 3.4 - Math.abs(i) * 0.55, 4, basalt)
  for (const [radius, z, color] of [
    [3.9, 8.86, trim],
    [3.5, 8.92, brass],
    [3.3, 8.98, '#130d1e'],
  ] as const) {
    b.box(0, 2.6, z, radius * 2, 5.2, 0.06, color)
    b.tri([-radius, 5.2, z + 0.03], [radius, 5.2, z + 0.03], [0, 5.2 + radius * 1.02, z + 0.03], color)
  }
  for (let i = -5; i <= 5; i++) {
    const h = 8.3 - Math.abs(i) * 0.56
    b.box(i * 0.58, h / 2, 9.06, 0.13, h, 0.13, i ? stone : brass)
  }
  for (const y of [0.5, 2.9, 5.1]) b.box(0, y, 9.14, 6.6, 0.18, 0.18, '#8a5a3c')
  // An eye-shaped jewel watches from above the arch.
  b.box(0, 11, 9, 2, 2, 0.26, brass, Math.PI / 4)
  lights.box(0, 11, 9.16, 1.45, 1.45, 0.16, '#ff5a86', Math.PI / 4)
  b.box(0, 11, 9.28, 0.28, 1.3, 0.1, basalt)

  // Wind-carved sandstone buttes beyond the dunes.
  for (let i = 0; i < 13; i++) {
    const x = (rand() - 0.5) * 150
    const z = -46 - rand() * 36
    const r = 2.7 + rand() * 6
    const h = 4 + rand() * 10
    let previous: Point[] = []
    const profile = Array.from({ length: 9 }, () => 0.74 + rand() * 0.47)
    for (const [y, radius, color] of [
      [0, 1.9, ''],
      [h + 5, 1.04, '#c9683b'],
      [h + 8, 1, '#e78d4b'],
      [h + 8.6, 1.06, '#f4b162'],
      [h + 11, 0.92, '#c8603a'],
      [h + 11, 0, '#faa959'],
    ] as const) {
      const ring = profile.map((v, j) => outer(x, y - base, z, r * v * radius, (j * tau) / 9))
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
