import { Float32BufferAttribute } from 'three'
import { Batch, type Point, tau } from './geometry.ts'
import { goron, passHeight, random, lerp } from './field.ts'
import { ring, levels, climb, homes, anvil, forge, hearth, bridgeZ } from './goronLayout.ts'

const { plaza, middle, upper } = goron
const wood = '#66372d',
  timber = '#a6603c',
  iron = '#453540',
  gold = '#ffb444'
const stone = ['#b95646', '#cb644c', '#9d4541', '#dc7955', '#ae5147']
const basalt = ['#483744', '#65505a', '#73515a', '#514051']
const lanterns = ['#ff6593', '#ffbc25', '#b6ff51', '#52ddd9']

// City coordinates are relative to the plaza in X/Z, but use world elevations.
export function goronModel() {
  const b = new Batch(),
    light = new Batch(),
    lava = new Batch()
  const rand = random(8372)
  function rock(x: number, y: number, z: number, w: number, h: number, d: number, dark = false) {
    const colors = dark ? basalt : stone
    const color = colors[Math.floor(rand() * colors.length)]
    // A broad crown and two bevels keep the volcanic outcrops rounded.
    const n = 9,
      phase = rand() * tau
    const radii = Array.from({ length: n }, () => 0.88 + rand() * 0.22)
    let prev: Point[] = []
    for (const [rise, scale] of [
      [-1, 0.82],
      [0, 1],
      [0.59, 0.89],
      [0.89, 0.59],
      [1, 0.21],
      [1.01, 0],
    ]) {
      const edge: Point[] = radii.map((r, i) => {
        const a = phase + (i * tau) / n + rise * 0.32
        return [
          x + w * scale * r * Math.sin(a),
          y + h * (rise + scale * (rand() - 0.5) * 0.12),
          z + d * scale * r * Math.cos(a),
        ]
      })
      if (prev.length)
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n
          b.quad(prev[i], prev[j], edge[j], edge[i], color)
        }
      prev = edge
    }
  }
  function gem(x: number, y: number, z: number, r: number, color: string) {
    for (let i = 0; i < 6; i++) {
      const p = (a: number): Point => [x + r * Math.sin(a), y, z + r * Math.cos(a)]
      const a = p((i * tau) / 6),
        c = p(((i + 1) * tau) / 6)
      light.tri(a, c, [x, y + r * 1.5, z], i % 3 === 0 ? '#fff2a1' : color)
      light.tri(a, [x, y - r * 1.24, z], c, color)
    }
  }
  // Stone follows the contours all the way around the square. The short
  // radial edges at the ends of each shelf disappear into the crags.
  function terrace(y: number, inner: number, outer: number, start: number, end: number, floor: string) {
    const n = Math.ceil(((end - start) * outer) / 1.65)
    const points = Array.from({ length: n + 1 }, (_, i) => {
      const a = lerp(start, end, i / n)
      const r = inner ? inner - 0.09 + 0.07 * Math.sin(a * 8) : 0
      const rim = Math.min(
        outer + 0.41 * Math.sin(5 * a) + 0.23 * Math.cos(8 * a),
        18.3 / Math.max(0.1, Math.sin(a)),
      )
      return [
        ring(r - 1.6, a, y - 5.8),
        ring(r - 0.53 - rand() * 0.54, a, y - 2.37 - rand() * 0.6),
        ring(r - 0.18 - rand() * 0.39, a, y - 0.5 - rand() * 0.57),
        ring(r, a, y),
        ring(rim, a, y),
        ring(rim + 0.56, a, y - 1.5),
        ring(rim + 2, a, 1.1),
      ]
    })
    for (let i = 1; i <= n; i++) {
      const p = points[i - 1],
        q = points[i]
      for (let j = inner ? 0 : 3; j < 6; j++) {
        const color = j === 3 ? floor : j === 2 ? '#df8869' : stone[Math.floor(rand() * stone.length)]
        b.quad(p[j], p[j + 1], q[j + 1], q[j], color)
      }
    }
    if (inner)
      for (const end of [points[0], points[n]]) {
        b.quad(end[3], end[4], end[6], end[0], stone[0])
      }
  }
  terrace(plaza, 0, 14.4, -Math.PI, Math.PI, '#cd9580')
  terrace(middle, 13, 21.6, -1.96, 1.53, '#dc9673')
  terrace(upper, 20, 27.2, -1.24, 0.96, '#cb8365')

  // Successive bands of basalt rise from behind the dwellings into the
  // volcano. The lower, weathered stone shades into the red walls of the pass.
  for (let i = 0; i < 36; i++) {
    const a = lerp(-1.96, 1.47, i / 35)
    const back = a >= -1.26 && a <= 0.96
    const [x, y, z] = ring(back ? 27.7 : 22.4, a, back ? upper : middle)
    if (x > 16.5) continue
    const high = back ? 4.1 + rand() * 3.5 : 1.8 + rand() * 3.1
    rock(x * 1.08, y - 4, z - 1.85, 4.3, high + 4.25, 4.1, back)
    if (Math.abs(x) > 11) rock(x * 1.04, y - 2, z - 0.42, 3.3, high + 0.64, 2.25)
  }
  for (const a of [-1.92, -1.79, -1.25, -1.09, -1.01, -0.61, -0.55, 0.27, 0.435, 0.858]) {
    const [x, y, z] = ring(Math.abs(a) > 1.3 ? 19.9 : 24.77, a, Math.abs(a) > 1.3 ? middle : upper)
    rock(x, y - 0.67, z, 1.57, 2.6 + rand() * 2.1, 1.61)
  }
  // Wrap the foreground around the entrance instead of a straight parapet.
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 10; i++) {
      const [x, , z] = ring(15.7 + rand(), s * (1.64 + i * 0.119), plaza)
      const h = 0.56 + rand() * 1.41
      rock(x, plaza - 5.1, z, 3.46, 5.1 + h, 3.61)
      rock(x * 1.21, plaza - 9, z * 1.15, 5.52, 6.45, 5.61, true)
    }
  }
  // Tie the exposed ends of the rock shelves into the shoulders of the pass.
  for (const [x, y, z, w, h, d] of [
    [-16.7, 15.2, 11.8, 4, 5.9, 3.8],
    [-13.2, 14.4, 10.65, 2.7, 5.51, 2.3],
    [-20.25, 18.3, 9.3, 3.78, 4.35, 3.1],
    [-12.36, 20, -7.96, 2.03, 3.44, 1.76],
    [-11.4, 22.3, -15.86, 2.21, 4.81, 2.55],
    [-3.4, 23.2, -17.35, 1.74, 2.7, 1.66],
    [5.66, 23.1, -17.33, 2.77, 3.2, 1.93],
    [12.25, 22, -15.94, 2.72, 5.32, 2.3],
    [17.42, 19.5, -8.66, 2.4, 4.62, 2.8],
    [17.31, 15.3, 3.81, 2.28, 5.86, 2.41],
    [14.3, 15.1, 5.6, 2.91, 4.98, 2.34],
    [28, 14.82, -1.62, 3.73, 4, 3.2],
  ])
    rock(x, y, z, w, h, d)
  const pass = (z: number) => -3.1 * Math.sin(((z - 14) * Math.PI) / 25)
  // One landing spans the irregular rim, a single step below the square.
  const landingEnd = 14 + 6 * 0.49
  const landingY = plaza - 0.28
  b.box(pass(landingEnd), landingY - 2.4, (14 + landingEnd) / 2, 7.3, 4.8, landingEnd - 14, '#eeac7c')
  for (let i = 0; i < 51; i++) {
    const z = 14 + i * 0.49,
      w = 3.12 + 0.52 * Math.cos(0.39 * z),
      y = z < landingEnd ? landingY : passHeight(z + 0.245)
    if (z >= landingEnd)
      b.box(pass(z), y - 2.4, z + 0.245, 2 * w, 4.8, 0.5, i % 2 ? '#e59b75' : '#eeac7c')
    for (const s of [-1, 1]) {
      if (z >= landingEnd) b.box(pass(z) + s * w, y - 2.25, z + 0.245, 0.45, 4.84, 0.5, '#99554a')
      if (i % 4 === 0 && z < 35) rock(pass(z) + s * (w + 2.9), y - 3.55, z, 3.65, 4.4 + rand() * 1.75, 4.3)
    }
  }
  for (const stairs of [true, false]) {
    const w = stairs ? 1.47 : 2.52
    for (const { from, to } of levels) {
      const n = stairs ? 18 : 24
      for (let i = 0; i < n; i++) {
        const r = lerp(from, to, i / n),
          u = lerp(from, to, (i + 1) / n)
        const left = climb(r, stairs, -w),
          right = climb(r, stairs, w)
        const nextL = climb(u, stairs, -w),
          nextR = climb(u, stairs, w)
        if (stairs) {
          const mid = climb(r, true),
            next = climb(u, true)
          // Give the last tread a lip above the landing. Split the riser at
          // the same midpoint as the curved tread so their edges meet.
          const top = next[1] + (i === n - 1 ? 0.04 : 0)
          nextL[1] = nextR[1] = next[1] = top
          for (const [a, c] of [[left, mid], [mid, right]]) {
            b.quad(a, c, [c[0], top, c[2]], [a[0], top, a[2]], '#a66552')
          }
          left[1] = mid[1] = right[1] = top
          b.quad(left, mid, next, nextL, '#edb585')
          b.quad(mid, right, nextR, next, '#edb585')
        } else
          for (let j = 0; j < 6; j++) {
            const a = w * (j / 3 - 1),
              c = w * ((j + 1) / 3 - 1)
            b.quad(climb(r, false, a), climb(r, false, c), climb(u, false, c), climb(u, false, a), '#dc9a71')
          }
        for (const [a, c] of [
          [left, nextL],
          [right, nextR],
        ]) {
          b.quad(a, c, [c[0], c[1] - 3.4, c[2]], [a[0], a[1] - 3.4, a[2]], stone[Math.floor(i / 4) % stone.length])
          if (i % 3 === 0) b.blob(a[0], a[1] - 0.23, a[2], 0.32, 0.38, 0.32, 6, '#ad5746', rand)
        }
      }
    }
  }
  // The inner ring follows the round seat, the outer one follows the plaza.
  const [hx, hy, hz] = hearth
  const innerRadius = 3.68, outerRadius = 6.45
  const pavingY = plaza + 0.035
  for (const [radius, aspect, count] of [[innerRadius, 1, 16], [outerRadius, 0.86, 30]]) {
    const edge = (r: number, a: number): Point =>
      [hx + r * Math.sin(a), pavingY, hz - aspect * r * Math.cos(a)]
    for (let i = 0; i < count; i++) {
      const a = (tau * i) / count,
        c = (tau * (i + 0.94)) / count
      const w = 0.16 + rand() * 0.24
      b.quad(
        edge(radius - w, a),
        edge(radius + w, a),
        edge(radius + w, c),
        edge(radius - w, c),
        i % 3 ? '#ae7867' : '#e7aa81',
      )
    }
  }
  for (const [r, from, to, y] of [
    [13.38, -1.88, 1.47, middle],
    [20.41, -1.2, 0.93, upper],
  ]) {
    const step = 1.36 / r
    for (let a = from; a < to - step; a += step) {
      const c = a + step * 0.94
      if (Math.abs(a + 1.18) < 0.17 || Math.abs(a - 0.77) < 0.21 || Math.abs(a - 0.41) < 0.16) continue
      b.quad(
        ring(r - 0.22, a, y + 0.012),
        ring(r + 0.36, a, y + 0.012),
        ring(r + 0.28, c, y + 0.012),
        ring(r - 0.22, c, y + 0.012),
        rand() > 0.4 ? '#e7aa81' : '#c88366',
      )
    }
  }
  // Fit each chip in the space left between the rings and earlier stones.
  // Keep the random draws stable for the rest of the city.
  const paving: { x: number; z: number; radius: number }[] = []
  for (let i = 0; i < 105; i++) {
    const a = rand() * tau,
      r = 3.4 + rand() * 4.4
    const x = hx + r * 1.49 * Math.sin(a),
      z = hz + r * 0.83 * Math.cos(a)
    const innerGap = Math.hypot(x - hx, z - hz) - innerRadius - 0.44
    const outerGap = 0.86 * (Math.abs(Math.hypot(x - hx, (z - hz) / 0.86) - outerRadius) - 0.49)
    let w = Math.min(0.16 + rand() * 0.58, innerGap, outerGap)
    const rise = 0.03 + rand() * 0.008
    for (const p of paving) w = Math.min(w, Math.hypot(x - p.x, z - p.z) - p.radius - 0.04)
    if (w < 0.14) continue
    paving.push({ x, z, radius: w })
    b.column(x, plaza, z, w, w, rise, 6, ['#b77f70', '#e1a98a', '#bb897c'][i % 3])
  }
  b.column(hx, plaza, hz, 3.15, 2.88, 0.58, 24, '#a83d35')
  b.column(hx, hy - 0.1, hz, 2.88, 2.75, 0.1, 24, '#ed6850')
  light.column(hx, hy, hz, 0.94, 0.92, 0.17, 20, '#ff6314')
  light.column(hx, hy + 0.17, hz, 0.74, 0.68, 0.04, 16, '#ffcb28')
  const chips = random(713)
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12
    const x = hx + 0.97 * Math.sin(a), z = hz + 0.97 * Math.cos(a)
    b.blob(x, hy + 0.13, z, 0.31, 0.32 + chips() * 0.14, 0.31, 6, basalt[i % basalt.length], chips)
  }

  // A continuous molten ribbon from the crater through the ravine.
  const falls = [
    [11, 42.4, -25, 1.15],
    [12, 42.85, -22.6, 1.38],
    [15, 41.4, -21, 1.47],
    [18.3, 38.4, -19, 1.52],
    [20.1, 33, -16, 1.86],
    [22.1, 30.5, -14, 2.12],
    [22.6, 23, -11.4, 1.88],
    [22.9, 21.4, -9, 2.04],
    [22, 16, -5.7, 2.1],
    [22, 15.88, -1, 2.24],
    [21.72, 15.62, 3.56, 2],
    [22.6, 14.9, 6.17, 2.34],
    [23.84, 12.4, 9, 2.48],
    [24.8, 9.94, 14, 2.27],
    [27, 6.5, 19, 1.68],
    [27, 3, 22, 1.53],
  ]
  function bank([x, y, z, w]: number[], s: number, i: number): Point[] {
    const lip = x + s * w
    return [
      [x, y, z],
      [lip, y, z],
      [lip + s * 0.48, y + 0.28, z],
      [lip + s * (1.9 + 0.44 * Math.cos(i)), y + 0.49 + Math.sin(i * 3.71) * 0.46, z],
      [lip + s * 4, y - 2.6, z],
      [lip + s * 5.5, y - 10, z],
    ]
  }
  // Signed distance across each lava quad, from the centre to either bank.
  const across: number[] = []
  for (const s of [-1, 1]) {
    let prev = bank(falls[0], s, 0)
    for (let i = 1; i < falls.length; i++) {
      const next = bank(falls[i], s, i)
      lava.quad(prev[0], next[0], next[1], prev[1], '#ff7b12')
      across.push(0, 0, s, 0, s, s)
      for (let j = 1; j < 5; j++) b.quad(prev[j], next[j], next[j + 1], prev[j + 1], basalt[(i + j) % 4])
      prev = next
    }
  }
  // Scoria and exposed ore break up the two retaining walls.
  function seam(x: number, y: number, z: number, n: number) {
    for (let i = 0; i < n; i++) {
      const u = x + i * 1.04
      rock(u, y + 0.15, z, 0.65 + rand() * 0.49, 0.45 + rand() * 0.6, 0.58)
      if (i % 3 === 0) {
        b.column(u, y + 0.45, z + 0.31, 0.23, 0.15, 0.75, 5, '#cc6633', 0.15)
        gem(u + 0.18, y + 1.26, z + 0.31, 0.206, gold)
      }
    }
  }
  seam(-3.14, plaza, -6.12, 4)
  seam(26.9, middle, bridgeZ - 2.2, 4)
  seam(-9.65, plaza, 10.96, 4)
  seam(6.7, plaza, 10.96, 4)
  // Smaller deposits spill around the tunnel mouths and house foundations.
  for (const [x, y, z] of [
    [-11.45, middle, -4.94],
    [-3.65, middle, -10.73],
    [4.66, middle, -9.6],
    [-16.3, middle, 6.97],
    [14.68, middle, -6.49],
    [17.7, middle, -1.26],
    [-9.26, plaza, -1.84],
    [-11.53, plaza, 5.6],
    [-4.34, plaza, -5.54],
    [11.74, plaza, 6.39],
    [-13.86, upper, -12.1],
  ]) {
    for (let i = 0; i < 5; i++) {
      const r = 0.25 + rand() * 0.43
      rock(x + rand() * 1.7 - 0.85, y, z + rand() * 0.67, r, 1.25 * r, r)
    }
  }
  // Stone bridge to the lookout, with a clear arch under the deck.
  rock(29, 13, bridgeZ, 5, 7, 6, true)
  b.column(29, 10, bridgeZ, 4.7, 3.4, middle - 10, 9, '#b76051')
  // The end slabs extend over both landings, just above the rock surface.
  const deck = middle + 0.04
  for (let i = 0; i < 12; i++) {
    const x = 17 + i
    b.box(x, deck - 0.35, bridgeZ, 1, 0.7, 3.5, i % 2 ? '#986863' : '#b17d6a')
    const h = Math.max(0.25, (x - 22.5) ** 2 / 4.5)
    b.box(x, deck - 0.68 - h / 2, bridgeZ, 1, h, 3.35, '#6d4a50')
    for (const z of [bridgeZ - 1.5, bridgeZ + 1.5]) {
      b.box(x, deck + 0.24, z, 1, 0.49, 0.42, '#71474a')
      if (i % 5 === 0) {
        b.box(x, deck + 0.5, z, 0.6, 1.1, 0.65, '#68454b')
        gem(x, deck + 1.4, z, 0.3, gold)
      }
    }
  }

  function arch(x: number, y: number, z: number, r: number, frame: string, inside: string, lit = false) {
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
    const embedded = !shop && y < upper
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
    arch(x, y, z + 0.06, 1.14, '#774039', '#361f2b')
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
        arch(u, y + 1.07, z + 0.05, 0.43, wood, '#ffc24a', true)
        b.box(u, y + 1.55, z + 0.16, 0.068, 1, 0.12, wood)
        b.box(u, y + 1.54, z + 0.16, 0.9, 0.085, 0.12, wood)
      }
      b.box(x, y + 0.09, z + 0.28, 2.55, 0.18, 0.77, '#f3aa72')
    }
  }
  // Construct each facade in its own tangent plane and turn the entrance
  // toward the square without bending the arch, the windows or the awning.
  function dwelling([x, y, z]: Point, angle: number, cloth: string, shop = false) {
    const start = b.positions.length,
      lit = light.positions.length
    house(0, y, 0, cloth, shop)
    for (const [batch, first] of [
      [b, start],
      [light, lit],
    ] as const) {
      const pos = batch.positions
      for (let i = first; i < pos.length; i += 3) {
        const u = pos[i],
          v = pos[i + 2]
        pos[i] = x + Math.cos(angle) * u - Math.sin(angle) * v
        pos[i + 2] = z + Math.sin(angle) * u + Math.cos(angle) * v
      }
    }
  }
  for (const { door, angle, cloth } of homes) dwelling(door, angle * 0.8, cloth)
  dwelling(forge, 0.76, '#e4452c', true)
  const [ax, , az] = anvil
  b.column(ax, plaza, az, 0.67, 0.4, 0.78, 7, wood)
  b.box(ax, plaza + 0.89, az, 1.44, 0.34, 0.72, iron)
  light.box(ax, plaza + 1.09, az, 0.59, 0.09, 0.25, '#ff9d22')
  function cart(x: number, y: number, z: number) {
    for (let i = -3; i <= 3; i++) b.box(x + i * 0.78, y + 0.055, z, 0.31, 0.11, 1.82, wood)
    for (const s of [-1, 1]) {
      b.box(x, y + 0.16, z + s * 0.57, 5.6, 0.13, 0.13, iron)
      for (const t of [-1, 1]) {
        b.blob(x + s * 0.69, y + 0.5, z + t * 0.67, 0.39, 0.39, 0.19, 7, iron, rand)
        b.box(x + s * 0.69, y + 0.5, z + t * 0.85, 0.17, 0.17, 0.09, gold)
      }
    }
    b.box(x, y + 1, z, 2.16, 0.81, 1.39, timber)
    for (const h of [0.74, 1.36]) b.box(x, y + h, z, 2.22, 0.14, 1.44, iron)
    for (let i = 0; i < 5; i++)
      rock(x + rand() * 1.45 - 0.72, y + 1.39, z + rand() * 0.8 - 0.4, 0.51, 0.68, 0.52, true)
  }
  cart(11.45, plaza, 8.04)
  cart(-9.9, upper, -14.88)
  rock(-7.55, upper - 0.66, -19.5, 5.06, 5.92, 2.94, true)
  arch(-7.4, upper, -16.45, 1.72, wood, '#291f2c')
  for (const s of [-1, 1]) {
    b.box(-7.4 + s * 2.08, upper + 1.8, -15.86, 0.4, 3.6, 0.5, timber, s * 0.1)
    gem(-7.4 + s * 1.52, upper + 2.5, -15.76, 0.26, gold)
  }
  b.box(-7.4, upper + 3.84, -15.82, 5.7, 0.45, 0.5, timber)
  // Monumental carved hall. A tall amber crest echoes the smaller lanterns.
  for (const s of [-1, 1]) {
    rock(1 + s * 3.6, upper + 1, -21.42, 3.5, 5.95, 3.25, true)
    b.box(1 + s * 3.1, upper + 3, -18.88, 1.16, 7.8, 1.13, '#6e5150', s * 0.37)
    b.box(1 + s * 1.89, upper + 6.53, -18.88, 1.3, 5.6, 1.19, '#755556', s * 0.94)
    gem(1 + s * 3.36, upper + 2.37, -18.17, 0.53, gold)
  }
  rock(1, upper + 3.4, -21.47, 4.33, 6.8, 3.3, true)
  arch(1, upper, -18.03, 2, '#995e4a', '#432632')
  arch(1, upper, -17.54, 1.48, wood, '#ffb229', true)
  b.box(1, upper + 1.63, -17.3, 0.28, 3.35, 0.24, wood)
  b.box(1, upper + 6.72, -18.13, 3.24, 3.24, 1.16, iron, Math.PI / 4)
  gem(1, upper + 6.82, -17.37, 1.28, '#ffb30c')
  for (let i = 0; i < 4; i++)
    b.box(1, upper + 0.09 * i, -16.17 - 0.47 * i, 6.2 - i * 0.45, 0.18 + 0.18 * i, 0.5, '#e1a071')

  function strand(x: number, y: number, z: number, end: number, dz = 0) {
    const n = Math.round(Math.abs(x - end) / 1.78)
    for (const u of [0, 1]) {
      const px = lerp(x, end, u),
        pz = z + u * dz
      b.column(px, y, pz, 0.16, 0.13, 3.94, 7, wood)
      for (const h of [0.56, 3.34, 3.78]) b.column(px, y + h, pz, 0.19, 0.19, 0.11, 7, '#ffc079')
    }
    const h = (u: number) => y + 3.58 - 3.36 * u * (1 - u)
    for (let i = 0; i < n; i++) {
      const u = i / n,
        px = lerp(x, end, u),
        pz = z + dz * u
      b.column(px, h(u), pz, 0.059, 0.059, h(u + 1 / n) - h(u), 5, wood, (end - x) / n, dz / n)
      if (i) {
        b.column(px, h(u) - 0.35, pz, 0.057, 0.057, 0.35, 5, wood)
        gem(px, h(u) - 0.54, pz, 0.305, lanterns[i % 4])
      }
    }
  }
  for (const s of [-1, 1]) {
    strand(3.84 * s, plaza, 14.04, 10.68 * s, -3)
    strand(3.9 * s, upper, -13.05, 11.86 * s, 3.2)
  }
  strand(-10.2, middle, -3.96, -3.99, -3.25)
  strand(-3.99, middle, -7.21, 3.94)
  strand(11.43, middle, -2.61, 14.21, 5.23)
  const stream = lava.geometry()
  stream.setAttribute('across', new Float32BufferAttribute(across, 1))
  return { city: b.geometry(), lights: light.geometry(), lava: stream }
}
