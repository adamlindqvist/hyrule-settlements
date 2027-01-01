import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, Object3D, Vector3 } from 'three'
import { cluster } from './desertLandModel.ts'
import { fieldEdge, LIMIT, random, smooth, SOUTH } from './field.ts'
import { passCentre, terrainAxis, tintPass } from './fieldPass.ts'
import { fortressModel } from './fortressModel.ts'
import { Batch, outer, tau, type Point } from './geometry.ts'
import { massif, tube } from './goronLandModel.ts'
import { maskable } from './ritoLandModel.ts'
import { bankWidth, castle, crags, guardians, hollows, landGrowth, landHeight, maliceGap, poolGap, pyre, regions, sword, type Growth } from './shadowLand.ts'

export const basalt = ['#4f4464', '#5d5072', '#433855', '#6a5c7e'], bone = ['#eadbc0', '#d8c4a6'], brass = '#d08f45'
export const violet = '#b45cff', pale = '#e2b4ff'

// Copy a part built around the origin to its place, turned and scaled.
const pose = new Object3D(), corner = new Vector3()
export function stamp(b: Batch, part: Batch, [x, y, z]: Point, turn = 0, scale = 1, tip: [number, number] = [0, 0], after?: Matrix4) {
  pose.position.set(x, y, z)
  pose.rotation.set(tip[0], turn, tip[1], 'YXZ')
  pose.scale.setScalar(scale)
  pose.updateMatrix()
  if (after) pose.matrix.premultiply(after)
  for (let i = 0; i < part.positions.length; i += 3) {
    corner.fromArray(part.positions, i).applyMatrix4(pose.matrix)
    b.positions.push(corner.x, corner.y, corner.z)
  }
  for (const c of part.colors) b.colors.push(c)
}
// A tapering horn from one point to another, which bulges out on the way.
export function horn(b: Batch, from: Point, to: Point, bulge: Point, r: number, colors: string[], sides = 6, steps = 7) {
  const path = Array.from({ length: steps + 1 }, (_, i): Point => {
    const t = i / steps, k = 4 * t * (1 - t)
    return [0, 1, 2].map(j => from[j] + (to[j] - from[j]) * t + bulge[j] * k) as Point
  })
  tube(b, path, path.map((_, i) => r * (1 - i / steps) ** 0.8 + 0.012), sides, colors)
}

const ash = new Color('#7c6c72'), mauve = new Color('#a18c8a'), bare = new Color('#5f5560'), char = new Color('#33273f'), stone = new Color('#574b62')
const moss = new Color('#6f8a62'), slime = new Color('#4f7d55'), lilac = new Color('#8a74b4'), dust = new Color('#b9a387'), rust = new Color('#8a5f50'), pink = new Color('#c07ad8')
const near = (x: number, z: number, name: typeof regions[number]['name']) => {
  const r = regions.find(r => r.name === name)!
  return 1 - smooth(r.radius * 0.5, r.radius * 1.15, Math.hypot(x - r.x, z - r.z))
}
export function landColor(paint: Color, x: number, z: number, y: number, gap: number, pool: number, slope: number) {
  const patch = 0.5 + 0.5 * Math.sin(x * 0.13 + 1.7 * Math.sin(z * 0.1)) * Math.cos(z * 0.12 + Math.sin(x * 0.08))
  paint.copy(ash).lerp(mauve, 0.7 * patch)
  paint.lerp(bare, 0.7 * near(x, z, 'Törnskogen')).lerp(lilac, 0.55 * near(x, z, 'Kristallhöjden')).lerp(rust, 0.55 * near(x, z, 'Döda skogen'))
  paint.lerp(dust, 0.6 * near(x, z, 'Gravkullarna')).lerp(stone, 0.6 * near(x, z, 'Spetsfältet'))
  // Dead grass has dried to a paler shade where the town stands.
  paint.lerp(dust, 0.35 * near(x, z, 'Skuggelden'))
  paint.lerp(moss, 0.75 * (1 - smooth(4, 15, pool))).lerp(slime, 0.85 * (1 - smooth(0.4, 3.4, pool)))
  for (const c of hollows) {
    const r = Math.hypot(x - c.x, z - c.z) / c.r
    paint.lerp(char, 0.7 * (1 - smooth(0.5, 1.5, r)))
  }
  paint.lerp(stone, 0.8 * smooth(0.36, 0.9, slope)).lerp(char, 0.45 * smooth(1, 2.2, slope)).lerp(stone, 0.55 * smooth(4, 40, fieldEdge(x, z)))
  paint.lerp(char, 0.9 * (1 - smooth(0.5, bankWidth - 0.4 + patch, gap)))
  // The malice stains its banks with a thin line of light.
  paint.lerp(pink, 0.5 * (1 - smooth(0, 1.1, Math.abs(gap - 0.5))))
  return paint.multiplyScalar(0.95 + 0.016 * Math.min(10, y))
}

// The level sheet that fills a channel shares the grid of the ground, which cuts out its banks.
function sheetOf(positions: number[], index: number[], gaps: number[], level: number) {
  const sheet: number[] = [], depth: number[] = [], faces: number[] = [], slot = new Int32Array(gaps.length).fill(-1)
  for (let i = 0; i < index.length; i += 3) {
    const tri = [index[i], index[i + 1], index[i + 2]]
    if (tri.every(k => gaps[k] >= 0.7)) continue
    for (const k of tri) {
      if (slot[k] < 0) {
        slot[k] = depth.length
        sheet.push(positions[3 * k], level, positions[3 * k + 2])
        depth.push(-gaps[k])
      }
      faces.push(slot[k])
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(sheet, 3))
  g.setAttribute('depth', new Float32BufferAttribute(depth, 1))
  g.setIndex(faces)
  return g
}
export function landGround() {
  // Keep the crater under the castle fine enough to have round edges.
  const columns = terrainAxis(-LIMIT, LIMIT, 'east'), south = terrainAxis(-LIMIT, SOUTH).filter(z => z >= -104)
  const rows = [-300, -280, -264, -250, -240, ...Array.from({ length: 64 }, (_, i) => -232 + 2 * i), ...south]
  const width = columns.length, rand = random(666), paint = new Color()
  const positions: number[] = [], colors: number[] = [], index: number[] = [], gaps: number[] = [], wet: number[] = []
  for (const [j, z] of rows.entries()) for (const [i, x] of columns.entries()) {
    const gap = maliceGap(x, z), pool = poolGap(x, z), y = landHeight(x, z, gap, pool), k = positions.length
    const west = i ? (y - positions[k - 2]) / (x - columns[i - 1]) : 0, north = j ? (y - positions[k - 3 * width + 1]) / (z - rows[j - 1]) : 0
    landColor(paint, x, z, y, gap, pool, Math.hypot(west, north)).multiplyScalar(0.965 + rand() * 0.07)
    tintPass(paint, x, passCentre.shadow - z)
    positions.push(x, y, z)
    colors.push(paint.r, paint.g, paint.b)
    gaps.push(gap)
    wet.push(pool)
    const a = j * width + i
    if (i && j) index.push(a - width - 1, a - 1, a - width, a - 1, a, a - width)
  }
  const ground = new BufferGeometry()
  ground.setAttribute('position', new Float32BufferAttribute(positions, 3))
  ground.setAttribute('color', new Float32BufferAttribute(colors, 3))
  ground.setIndex(index)
  ground.computeVertexNormals()
  return { ground, malice: sheetOf(positions, index, gaps, 0), poison: sheetOf(positions, index, wet, 0.1) }
}

// Jagged peaks close off the view, with a gap towards Hyrule and one behind the castle.
export function landHorizon() {
  const b = new Batch(), rand = random(6606), colors = ['#54465f', '#463a54', '#63536c', '#3b3049']
  for (let i = 0; i < 96; i++) {
    const a = i * tau / 96 + rand() * 0.05, far = i % 3 === 0, r = (far ? 244 : 176) + rand() * 34
    const x = 1.02 * r * Math.sin(a), z = 25 + 1.14 * r * Math.cos(a), w = 13 + rand() * 15, h = (far ? 36 : 20) + rand() * 30
    if (Math.hypot(x - castle.x, z - castle.z) < 46 + w || (x > LIMIT && Math.abs(z - passCentre.shadow) < 28 + 1.5 * w)) continue
    // Each peak is a broad, torn foot with a few fangs that rise out of it.
    for (let k = 0; k < 4; k++) {
      const t = k * 2.1 + rand(), out = k ? w * 0.7 : 0, tall = k ? h * (0.45 + 0.35 * rand()) : h * 1.15, wide = k ? w * 0.72 : w * 1.25
      massif(b, rand, x + out * Math.sin(t), z + out * Math.cos(t), wide, tall, (spur, layer) => colors[(i + k + Math.floor(spur * 7) + (layer > 2 ? 2 : 0)) % 4],
        [[1, 0], [0.62, 0.2], [0.4, 0.42], [0.25, 0.64], [0.1, 0.86]])
    }
  }
  return b.geometry()
}

// Ganondorf's castle, seen from the land below it. The island it stands on is broken basalt.
export function castleModel() {
  const { walls, lights, rock } = fortressModel(), b = new Batch(), rand = random(1987)
  // The ground around the original belongs to the other side of Hyrule.
  rock.dispose()
  for (const [radius, n, long, wide] of [[17.2, 24, 4.4, 2.7], [13, 17, 8, 3.4], [8.2, 11, 11.5, 3.7], [3.2, 6, 15, 3.5]])
    for (let i = 0; i < n; i++) {
      const [x, , z] = outer(0, 0, 0, radius + rand(), (i + rand() * 0.5) * tau / n), h = long + rand() * 4, w = wide * (0.85 + 0.3 * rand())
      b.column(x, -1.3 - h, z, w * 0.12, w * 0.78, h * 0.6, 6, basalt[i % 3])
      b.column(x, -1.3 - h * 0.4, z, w * 0.78, w, h * 0.4, 6, basalt[(i + 1) % 4])
    }
  return { walls, lights, rock: b.geometry() }
}

// A boar on two legs, in armour, leaning on its spear.
export function guardian() {
  const b = new Batch(), light = new Batch(), even = () => 0.5
  b.column(0, -1, 0, 2.5, 2.3, 1.5, 8, basalt[2])
  b.column(0, 0.5, 0, 2.1, 1.9, 0.5, 8, basalt[3])
  for (const s of [-1, 1]) {
    b.column(s * 0.62, 0.9, 0, 0.62, 0.5, 1.7, 7, basalt[1])
    b.box(s * 0.62, 1.15, 0.35, 0.95, 0.5, 1.3, basalt[2])
    b.blob(s * 1.45, 4.35, 0, 0.72, 0.62, 0.72, 8, basalt[3], even)
    horn(b, [s * 1.45, 4.7, 0], [s * 2.2, 5.5, -0.1], [s * 0.2, 0, 0], 0.26, bone)
  }
  b.blob(0, 3.3, 0, 1.35, 1.45, 1.05, 9, basalt[0], even)
  b.column(0, 2.25, 0, 1.22, 1.12, 0.5, 9, brass)
  // The head, with a long snout, tusks and small burning eyes.
  b.blob(0, 5.35, 0.25, 0.92, 0.85, 0.95, 9, basalt[1], even)
  b.column(0, 5.1, 0.95, 0.5, 0.5, 0.55, 8, basalt[3], 0, 0.25)
  b.box(0, 5.35, 1.35, 0.75, 0.55, 0.3, '#8d6f8c')
  for (const s of [-1, 1]) {
    horn(b, [s * 0.42, 4.98, 1.15], [s * 0.72, 5.85, 1.35], [s * 0.22, -0.1, 0.2], 0.17, bone)
    b.tri([s * 0.4, 5.9, 0.1], [s * 0.85, 5.75, 0], [s * 0.95, 6.6, -0.05], basalt[2])
    light.box(s * 0.36, 5.68, 1.02, 0.26, 0.14, 0.12, '#ff5a6e', s * 0.35)
  }
  for (let i = 0; i < 5; i++) b.column(0, 6 - i * 0.26, 0.2 - i * 0.34, 0.16, 0, 0.75, 4, '#8d6f8c', 0, -0.25)
  b.column(-1.95, 0.9, 0.85, 0.11, 0.11, 6.4, 6, brass)
  b.column(-1.95, 7.3, 0.85, 0.34, 0, 1.25, 4, bone[0])
  horn(b, [-1.5, 4.2, 0.1], [-1.9, 3.4, 0.85], [-0.35, -0.3, 0.1], 0.36, basalt)
  horn(b, [1.5, 4.2, 0.1], [1.35, 2.5, 0.55], [0.35, 0, 0.1], 0.36, basalt)
  return { b, light }
}
// The blade is 15 units long, with the point downwards at the origin.
function blade() {
  const b = new Batch(), light = new Batch(), steel = ['#9b93b5', '#7d759a', '#b9b2ce'], rim = 1.15
  const at = (x: number, y: number, z: number): Point => [x, y, z]
  for (let i = 0; i < 10; i++) {
    // A few notches tell of old battles.
    const edge = (k: number) => rim * Math.min(1, 0.25 + k * 0.5) * (k === 4 || k === 7 ? 0.86 : 1), y = i * 1.45, v = y + 1.45
    for (const s of [-1, 1]) for (const f of [-1, 1]) {
      b.quad(at(s * 0.42, y, f * 0.26), at(s * edge(i), y, 0), at(s * edge(i + 1), v, 0), at(s * 0.42, v, f * 0.26), steel[f > 0 ? 2 : 1])
      b.quad(at(0, y, f * 0.17), at(s * 0.42, y, f * 0.26), at(s * 0.42, v, f * 0.26), at(0, v, f * 0.17), steel[0])
      if (i > 3 && i < 9) light.quad(at(0, y + 0.25, f * 0.25), at(s * 0.2, y + 0.72, f * 0.25), at(0, v - 0.25, f * 0.25), at(0, y + 0.72, f * 0.25), i % 2 ? violet : pale)
    }
  }
  b.box(0, 14.6, 0, 1.6, 0.9, 0.95, basalt[2])
  for (const s of [-1, 1]) horn(b, [s * 0.5, 14.6, 0], [s * 3.1, 13.6, 0], [s * 0.1, 0.9, 0], 0.5, [brass, '#a86a34'])
  b.column(0, 15, 0, 0.32, 0.28, 3.3, 7, '#6b3a4c')
  for (let i = 0; i < 5; i++) b.column(0, 15.2 + i * 0.6, 0, 0.38, 0.36, 0.2, 7, brass)
  b.blob(0, 18.7, 0, 0.62, 0.62, 0.62, 8, brass, () => 0.5)
  light.blob(0, 14.6, 0, 0.42, 0.42, 0.62, 8, violet, () => 0.5)
  return { b, light }
}

export const bladeTilt: [number, number] = [0.1, -0.2]
export function landmarksModel() {
  const b = new Batch(), light = new Batch(), rand = random(4040)
  // The square around the violet fire. Worn slabs lie in rings that follow the ground.
  const { x, z } = pyre, y = landHeight(x, z)
  for (let ring = 0; ring < 4; ring++) {
    const r = 2.1 + ring * 1.55, count = 9 + ring * 6
    for (let i = 0; i < count; i++) {
      const a = (i + 0.04) * tau / count, c = (i + 0.96) * tau / count, lift = 0.13 + 0.05 * rand()
      const at = (t: number, k: number, h: number): Point => { const p = outer(x, 0, z, k, t); return [p[0], landHeight(p[0], p[2]) + h, p[2]] }
      const color = ring === 2 ? ['#7c4b66', '#8b5773'][i % 2] : ['#81739a', '#8f81a6', '#766890'][(i * 2 + ring) % 3]
      b.quad(at(a, r, lift), at(c, r, lift), at(c, r + 1.46, lift), at(a, r + 1.46, lift), color)
      b.quad(at(a, r + 1.46, lift), at(c, r + 1.46, lift), at(c, r + 1.5, -0.3), at(a, r + 1.5, -0.3), basalt[2])
    }
  }
  b.column(x, y - 0.3, z, 2.5, 2.15, 0.95, 10, basalt[1])
  b.column(x, y + 0.65, z, 1.35, 2.05, 0.75, 10, basalt[0])
  b.column(x, y + 1.4, z, 2.12, 2.12, 0.2, 10, brass)
  light.column(x, y + 1.58, z, 1.75, 1.6, 0.08, 10, violet)
  // Six claws rise out of the ground and close around the flame.
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) * tau / 6, foot = outer(x, y - 0.4, z, 4.2, a), tip = outer(x, y + 6.4, z, 1.5, a), [u, , v] = outer(0, 0, 0, 1.5, a)
    b.column(foot[0], y - 0.3, foot[2], 1, 0.72, 0.85, 7, basalt[3])
    horn(b, foot, tip, [u, 0.9, v], 0.62, ['#5d4a72', '#4b3b5e'], 7, 9)
    for (const t of [0.24, 0.46]) {
      const s = 4 * t * (1 - t), r = 4.2 - 2.7 * t + 1.5 * s, band = outer(x, y - 0.4 + 6.8 * t + 0.9 * s, z, r, a)
      light.blob(band[0], band[1], band[2], 0.16 + 0.44 * (1 - t), 0.1, 0.16 + 0.44 * (1 - t), 7, pale, () => 0.5)
    }
  }
  // The sword, in a crater of its own making.
  const knife = blade(), foot: Point = [sword.x, landHeight(sword.x, sword.z) - 2.2, sword.z]
  stamp(b, knife.b, foot, 0.5, 1.12, bladeTilt)
  stamp(light, knife.light, foot, 0.5, 1.12, bladeTilt)
  for (let i = 0; i < 11; i++) {
    const a = i * tau / 11 + rand() * 0.3, h = 1.2 + rand() * 1.9, w = 0.6 + rand() * 0.5, [u, , v] = outer(sword.x, 0, sword.z, 2 + rand() * 1.3, a)
    b.column(u, landHeight(u, v) - 0.7, v, w, w * 0.35, h + 0.7, 5, basalt[i % 4], 0.5 * h * Math.sin(a), 0.5 * h * Math.cos(a))
  }
  const guard = guardian()
  for (const g of guardians) for (const [to, part] of [[b, guard.b], [light, guard.light]] as const)
    stamp(to, part, [g.x, landHeight(g.x, g.z), g.z], g.turn)
  // Black teeth stand around the crags.
  for (const c of crags) for (let i = 0; i < c.radius * 2; i++) {
    const a = i * tau / (c.radius * 2) + rand() * 0.3
    if (Math.cos(a - c.door) > 0.45) continue
    const r = c.radius + 1.5 + rand() * 2, [u, , v] = outer(c.x, 0, c.z, r, a), ground = landHeight(u, v), h = (c.top - ground) * (0.35 + 0.6 * rand()), w = 0.8 + rand() * 0.9
    if (h < 1 || maliceGap(u, v) < 2 || poolGap(u, v) < 1) continue
    b.column(u, ground - 1, v, w * 1.2, w * 0.75, h * 0.6 + 1, 6, basalt[i % 4], -0.06 * h * Math.sin(a), -0.06 * h * Math.cos(a))
    b.column(u - 0.06 * h * Math.sin(a), ground + h * 0.6, v - 0.06 * h * Math.cos(a), w * 0.75, 0, h * 0.5, 6, basalt[(i + 1) % 4], -0.1 * h * Math.sin(a), -0.1 * h * Math.cos(a))
  }
  return { stone: b.geometry(), glow: light.geometry() }
}

// Everything that grows here. Each stands at the origin and is one unit in scale.
export function snagModel(variant: number) {
  const b = new Batch(), rand = random(77 + variant * 31), bark = [['#7a6272', '#6a5365'], ['#6a5876', '#594863']][variant % 2]
  const lean = 0.7 * (variant % 2 ? -1 : 1), tall = 4.6 + 0.5 * variant
  const trunk = (t: number): Point => [lean * Math.sin(t * 2.6), tall * t - 0.5 * (1 - t), 0.5 * Math.sin(t * 4 + variant)]
  tube(b, Array.from({ length: 8 }, (_, i) => trunk(i / 7)), Array.from({ length: 8 }, (_, i) => 0.42 * (1 - i / 7) + 0.06), 6, bark)
  for (let i = 0; i < 4; i++) { const a = i * 1.6 + rand(); horn(b, [0, 0.5, 0], outer(0, -0.35, 0, 1, a), [0, 0.12, 0], 0.2, bark, 5, 3) }
  // Bare branches reach like fingers.
  for (let i = 0; i < 6; i++) {
    const t = 0.38 + i * 0.1, from = trunk(t), a = i * 2.4 + rand(), long = 2.3 - i * 0.22, side = outer(0, 0, 0, long, a)
    const to: Point = [from[0] + side[0], from[1] + 0.8 + rand(), from[2] + side[2]]
    horn(b, from, to, [0, -0.3, 0], 0.17, bark, 5, 4)
    const mid: Point = [from[0] + side[0] * 0.55, from[1] + 0.15, from[2] + side[2] * 0.55], twig = outer(0, 0, 0, 0.9, a + (i % 2 ? 0.9 : -0.9))
    horn(b, mid, [mid[0] + twig[0], mid[1] + 1, mid[2] + twig[2]], [0, -0.1, 0], 0.09, bark, 4, 3)
  }
  return b.geometry()
}
export function thornModel(variant: number) {
  const b = new Batch(), rand = random(13 + variant), vine = [['#5d3a63', '#6f4672'], ['#4b3a68', '#5c487c']][variant % 2]
  for (let i = 0; i < 5; i++) {
    // Thick vines arch out of the ground and back into it.
    const a = i * tau / 5 + rand() * 0.6, long = 1.3 + rand() * 1.1, high = 1.5 + rand() * 1.9, r = 0.2 + 0.07 * rand()
    const at = (t: number): Point => outer(0.3 * Math.sin(i), high * Math.sin(Math.PI * t) ** 0.8 - 0.2, 0.3 * Math.cos(i), long * (2 * t - 0.45), a + 0.6 * t)
    tube(b, Array.from({ length: 10 }, (_, k) => at(k / 9)), Array.from({ length: 10 }, (_, k) => r * (1.15 - 0.7 * k / 9)), 6, vine)
    for (let k = 1; k < 9; k++) {
      const p = at(k / 9), t = k * 2.1 + i, out = 0.42
      b.column(p[0], p[1], p[2], 0.1, 0, out * 0.8, 4, k % 2 ? '#e0c9c0' : '#b79aa8', out * Math.sin(t), out * Math.cos(t))
    }
  }
  return b.geometry()
}
export function shroomModel(variant: number) {
  const b = new Batch(), light = new Batch(), [cap, dark, spot] = [['#8a4ab8', '#6b3796', '#b9ff9a'], ['#3f8f78', '#2f6f66', '#f0b6ff']][variant % 2]
  const ring = 9
  for (const [x, z, h, r] of [[0, 0, 2.3, 1], [0.85, 0.45, 1.25, 0.6], [-0.7, 0.6, 0.85, 0.46]]) {
    b.column(x, -0.3, z, 0.2 * r + 0.07, 0.13 * r + 0.05, h + 0.3, 7, '#d9cbe0', 0.1 * r, 0)
    const at = (i: number, t: number, k = 1): Point => outer(x + 0.1 * r, h + r * (0.62 * Math.cos(t) * k - 0.12), z, r * Math.sin(t) * k, i * tau / ring)
    for (let i = 0; i < ring; i++) {
      b.quad(at(i, 1.5), at(i + 1, 1.5), at(i + 1, 0.9), at(i, 0.9), i % 2 ? cap : dark)
      b.quad(at(i, 0.9), at(i + 1, 0.9), at(i + 1, 0.05), at(i, 0.05), cap)
      // Light spills out from between the gills.
      light.tri(at(i, 1.5, 0.97), [x + 0.1 * r, h + 0.1 * r, z], at(i + 1, 1.5, 0.97), spot)
      if (i % 2) { const p = at(i + 0.5, 0.95); light.blob(p[0], p[1], p[2], 0.13 * r, 0.08 * r, 0.13 * r, 6, spot, () => 0.5) }
    }
  }
  return { stone: b.geometry(), glow: light.geometry() }
}
export const shardModel = () => cluster(803, '#4b3e60', ['#8d3fe0', '#dca8ff'],
  [[0, 0, 3.1, 0.42, 0.3, 0.2], [0.55, 0.1, 2, 0.3, 0.8, 0.1], [-0.5, 0.2, 2.2, 0.3, -0.7, 0.3], [0.1, -0.5, 1.6, 0.25, 0.1, -0.7], [-0.2, 0.65, 1.2, 0.22, -0.2, 0.7]], 5)
export function spikeModel(variant: number) {
  const b = new Batch(), rand = random(210 + variant * 7)
  for (const [i, [x, z, r, h, u, v]] of [[0, 0, 0.8, 5.6, 0.5, 0.2], [0.9, 0.3, 0.56, 3.4, 0.9, 0.2], [-0.7, 0.5, 0.58, 3.9, -0.7, 0.5], [0.1, -0.85, 0.5, 2.6, 0.1, -0.8], [-0.7, -0.6, 0.4, 1.8, -0.7, -0.5]].slice(0, 4 + variant).entries()) {
    const tall = h * (0.85 + 0.3 * rand())
    b.column(x, -0.6, z, r * 1.1, r * 0.66, tall * 0.6 + 0.6, 5, basalt[(i + variant) % 4], u * 0.5, v * 0.5)
    b.column(x + u * 0.5, tall * 0.6, z + v * 0.5, r * 0.66, 0, tall * 0.4, 5, basalt[(i + variant + 1) % 4], u * 0.5, v * 0.5)
  }
  return b.geometry()
}
export function boulderModel() {
  const b = new Batch(), rand = random(52)
  b.blob(0, 0.2, 0, 1.15, 0.9, 1, 7, '#66587c', rand)
  b.blob(0.95, 0, 0.5, 0.55, 0.42, 0.5, 6, '#7b6c90', rand)
  return b.geometry()
}
export function graveModel(variant: number) {
  const b = new Batch(), grey = ['#a79bb5', '#8f829f', '#beb2c6']
  b.blob(0, 0, 0.95, 0.72, 0.3, 1.15, 8, '#7e6c80', () => 0.5)
  b.box(0, 0.05, 0, 1.3, 0.5, 0.55, grey[1])
  if (variant) {
    // A rounded slab, a little askew.
    b.box(0.04, 0.9, 0, 0.95, 1.3, 0.28, grey[0], 0.06)
    for (let i = 0; i < 5; i++) {
      const at = (k: number, d: number): Point => [0.475 * Math.cos(k * Math.PI / 5), 1.53 + 0.44 * Math.sin(k * Math.PI / 5), d]
      b.quad(at(i, 0.14), at(i + 1, 0.14), at(i + 1, -0.14), at(i, -0.14), grey[2])
      for (const s of [-1, 1]) b.tri([0, 1.5, s * 0.14], at(i, s * 0.14), at(i + 1, s * 0.14), grey[0])
    }
    b.box(0.04, 1.2, 0.15, 0.5, 0.08, 0.05, basalt[2], 0.06)
    b.box(0.04, 0.98, 0.15, 0.38, 0.08, 0.05, basalt[2], 0.06)
  } else {
    // A spear in the ground with a skull on top.
    b.column(0, 0.2, 0, 0.09, 0.07, 2, 6, '#6f4c4a')
    b.blob(0, 2.25, 0.05, 0.36, 0.34, 0.38, 8, bone[0], () => 0.5)
    b.box(0, 1.98, 0.22, 0.36, 0.22, 0.28, bone[1])
    for (const s of [-1, 1]) {
      b.box(s * 0.14, 2.28, 0.38, 0.14, 0.15, 0.1, basalt[2])
      horn(b, [s * 0.28, 2.4, 0], [s * 0.72, 2.85, 0], [s * 0.12, -0.12, 0], 0.11, bone, 5, 4)
    }
  }
  return b.geometry()
}

// Tufts of dry grass, which make way for roads and houses.
export function dryGrass() {
  const b = new Batch(), rand = random(9009), roots: number[] = []
  for (let i = 0; i < 1500; i++) {
    const close = i < 420, u = close ? pyre.x + (rand() - 0.5) * 64 : (rand() - 0.5) * 198, v = close ? pyre.z + (rand() - 0.5) * 64 : rand() * 246 - 98
    for (let k = 0; k < 4; k++) {
      const x = u + rand() * 2.6, z = v + rand() * 2.6, gap = maliceGap(x, z), pool = poolGap(x, z)
      if (gap < 3.8 || pool < 1.2 || Math.hypot(x - pyre.x, z - pyre.z) < 8.6) continue
      const y = landHeight(x, z, gap, pool) - 0.06, wet = pool < 9
      roots.push(x, z, b.positions.length / 3)
      for (let j = 0; j < 6; j++) {
        const a = j * 1.05 + rand(), h = 0.3 + rand() * 0.42
        b.tri(outer(x, y, z, 0.13, a - 0.3), outer(x, y, z, 0.13, a + 0.3), outer(x, y + h, z, 0.16 + 0.26 * rand(), a), (wet ? ['#7fae6d', '#5c8f5f'] : ['#cbb3b4', '#a78fa6', '#b79d93'])[j % (wet ? 2 : 3)])
      }
    }
  }
  return maskable(b.geometry(), roots)
}

const tall = { snag: 5.6, thorn: 3.4, shroom: 2.9, shard: 3.2, spike: 5.8, boulder: 1.3, grave: 2.4 }
// How high things stand at a point, for the camera.
export function landSurface(growth: Growth[]) {
  const cells = new Map<string, (Growth & { id: number })[]>(), hidden = new Set<number>()
  for (const [id, g] of growth.entries()) if (g.size > 0.55) {
    const key = Math.floor(g.x / 8) + ',' + Math.floor(g.z / 8)
    cells.set(key, [...cells.get(key) ?? [], { ...g, id }])
  }
  const blocks = [{ x: pyre.x, z: pyre.z, r: 5, h: 11 }, ...[0, 0.5, 1].map(t => ({ x: sword.x - 1 + 4.4 * t, z: sword.z + 0.4 * t, r: 3.6, h: 24 })),
    ...guardians.map(g => ({ x: g.x, z: g.z, r: 3, h: landHeight(g.x, g.z) + 9 }))]
  return {
    hidden,
    treeBase: () => undefined,
    top(x: number, z: number) {
      let y = landHeight(x, z)
      const u = Math.floor(x / 8), v = Math.floor(z / 8)
      for (let i = u - 1; i <= u + 1; i++) for (let j = v - 1; j <= v + 1; j++) for (const g of cells.get(i + ',' + j) ?? []) {
        if (hidden.has(g.id)) continue
        const wide = g.size * (g.kind === 'snag' ? 2.2 : 1.5)
        y = Math.max(y, landHeight(g.x, g.z) + g.size * tall[g.kind] * (1 - smooth(wide, wide + 3, Math.hypot(g.x - x, g.z - z))))
      }
      for (const b of blocks) y = Math.max(y, b.h * (1 - smooth(b.r, b.r + 4, Math.hypot(x - b.x, z - b.z))))
      // The teeth around a crag are a little taller than the crag itself.
      for (const c of crags) y = Math.max(y, (c.top + 1.5) * (1 - smooth(c.radius + 2, c.radius + 5, Math.hypot(x - c.x, z - c.z))))
      return y
    },
  }
}

export function shadowLandModel() {
  const growth = landGrowth()
  return { growth, ...landGround(), horizon: landHorizon(), castle: castleModel(), landmarks: landmarksModel(), surface: landSurface(growth) }
}
