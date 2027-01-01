import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { fieldEdge, LIMIT, random, smooth, SOUTH } from './field.ts'
import { passCentre, terrainAxis, tintPass } from './fieldPass.ts'
import { Batch, outer, tau, type Point } from './geometry.ts'
import { bell, cliffGap, gatePiers, iceGap, landGrowth, landHeight, ledges, mill, ramp, rim, summit, type Growth } from './ritoLand.ts'
import { miniatureSurface } from './surface.ts'

function valley() {
  const xs = terrainAxis(-LIMIT, LIMIT), zs = terrainAxis(-LIMIT, SOUTH, 'south'), w = xs.length
  const p: number[] = [], colors: number[] = [], faces: number[] = [], ice: number[] = [], blue: number[] = [], sheet: number[] = []
  const snow = new Color('#deefff'), moss = new Color('#94ae67'), grass = new Color('#c7c781'), shade = new Color('#8091af'), stone = new Color('#53627f')
  const deep = new Color('#1482b4'), frost = new Color('#94eff6'), paint = new Color(), rand = random(622)
  const previous = new Int32Array(xs.length * zs.length).fill(-1)
  for (const [j, z] of zs.entries()) for (const [i, x] of xs.entries()) {
    const k = j * w + i, gap = iceGap(x, z), y = landHeight(x, z, gap)
    const slope = Math.hypot(i ? (y - p[k * 3 - 2]) / (x - xs[i - 1]) : 0, j ? (y - p[(k - w) * 3 + 1]) / (z - zs[j - 1]) : 0)
    const patch = Math.sin(x * 0.13 + Math.cos(z * 0.21)) + Math.cos(z * 0.13 + Math.sin(x * 0.17))
    // Trodden grass shows through the snow on the lower shelves of the mountain.
    const cliff = cliffGap(x, z), level = cliff > 0 && cliff < Infinity ? Math.min(y, 3.1 + y * 0.075) : y
    const cover = smooth(2.6, 5.3, level + patch * 1.2 - z * 0.025 + 0.6 * Math.sin(x * 0.51 + z * 0.32))
    paint.copy(moss).lerp(grass, 0.5 + 0.23 * patch).lerp(snow, cover)
    paint.lerp(snow, 1 - smooth(4, 7, gap)).lerp(shade, 0.9 * smooth(0.52, 1.14, slope))
    // Bands of darker stone run around the steep faces.
    if (cliff < 0) paint.lerp(stone, smooth(0.9, 2, slope) * (0.55 + 0.3 * Math.sin(y * 1.9 + Math.sin(x * 0.3) + Math.cos(z * 0.3))))
    paint.multiplyScalar(0.96 + rand() * 0.08)
    tintPass(paint, z, x - passCentre.rito)
    p.push(x, y, z)
    colors.push(paint.r, paint.g, paint.b)
    if (i && j) faces.push(k - w - 1, k - 1, k - w, k - 1, k, k - w)
    if (gap > 2 || fieldEdge(x, z) > 30) continue
    const a = previous[k] = ice.length / 3
    ice.push(x, 0, z)
    const vein = Math.sin(x * 0.8 + z * 0.47 + Math.sin(z * 0.61)) * Math.cos(x * 0.41 - z * 0.23)
    paint.copy(deep).lerp(frost, 0.12 + 0.68 * smooth(-6, 0, gap) + 0.18 * vein ** 8)
    blue.push(paint.r, paint.g, paint.b)
    const l = previous[k - 1], n = previous[k - w], nw = previous[k - w - 1]
    if (l >= 0 && n >= 0 && nw >= 0) sheet.push(nw, l, n, l, a, n)
  }
  function mesh(points: number[], tint: number[], index: number[]) {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(points, 3))
    g.setAttribute('color', new Float32BufferAttribute(tint, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    return g
  }
  return { ground: mesh(p, colors, faces), ice: mesh(ice, blue, sheet) }
}

const white = '#e8f6ff', pine = '#224e59', cedar = '#824629', rope = '#57343a', gold = '#ffb441', red = '#bd3440'
function peak(b: Batch, x: number, z: number, r: number, h: number, rand: () => number) {
  const n = 15, lean = (rand() - 0.5) * 0.54, ice = rand() > 0.5 ? '#accce5' : '#cde4f3'
  const ridges = Array.from({ length: n }, () => {
    const scale = 0.68 + rand() * 0.32
    return [scale, 0.35 + rand() * 0.18, 0.51 + rand() * 0.23]
  })
  const at = (i: number, j: number) => {
    const [scale, ledge, line] = ridges[i % n], t = [-0.1, ledge, line, 0.86, 1][j]
    return outer(x + r * lean * t, h * t, z, r * scale * [1, 0.55, 0.35, 0.13, 0][j], tau * i / n + 0.13 * j)
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
    const paint = j === 0 ? '#576e89' : j === 1 ? i % 2 ? '#829ab7' : '#647b99' : j === 2 ? ice : white
    b.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), paint)
  }
}

// Faceted rock clads the cliffs and the summit, like the ranges on the horizon. Broken
// pillars lean against the shelves, below the rims and clear of the bridges.
export function crags() {
  const b = new Batch(), rand = random(907)
  const rock = ['#5f7190', '#71849f', '#8296b2', '#677a98', '#566684']
  function pillar(x: number, z: number, r: number, top: number, cap: boolean) {
    const foot = landHeight(x, z) - 3, n = 5 + Math.floor(rand() * 3), dx = (rand() - 0.5) * 0.5, dz = (rand() - 0.5) * 0.5
    if (top - foot < 3.6) return
    b.column(x, foot, z, r * 1.25, r * 0.86, top - foot, n, rock[Math.floor(rand() * 5)], dx, dz)
    if (cap) b.column(x + dx, top - 0.03, z + dz, r * 0.9, r * 0.6, 0.26, n, white)
  }
  // Lay a net over the ground in rings around a centre, just outside the smooth terrain.
  function clad(cx: number, cz: number, radii: number[], n: number, hidden: (x: number, z: number) => boolean, reach: (x: number, z: number) => number) {
    const top = landHeight(cx, cz), net = radii.map((r, j) => Array.from({ length: n }, (_, i): Point => {
      const a = tau * (i + 0.5 * (j % 2) + (j ? 0.5 * (rand() - 0.5) : 0)) / n
      const [u, , v] = outer(0, 0, 0, 1, a), out = r + reach(cx + u * r, cz + v * r) + (j ? 0.12 + (rand() - 0.5) * 0.3 : 0)
      const x = cx + u * out, z = cz + v * out
      return [x, hidden(x, z) ? Math.min(top, landHeight(x, z)) - 0.9 : landHeight(x, z) + (j ? 0.4 + 0.5 * rand() : -0.04), z]
    }))
    for (let j = 1; j < net.length; j++) for (let i = 0; i < n; i++) {
      const a = net[j - 1][i], c = net[j - 1][(i + 1) % n], d = net[j][i], e = net[j][(i + 1) % n]
      const faces = j % 2 ? [[d, c, a], [d, e, c]] : [[d, e, a], [e, c, a]]
      for (const [p, q, o] of faces) {
        // Snow settles wherever a facet is not too steep.
        const nx = (q[1] - p[1]) * (o[2] - p[2]) - (q[2] - p[2]) * (o[1] - p[1]), ny = (q[2] - p[2]) * (o[0] - p[0]) - (q[0] - p[0]) * (o[2] - p[2])
        const nz = (q[0] - p[0]) * (o[1] - p[1]) - (q[1] - p[1]) * (o[0] - p[0]), flat = Math.abs(ny) / Math.hypot(nx, ny, nz)
        const y = (p[1] + q[1] + o[1]) / 3
        b.tri(p, q, o, y > 44 + 3 * rand() || flat > 0.72 && y > 6 ? white : y > 39 ? '#b9d2e8' : rock[Math.floor(rand() * 5)])
      }
    }
  }
  const onWay = (x: number, z: number) => cliffGap(x, z) > 0.75 || iceGap(x, z) < 3.4
  for (const l of Object.values(ledges))
    // Where two shelves meet, the closest one shapes the rock.
    clad(l.x, l.z, [0.35, 0.95, 1.45, 2, 2.6, 3.7, 5.4].map(d => l.r + d), Math.round(l.r * 4), (x, z) =>
      onWay(x, z) || Object.values(ledges).some(o => o !== l && rim(o, x, z) < rim(l, x, z)), (x, z) => Math.hypot(x - l.x, z - l.z) - l.r - rim(l, x, z))
  clad(summit.x, summit.z, [0.2, 1.7, 3.4, 5.4, 7.6, 10, 12.6, 15.4, 18.5], 17, (x, z) => x < -99.5 || onWay(x, z) || Object.values(ledges).some(o => rim(o, x, z) < 1.6), () => 0)
  for (const l of Object.values(ledges)) {
    const count = Math.round(l.r * 2.4)
    for (let i = 0; i < count; i++) {
      const a = (i + 0.7 * rand()) * tau / count, out = l.r + 0.9 + rand() * 1.5
      const [x, , z] = outer(l.x, 0, l.z, out, a)
      if (Object.values(ledges).some(o => o !== l && rim(o, x, z) < 1.4)) continue
      if (cliffGap(x, z) > -0.4 || iceGap(x, z) < 2) continue
      // Leave the way up from the meadow open.
      if (Math.hypot(x - (ramp.from.x + ramp.to.x) / 2, z - (ramp.from.z + ramp.to.z) / 2) < 7.5) continue
      const drop = l.y - landHeight(l.x + (x - l.x) * 1.5, l.z + (z - l.z) * 1.5)
      pillar(x, z, 0.75 + rand() * 0.75, l.y - 0.9 - (out - l.r) * 0.55 - rand() ** 2 * Math.max(1, drop * 0.75), rand() < 0.75)
    }
  }
  for (let i = 0; i < 34; i++) {
    const [x, , z] = outer(summit.x, 0, summit.z, 2.5 + 16 * Math.sqrt(rand()), rand() * tau)
    if (x < -99 || Object.values(ledges).some(o => rim(o, x, z) < 2.2)) continue
    pillar(x, z, 0.9 + rand() * 1.3, landHeight(x, z) + 1 + rand() * 2.6, rand() < 0.6)
  }
  return b.geometry()
}

// A bronze bell hangs on a catenary between two glacial horns.
export function bellPeaks() {
  const b = new Batch(), rand = random(611), { x, z, y } = bell
  for (const side of [-1, 1]) {
    peak(b, x + side * 42, z - 8, 48, side === 1 ? 76 : 69, rand)
    peak(b, x + side * 65, z + 14, 42, 44, rand)
    b.column(x + side * 39, 20, z, 2, 1, 39, 8, cedar)
    b.column(x + side * 39, 58, z, 2.8, 0, 6, 8, gold)
  }
  const cable = (u: number) => y + 10 + 8 * (u / 39) ** 2
  for (let i = -39; i < 39; i += 3) {
    b.box(x + i + 1.5, cable(i + 1.5), z, 3.4, 0.96, 1, rope, Math.atan((cable(i + 3) - cable(i)) / 3))
    if (Math.abs(i + 1.5) > 9) b.tri([x + i, cable(i), z], [x + i + 3, cable(i + 3), z], [x + i + 3, cable(i) - 5, z + 1], [red, gold, pine][Math.abs(i / 3) % 3])
  }
  b.column(x, y, z, 6, 1, 12, 12, cedar)
  for (const [dy, r, top, h, color] of [[-6, 10, 7, 3, gold], [-3, 7, 5.6, 9, '#dd7830'], [0, 7, 6.8, 1, gold], [6, 5.6, 2.5, 3, gold]] as const)
    b.column(x, y + dy, z, r, top, h, 16, color)
  b.blob(x, y - 7, z, 2.4, 3.4, 2.4, 9, '#a84e27', rand)
  return b.geometry()
}

function range() {
  const b = new Batch(), rand = random(291)
  for (let i = 0; i < 52; i++) {
    const a = i * tau / 52, r = 170 + rand() * 45, x = r * Math.sin(a), z = r * Math.cos(a) + 24
    if (z > 130 && Math.abs(x - passCentre.rito) < 82 || z < -110 && Math.abs(x - bell.x) < 65) continue
    peak(b, x, z, 45 + rand() * 24, 28 + rand() * 45, rand)
  }
  return b.geometry()
}

export const hub = [mill.x, 3.6 + 9.4, mill.z + 3.85] as const
function landmarks() {
  const b = new Batch(), { x, z } = mill, y = landHeight(x, z)
  b.column(x, y - 0.4, z, 4.2, 4, 0.7, 12, rope)
  b.column(x, y + 0.3, z, 3.9, 3.9, 0.18, 12, '#d19962')
  // A stone wind rose leads up to the mill steps.
  for (let i = 0; i < 32; i++) {
    const p = (t: number, r: number) => outer(x, y + 0.494, z, r, tau * (i + t) / 32)
    b.quad(p(0, 2.93), p(0.97, 2.93), p(0.97, 3.74), p(0, 3.74), i % 2 ? pine : '#7b939e')
    b.tri(p(0.11, 3.63), p(0.86, 3.63), p(0.48, 3.05), i % 4 ? white : gold)
  }
  b.column(x, y + 0.48, z, 2.9, 1.85, 9.8, 12, '#f2ce90')
  b.column(x, y + 4.68, z, 3.24, 3.36, 0.25, 16, cedar)
  b.column(x, y + 4.93, z, 3.36, 3.36, 0.085, 16, gold)
  for (let i = 0; i < 16; i++) {
    const a = i * tau / 16, mid = a + tau / 32
    b.column(...outer(x, y + 3.81, z, 2.54, a), 0.105, 0.11, 0.97, 5, rope, 0.64 * Math.sin(a), 0.64 * Math.cos(a))
    b.column(...outer(x, y + 4.96, z, 3.22, a), 0.083, 0.075, 0.84, 5, rope)
    b.box(...outer(x, y + 5.69, z, 3.16, mid), 1.31, 0.115, 0.124, cedar, 0, mid)
    b.tri(outer(x, y + 4.72, z, 3.21, a), outer(x, y + 4.72, z, 3.21, a + tau / 16),
      outer(x, y + 3.64, z, 3.13, mid), [red, gold, pine, white][i % 4])
  }
  for (const h of [1, 4.8, 8.2, 9.9]) b.column(x, y + h, z, 3.14 - h * 0.1, 3.14 - h * 0.1, 0.38, 12, cedar)
  for (let i = 0; i < 12; i++) {
    const a = (i + 0.5) * tau / 12
    b.column(...outer(x, y + 0.4, z, 2.96, a), 0.16, 0.12, 10, 5, rope, -Math.sin(a), -Math.cos(a))
    b.box(...outer(x, y + 6.5, z, 2.29, a), 0.76, 1.4, 0.23, pine, 0, a)
    b.box(...outer(x, y + 6.5, z, 2.43, a), 0.46, 1.07, 0.07, gold, 0, a)
  }
  b.box(x, y + 1.84, z + 2.76, 1.8, 2.8, 0.31, pine)
  for (let i = 0; i < 3; i++)
    b.box(x, y + 0.36 - i * 0.15, z + 3.76 + 0.286 * i, 2.1 + 0.29 * i, 0.22, 0.49, cedar)
  for (const s of [-1, 1]) {
    b.box(x + s * 0.45, y + 1.84, z + 2.935, 0.79, 2.71, 0.056, cedar)
    b.box(x + s * 0.392, y + 2.339, z + 2.983, 0.474, 0.474, 0.083, gold, Math.PI / 4)
    b.box(x + s * 0.66, y + 3.49, z + 2.84, 1.54, 0.19, 1.18, pine, -s * 0.325)
  }
  b.column(x, y + 10.1, z, 3.24, 0, 3.74, 12, pine)
  b.column(x, y + 10.9, z, 2.71, 0, 3.21, 12, white)
  b.column(x, y + 13.8, z, 0.16, 0.12, 2.6, 6, cedar)
  b.tri([x, y + 16.4, z], [x + 4, y + 15.9, z + 0.8], [x, y + 15, z], red)
  for (const p of gatePiers) {
    b.column(p.x, -1, p.z, 3.6, 2.4, 13, 7, '#647a95')
    b.column(p.x, 11.6, p.z, 3, 2.5, 1, 7, gold)
    b.column(p.x, 12.6, p.z, 3, 2, 3, 7, pine)
    b.column(p.x, 15.6, p.z, 2.25, 0, 2.5, 7, white)
  }
  b.box(-53, 12.8, 114, 18, 1.4, 3.2, cedar)
  b.box(-53, 13.7, 114, 18.5, 0.46, 3.6, white)
  return b.geometry()
}

export function sails() {
  const b = new Batch()
  b.box(0, 0, -0.56, 1.25, 1.25, 3.35, cedar, Math.PI / 4)
  b.box(0, 0, 1.2, 0.84, 0.84, 0.45, gold, Math.PI / 4)
  for (let i = 0; i < 4; i++) {
    const a = tau * i / 4
    const at = (r: number, w: number): Point => [r * Math.cos(a) - w * Math.sin(a), r * Math.sin(a) + w * Math.cos(a), w * 0.23]
    b.box(...at(3.55, 0), 7.1, 0.27, 0.26, rope, a)
    for (let j = 0; j < 6; j++) {
      const r = 1.45 + j * 0.89, w = 0.45 + r * 0.2
      b.quad(at(r, 0), at(r + 0.075, 0), at(r + 0.075, w), at(r, w), cedar)
      b.quad(at(r, w), at(r + 0.88, w + 0.18), at(r + 0.88, w + 0.255), at(r, w + 0.075), gold)
      b.quad(at(r + 0.075, 0), at(r + 0.88, 0), at(r + 0.88, w + 0.18), at(r + 0.075, w), j === 4 ? '#ffda87' : red)
    }
  }
  return b.geometry()
}

// Plants baked into one mesh, which can be hidden clump by clump. `roots` lists
// where each clump stands, and its first vertex.
export function maskable(g: BufferGeometry, roots: number[]) {
  const n = g.attributes.position.count
  g.setIndex(Array.from({ length: n }, (_, i) => i))
  return {
    geometry: g,
    clear(occupied: (x: number, z: number) => boolean) {
      let count = 0
      for (let i = 0; i < roots.length; i += 3) {
        if (occupied(roots[i], roots[i + 1])) continue
        for (let j = roots[i + 2]; j < (roots[i + 5] ?? n); j++) g.index!.setX(count++, j)
      }
      g.setDrawRange(0, count)
      g.index!.needsUpdate = true
    },
  }
}

// Small patches of alpine grass, gentians and yellow saxifrage. Bake once,
// then mask individual clumps when the player paves over them.
export function meadow() {
  const b = new Batch(), rand = random(623), roots: number[] = []
  for (let i = 0; i < 1600; i++) {
    const near = i < 300
    const u = near ? mill.x + (rand() - 0.5) * 55 : LIMIT * (rand() * 2 - 1)
    const v = near ? mill.z + (rand() - 0.5) * 55 : rand() * (LIMIT + SOUTH) - LIMIT
    const bloom = rand() < 0.4 ? '#f6b326' : '#7965cf'
    for (let k = 0; k < 5; k++) {
      const x = u + rand() * 3, z = v + rand() * 2, gap = iceGap(x, z)
      if (gap < 4 || cliffGap(x, z) < 0.9 || landHeight(x, z, gap) > (cliffGap(x, z) < Infinity ? 14 : 5.3) || Math.hypot(x - mill.x, z - mill.z) < 4.7) continue
      const y = landHeight(x, z, gap) - 0.061
      roots.push(x, z, b.positions.length / 3)
      for (let j = 0; j < 5; j++) {
        const a = j * 1.26 + rand(), h = 0.19 + rand() * 0.24
        b.tri(outer(x, y, z, 0.17, a - 0.38), outer(x, y, z, 0.17, a + 0.38),
          outer(x, y + h, z, 0.31, a), j % 2 ? '#6d894d' : '#97ac5b')
      }
      if (k < 2) {
        b.tri([x - 0.032, y, z], [x + 0.032, y, z], [x, y + 0.44, z], '#405c38')
        for (let j = 0; j < 5; j++) b.tri([x, y + 0.38, z], outer(x, y + 0.49, z, 0.137, j * tau / 5),
          outer(x, y + 0.49, z, 0.137, (j + 1) * tau / 5), bloom)
      }
    }
  }
  return maskable(b.geometry(), roots)
}

export function growthModel(kind: Growth['kind']) {
  const b = new Batch(), rand = random(326)
  if (kind === 'rock') {
    b.blob(0, 0.36, 0, 1, 0.86, 0.83, 7, '#69788b', rand)
    b.blob(0, 0.92, 0, 0.76, 0.35, 0.65, 7, white, rand)
    for (let i = 0; i < 6; i++) b.blob(...outer(0, 0.02, 0, 0.86 + rand() * 0.4, i), 0.27, 0.24, 0.29, 5, '#8294a8', rand)
  } else if (kind === 'ice') {
    for (const s of [-1, 0, 1]) b.column(s * 0.4, -0.38, 0, 0.67, 0, s ? 2.6 : 4.6, 5, s ? '#57c6ef' : '#adfbff', s * 0.98)
  } else {
    b.column(0, -0.61, 0, 0.26, 0.09, 5.4, 6, cedar)
    for (let i = 0; i < 4; i++) {
      const w = 1.55 - i * 0.28, y = 1.1 + i * 1.13
      b.column(0, y, 0, w, 0, 2.6, 8, kind === 'fir' ? ['#214452', '#24585b', '#347673', '#3c8375'][i] : ['#b65525', '#da7421', '#ed9835', '#ffc852'][i])
      if (kind === 'fir') b.column(0, y + 0.44, 0, w * 0.94, 0, 2.27, 8, white)
      for (let j = 0; j < 8; j++) {
        const a = (j + 0.5) * tau / 8, snow = kind === 'fir'
        const tip = outer(0, y - 0.12 + rand() * 0.3, 0, w * 1.13, a)
        const paint = snow ? (j % 2 ? white : '#b8d5ea') : (j % 2 ? '#f79b23' : '#f5bc57')
        for (const s of [-1, 1])
          b.tri(tip, outer(0, y + 0.48, 0, w * 0.91, a + s * 0.31), outer(0, y + 1.42, 0, w * 0.62, a), paint)
      }
    }
  }
  return b.geometry()
}

export function ritoLandModel() {
  const growth = landGrowth(), horizon = range(), peaks = bellPeaks(), hidden = new Set<number>()
  const skyline = miniatureSurface([{ geometry: horizon }, { geometry: peaks }])
  const cells = new Map<number, number[]>()
  for (const [i, g] of growth.entries()) {
    const key = Math.floor(g.x / 10) * 100 + Math.floor(g.z / 10)
    cells.set(key, [...cells.get(key) ?? [], i])
  }
  const surface = {
    hidden, treeBase: () => undefined,
    top(x: number, z: number) {
      let y = Math.max(0, landHeight(x, z), skyline(x, z))
      y = Math.max(y, 21 * (1 - smooth(4, 7, Math.hypot(x - mill.x, z - mill.z))),
        21 * (1 - smooth(1, 4, Math.max(Math.abs(x - mill.x) - 7, Math.abs(z - hub[2])))),
        18 * (1 - smooth(2, 6, Math.max(Math.abs(x + 53) - 8, Math.abs(z - 114)))))
      const key = Math.floor(x / 10) * 100 + Math.floor(z / 10)
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const i of cells.get(key + u * 100 + v) ?? []) {
        const g = growth[i], d = Math.hypot(g.x - x, g.z - z)
        if (d > 6 || hidden.has(g.id)) continue
        const h = g.kind === 'ice' ? 4.4 : g.kind === 'rock' ? 1.3 : 7.2
        y = Math.max(y, landHeight(g.x, g.z) + h * g.size * (1 - smooth(g.size, g.size + 3, d)))
      }
      return y
    },
  }
  return { ...valley(), growth, horizon, peaks, crags: crags(), landmarks: landmarks(), sails: sails(), surface }
}
