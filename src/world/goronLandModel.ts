import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { fieldEdge, LIMIT, lerp, random, smooth, SOUTH } from './field.ts'
import { Batch, outer, tau, type Point } from './geometry.ts'
import { archway, bankWidth, bones, crater, dunes, hearthPlace, hollows, landHeight, landRocks, lavaGap, lavaLevel, regions, springLevel, springs, standingStones, streams, type Rock } from './goronLand.ts'

// Half a unit between vertices on the map, as in the meadow, then ever longer steps out to the horizon.
function axis(from: number, to: number) {
  const inside = Array.from({ length: 2 * (to - from) + 17 }, (_, i) => from - 4 + i / 2)
  const beyond = Array.from({ length: 15 }, (_, i) => 3 * (i + 1) + 0.42 * i * i)
  return [...beyond.map(d => from - 4 - d).reverse(), ...inside, ...beyond.map(d => to + 4 + d)]
}
const columns = axis(-LIMIT, LIMIT), rows = axis(-LIMIT, SOUTH)

const soil = new Color('#8d5648'), warm = new Color('#b27357'), red = new Color('#8a4238'), basalt = new Color('#4f404c')
const ash = new Color('#6f6169'), pale = new Color('#c79b78'), burnt = new Color('#2c2128'), rock = new Color('#633a3a'), mineral = new Color('#7fc9b6')
const place = (name: typeof regions[number]['name']) => regions.find(r => r.name === name)!
const near = (x: number, z: number, name: Parameters<typeof place>[0]) => {
  const r = place(name)
  return 1 - smooth(r.radius * 0.55, r.radius * 1.15, Math.hypot(x - r.x, z - r.z))
}
export function landColor(paint: Color, x: number, z: number, y: number, gap: number, slope: number) {
  const patch = 0.5 + 0.5 * Math.sin(x * 0.13 + 1.7 * Math.sin(z * 0.09)) * Math.cos(z * 0.11 + Math.sin(x * 0.07))
  paint.copy(soil).lerp(warm, 0.55 * patch)
  paint.lerp(warm, 0.6 * near(x, z, 'Eldslätten'))
  paint.lerp(basalt, 0.85 * near(x, z, 'Basaltskogen')).lerp(red, 0.7 * near(x, z, 'Malmkullarna'))
  paint.lerp(ash, 0.9 * dunes(x, z)).lerp(pale, 0.7 * near(x, z, 'Varma källorna'))
  for (const c of hollows) {
    const r = Math.hypot(x - c.x, z - c.z) / c.radius
    paint.lerp(rock, 0.55 * smooth(0.75, 1, r) * (1 - smooth(1.2, 1.7, r)))
  }
  // Mineral deposits stain the rims of the springs.
  for (const s of springs) {
    const r = Math.hypot(x - s.x, z - s.z) - s.radius
    if (r < 4) paint.lerp(mineral, 0.75 * (1 - smooth(-0.4, 2.2, r)))
  }
  paint.lerp(rock, 0.75 * smooth(0.34, 0.75, slope)).lerp(basalt, 0.5 * smooth(6, 40, fieldEdge(x, z)))
  paint.lerp(burnt, 0.9 * (1 - smooth(0.6, bankWidth - 0.6 + patch, gap)))
  // Height reads as light, as if the sun had bleached the ridges.
  return paint.multiplyScalar(0.93 + 0.022 * Math.min(8, y))
}

export function landGround() {
  const width = columns.length, rand = random(3110), paint = new Color()
  const positions: number[] = [], colors: number[] = [], index: number[] = [], gaps: number[] = []
  for (const [j, z] of rows.entries()) for (const [i, x] of columns.entries()) {
    const gap = lavaGap(x, z), y = landHeight(x, z, gap), k = positions.length
    // Read the slope from the vertices already placed to the west and north.
    const west = i ? (y - positions[k - 2]) / (x - columns[i - 1]) : 0, north = j ? (y - positions[k - 3 * width + 1]) / (z - rows[j - 1]) : 0
    const slope = Math.hypot(west, north)
    landColor(paint, x, z, y, gap, slope).multiplyScalar(0.965 + rand() * 0.07)
    positions.push(x, y, z)
    colors.push(paint.r, paint.g, paint.b)
    gaps.push(gap)
    const a = j * width + i
    if (i && j) index.push(a - width - 1, a - 1, a - width, a - 1, a, a - width)
  }
  const ground = new BufferGeometry()
  ground.setAttribute('position', new Float32BufferAttribute(positions, 3))
  ground.setAttribute('color', new Float32BufferAttribute(colors, 3))
  ground.setIndex(index)
  ground.computeVertexNormals()

  // The lava is a level sheet that shares the grid. The ground itself cuts out its banks.
  const sheet: number[] = [], depth: number[] = [], faces: number[] = []
  const slot = new Int32Array(gaps.length).fill(-1)
  const vertex = (k: number) => {
    if (slot[k] < 0) {
      slot[k] = depth.length
      const z = positions[3 * k + 2]
      sheet.push(positions[3 * k], lavaLevel(z), z)
      depth.push(-gaps[k])
    }
    return slot[k]
  }
  for (let i = 0; i < index.length; i += 3) {
    const tri = [index[i], index[i + 1], index[i + 2]]
    if (tri.some(k => gaps[k] < 0.6) && tri.every(k => positions[3 * k + 2] > crater.z + 84)) faces.push(...tri.map(vertex))
  }
  const lava = new BufferGeometry()
  lava.setAttribute('position', new Float32BufferAttribute(sheet, 3))
  lava.setAttribute('depth', new Float32BufferAttribute(depth, 1))
  lava.setIndex(faces)
  return { ground, lava }
}

// The volcano's outline, from the lip of the crater to the foot.
const profile = [[0, 80], [11, 81], [15, 88], [19, 85], [26, 76], [36, 64], [48, 51], [61, 38], [75, 25], [90, 12], [103, 4], [118, -6]]
export function coneHeight(r: number) {
  for (let i = 1; i < profile.length; i++) {
    const [a, y] = profile[i - 1], [b, v] = profile[i]
    if (r <= b) return lerp(y, v, (r - a) / (b - a))
  }
  return -3
}

export function volcanoModel() {
  const cone = new Batch(), glow = new Batch(), rand = random(5120), n = 90
  // Twice as many rings as the outline has corners, with rough rock in between.
  const rings = profile.flatMap(([r, y], i) => i + 1 < profile.length && i > 1
    ? [[r, y], [(r + profile[i + 1][0]) / 2, (y + profile[i + 1][1]) / 2]] : [[r, y]])
  const ridges = Array.from({ length: n }, () => rand()), rough = rings.map(() => Array.from({ length: n }, () => rand() - 0.5))
  const rib = (i: number) => Math.sin(i * 1.31) * 0.45 + 0.35 * Math.sin(i * 0.47 + 1) + 0.6 * (ridges[(i + n) % n] - 0.5)
  // Deep gullies run down between the ribs of the cone.
  const point = (i: number, j: number): Point => {
    const k = (i + n) % n, a = k * tau / n, [r, y] = rings[j], wild = smooth(13, 34, r) * (1 - 0.6 * smooth(80, 110, r))
    const p = outer(crater.x, y + wild * (rib(k) * 3 + rough[j][k] * 2.6), crater.z, r * (1 + 0.05 * rib(k) + 0.03 * rough[j][k]), a)
    // Keep a smooth bed for the main stream, which comes down on the near side.
    const bed = 1 - smooth(5, 13, Math.abs(p[0] - bedX(p[2])))
    if (p[2] > crater.z && r > 12) p[1] = lerp(p[1], coneHeight(Math.hypot(p[0] - crater.x, p[2] - crater.z)) - 1.4, bed)
    return p
  }
  const shades = ['#4b3841', '#5b444c', '#6b4d50', '#7d5852']
  for (let j = 1; j < rings.length; j++) for (let i = 0; i < n; i++) {
    const a = point(i, j - 1), b = point(i + 1, j - 1), c = point(i + 1, j), d = point(i, j)
    if (j <= 1) glow.quad(d, c, b, a, '#ff8b20')
    // Gullies are dark, and the ribs catch the light.
    else cone.quad(d, c, b, a, j === 2 ? '#9a4a35' : shades[Math.max(0, Math.min(3, Math.floor(2 + 1.9 * rib(i) + 1.1 * rough[j][i])))])
  }
  // Thin glowing streams on the flanks, following the ribs.
  for (const [i, to, w] of [[12, 8, 0.42], [19, 6, 0.3], [73, 10, 0.42], [80, 6, 0.34], [62, 5, 0.3], [38, 8, 0.34]]) for (let j = 2; j < to; j++) {
    const taper = (k: number) => w * (1 - (k - 2) / (to - 2)) + 0.05
    const at = (side: number, k: number): Point => {
      const p = point(i, k), q = point(i + 1, k), t = 0.5 + side * taper(k)
      return [lerp(p[0], q[0], t), lerp(p[1], q[1], t) + 0.4, lerp(p[2], q[2], t)]
    }
    glow.quad(at(-1, j), at(1, j), at(1, j + 1), at(-1, j + 1), '#ff6a2c')
  }
  // The main stream runs from a notch in the lip down to the river on the map.
  const sheet: number[] = [], depth: number[] = [], faces: number[] = []
  const last = streams[0][0], steps = 60
  for (let i = 0; i <= steps; i++) {
    const z = lerp(crater.z + 12, last.z + 12, i / steps), x = bedX(z), w = lerp(2.6, 5.4, i / steps)
    for (const [j, side] of [-1, -0.5, 0, 0.5, 1].entries()) {
      const u = x + side * w, y = Math.max(lavaLevel(z), coneHeight(Math.max(15, Math.hypot(u - crater.x, z - crater.z))) - 0.9)
      sheet.push(u, y, z)
      depth.push(w * (1 - Math.abs(side)))
      const k = i * 5 + j
      if (i && j) faces.push(k - 6, k - 1, k - 5, k - 1, k, k - 5)
    }
  }
  const fall = new BufferGeometry()
  fall.setAttribute('position', new Float32BufferAttribute(sheet, 3))
  fall.setAttribute('depth', new Float32BufferAttribute(depth, 1))
  fall.setIndex(faces)
  return { cone: cone.geometry(), glow: glow.geometry(), fall }
}
function bedX(z: number) {
  const { x, z: end } = streams[0][0], t = smooth(crater.z + 10, end, z)
  return lerp(crater.x, x, t) + 5 * Math.sin((z - crater.z) * 0.052) * t * (1 - t) * 2
}

// Mountains beyond the map, and Hyrule's towers far to the south.
export function landHorizon() {
  const b = new Batch(), rand = random(2207), colors = ['#6a4450', '#5c3f4d', '#7a4c4e', '#503a48']
  for (let i = 0; i < 84; i++) {
    const a = i * tau / 84 + rand() * 0.05, far = i % 3 === 0
    const r = (far ? 236 : 178) + rand() * 34, x = 1.02 * r * Math.sin(a), z = 25 + 1.12 * r * Math.cos(a)
    const width = 17 + rand() * 20, h = (far ? 30 : 17) + rand() * 28
    // Leave the view of the volcano open, and the way back to Hyrule.
    if (Math.hypot(x - crater.x, z - crater.z) < 118 + width || (z > SOUTH && Math.abs(x - 38) < 26 + width)) continue
    // A ragged massif. Every corner of every ring is pushed out of line.
    const sides = 11, layers = [[1, 0], [0.74, 0.3], [0.5, 0.56], [0.27, 0.8], [0.09, 0.97]], lean = (rand() - 0.5) * width * 0.5
    const spurs = Array.from({ length: sides }, () => 0.72 + 0.56 * rand())
    let below: Point[] = []
    for (const [k, [r, t]] of layers.entries()) {
      const ring = spurs.map((spur, m): Point => {
        const turn = (m + 0.35 * (rand() - 0.5)) * tau / sides, out = width * r * (1 + (spur - 1) * (1.3 - t)) * (0.9 + 0.2 * rand())
        return [x + lean * t + out * Math.sin(turn), h * t * (0.9 + 0.22 * rand()) - (k ? 0 : 3), z + out * Math.cos(turn)]
      })
      for (let m = 0; m < sides; m++) {
        const n = (m + 1) % sides, color = colors[(i + Math.floor(spurs[m] * 7) + (k > 2 ? 1 : 0)) % 4]
        if (k) b.quad(below[m], below[n], ring[n], ring[m], color)
        if (k === layers.length - 1) b.tri(ring[m], ring[n], [x + lean, h, z], color)
      }
      below = ring
    }
  }
  b.column(38, -2, 262, 44, 20, 13, 12, '#5c9470')
  for (let i = -2; i <= 2; i++) {
    const h = i ? 8 + Math.abs(i) : 15
    b.column(38 - i * 5, 10, 262, 3.1, 2.8, h, 8, '#d4cbae')
    b.column(38 - i * 5, 10 + h, 262, 3.6, 0, 8, 8, '#375475')
  }
  return b.geometry()
}

// A hexagonal pillar with a cluster of shorter ones leaning on it.
export function pillarModel(variant: number) {
  const b = new Batch(), rand = random(88 + variant * 17), colors = ['#5b4a55', '#685561', '#4e404b', '#74606a']
  const list = [[0, 0, 1, 6.6], [1.35, 0.35, 0.8, 4.5], [-0.5, 1.4, 0.82, 3.3], [-1.35, -0.45, 0.76, 5.1], [0.6, -1.4, 0.74, 2.6], [1.9, 1.5, 0.6, 1.5], [-1.7, 1.2, 0.55, 1.2]]
  for (const [i, [x, z, r, h]] of list.slice(0, 5 + variant).entries()) {
    const tall = h * (0.82 + 0.36 * rand()), color = colors[(i + variant) % 4]
    for (let y = 0, k = 0; y < tall; k++) {
      const part = Math.min(tall - y, 1.3 + rand() * 0.9), w = r * (0.95 + 0.07 * (k % 2))
      b.column(x, y ? y : -1.2, z, w, w * 0.97, y ? part : part + 1.2, 6, color)
      y += part
    }
    // A worn, paler cap.
    b.column(x, tall, z, r * 0.9, r * 0.72, 0.16, 6, '#8d7780')
  }
  return b.geometry()
}
export function boulderModel(variant: number) {
  const b = new Batch(), rand = random(41 + variant * 9)
  b.blob(0, 0.2, 0, 1.2, 0.85 + 0.25 * variant, 1, 7, ['#8a5a50', '#6e5058'][variant % 2], rand)
  b.blob(0.95, 0, 0.5, 0.55, 0.42, 0.5, 6, ['#a06a58', '#7f6068'][variant % 2], rand)
  return b.geometry()
}
export function oreModel() {
  const b = new Batch(), light = new Batch(), rand = random(612)
  b.blob(0, 0.35, 0, 1.6, 1.35, 1.35, 8, '#6b3f3e', rand)
  b.blob(-1.2, 0.1, 0.6, 0.8, 0.7, 0.7, 7, '#7d4b46', rand)
  for (const [x, z, h, lean, tip] of [[0.1, 0.5, 2.4, 0.2, 0.5], [0.8, 0.1, 1.8, 0.8, 0.2], [-0.7, 0.3, 1.7, -0.7, 0.3], [0.3, -0.7, 1.5, 0.2, -0.7], [-1.2, 0.8, 1.1, -0.5, 0.4]])
    for (const [w, top, base] of [[0.32, 0.26, 0], [0.26, 0, 1]])
      light.column(x + base * lean * 0.62, 0.7 + base * h * 0.62, z + base * tip * 0.62, w, top, h * (base ? 0.38 : 0.62), 6, base ? '#ffd27a' : '#ff9a3a', lean * (base ? 0.38 : 0.62), tip * (base ? 0.38 : 0.62))
  return { stone: b.geometry(), glow: light.geometry() }
}

// A rounded bar along a path, for bones and arches.
function tube(b: Batch, path: Point[], radii: number[], sides: number, colors: string[]) {
  const ring = (i: number): Point[] => {
    const a = path[Math.max(0, i - 1)], c = path[Math.min(path.length - 1, i + 1)], [x, y, z] = path[i]
    const l = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) || 1, d = [(c[0] - a[0]) / l, (c[1] - a[1]) / l, (c[2] - a[2]) / l]
    // Any direction across the path will do, as long as it turns slowly.
    const flat = Math.hypot(d[0], d[2]), side = flat > 0.05 ? [d[2] / flat, 0, -d[0] / flat] : [1, 0, 0]
    const up = [d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]]
    return Array.from({ length: sides }, (_, k) => {
      const t = k * tau / sides, u = radii[i] * Math.cos(t), v = radii[i] * Math.sin(t)
      return [x + side[0] * u + up[0] * v, y + side[1] * u + up[1] * v, z + side[2] * u + up[2] * v]
    })
  }
  const rings = path.map((_, i) => ring(i))
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < sides; k++) {
    const m = (k + 1) % sides
    b.quad(rings[i - 1][k], rings[i][k], rings[i][m], rings[i - 1][m], colors[(i + (k % 2)) % colors.length])
  }
  for (const [i, end] of [[0, rings[0]], [path.length - 1, rings.at(-1)!]] as const) for (let k = 0; k < sides; k++)
    b.tri(path[i], end[k], end[(k + 1) % sides], colors[0])
}

// The arch, the skeleton and the fire at the start.
export function landmarksModel() {
  const b = new Batch(), light = new Batch(), rand = random(940)
  const stone = ['#8d5447', '#7a463f', '#a0634f', '#6d4a4c']
  const base = landHeight(archway.x, archway.z) - 1.2, span: Point[] = [], thick: number[] = []
  for (let i = 0; i <= 18; i++) {
    const a = Math.PI * i / 18, jag = rand() - 0.5
    span.push([archway.x + 8 * Math.cos(a) + jag * 0.5, base + 9.4 * Math.sin(a) ** 0.75 + jag * 0.5, archway.z + 1.8 * Math.cos(a)])
    thick.push((2.9 - 1.35 * Math.sin(a)) * (0.88 + 0.26 * rand()))
  }
  tube(b, span, thick, 8, stone)
  const c = Math.cos(bones.turn), s = Math.sin(bones.turn), white = ['#f6e2c6', '#e8cda8']
  const at = (u: number, v: number): [number, number, number] => {
    const x = bones.x + u * c + v * s, z = bones.z - u * s + v * c
    return [x, landHeight(x, z), z]
  }
  // The spine rises from the tail to the shoulders.
  const back = (i: number): Point => {
    const [x, y, z] = at(-10.5 + i, 0.5 * Math.sin(i * 0.35)), low = smooth(9, 21, i)
    return [x, y + lerp(3.9 + 0.5 * Math.sin(i * 0.4), 0.25, low), z]
  }
  const spine = Array.from({ length: 26 }, (_, i) => back(i - 2))
  tube(b, spine, spine.map((_, i) => 0.66 - 0.021 * i), 7, white)
  for (let i = 1; i < 15; i++) {
    const [x, y, z] = back(i)
    b.column(x, y + 0.35, z, 0.3, 0, 1.15 - 0.05 * i, 5, white[i % 2])
    if (i % 2 === 0 || i > 12) continue
    // Ribs curve out from the spine and down into the ash.
    const reach = 3.4 * Math.sin((i + 2.5) / 16 * Math.PI)
    for (const side of [-1, 1]) {
      const path = Array.from({ length: 9 }, (_, k): Point => {
        const t = k / 8 * Math.PI * 0.86, [u, ground, w] = at(-10.5 + i + 0.5 * Math.sin(t), 0.5 * Math.sin(i * 0.35) + side * reach * Math.sin(t))
        return [u, lerp(ground - 0.4, y, (1 + Math.cos(t)) / 2), w]
      })
      tube(b, path, path.map((_, k) => 0.27 - 0.016 * k), 6, white)
    }
  }
  const [hx, hy, hz] = at(-13, 0.3)
  b.blob(hx, hy + 2.3, hz, 2.3, 1.5, 1.9, 9, white[0], rand)
  const [jx, jy, jz] = at(-15.2, 0.4)
  b.blob(jx, jy + 1.5, jz, 1.7, 0.95, 1.35, 8, white[1], rand)
  for (const side of [-1, 1]) {
    const [x, y, z] = at(-14, side * 0.98)
    b.blob(x, y + 2.8, z, 0.46, 0.42, 0.46, 7, '#3b2c33', rand)
    const [u, , w] = at(-12.4, side * 1.05)
    b.column(u, y + 2.9, w, 0.42, 0, 2.3, 6, white[0], side * 0.6 * s, side * 0.6 * c)
    for (let i = 0; i < 3; i++) {
      const [p, , q] = at(-16.6 + i * 0.8, side * 0.9)
      b.column(p, y + 1.2, q, 0.17, 0, -0.8, 5, '#fff6e2')
    }
  }
  // The fire ring, a paved circle and a ring of standing stones.
  const { x, z } = hearthPlace, y = landHeight(x, z)
  for (let ring = 0; ring < 4; ring++) for (let i = 0; i < 10 + ring * 7; i++) {
    const a = (i + 0.5 * (ring % 2)) * tau / (10 + ring * 7), r = 3.4 + ring * 1.45
    const u = x + r * Math.sin(a), v = z + r * Math.cos(a)
    b.column(u, landHeight(u, v) - 0.12, v, 0.62, 0.58, 0.2, 6, ['#e0a37c', '#cf8f6c', '#edb890'][(i + ring) % 3])
  }
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12
    b.blob(x + 2 * Math.sin(a), y + 0.25, z + 2 * Math.cos(a), 0.62, 0.55, 0.6, 7, stone[i % 4], rand)
  }
  light.column(x, y + 0.05, z, 1.5, 1.35, 0.2, 16, '#ff6314')
  for (const [i, { x: u, z: v }] of standingStones.entries()) {
    const a = (i + 0.5) * tau / 7, h = 2.7 + rand() * 1.1
    b.column(u, landHeight(u, v) - 0.4, v, 0.95, 0.66, h + 0.4, 6, stone[(i + 1) % 4])
    light.box(u - 0.82 * Math.sin(a), landHeight(u, v) + h * 0.62, v - 0.82 * Math.cos(a), 0.5, 0.5, 0.14, '#ffb444', Math.PI / 4, a)
  }
  return { stone: b.geometry(), glow: light.geometry() }
}

export function springModel() {
  const b = new Batch(), rand = random(4433), edge = new Batch()
  for (const s of springs) {
    const n = 40, rim = (i: number, k: number): Point => {
      const a = i * tau / n, r = (s.radius + 0.6) * k
      return [s.x + r * Math.sin(a), springLevel, s.z + r * Math.cos(a)]
    }
    for (let i = 0; i < n; i++) {
      b.tri([s.x, springLevel, s.z], rim(i, 0.5), rim(i + 1, 0.5), '#2fa9c4')
      b.quad(rim(i, 0.5), rim(i, 0.8), rim(i + 1, 0.8), rim(i + 1, 0.5), '#46c9cf')
      b.quad(rim(i, 0.8), rim(i, 1), rim(i + 1, 1), rim(i + 1, 0.8), '#8fe9d6')
    }
    for (let i = 0; i < s.radius * 5; i++) {
      const a = i * tau / (s.radius * 5) + rand() * 0.12, r = s.radius + 0.7 + rand() * 0.5, w = 0.32 + rand() * 0.4
      const x = s.x + r * Math.sin(a), z = s.z + r * Math.cos(a)
      if (rand() < 0.75) edge.blob(x, landHeight(x, z) + 0.05, z, w, w * 0.62, w, 6, ['#e2cba4', '#cfae86', '#b98d70'][i % 3], rand)
    }
  }
  return { water: b.geometry(), stones: edge.geometry() }
}

// How high things stand at a point, for the camera.
export function landSurface(rocks: Rock[]) {
  const cells = new Map<string, (Rock & { id: number })[]>(), hidden = new Set<number>()
  for (const [id, r] of rocks.entries()) if (r.size > 0.6) {
    const key = Math.floor(r.x / 8) + ',' + Math.floor(r.z / 8)
    cells.set(key, [...cells.get(key) ?? [], { ...r, id }])
  }
  return {
    // Stones that have been taken away.
    hidden,
    treeBase: () => undefined,
    top(x: number, z: number) {
      let y = Math.max(landHeight(x, z), coneHeight(Math.hypot(x - crater.x, z - crater.z)) + 3)
      const u = Math.floor(x / 8), v = Math.floor(z / 8)
      for (let i = u - 1; i <= u + 1; i++) for (let j = v - 1; j <= v + 1; j++) for (const r of cells.get(i + ',' + j) ?? []) {
        if (hidden.has(r.id)) continue
        const tall = r.size * (r.kind === 'pillar' ? 8 : r.kind === 'ore' ? 3 : 1.4), wide = r.size * 2.8
        y = Math.max(y, landHeight(r.x, r.z) + tall * (1 - smooth(wide, wide + 3, Math.hypot(r.x - x, r.z - z))))
      }
      const arch = Math.hypot(x - archway.x, z - archway.z), ribs = Math.hypot(x - bones.x, z - bones.z)
      return Math.max(y, 13 * (1 - smooth(9, 13, arch)), 9.5 * (1 - smooth(13, 17, ribs)))
    },
  }
}

export function goronLandModel() {
  const rocks = landRocks()
  return { rocks, ...landGround(), volcano: volcanoModel(), horizon: landHorizon(), landmarks: landmarksModel(), springs: springModel(), surface: landSurface(rocks) }
}
