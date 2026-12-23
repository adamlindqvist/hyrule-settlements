import { Color } from 'three'
import { random, smooth, zoraBasin } from './field.ts'
import { lakeZ, waterfalls } from './zoraWalks.ts'
import { Batch, outer, tau, type Point } from './geometry.ts'

// Model around the centre of the lake, then shift everything to palace coordinates.
export function zoraLake() {
  const shore = zoraBasin.radius
  const rand = random(413), plants = random(7284)
  const cliffs = new Batch(), falls = new Batch(), water = new Batch(), ripples = new Batch()
  const deep = new Color('#107fc0'), shallows = new Color('#55efcf'), paint = new Color()
  // Overlap the coarse ground mesh. The bank itself clips the shallows.
  for (let i = 0; i < 128; i++) {
    const a = i * tau / 128, d = (i + 1) * tau / 128
    const radius = (r: number, t: number) => r * (1 + 0.016 * Math.sin(13 * t) + 0.012 * Math.cos(7 * t))
    for (let r = 0; r < shore + 6; r++) {
      const p = (t: number, k: number) => outer(0, 0, 0, radius(k, t), t)
      paint.copy(deep).lerp(shallows, 0.12 + 0.8 * smooth(shore - 20, shore + 2, r) + 0.07 * Math.cos(a * 5 + r * 0.5))
        .multiplyScalar(0.94 + rand() * 0.12)
      water.quad(p(a, r), p(a, r + 1), p(d, r + 1), p(d, r), paint)
    }
  }
  for (let i = 0; i < 1650; i++) {
    const [x, y, z] = outer(0, 0.03, 0, shore * Math.sqrt(rand()), rand() * tau)
    const w = 0.07 + rand() ** 2 * 0.66
    ripples.quad([x - w, y, z], [x, y, z + 0.06], [x + w, y, z], [x, y, z - 0.06],
      rand() < 0.35 ? '#eeffff' : '#6be6f5')
  }

  // Floating lily pads sit still while the highlights pass underneath.
  for (let i = 0; i < 58; i++) {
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
  for (let i = -26; i <= 26; i++) {
    const a = Math.PI + i * 0.09
    const r = shore + 5 + rand() * 3, w = 4.5 + rand() * 2.2
    const h = (14 + rand() * 9 + 3 * Math.cos(a * 7)) * (1 - 0.77 * smooth(17, 27, Math.abs(i)))
    const [x, , z] = outer(0, 0, 0, r, a)
    cliffs.column(x, -3, z, w * 1.65, w, h + 3, 7, i % 2 ? '#496588' : '#427488')
    cliffs.column(x, h, z, w, w * 0.93, 0.58, 7, '#559c72')
    const [u, , v] = outer(0, 0, 0, r - 4.4, a + 0.05)
    cliffs.column(u, -2, v, w, 2.36, h * 0.57 + 2, 6, '#58859a')
    cliffs.column(u, h * 0.57, v, 2.36, 2.32, 0.26, 6, '#86be65')
    // Flowering shrubs soften the edges of the lower shelves.
    if ([1, 3, 8, 9, 13, 15, 18, 20, 21, 24, 26].includes(Math.abs(i))) {
      for (let j = 0; j < 5; j++) {
        const [tx, , tz] = outer(u, 0, v, 1.26 * plants(), plants() * tau)
        cliffs.blob(tx, h * 0.57 + 0.36 + j * 0.2, tz, 1.32, 0.9, 1.3, 6,
          ['#317f72', '#49a580', '#e0789f', '#f593af', '#ffc0be'][j], plants)
      }
    }
    if (Math.abs(i) < 19) {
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
    cliffs.column(x, -2, z, width * 0.5 + 2.4, width * 0.5 + 1.4, h + 2, 8, '#467087')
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
  const place = (b: Batch) => b.geometry().translate(0, 0, lakeZ)
  return { cliffs: place(cliffs), falls: place(falls), water: place(water), ripples: place(ripples) }
}
