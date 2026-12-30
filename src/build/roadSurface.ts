import { BufferGeometry, Float32BufferAttribute } from 'three'
import { currentGround, height } from '../world/field.ts'
import { roadProfile, roadRadius, type Road } from './planning.ts'

// Sample only cells near a road. Each node stores the largest signed distance
// inside any strip, so even coincident strokes have just one surface.
const scale = 6
const stride = 4096
const neighbours = [-stride - 1, -stride, -stride + 1, -1, 1, stride - 1, stride, stride + 1]
type Node = { x: number; z: number; depth: number; index: number }

function footprint(roads: Road[]) {
  const grid = new Map<number, Node>()
  for (const road of roads) {
    const line = roadProfile(road.points, road.width)
    const radius = roadRadius(road.width)
    const pad = radius + Math.SQRT2 / scale
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i]
      if (a.deck !== null && b.deck !== null) continue
      const dx = b.x - a.x, dz = b.z - a.z
      const length2 = dx * dx + dz * dz || 1
      const left = Math.ceil((Math.min(a.x, b.x) - pad) * scale)
      const right = Math.floor((Math.max(a.x, b.x) + pad) * scale)
      const top = Math.ceil((Math.min(a.z, b.z) - pad) * scale)
      const bottom = Math.floor((Math.max(a.z, b.z) + pad) * scale)
      for (let j = top; j <= bottom; j++) {
        const z = j / scale
        for (let k = left; k <= right; k++) {
          const x = k / scale
          const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / length2))
          const u = x - a.x - t * dx, v = z - a.z - t * dz
          const depth = radius - Math.sqrt(u * u + v * v)
          const key = j * stride + k
          const node = grid.get(key)
          if (!node) grid.set(key, { x, z, depth, index: -1 })
          else if (node.depth < depth) node.depth = depth
        }
      }
    }
  }
  return grid
}

// Clip the two triangles of each cell to the outside contour of the union.
// Interior vertices all use the same dirt colour, including at a junction.
export function roadSurface(roads: Road[]) {
  const grid = footprint(roads)
  // Pale, trodden ash stands out from Goron's red ground, and crushed shells from Zora's lawns.
  const { paving } = currentGround() ?? {}
  const [r, g, b, dr, dg, db] = paving ? [...paving.road, ...paving.road.map((c, i) => c - paving.edge[i])] : currentGround()?.pier !== undefined ? [0.82, 0.78, 0.62, 0.3, 0.22, 0.18] : currentGround() ? [0.62, 0.38, 0.27, 0.26, 0.18, 0.12] : [1, 0.675, 0.25, 0.26, 0.205, 0.09]
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  function add(x: number, z: number, shade: number) {
    const index = positions.length / 3
    positions.push(x, Math.max(0, height(x, z)) + 0.055, z)
    colors.push(r - dr * shade, g - dg * shade, b - db * shade)
    return index
  }
  function inside(p: Node) {
    if (p.index >= 0) return p.index
    // Feather the shoulder a constant distance inward. A shallow overlap
    // between parallel roads has no exposed neighbour, so it stays bright.
    let shade = 0
    if (p.depth < 1 / scale) {
      const key = Math.round(p.z * scale) * stride + Math.round(p.x * scale)
      for (const offset of neighbours) {
        if (grid.get(key + offset)!.depth <= 0) {
          shade = 1 - p.depth * scale
          break
        }
      }
    }
    p.index = add(p.x, p.z, shade)
    return p.index
  }
  function edge(a: Node, b: Node) {
    const t = a.depth / (a.depth - b.depth)
    return add(a.x + t * (b.x - a.x), a.z + t * (b.z - a.z), 1)
  }
  function triangle(a: Node, b: Node, c: Node) {
    const count = Number(a.depth > 0) + Number(b.depth > 0) + Number(c.depth > 0)
    if (!count) return
    if (count === 3) {
      indices.push(inside(a), inside(b), inside(c))
      return
    }
    // Rotate the lone inside (or outside) corner to a, keeping winding.
    const loneInside = count === 1
    if ((b.depth > 0) === loneInside) [a, b, c] = [b, c, a]
    else if ((c.depth > 0) === loneInside) [a, b, c] = [c, a, b]
    const ab = edge(a, b), ac = edge(a, c)
    if (loneInside) indices.push(inside(a), ab, ac)
    else indices.push(ab, inside(b), inside(c), ab, inside(c), ac)
  }
  for (const [key, a] of grid) {
    const b = grid.get(key + stride), c = grid.get(key + stride + 1), d = grid.get(key + 1)
    if (!b || !c || !d) continue
    triangle(a, b, d)
    triangle(b, c, d)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
