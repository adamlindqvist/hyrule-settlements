import { Color } from 'three'
import { random, smooth, zoraSea } from './field.ts'
import { islandRadius, islands, islets, lagoons, ringHeight, seaZ, waterfalls } from './zoraWalks.ts'
import { Batch, outer, tau, type Point } from './geometry.ts'

// Craggy banks climb to a lawn at the height of the bridges. The middle stays
// open for a landing. Keep the planting inside `groves` in zoraWalks.ts.
const top = ringHeight - 0.16
function rock(b: Batch, x: number, z: number, radius: number, rand: () => number) {
  const n = 22
  const rough = Array.from({ length: n }, () => 0.94 + rand() * 0.12)
  const layers: [number, number, string][] = [
    [1.26, -2, ''], [1.2, 0.35, '#5a8b9c'], [1.1, 0.9, '#e9dcaa'], [1.05, 2.9, '#4f7f97'],
    [0.98, 3.3, '#6b9d8c'], [0.93, top - 0.3, '#5b8ba3'], [0.86, top, '#7cc079'], [0, top + 0.02, '#8fd086'],
  ]
  let prev: Point[] = []
  for (const [scale, y, color] of layers) {
    const ring = rough.map((r, i) => outer(x, y, z, radius * scale * (scale > 0.9 ? r : 1), i * tau / n))
    if (prev.length) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      b.quad(prev[i], prev[j], ring[j], ring[i], color)
    }
    prev = ring
  }
  for (let i = 0; i < 13; i++) {
    const [u, , v] = outer(x, 0, z, radius * 1.16 + rand(), rand() * tau)
    b.blob(u, 0, v, 0.8 + rand() * 1.3, 0.7 + rand() * 1.4, 1.2, 6, i % 2 ? '#527d91' : '#66949f', rand)
  }
}

function pine(b: Batch, u: number, v: number, size: number) {
  b.column(u, top, v, 0.2, 0.16, 0.8, 6, '#6d5148')
  b.column(u, top + 0.6, v, size * 0.32, 0, size, 7, '#1c7466')
  b.column(u, top + 0.6 + size * 0.38, v, size * 0.23, 0, size * 0.82, 7, '#36a06f')
}

function island(b: Batch, x: number, z: number, side: number, rand: () => number) {
  rock(b, x, z, islandRadius, rand)
  // Pines stand on the seaward side and flowering shrubs face the palace.
  for (const [angle, radius, size] of [[2.45, 6.4, 5.2], [2.8, 7, 4], [2.1, 7.1, 3.6], [2.62, 4.9, 3.3]]) {
    const [u, , v] = outer(x, 0, z, radius, side * angle)
    pine(b, u, v, size)
  }
  for (const angle of [0.75, 1.02, 1.3]) for (let j = 0; j < 4; j++) {
    const [u, , v] = outer(...outer(x, 0, z, 6.8, side * angle), rand() * 0.8, rand() * tau)
    b.blob(u, top + 0.3 + j * 0.17, v, 0.9, 0.7, 0.9, 6, ['#317f72', '#49a580', '#f593af', '#ffc0be'][j], rand)
  }
}

// A cluster of luminous crystals, leaning away from the wall behind it.
function cluster(b: Batch, x: number, y: number, z: number, size: number, lean: number, rand: () => number) {
  for (let i = 0; i < 5; i++) {
    const h = size * (i ? 0.35 + rand() * 0.45 : 1), w = h * (0.13 + rand() * 0.05)
    const [u, , v] = outer(x, 0, z, i ? size * (0.16 + rand() * 0.2) : 0, i * tau / 4 + rand())
    const tilt = h * (0.1 + rand() * 0.22), dx = Math.sin(lean) * tilt, dz = Math.cos(lean) * tilt
    const color = ['#29dcf5', '#4aa8ff', '#52fff9', '#8f8cff'][Math.floor(rand() * 4)]
    b.column(u, y, v, w * 0.8, w, h * 0.72, 6, color, dx, dz)
    b.column(u + dx, y + h * 0.72, v + dz, w, 0, h * 0.28, 6, '#a9fff6', dx * 0.3, dz * 0.3)
  }
}

function islet(b: Batch, gems: Batch, x: number, z: number, radius: number, bearing: number, rand: () => number) {
  rock(b, x, z, radius, rand)
  const [gx, , gz] = outer(x, 0, z, radius * 0.6, bearing)
  for (const [turn, size] of [[0, 4.4], [2, 3], [4, 3.5]]) {
    const [u, , v] = outer(gx, 0, gz, radius * 0.17, bearing + turn)
    pine(b, u, v, size * radius / 8)
  }
  const [u, , v] = outer(x, 0, z, radius * 0.72, bearing + 0.62)
  cluster(gems, u, top - 0.3, v, 1.9, bearing, rand)
}

// Broken sandbars around a pool of pale water, with coral and reeds.
function lagoon(b: Batch, gems: Batch, x: number, z: number, radius: number, rand: () => number) {
  const n = 40, gaps = [rand() * tau, rand() * tau, rand() * tau]
  const crest = Array.from({ length: n }, (_, i) => {
    const a = i * tau / n
    const open = Math.max(...gaps.map(g => smooth(0.8, 0.98, Math.cos(a - g))))
    return { a, r: radius * (0.92 + 0.07 * Math.sin(3 * a + radius) + rand() * 0.05), w: 1 + rand() * 0.7, y: 0.5 + rand() * 0.25 - 1.2 * open }
  })
  for (let i = 0; i < n; i++) {
    const p = crest[i], q = crest[(i + 1) % n]
    const at = (c: typeof p, offset: number, y: number) => outer(x, y, z, c.r + offset * c.w, c.a)
    b.quad(at(p, -1.7, -0.5), at(p, -0.35, p.y), at(q, -0.35, q.y), at(q, -1.7, -0.5), '#f3e4b0')
    b.quad(at(p, -0.35, p.y), at(p, 0.45, p.y), at(q, 0.45, q.y), at(q, -0.35, q.y), '#ffeec2')
    b.quad(at(p, 0.45, p.y), at(p, 1.7, -0.5), at(q, 1.7, -0.5), at(q, 0.45, q.y), '#e2cf98')
    if (p.y < 0.3) continue
    const [u, , v] = outer(x, 0, z, p.r, p.a)
    if (i % 4 === 0) for (let j = 0; j < 5; j++) {
      const [ru, , rv] = outer(u, 0, v, rand() * 0.7, rand() * tau), h = 0.9 + rand() * 1.1
      b.column(ru, p.y - 0.1, rv, 0.07, 0.02, h, 4, j % 2 ? '#5fae62' : '#8fca63', (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.4)
    }
    else if (i % 5 === 0) b.blob(u, p.y, v, 0.5 + rand() * 0.5, 0.4, 0.6, 6, '#6d9aa6', rand)
    else if (i % 7 === 0) cluster(gems, u, p.y - 0.1, v, 0.9, rand() * tau, rand)
  }
  for (let i = 0; i < radius; i++) {
    const [u, , v] = outer(x, 0, z, Math.sqrt(rand()) * radius * 0.62, rand() * tau)
    const color = ['#ff8f86', '#ffb36b', '#f3a0cf'][i % 3]
    for (let j = 0; j < 3; j++) {
      const a = j * tau / 3 + rand()
      b.column(u, -0.3, v, 0.13, 0.08, 0.55 + rand() * 0.35, 5, color, 0.3 * Math.sin(a), 0.3 * Math.cos(a))
    }
  }
}

// Model around the centre of the lake, then shift everything to palace coordinates.
export function zoraLake() {
  const shore = zoraSea.radius
  const rand = random(413), plants = random(7284), minerals = random(5519), reefs = random(3307)
  const cliffs = new Batch(), falls = new Batch(), water = new Batch(), ripples = new Batch(), crystals = new Batch()
  const deep = new Color('#107fc0'), shallows = new Color('#55efcf'), pool = new Color('#8ff5dc'), paint = new Color()
  // Overlap the coarse ground mesh. The bank itself clips the shallows.
  for (let i = 0; i < 160; i++) {
    const a = i * tau / 160, d = (i + 1) * tau / 160
    const radius = (r: number, t: number) => r * (1 + 0.016 * Math.sin(13 * t) + 0.012 * Math.cos(7 * t))
    for (let r = 0; r < shore + 6; r++) {
      const p = (t: number, k: number) => outer(0, 0, 0, radius(k, t), t)
      paint.copy(deep).lerp(shallows, 0.12 + 0.8 * smooth(shore - 26, shore + 2, r) + 0.07 * Math.cos(a * 5 + r * 0.5))
        .multiplyScalar(0.94 + rand() * 0.12)
      const [wx, , wz] = p((a + d) / 2, r + 0.5)
      for (const l of lagoons) paint.lerp(pool, 0.8 * (1 - smooth(l.radius * 0.3, l.radius * 1.75, Math.hypot(wx - l.x, wz - l.z + seaZ))))
      water.quad(p(a, r), p(a, r + 1), p(d, r + 1), p(d, r), paint)
    }
  }
  for (let i = 0; i < 4200; i++) {
    const [x, y, z] = outer(0, 0.03, 0, shore * Math.sqrt(rand()), rand() * tau)
    const w = 0.07 + rand() ** 2 * 0.66
    ripples.quad([x - w, y, z], [x, y, z + 0.06], [x + w, y, z], [x, y, z - 0.06],
      rand() < 0.35 ? '#eeffff' : '#6be6f5')
  }

  // Floating lily pads sit still while the highlights pass underneath.
  for (let i = 0; i < 94; i++) {
    const [x, , z] = outer(0, 0, 0, shore - 7 + plants() * 6, 0.19 + plants() * (tau - 0.38))
    for (let j = 0; j < 5; j++) {
      const [u, , v] = outer(x, 0, z, plants() * 1.65, plants() * tau)
      const r = 0.22 + plants() * 0.38
      cliffs.column(u, 0.05, v, r, r, 0.025 + j * 0.01, 8, j % 2 ? '#36b78c' : '#81cf68')
      if (j === 0) {
        cliffs.column(u, 0.08, v, 0.11, 0.29, 0.22, 7, '#ff98b4')
        cliffs.column(u, 0.3, v, 0.18, 0.04, 0.12, 6, '#fff0cb')
      }
    }
  }

  // Broken basalt shelves rise from the water, leaving a gap facing the meadow.
  for (let i = -42; i <= 42; i++) {
    const a = Math.PI + i * 0.0557
    const r = shore + 5 + rand() * 3, w = 4.5 + rand() * 2.2
    const h = (19 + rand() * 12 + 4 * Math.cos(a * 7)) * (1 - 0.8 * smooth(26, 43, Math.abs(i)))
    const [x, , z] = outer(0, 0, 0, r, a)
    cliffs.column(x, -3, z, w * 1.65, w, h + 3, 7, i % 2 ? '#496588' : '#427488')
    cliffs.column(x, h, z, w, w * 0.93, 0.58, 7, '#559c72')
    const [u, , v] = outer(0, 0, 0, r - 4.4, a + 0.05)
    cliffs.column(u, -2, v, w, 2.36, h * 0.57 + 2, 6, '#58859a')
    cliffs.column(u, h * 0.57, v, 2.36, 2.32, 0.26, 6, '#86be65')
    // Crystals grow from the lower shelves and the waterline, between the cascades.
    const wet = waterfalls.some(f => Math.abs(Math.sin((a - f.angle) / 2)) * 2 * shore < f.width / 2 + 5)
    if (!wet && i % 2 === 0) {
      const inward = a + Math.PI
      // A rocky bracket carries each cluster, since the wall can swallow the shelf itself.
      const size = 2.4 + minerals() * 2.2, ledge = size * 0.42 + 0.5, y = h * 0.57 + 0.3
      const [gx, , gz] = outer(u, 0, v, 2.1, inward)
      cliffs.column(u, y - 5, v, 0.7, ledge, 4.7, 7, '#58859a', gx - u, gz - v)
      cliffs.column(gx, y - 0.3, gz, ledge, ledge * 0.9, 0.3, 7, '#86be65')
      cluster(crystals, gx, y - 0.15, gz, size, inward, minerals)
      const [fx, , fz] = outer(0, 0, 0, shore - 4.6 + minerals() * 1.6, a + 0.02)
      cluster(crystals, fx, -0.4, fz, 3 + minerals() * 3.4, inward, minerals)
    }
    // Flowering shrubs soften the edges of the lower shelves.
    if ([1, 3, 8, 9, 13, 15, 18, 20, 21, 24, 26, 29, 31, 34, 36, 39, 42].includes(Math.abs(i))) {
      for (let j = 0; j < 5; j++) {
        const [tx, , tz] = outer(u, 0, v, 1.26 * plants(), plants() * tau)
        cliffs.blob(tx, h * 0.57 + 0.36 + j * 0.2, tz, 1.32, 0.9, 1.3, 6,
          ['#317f72', '#49a580', '#e0789f', '#f593af', '#ffc0be'][j], plants)
      }
    }
    if (Math.abs(i) < 31) {
      const [mx, , mz] = outer(0, 0, 0, r + 10, a)
      const peak = h + 7 + rand() * 11
      cliffs.column(mx, -3, mz, 13, 4, peak * 0.79 + 3, 7, '#4e6f98')
      cliffs.column(mx, peak * 0.79, mz, 4, 0, peak * 0.21, 7, peak > 33 ? '#ecffff' : '#86a3bb', 1.6)
    }
    for (let j = 0; j < 5; j++) {
      const [tx, , tz] = outer(x, h, z, w * rand() * 0.78, rand() * tau)
      const size = 1.5 + rand() * 3.4
      cliffs.column(tx, h + 0.42, tz, size * 0.31, 0, size, 6, '#18695e')
      cliffs.column(tx, h + 0.42 + size * 0.4, tz, size * 0.22, 0, size * 0.84, 6, '#319262')
    }
    const [rx, , rz] = outer(0, 0, 0, shore - 5 + rand() * 3, a)
    cliffs.blob(rx, 0, rz, 1 + rand() * 2, 1 + rand() * 2, 2, 6, '#527d91', rand)
  }

  // Each cascade curves over its own lip, widening into a pool of white water.
  for (const { angle: a, height: h, width } of waterfalls) {
    const [x, , z] = outer(0, 0, 0, shore + 2, a)
    for (const edge of [-1, 1]) {
      const [u, , v] = outer(x, 0, z, width / 2 + 0.84, a + edge * Math.PI / 2)
      cliffs.column(u, -2, v, 3.2, 1.48, h + 2.45, 6, '#58899b')
      cliffs.column(u, h + 0.45, v, 1.48, 1.46, 0.28, 6, '#7fbd74')
      cliffs.column(u, h + 0.68, v, 0.87, 0, 3.55, 6, '#257d6b')
    }
    // Set the rock behind a broad cascade further back, so it never breaks through the water.
    const [bx, , bz] = outer(0, 0, 0, shore + 2 + Math.max(0, width - 8) * 0.5, a)
    cliffs.column(bx, -2, bz, width * 0.5 + 2.4, width * 0.5 + 1.4, h + 2, 8, '#467087')
    const at = (u: number, r: number, y: number): Point =>
      outer(...outer(0, y, 0, r, a), u, a + Math.PI / 2)
    const curve = [[2, h + 0.2], [-3, h + 0.2], [-4.2, h], [-5, h - 0.75], [-5.5, h - 2.2], [-6.5, h * 0.5], [-7.3, 0]]
    for (let i = 0; i < 16; i++) {
      const color = ['#89faff', '#48cbe6', '#66edff', '#ccffff'][Math.floor(rand() * 4)]
      const p = (j: number, k: number) => {
        const [r, y] = curve[j]
        return at(width * (k / 16 - 0.5) * (j === 6 ? 1.17 : 1), shore + r - 0.08 * (k % 2), y)
      }
      for (let j = 0; j < curve.length - 1; j++)
        falls.quad(p(j, i), p(j, i + 1), p(j + 1, i + 1), p(j + 1, i), j === 1 ? '#eeffff' : color)
    }
    for (let i = 0; i < 28; i++) {
      const size = rand() * 0.78 + 0.44
      falls.blob(...at((rand() - 0.5) * width * 1.29, shore - 8.1 + rand() * 2, 0.18),
        size, size, size, 5, '#d6ffff', rand)
      const [u, , v] = at((rand() - 0.5) * width * 1.4, shore - 9.1 + rand() * 2, 0)
      ripples.column(u, 0.04, v, size, size, 0.03, 7, '#aaffff')
    }
  }
  for (const { x, z, side } of islands) island(cliffs, x, z - seaZ, side, plants)
  for (const { x, z, radius, bearing } of islets) islet(cliffs, crystals, x, z - seaZ, radius, bearing, reefs)
  for (const { x, z, radius } of lagoons) lagoon(cliffs, crystals, x, z - seaZ, radius, reefs)
  const place = (b: Batch) => b.geometry().translate(0, 0, seaZ)
  return { cliffs: place(cliffs), falls: place(falls), water: place(water), ripples: place(ripples), crystals: place(crystals) }
}
