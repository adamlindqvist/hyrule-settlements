import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { clamp, fieldEdge, lerp, LIMIT, random, smooth, SOUTH } from './field.ts'
import { terrainAxis, tintPass } from './fieldPass.ts'
import { Batch, outer, tau, type Point } from './geometry.ts'
import {
  arch, basin, clams, columns, dome, greatFalls, isles, lagoon, landGrowth, landHeight, lilyBay, lowerFall, palace, pearl, regions, ruins,
  sandy, shoreGap, stacks, terraces, wall, type Growth,
} from './zoraLand.ts'
import { zoraModel } from './zoraModel.ts'

const across = terrainAxis(-LIMIT, LIMIT, 'west'), rows = terrainAxis(-LIMIT - 20, SOUTH)

const lawn = new Color('#6cc06a'), mint = new Color('#8fd68c'), deepGreen = new Color('#3b8f63'), moss = new Color('#6fa886')
const sand = new Color('#f2dfae'), white = new Color('#fbf0d2'), wet = new Color('#cbb98a'), rock = new Color('#8fa7a6'), blue = new Color('#8fb3c4')
const petal = new Color('#c9d98a')
const near = (x: number, z: number, name: typeof regions[number]['name']) => {
  const r = regions.find(r => r.name === name)!
  return 1 - smooth(r.radius * 0.5, r.radius * 1.2, Math.hypot(x - r.x, z - r.z))
}
export function landColor(paint: Color, x: number, z: number, y: number, gap: number, slope: number) {
  const patch = 0.5 + 0.5 * Math.sin(x * 0.13 + 1.7 * Math.sin(z * 0.09)) * Math.cos(z * 0.11 + Math.sin(x * 0.07))
  paint.copy(lawn).lerp(mint, 0.7 * patch)
  paint.lerp(deepGreen, 0.8 * near(x, z, 'Regnskogen')).lerp(blue, 0.5 * near(x, z, 'Kristallkullarna') * (0.4 + 0.6 * patch))
  paint.lerp(moss, 0.7 * near(x, z, 'Dränkta ruinerna')).lerp(petal, 0.55 * near(x, z, 'Blomsterkullen'))
  paint.lerp(deepGreen, 0.35 * smooth(6, 40, fieldEdge(x, z)))
  // Height reads as light, as if the sun had bleached the ridges.
  paint.multiplyScalar(0.94 + 0.014 * clamp(y, 0, 10))
  const coral = sandy(x, z), beach = 1 - smooth(1.6 + 4 * coral + patch, 3 + 6 * coral + patch, gap)
  paint.lerp(coral > 0.5 ? white : sand, beach).lerp(wet, 0.55 * (1 - smooth(0.1, 0.9, gap)))
  for (const s of terraces) {
    const r = Math.hypot(x - s.x, z - s.z) - s.radius
    if (r < 2.4) paint.lerp(white, 0.85 * (1 - smooth(0.4, 2.2, r)))
  }
  return paint.lerp(rock, 0.92 * smooth(0.74, 1.15, slope) * smooth(1, 2.5, gap))
}

// Brightest in the lagoon and over the drowned streets, deepest in the middle of the lake.
const shallow = new Color('#7ff0d8'), aqua = new Color('#27b6d6'), deep = new Color('#1178c4'), foam = new Color('#e6fff8'), pool = new Color('#92f5e0')
export function waterColor(paint: Color, x: number, z: number, depth: number) {
  const calm = Math.max(sandy(x, z), 1 - smooth(0.7, 1.25, Math.hypot((x - ruins.x) / ruins.rx, (z - ruins.z) / ruins.rz)))
  paint.copy(shallow).lerp(aqua, smooth(0.3, 4.5, depth)).lerp(deep, 0.92 * smooth(4, 13, depth)).lerp(pool, 0.72 * calm)
  // White water below the fall.
  paint.lerp(foam, 0.85 * (1 - smooth(3, 17, Math.hypot(x, (z - lowerFall.foot) * 1.1))))
  return paint.lerp(foam, 0.85 * (1 - smooth(-0.05, 0.42, depth)))
}

export function landGround() {
  const width = across.length, rand = random(3310), paint = new Color()
  const positions: number[] = [], colors: number[] = [], index: number[] = [], gaps: number[] = []
  for (const [j, z] of rows.entries()) for (const [i, x] of across.entries()) {
    const gap = shoreGap(x, z), y = landHeight(x, z, gap), k = positions.length
    // Read the slope from the vertices already placed to the west and north.
    const west = i ? (y - positions[k - 2]) / (x - across[i - 1]) : 0, north = j ? (y - positions[k - 3 * width + 1]) / (z - rows[j - 1]) : 0
    landColor(paint, x, z, y, gap, Math.hypot(west, north)).multiplyScalar(0.97 + rand() * 0.06)
    tintPass(paint, -x, z - 20)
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

  // The water is a level sheet that shares the grid. The land itself cuts out its shores.
  const sheet: number[] = [], tint: number[] = [], up: number[] = [], faces: number[] = []
  const slot = new Int32Array(gaps.length).fill(-1)
  const vertex = (k: number) => {
    if (slot[k] < 0) {
      slot[k] = sheet.length / 3
      const x = positions[3 * k], z = positions[3 * k + 2]
      sheet.push(x, 0, z)
      up.push(0, 1, 0)
      waterColor(paint, x, z, -gaps[k]).multiplyScalar(0.95 + rand() * 0.1)
      tint.push(paint.r, paint.g, paint.b)
    }
    return slot[k]
  }
  for (let i = 0; i < index.length; i += 3) {
    const tri = [index[i], index[i + 1], index[i + 2]]
    if (tri.some(k => gaps[k] < 0.6) && tri.every(k => positions[3 * k + 2] > lowerFall.top)) faces.push(...tri.map(vertex))
  }
  const water = new BufferGeometry()
  water.setAttribute('position', new Float32BufferAttribute(sheet, 3))
  water.setAttribute('normal', new Float32BufferAttribute(up, 3))
  water.setAttribute('color', new Float32BufferAttribute(tint, 3))
  water.setIndex(faces)
  return { ground, water }
}

// A fall is a curved sheet. `flow` holds the place across it and the distance fallen.
type Fall = { x: number; z: number; turn: number; half: number; line: [number, number][]; spread?: number }
function fallSheet(falls: Fall[]) {
  const positions: number[] = [], flow: number[] = [], faces: number[] = []
  for (const f of falls) {
    const c = Math.cos(f.turn), s = Math.sin(f.turn), n = Math.max(6, Math.round(f.half * 1.4)), start = positions.length / 3
    let fallen = 0
    for (const [i, [out, y]] of f.line.entries()) {
      if (i) fallen += Math.hypot(out - f.line[i - 1][0], y - f.line[i - 1][1])
      for (let j = 0; j <= n; j++) {
        const t = 2 * j / n - 1, u = t * f.half * lerp(1, f.spread ?? 1.12, i / (f.line.length - 1))
        // The sheet bulges in the middle and ripples a little.
        const v = out + (i > 1 ? 1.1 * (1 - t * t) + 0.3 * Math.sin(j * 2.3 + f.x) : 0)
        positions.push(f.x + u * c + v * s, y, f.z - u * s + v * c)
        flow.push(u, fallen, Math.abs(t), i / (f.line.length - 1))
        const k = start + i * (n + 1) + j
        if (i && j) faces.push(k - n - 2, k - 1, k - n - 1, k - 1, k, k - n - 1)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setAttribute('flow', new Float32BufferAttribute(flow, 4))
  g.setIndex(faces)
  return g
}
const drop = (from: number, to: number, reach: number, lip = 3): [number, number][] => [[-lip, from + 0.12], [0, from + 0.1],
  ...Array.from({ length: 9 }, (_, i): [number, number] => {
    const t = (i + 1) / 9
    return [reach * Math.sqrt(t), lerp(from, to, t ** 1.4)]
  })]

// The place on the wall at an angle from due north, on the side facing the basin.
const onWall = (angle: number, r: number, y: number): Point => [basin.x + r * Math.sin(angle), y, basin.z - r * Math.cos(angle)]
const crest = (angle: number) => {
  const side = Math.abs(angle) / wall.reach
  return basin.level + (wall.height - basin.level) * (1 - 0.94 * smooth(0.3, 1, side)) + (3 * Math.sin(angle * 9) + 1.6 * Math.sin(angle * 23)) * (1 - smooth(0.7, 1, side))
}

export function palaceModel() {
  const { city, lights } = zoraModel('palace')
  for (const g of [city, lights]) g.scale(palace.scale, palace.scale, palace.scale).translate(palace.x, basin.level, palace.z)
  return { city, lights }
}

// Cliffs in a horseshoe around the basin, with the cascades between them.
export function cliffsModel(withStreams = true) {
  const b = new Batch(), water = new Batch(), rand = random(7741), n = 150
  const stone = ['#5c7f9c', '#4f7290', '#6a8dA8', '#587a98'], paint = new Color(), light = new Color('#a7c6d2')
  const levels = [0, 0.1, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9, 1]
  const jag = Array.from({ length: n + 1 }, () => rand()), rough = levels.map(() => Array.from({ length: n + 1 }, () => rand() - 0.5))
  const angleAt = (i: number) => lerp(-wall.reach, wall.reach, i / n)
  const inFall = (a: number) => greatFalls.some(f => Math.abs(a - f.angle) * wall.radius < f.half + 1)
  const point = (i: number, j: number): Point => {
    const a = angleAt(i), t = levels[j], fall = greatFalls.find(f => Math.abs(a - f.angle) * wall.radius < f.half + 1.4)
    // The rock forms pillars, and steps back a little at every ledge. Behind a fall it recedes.
    const pillar = 2.6 * Math.abs(Math.sin(i * 0.83 + Math.sin(i * 0.31))) + 1.8 * jag[i]
    const top = fall ? fall.height - 0.4 : crest(a)
    return onWall(a, wall.radius + (fall ? 3.4 : -pillar + 5.2 * t + 1.5 * rough[j][i]), lerp(basin.level - 3, top, t) + (j && j < levels.length - 1 ? 2 * rough[j][i] : 0))
  }
  const behind = (i: number, k: number) => {
    const top = point(i, levels.length - 1)[1], [r, t] = [[14, 1.02], [18, 0.78], [27, 0.52], [36, 0.46], [48, 0]][k - 1]
    const wild = k > 1 ? (jag[(i * 3 + k * 17) % n] - 0.5) * 9 : 0
    return onWall(angleAt(i), wall.radius + r + wild, lerp(5, top, t) + 0.5 * wild * (k < 5 ? 1 : 0))
  }
  for (let i = 0; i < n; i++) {
    for (let j = 1; j < levels.length; j++) {
      paint.set(stone[(i * 7 + j * 3) % 4]).lerp(light, 0.32 * levels[j] + 0.12 * rough[j][i])
      b.quad(point(i, j - 1), point(i + 1, j - 1), point(i + 1, j), point(i, j), paint)
    }
    // Grass on top, falling away behind the crest.
    const a = angleAt(i), last = levels.length - 1, p = point(i, last), q = point(i + 1, last)
    b.quad(p, q, behind(i + 1, 1), behind(i, 1), i % 2 ? '#5fae83' : '#6dbb8a')
    // The far side breaks up into crags, with trees and grass where it levels out.
    for (let k = 1; k < 5; k++) {
      paint.set(k === 3 ? '#5aa07f' : stone[(i * 5 + k) % 4]).lerp(light, 0.1 + 0.2 * jag[(i + k * 31) % n])
      b.quad(behind(i, k), behind(i + 1, k), behind(i + 1, k + 1), behind(i, k + 1), paint)
    }
    if (inFall(a)) continue
    for (let k = 0; k < 2; k++) {
      const [x, , z] = onWall(a, wall.radius + 7 + rand() * 9, 0), h = 4 + rand() * 5
      b.column(x, p[1] + 0.3, z, h * 0.3, 0, h * 0.75, 6, '#1f7468')
      b.column(x, p[1] + 0.3 + h * 0.36, z, h * 0.22, 0, h * 0.64, 6, '#349470')
    }
  }
  // Bushes and small ledges halfway up.
  for (let i = 0; i < 130; i++) {
    const k = Math.floor(rand() * n), j = 1 + Math.floor(rand() * 7), [x, y, z] = point(k, j), w = 0.9 + rand() * 1.1
    if (inFall(angleAt(k)) || y < basin.level + 2) continue
    b.blob(x, y, z, w * 1.2, w * 0.75, w * 1.2, 7, ['#4fa57c', '#6fc089', '#3d8f74', '#f3a3bd'][i % 4], rand)
    b.blob(x + 0.5, y + 0.5, z + 0.5, w * 0.7, w * 0.6, w * 0.7, 6, ['#6fc089', '#8fd29a'][i % 2], rand)
  }
  // Water in the basin, and a broken rim around its southern half.
  const deepBasin = new Color('#1d93cc'), bright = new Color('#74e6dd')
  for (let r = 0; r < 14; r++) for (let i = 0; i < 72; i++) {
    const at = (k: number, m: number) => outer(basin.x, basin.level, basin.z, (basin.radius + 7) * k / 14, m * tau / 72)
    paint.copy(deepBasin).lerp(bright, smooth(7, 14, r) * 0.85 + 0.08 * Math.sin(i * 1.1 + r))
    water.quad(at(r, i), at(r + 1, i), at(r + 1, i + 1), at(r, i + 1), paint)
  }
  for (let i = -34; i <= 34; i++) {
    const a = i * 0.047, [x, , z] = outer(basin.x, 0, basin.z, basin.radius + 1.5 + rand() * 1.5, a)
    if (Math.abs(x - lowerFall.x) < lowerFall.half + 1) continue
    const h = basin.level + 0.8 + rand() * 2.2, w = 2 + rand() * 1.2
    b.column(x, -2, z, w * 1.25, w, h + 2, 7, stone[(i + 40) % 4])
    b.column(x, h, z, w, w * 0.92, 0.4, 7, i % 3 ? '#78c084' : '#8fd29a')
  }
  // Basalt shoulders on either side of the lower fall, stepping down to the pool.
  for (const side of [-1, 1]) for (let i = 0; i < 26; i++) {
    const out = lowerFall.half + 1.6 + i * 1.25 + rand(), row = i % 3
    const x = side * out, z = lowerFall.top + 1.5 + row * 3.2 + rand() * 1.5 - 0.004 * out * out
    const h = Math.max(landHeight(x, z) + 0.8, (basin.level + 1.5) * (1 - row * 0.27) * (1 - 0.012 * i) + rand() * 1.4), w = 1.7 + rand() * 1.1
    b.column(x, -2, z, w * 1.15, w, h + 2, 6, stone[(i + row) % 4])
    b.column(x, h, z, w, w * 0.9, 0.35, 6, row ? '#7cc48a' : '#69b487')
    if (rand() < 0.3) b.blob(x, h + 0.8, z, 1.1, 0.8, 1.1, 6, ['#4fa57c', '#f3a3bd'][i % 2], rand)
  }
  // Rocks in the white water.
  for (let i = 0; i < 12; i++) {
    const x = (rand() - 0.5) * 2 * lowerFall.half * 1.5, z = lowerFall.foot + 1 + rand() * 6
    b.blob(x, 0, z, 0.8 + rand(), 0.7 + rand() * 0.7, 0.9, 6, stone[i % 4], rand)
  }
  const sheets: Fall[] = [
    ...greatFalls.map((f): Fall => {
      const [x, , z] = onWall(f.angle, wall.radius + 1.4, 0)
      return { x, z, turn: -f.angle, half: f.half, line: drop(f.height, basin.level, 5.4) }
    }),
    { x: lowerFall.x, z: lowerFall.top, turn: 0, half: lowerFall.half, line: drop(basin.level, 0, lowerFall.foot - lowerFall.top) },
  ]
  // Only the playable lake needs the two streams from the highlands.
  if (withStreams) for (const [x, z, h, side] of [[121, -31, 9, 1], [-114, 58, 6.5, -1]]) {
    sheets.push({ x: x - side * 2, z, turn: side === 1 ? -1.5 : 1.6, half: side === 1 ? 2.6 : 2.3, line: drop(h, 0, side === 1 ? 2.4 : 2) })
    b.column(x + side * 2.6, -2, z, 5, 4.4, h + 1.6, 8, stone[1])
    for (const s of [-1, 1]) {
      b.column(x, -2, z + s * 5.2, 2.7, 2.1, h + 3.4, 7, stone[2])
      b.column(x, h + 1.4, z + s * 5.2, 2.1, 1.9, 0.4, 7, '#7cc48a')
    }
  }
  return { rock: b.geometry(), basin: water.geometry(), falls: fallSheet(sheets) }
}

// Mountains beyond the map. The valley in the west shows Hyrule Field.
export function landHorizon() {
  const b = new Batch(), rand = random(2217), colors = ['#5d82a8', '#4f739c', '#6d93b4', '#577ba2']
  const peak = (x: number, z: number, width: number, h: number, seed: number) => {
    const sides = 11, layers = [[1, 0], [0.74, 0.3], [0.5, 0.56], [0.27, 0.8], [0.09, 0.97]], lean = (rand() - 0.5) * width * 0.5
    const spurs = Array.from({ length: sides }, () => 0.72 + 0.56 * rand())
    let below: Point[] = []
    for (const [k, [r, t]] of layers.entries()) {
      const ring = spurs.map((spur, m): Point => {
        const turn = (m + 0.35 * (rand() - 0.5)) * tau / sides, out = width * r * (1 + (spur - 1) * (1.3 - t)) * (0.9 + 0.2 * rand())
        return [x + lean * t + out * Math.sin(turn), h * t * (0.9 + 0.22 * rand()) - (k ? 0 : 3), z + out * Math.cos(turn)]
      })
      for (let m = 0; m < sides; m++) {
        const n = (m + 1) % sides
        // Snow lies on the upper slopes of the tall ones, and forest at the foot of the rest.
        const snow = h > 34 && k > (spurs[m] > 1 ? 2 : 3)
        const color = snow ? '#eef8ff' : k === 1 && h < 60 ? '#4d907f' : colors[(seed + Math.floor(spurs[m] * 7) + k) % 4]
        if (k) b.quad(below[m], below[n], ring[n], ring[m], color)
        if (k === layers.length - 1) b.tri(ring[m], ring[n], [x + lean, h, z], h > 34 ? '#ffffff' : color)
      }
      below = ring
    }
  }
  for (let i = 0; i < 84; i++) {
    const a = i * tau / 84 + rand() * 0.05, far = i % 3 === 0
    const r = (far ? 240 : 180) + rand() * 34, x = 1.02 * r * Math.sin(a), z = 25 + 1.12 * r * Math.cos(a)
    const width = 17 + rand() * 20, h = (far ? 32 : 18) + rand() * 30
    // Leave the falls open, and the way back to Hyrule.
    if (Math.hypot(x - basin.x, z - basin.z) < 86 + width || (x < -LIMIT && Math.abs(z - 20) < 24 + width)) continue
    peak(x, z, width, h, i)
  }
  // The highest ones rise behind the falls.
  for (const [i, [x, z, width, h]] of [[-34, -312, 62, 136], [46, -326, 70, 156], [-112, -292, 56, 108], [122, -288, 58, 118], [4, -380, 90, 170]].entries()) peak(x, z, width, h, i)
  return b.geometry()
}

const ivory = '#fff4dc', gold = '#f3bf55', teal = '#1fa6ad', cobalt = '#2b62a3', marble = ['#dfe9e4', '#c9d8d6', '#eef3ea']

// The pearl in its shell, the drowned city and the reefs.
// Clumps that make way for whatever is built over them.
export type Clump = { x: number; z: number; from: number; to: number }
function clumps() {
  const list: Clump[] = []
  return { list, add(b: Batch, x: number, z: number, draw: () => void) {
    const from = b.positions.length / 3
    draw()
    list.push({ x, z, from, to: b.positions.length / 3 })
  } }
}

export function landmarksModel() {
  const b = new Batch(), reef = new Batch(), corals = clumps(), light = new Batch(), rand = random(951)
  const { x, z } = pearl, y = landHeight(x, z)
  // A round court with a wave pattern.
  for (let ring = 0; ring < 5; ring++) for (let i = 0; i < 14 + ring * 7; i++) {
    const n = 14 + ring * 7, a = (i + 0.5 * (ring % 2)) * tau / n, r = 3.7 + ring * 1.3
    const u = x + r * Math.sin(a), v = z + r * Math.cos(a)
    b.column(u, landHeight(u, v) - 0.3, v, 0.72, 0.68, 0.38, 6, [ivory, '#bfe6e2', '#8fd3d8'][(i + 2 * ring) % 3])
  }
  b.column(x, y - 0.4, z, 3.2, 3, 0.8, 24, cobalt)
  b.column(x, y + 0.4, z, 3, 2.9, 0.16, 24, gold)
  // Two ribbed halves of a giant shell, the upper one standing open behind the pearl.
  const shell = (tilt: number, scale: number) => {
    const ribs = 22, at = (i: number, k: number): Point => {
      const a = lerp(-1.45, 1.45, i / ribs), r = 3.6 * scale * k * (1 + 0.05 * Math.cos(i * Math.PI)) * (0.86 + 0.14 * Math.cos(a))
      const u = r * Math.sin(a), v = r * Math.cos(a), bowl = 0.9 * k * k + 0.12 * k * Math.cos(i * Math.PI)
      return [x + u, y + 0.75 + v * Math.sin(tilt) + bowl * Math.cos(tilt), z - 1.7 + v * Math.cos(tilt) - bowl * Math.sin(tilt)]
    }
    for (let i = 0; i < ribs; i++) for (let k = 0; k < 5; k++)
      b.quad(at(i, k / 5), at(i, (k + 1) / 5), at(i + 1, (k + 1) / 5), at(i + 1, k / 5), k === 4 ? '#ffb9c8' : k % 2 ? '#fff0e6' : '#ffdcd8')
  }
  shell(0.12, 1.02)
  shell(1.75, 1.2)
  light.blob(x, y + 2, z + 0.1, 1.16, 1.16, 1.16, 18, '#dff8ff', () => 0.52)
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * tau / 8, u = x + 9.4 * Math.sin(a), v = z + 9.4 * Math.cos(a), h = landHeight(u, v)
    b.column(u, h - 0.5, v, 0.62, 0.5, 0.9, 8, cobalt)
    b.column(u, h + 0.4, v, 0.3, 0.24, 2.5, 8, ivory)
    b.column(u, h + 2.9, v, 0.26, 0.55, 0.32, 8, gold)
    light.column(u, h + 3.2, v, 0.14, 0.36, 0.5, 6, '#35dcf5')
    light.column(u, h + 3.7, v, 0.36, 0, 0.75, 6, '#a9fff6')
  }

  // The arch over the river: layers of rock that meet in the middle, with grass on its back.
  const steps = 18, bow = (i: number, up: number, side: number): Point => {
    const t = clamp(i, 0, steps) / steps * Math.PI, thick = lerp(1.5, 3.7, Math.abs(Math.cos(t)) ** 1.5), jag = 0.45 * Math.sin(i * 2.7 + up * 3) + 0.3 * Math.sin(i * 5.1 + side)
    const r = 1 + up * thick / arch.half
    return [arch.x + arch.half * Math.cos(t) * r, 1 + arch.rise * Math.sin(t) ** 0.8 * r + jag * 0.5, arch.z + side * (thick * 0.9 + 0.5) + jag + 1.2 * Math.cos(t)]
  }
  for (let i = 0; i < steps; i++) {
    const shade = (k: number) => ['#7f9fb2', '#6b8ca4', '#91aebc', '#7594a9'][(i * 3 + k) % 4]
    for (const side of [-1, 1]) for (const [lo, hi, k] of [[-0.8, 0.1, 0], [0.1, 0.8, 1]])
      b.quad(bow(i, lo, side), bow(i + 1, lo, side), bow(i + 1, hi, side * (k ? 0.75 : 1)), bow(i, hi, side * (k ? 0.75 : 1)), shade(k))
    b.quad(bow(i, 0.1, -1), bow(i + 1, 0.1, -1), bow(i + 1, 0.1, 1), bow(i, 0.1, 1), shade(2))
    b.quad(bow(i, -0.8, -1), bow(i + 1, -0.8, -1), bow(i + 1, -0.8, 1), bow(i, -0.8, 1), shade(3))
    b.quad(bow(i, 0.8, -0.75), bow(i + 1, 0.8, -0.75), bow(i + 1, 0.8, 0.75), bow(i, 0.8, 0.75), i > 3 && i < 14 ? '#74bd84' : shade(1))
    if (i > 4 && i < 13 && i % 2) {
      const [u, v, w] = bow(i, 0.8, 0)
      b.blob(u, v + 0.3, w, 0.9, 0.7, 0.9, 7, ['#4fa57c', '#f3a3bd'][i % 4 === 1 ? 0 : 1], rand)
      // Creepers hang down over the water.
      for (let k = 0; k < 4; k++) b.column(u + (k - 1.5) * 0.7, v - 1.9, w + 1.3, 0.09, 0.03, -1.4 - rand() * 2.4, 4, k % 2 ? '#5fb071' : '#8fd17c')
    }
  }
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
    const [u, , v] = outer(arch.x + side * (arch.half + 0.8), 0, arch.z, 2.8 + rand(), i * tau / 5 + side), w = 1 + rand() * 1.1
    b.blob(u, landHeight(u, v), v, w, w * 0.8, w, 7, ['#7f9fb2', '#6b8ca4'][i % 2], rand)
  }

  // Two rows of columns line a drowned street. Some still carry their beam.
  const base = -1
  for (const [i, c] of columns.entries()) {
    b.column(c.x, base, c.z, 1.05, 0.98, 1.7, 8, marble[1])
    let top = base + 1.7
    while (top < c.tall) {
      const part = Math.min(c.tall - top, 1.5)
      b.column(c.x + (rand() - 0.5) * 0.08, top, c.z + (rand() - 0.5) * 0.08, 0.66, 0.62, part - 0.06, 10, marble[(i + Math.round(top)) % 3])
      top += 1.5
    }
    if (c.tall > 5) b.column(c.x, c.tall, c.z, 0.62, 1, 0.55, 8, marble[2])
    else b.blob(c.x, c.tall, c.z, 0.6, 0.24, 0.6, 7, '#6faa83', rand)
    const next = columns[i + 1]
    if (next && next.z === c.z && c.tall > 5 && next.tall > 5) {
      const w = next.x - c.x
      b.box(c.x + w / 2, Math.min(c.tall, next.tall) + 0.95, c.z, w + 1.9, 0.8, 1.7, marble[0], (next.tall - c.tall) / w)
      b.blob(c.x + w * 0.3, Math.max(c.tall, next.tall) + 1.4, c.z, 1.2, 0.3, 0.7, 7, '#79b985', rand)
    }
  }
  // Fallen drums, paving that breaks the surface, and a leaning dome.
  for (const [u, v, turn] of [[50, 83.6, 0.5], [62, 92, -0.7], [44, 90, 1.2], [70, 86, 0.2]]) for (let i = 0; i < 3; i++)
    b.box(u + i * 1.55 * Math.cos(turn), -0.1, v - i * 1.55 * Math.sin(turn), 1.4, 1.2, 1.2, marble[i], 0.12 * i, turn)
  for (let i = 0; i < 40; i++) {
    const u = 42 + rand() * 28, v = 82.5 + rand() * 10.5
    if (shoreGap(u, v) < -1) b.box(u, 0.02 + rand() * 0.06, v, 1.3 + rand(), 0.16, 1.2 + rand() * 0.8, marble[i % 3], (rand() - 0.5) * 0.06, rand() * 0.3)
  }
  const d = landHeight(dome.x, dome.z)
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8 + 0.2, tall = [4.4, 4.4, 4.4, 4.4, 4.4, 1.6, 2.6, 4.4][i]
    b.column(dome.x + 3.7 * Math.sin(a), d - 1, dome.z + 3.7 * Math.cos(a), 0.5, 0.42, tall + 1, 8, marble[i % 3])
  }
  b.column(dome.x, d - 1, dome.z, 5, 4.8, 1.3, 16, marble[1])
  const shellOf = (i: number, k: number): Point => {
    const a = i * tau / 16 + 0.2, t = k * 0.3
    return [dome.x + 4.5 * Math.cos(t) * Math.sin(a), d + 4.4 + 3.6 * Math.sin(t), dome.z + 4.5 * Math.cos(t) * Math.cos(a)]
  }
  // Part of the dome has caved in.
  for (let i = 0; i < 16; i++) for (let k = 0; k < 5; k++) if (i < 9 || i > 13 || k > 3 + (i % 2))
    b.quad(shellOf(i, k), shellOf(i + 1, k), shellOf(i + 1, k + 1), shellOf(i, k + 1), k % 2 ? '#2f86a8' : i % 2 ? teal : '#2a94a6')

  // Reefs around the lagoon: branching coral, brain coral and open clams.
  const coral = ['#ff7f7a', '#ffa45e', '#f27fb6', '#c98bf0', '#ffd166']
  for (let i = 0; i < 74; i++) {
    const a = rand() * tau, r = Math.sqrt(rand()) * 1.02, u = lagoon.x + lagoon.rx * r * Math.sin(a), v = lagoon.z + lagoon.rz * r * Math.cos(a), gap = shoreGap(u, v)
    if (gap > 1.4 || isles.some(o => Math.hypot(o.x - u, o.z - v) < o.radius * 0.7)) continue
    const color = coral[i % 5], root = Math.max(-0.7, landHeight(u, v)), size = 0.8 + rand() * 0.9
    corals.add(reef, u, v, () => {
      if (i % 3 === 0) return reef.blob(u, root + 0.3, v, 0.95 * size, 0.85 * size, 0.95 * size, 9, color, rand)
      for (let j = 0; j < 7; j++) {
        const t = j * tau / 7 + rand(), lean = 0.55 + rand() * 0.6, h = (1.1 + rand() * 1.1) * size
        const dx = lean * Math.sin(t) * size, dz = lean * Math.cos(t) * size
        reef.column(u, root, v, 0.26 * size, 0.17 * size, h, 6, color, dx, dz)
        reef.column(u + dx, root + h, v + dz, 0.17 * size, 0.1 * size, h * 0.42, 6, '#ffe0d2', dx * 0.55, dz * 0.55)
      }
    })
  }
  for (const [u, v, turn] of clams) {
    const h = landHeight(u, v)
    for (const side of [0, 1]) for (let i = 0; i < 10; i++) {
      const at = (k: number, r: number): Point => {
        const t = turn + lerp(-1.2, 1.2, k / 10), lift = side ? 0.95 * r : 0.16 * r
        return [u + 1.9 * r * Math.sin(t) * (side ? 0.72 : 1), h + 0.1 + lift * (1.2 + 0.1 * Math.cos(k * Math.PI)), v + 1.9 * r * Math.cos(t) * (side ? 0.72 : 1)]
      }
      b.tri(at(0, 0), at(i, 1), at(i + 1, 1), i % 2 ? '#ffd9dd' : '#ffc2cf')
    }
    light.blob(u + 0.75 * Math.sin(turn), h + 0.5, v + 0.75 * Math.cos(turn), 0.32, 0.32, 0.32, 10, '#eefcff', () => 0.52)
  }
  // Tall stacks of rock in the eastern part of the lake.
  for (const [u, v, h, w] of stacks) {
    b.column(u, -1.5, v, w * 1.25, w * 0.86, h * 0.55 + 1.5, 7, '#6787a0', 0.2, 0.1)
    b.column(u + 0.2, h * 0.55, v + 0.1, w * 0.86, w * 1.08, h * 0.45, 7, '#7b9cb2', -0.2)
    b.column(u, h, v + 0.1, w * 1.1, w, 0.4, 7, '#80c98a')
    b.blob(u + 0.3, h + 0.9, v, w * 0.6, 0.8, w * 0.6, 7, '#4fa57c', rand)
  }
  return { stone: b.geometry(), glow: light.geometry(), reef: reef.geometry(), corals: corals.list }
}

// Lily pads, lotus, reeds and flowers. They only decorate.
export function plantsModel() {
  const b = new Batch(), reeds = new Batch(), stands = clumps(), rand = random(6204)
  const pad = (x: number, z: number, r: number, color: string, rim: string) => {
    const notch = rand() * tau, n = 14, at = (i: number, k: number, y: number): Point => outer(x, y, z, r * k, notch + 0.22 + i * (tau - 0.44) / n)
    for (let i = 0; i < n; i++) {
      b.tri([x, 0.1, z], at(i, 0.92, 0.1), at(i + 1, 0.92, 0.1), color)
      b.quad(at(i, 0.92, 0.1), at(i, 1, 0.1 + r * 0.09), at(i + 1, 1, 0.1 + r * 0.09), at(i + 1, 0.92, 0.1), rim)
    }
  }
  const lotus = (x: number, z: number, size: number, color: string) => {
    for (const [k, [n, lean, h]] of [[8, 1, 0.55], [6, 0.6, 0.95]].entries()) for (let i = 0; i < n; i++) {
      const a = (i + 0.5 * k) * tau / n, [u, , v] = outer(x, 0, z, size * lean, a), [p, , q] = outer(x, 0, z, size * lean * 0.6, a - 0.42), [s, , t] = outer(x, 0, z, size * lean * 0.6, a + 0.42)
      b.quad([x, 0.14, z], [p, 0.16 + size * h * 0.4, q], [u, 0.16 + size * h, v], [s, 0.16 + size * h * 0.4, t], k ? '#fff0f4' : color)
    }
    b.column(x, 0.2, z, size * 0.18, size * 0.24, size * 0.34, 7, '#ffd15c')
  }
  const placed: { x: number; z: number; r: number }[] = []
  const float = (x: number, z: number, r: number) => {
    if (shoreGap(x, z) > -r - 0.4 || placed.some(p => Math.hypot(p.x - x, p.z - z) < p.r + r + 0.15)) return
    placed.push({ x, z, r })
    pad(x, z, r, ['#4cb36c', '#62c274', '#3fa36b'][placed.length % 3], placed.length % 4 ? '#8fd98a' : '#d98ba4')
    if (rand() < 0.42) lotus(x + r * 0.2, z, 0.35 + r * 0.26, ['#ff8fb3', '#f7b6d2', '#c59bf2'][placed.length % 3])
  }
  // Giant pads fill the bay, and small ones gather in quiet corners elsewhere.
  for (let i = 0; i < 260; i++) {
    const a = rand() * tau, r = Math.sqrt(rand()) * 1.05
    float(lilyBay.x + lilyBay.rx * r * Math.sin(a), lilyBay.z + lilyBay.rz * r * Math.cos(a), i < 60 ? 1.7 + rand() * 1.5 : 0.5 + rand() * 0.8)
  }
  for (let i = 0; i < 520; i++) {
    const x = (rand() - 0.5) * 190, z = -60 + rand() * 200, gap = shoreGap(x, z)
    if (gap < -0.8 && gap > -3.4 && sandy(x, z) < 0.3 && Math.sin(x * 0.12) * Math.cos(z * 0.1) > 0.1) float(x, z, 0.35 + rand() * 0.6)
  }
  // Reeds stand in the shallows, in clumps.
  for (let i = 0; i < 2600; i++) {
    const x = (rand() - 0.5) * 198, z = -80 + rand() * 228, gap = shoreGap(x, z)
    if (gap < -1.2 || gap > 0.7 || sandy(x, z) > 0.4 || Math.sin(x * 0.21 + 1) * Math.cos(z * 0.17) < 0.12) continue
    const y = landHeight(x, z)
    stands.add(reeds, x, z, () => {
      for (let j = 0; j < 7; j++) {
        const [u, , v] = outer(x, 0, z, rand() * 0.7, rand() * tau), h = 1.2 + rand() * 1.5, lean = (rand() - 0.5) * 0.5
        reeds.column(u, y - 0.1, v, 0.06, 0.02, h, 4, j % 2 ? '#5fae62' : '#8fca63', lean, lean * 0.6)
        if (j % 4 === 0) reeds.column(u + lean * 0.8, y + h * 0.8, v + lean * 0.5, 0.11, 0.09, 0.42, 6, '#a9714a')
      }
    })
  }
  return { pads: b.geometry(), reeds: reeds.geometry(), stands: stands.list }
}
export function flowersModel() {
  const b = new Batch(), rand = random(8806)
  const palette = ['#ff9fc0', '#ffffff', '#8fb4ff', '#ffd75e', '#c79bff']
  for (let i = 0; i < 26000; i++) {
    const x = (rand() - 0.5) * 196, z = -96 + rand() * 243, hill = near(x, z, 'Blomsterkullen')
    // Patches of one colour, close together on the flower hill.
    const patch = Math.sin(x * 0.27 + 2 * Math.sin(z * 0.11)) * Math.cos(z * 0.23 + x * 0.05)
    if (patch < 0.66 - 1.1 * hill || shoreGap(x, z) < 3 + 7 * sandy(x, z)) continue
    const color = palette[Math.floor(2.5 + 2.4 * Math.sin(x * 0.11 - z * 0.13))]
    for (let j = 0; j < 4; j++) {
      const u = x + (rand() - 0.5) * 1.3, v = z + (rand() - 0.5) * 1.3, y = landHeight(u, v), h = 0.24 + rand() * 0.3, w = 0.09 + rand() * 0.08, a = rand() * tau
      b.tri([u - 0.03, y - 0.05, v], [u + 0.03, y - 0.05, v], [u, y + h, v], '#5fae52')
      const at = (k: number): Point => outer(u, y + h + 0.03, v, w, a + k * tau / 3)
      b.tri(at(0), at(1), at(2), color)
      b.tri([u - w, y + h, v], [u + w, y + h, v], [u, y + h + w * 1.3, v], color)
    }
  }
  return b.geometry()
}
export function terracesModel() {
  const b = new Batch(), edge = new Batch(), rand = random(4434)
  for (const s of terraces) {
    const n = 36, rim = (i: number, k: number): Point => outer(s.x, s.level, s.z, (s.radius + 0.5) * k, i * tau / n)
    for (let i = 0; i < n; i++) {
      b.tri([s.x, s.level, s.z], rim(i, 0.5), rim(i + 1, 0.5), '#35b4d4')
      b.quad(rim(i, 0.5), rim(i, 0.8), rim(i + 1, 0.8), rim(i + 1, 0.5), '#58d3da')
      b.quad(rim(i, 0.8), rim(i, 1), rim(i + 1, 1), rim(i + 1, 0.8), '#a4f3e4')
    }
    for (let i = 0; i < s.radius * 6; i++) {
      const [x, , z] = outer(s.x, 0, s.z, s.radius + 0.5 + rand() * 0.5, i * tau / (s.radius * 6) + rand() * 0.1), w = 0.36 + rand() * 0.36
      edge.blob(x, s.level + 0.05, z, w, w * 0.6, w, 6, ['#fff4dc', '#eadfc2', '#d5e2dc'][i % 3], rand)
    }
  }
  // Water spills from each pool into the next one below.
  const falls = terraces.flatMap((s, i): Fall[] => {
    if (i % 3 === 0) return []
    const below = terraces[i - 1]
    const dx = below.x - s.x, dz = below.z - s.z, d = Math.hypot(dx, dz), reach = Math.max(1.6, d - s.radius - below.radius + 0.6)
    return [{ x: s.x + dx * (s.radius + 0.2) / d, z: s.z + dz * (s.radius + 0.2) / d, turn: Math.atan2(dx, dz), half: 1.1, line: drop(s.level, below.level, reach, 0.7), spread: 1.3 }]
  })
  return { water: b.geometry(), stones: edge.geometry(), falls: fallSheet(falls) }
}

export function crystalModel() {
  const b = new Batch(), light = new Batch(), rand = random(617)
  b.blob(0, 0.25, 0, 1.5, 0.9, 1.3, 8, '#64859c', rand)
  b.blob(-1.1, 0.05, 0.6, 0.8, 0.5, 0.7, 7, '#7c9db1', rand)
  for (const [i, [x, z, h, lean, tip]] of [[0.1, 0.3, 3.5, 0.3, 0.3], [0.8, 0, 2.5, 1, 0.1], [-0.7, 0.2, 2.3, -0.9, 0.3], [0.2, -0.7, 2, 0.2, -0.9], [-1.1, 0.7, 1.3, -0.6, 0.5]].entries()) {
    const w = 0.13 * h, color = ['#2fd3f2', '#5aa9ff', '#4df2e4', '#9a8cff', '#2fd3f2'][i]
    light.column(x, 0.4, z, w * 0.8, w, h * 0.7, 6, color, lean * 0.7, tip * 0.7)
    light.column(x + lean * 0.7, 0.4 + h * 0.7, z + tip * 0.7, w, 0, h * 0.3, 6, '#b5fff6', lean * 0.3, tip * 0.3)
  }
  return { stone: b.geometry(), glow: light.geometry() }
}
export function boulderModel(variant: number) {
  const b = new Batch(), rand = random(45 + variant * 9)
  b.blob(0, 0.2, 0, 1.2, 0.85 + 0.25 * variant, 1, 7, ['#7d9bb0', '#8fa9b5'][variant % 2], rand)
  b.blob(0.95, 0, 0.5, 0.55, 0.42, 0.5, 6, ['#93b0be', '#7291a6'][variant % 2], rand)
  b.blob(-0.1, 0.75 + 0.24 * variant, 0, 0.72, 0.24, 0.6, 7, '#74b585', rand)
  return b.geometry()
}
// Leaves begin at the returned vertex, for the breeze.
export function rainTreeModel(variant: number) {
  const b = new Batch(), rand = random(71 + variant * 13), bark = '#7b6152', tall = 8.4 + variant * 1.1
  b.column(0, -0.6, 0, 0.72, 0.36, tall * 0.6 + 0.6, 7, bark, 0.3, 0.1)
  b.column(0.3, tall * 0.6, 0.1, 0.36, 0.22, tall * 0.32, 6, bark, -0.25, 0.1)
  // Buttress roots, and boughs that carry each layer of leaves.
  for (let i = 0; i < 5; i++) {
    const a = i * tau / 5 + variant
    b.column(1.15 * Math.sin(a), -0.5, 1.15 * Math.cos(a), 0.3, 0.12, 2.3, 5, bark, -0.85 * Math.sin(a), -0.85 * Math.cos(a))
  }
  const greens = [['#1f7d62', '#2f9a6c', '#54b876'], ['#23866f', '#3aa679', '#6cc583'], ['#2a7a55', '#41995d', '#79bd63']][variant % 3]
  const crowns = [[0.2, tall * 0.98, 0.1, 3.1, 1.15], [1.9, tall * 0.78, 0.7, 2.1, 0.85], [-1.8, tall * 0.72, -0.5, 2.2, 0.85], [0.1, tall * 0.62, -1.9, 1.7, 0.7]]
  for (const [i, [x, y, z, r, h]] of crowns.entries()) {
    if (i) b.column(0.2, y - 1.5, 0, 0.17, 0.1, 1.5, 5, bark, x * 0.8, z * 0.8)
    b.blob(x, y, z, r, h, r, 9, greens[i % 2], rand)
    b.blob(x + 0.2, y + h * 0.55, z, r * 0.68, h * 0.75, r * 0.68, 8, greens[2], rand)
    // Lianas hang from the rim.
    for (let k = 0; k < 7; k++) {
      const [u, , v] = outer(x, 0, z, r * 0.86, k * tau / 7 + rand()), l = 0.8 + rand() * 1.7
      b.column(u, y - h * 0.3, v, 0.09, 0.03, -l, 4, k % 3 ? greens[1] : '#8fd17c')
    }
  }
  return b.geometry()
}
export function willowModel(variant: number) {
  const b = new Batch(), rand = random(91 + variant * 7), bark = '#8a6d58'
  b.column(0, -0.4, 0, 0.46, 0.26, 2.9, 7, bark, 0.25, 0)
  b.column(0.25, 2.3, 0, 0.22, 0.12, 1.5, 6, bark, 0.8, 0.4)
  b.column(0.25, 2.3, 0, 0.22, 0.12, 1.5, 6, bark, -0.9, -0.3)
  b.blob(0.2, 4.5, 0, 2.2, 1.15, 2.1, 9, '#6fbf7a', rand)
  b.blob(0, 5.1, 0.1, 1.5, 0.8, 1.4, 8, '#96d67f', rand)
  // Strands of leaves fall in a curtain around the crown.
  for (let i = 0; i < 44; i++) {
    const a = i * tau / 44 + rand() * 0.1, r = 1.5 + rand() * 0.85, y = 4.5 + rand() * 0.5, l = 1.9 + rand() * 1.7, w = 0.13 + rand() * 0.08
    const [x, , z] = outer(0.2, 0, 0, r, a), dx = Math.cos(a) * w, dz = -Math.sin(a) * w, out = 1.14
    const color = ['#5fb071', '#7cc77a', '#a3db84'][i % 3], mx = 0.2 + (x - 0.2) * out, mz = z * out
    b.quad([x - dx, y, z - dz], [x + dx, y, z + dz], [mx + dx, y - l * 0.55, mz + dz], [mx - dx, y - l * 0.55, mz - dz], color)
    b.tri([mx - dx, y - l * 0.55, mz - dz], [mx + dx, y - l * 0.55, mz + dz], [mx, y - l, mz], color)
  }
  return b.geometry()
}

const heights: Record<Growth['kind'], [number, number]> = { oak: [6, 2.4], pine: [7, 1.7], rain: [12, 3.6], willow: [6.2, 2.6], boulder: [1.5, 1.8], crystal: [4, 1.8] }
// How high things stand at a point, for the camera.
export function landSurface(growth: Growth[]) {
  const cells = new Map<string, (Growth & { id: number })[]>(), hidden = new Set<number>()
  for (const [id, g] of growth.entries()) if (g.size > 0.6) {
    const key = Math.floor(g.x / 8) + ',' + Math.floor(g.z / 8)
    cells.set(key, [...cells.get(key) ?? [], { ...g, id }])
  }
  return {
    // Trees and stones that have been taken away.
    hidden,
    treeBase: () => undefined,
    top(x: number, z: number) {
      let y = Math.max(0, landHeight(x, z))
      const u = Math.floor(x / 8), v = Math.floor(z / 8)
      for (let i = u - 1; i <= u + 1; i++) for (let j = v - 1; j <= v + 1; j++) for (const g of cells.get(i + ',' + j) ?? []) {
        if (hidden.has(g.id)) continue
        const [tall, wide] = heights[g.kind], r = wide * g.size
        y = Math.max(y, landHeight(g.x, g.z) + tall * g.size * (1 - smooth(r, r + 3, Math.hypot(g.x - x, g.z - z))))
      }
      // The palace, and the cliffs that close the basin behind it.
      const court = Math.hypot(x - palace.x, z - palace.z), rim = Math.hypot(x - basin.x, z - basin.z)
      y = Math.max(y, 58 * (1 - smooth(18, 40, court)), 27 * (1 - smooth(38, 50, court)))
      if (z < basin.z + 34) y = Math.max(y, (wall.height + 12) * smooth(basin.radius - 12, basin.radius + 2, rim) * (1 - smooth(110, 150, rim)) * (1 - smooth(basin.z + 10, basin.z + 34, z)))
      const shoulder = 17 * (1 - smooth(8, 18, Math.abs(z - lowerFall.top - 2))) * (1 - smooth(44, 60, Math.abs(x)))
      const street = Math.max(0, Math.abs(x - 55.5) - 12, Math.abs(z - 87.75) - 9)
      return Math.max(y, shoulder, 8 * (1 - smooth(1.5, 5, street)), (arch.rise + 5) * (1 - smooth(15, 21, Math.abs(x - arch.x))) * (1 - smooth(4, 9, Math.abs(z - arch.z))), 7.5 * (1 - smooth(4, 8, Math.hypot(x - pearl.x, z - pearl.z))),
        landHeight(72, 76) + 9 * (1 - smooth(5, 9, Math.hypot(x - 72, z - 76))), 11 * (1 - smooth(6, 10, Math.hypot(x - 51, z + 10))))
    },
  }
}

export function zoraLandModel() {
  const growth = landGrowth()
  return {
    growth, ...landGround(), palace: palaceModel(), cliffs: cliffsModel(), horizon: landHorizon(), landmarks: landmarksModel(),
    plants: plantsModel(), flowers: flowersModel(), terraces: terracesModel(), surface: landSurface(growth),
  }
}
