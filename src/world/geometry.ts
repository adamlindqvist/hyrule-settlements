import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute } from 'three'

export type Point = [number, number, number]
type Paint = string | Color
const tint = new Color()
export const tau = 2 * Math.PI

// Combine small static forms into one vertex-coloured mesh per material.
export class Batch {
  positions: number[] = []
  colors: number[] = []
  tri(a: Point, b: Point, c: Point, color: Paint) {
    this.positions.push(...a, ...b, ...c)
    const { r, g, b: blue } = tint.set(color)
    for (let i = 0; i < 3; i++) this.colors.push(r, g, blue)
  }
  quad(a: Point, b: Point, c: Point, d: Point, color: Paint) {
    this.tri(a, b, d, color)
    this.tri(b, c, d, color)
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    roll = 0,
    yaw = 0,
  ) {
    const c = Math.cos(roll),
      s = Math.sin(roll),
      u = Math.cos(yaw),
      v = Math.sin(yaw)
    const p = (a: number, b: number, k: number): Point => {
      const dx = a * w * 0.5 * c - b * h * 0.5 * s
      return [
        x + dx * u + k * d * 0.5 * v,
        y + b * h * 0.5 * c + a * w * 0.5 * s,
        z + k * d * 0.5 * u - dx * v,
      ]
    }
    const a = p(-1, -1, 1),
      b = p(1, -1, 1),
      e = p(1, 1, 1),
      f = p(-1, 1, 1)
    const g = p(-1, -1, -1),
      j = p(1, -1, -1),
      k = p(1, 1, -1),
      l = p(-1, 1, -1)
    this.quad(a, b, e, f, color)
    this.quad(b, j, k, e, color)
    this.quad(j, g, l, k, color)
    this.quad(g, a, f, l, color)
    this.quad(f, e, k, l, color)
    this.quad(a, g, j, b, color)
  }
  column(
    x: number,
    y: number,
    z: number,
    r: number,
    top: number,
    h: number,
    n: number,
    color: Paint,
    dx = 0,
    dz = 0,
  ) {
    const ring = (i: number, t: number): Point => [
      x + t * dx + Math.sin(((i + 0.5) * tau) / n) * (t ? top : r),
      y + t * h,
      z + t * dz + Math.cos(((i + 0.5) * tau) / n) * (t ? top : r),
    ]
    for (let i = 0; i < n; i++) {
      const a = ring(i, 0),
        b = ring(i + 1, 0),
        c = ring(i + 1, 1),
        d = ring(i, 1)
      this.tri(a, b, d, color)
      if (top) {
        this.tri(b, c, d, color)
        this.tri([x + dx, y + h, z + dz], d, c, color)
      }
    }
  }
  blob(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    n: number,
    color: Paint,
    rand: () => number,
  ) {
    const rings: Point[][] = []
    for (let j = 0; j < 3; j++) {
      const layer: Point[] = []
      for (let i = 0; i < n; i++) {
        const a = (tau * (i + 0.48 * j)) / n
        const r = (j === 1 ? 1 : 0.69) * (0.88 + rand() * 0.23)
        layer.push([
          x + w * r * Math.sin(a),
          y + h * ((j - 1) * 0.68 + (rand() - 0.5) * 0.24),
          z + d * r * Math.cos(a),
        ])
      }
      rings.push(layer)
    }
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n
      this.tri([x, y - h, z], rings[0][k], rings[0][i], color)
      for (let j = 0; j < 2; j++)
        this.quad(rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i], color)
      this.tri([x, y + h, z], rings[2][i], rings[2][k], color)
    }
  }
  // Flag faces whose long side is level, so timber grain can follow the board.
  private grain() {
    const p = this.positions
    const flags = new Uint8Array(p.length / 3)
    for (let i = 0; i < p.length; i += 9) {
      // The longest edge is a quad's diagonal. Its second longest is the length.
      const edges = [[0, 3], [3, 6], [6, 0]].map(([a, b]) => {
        const x = p[i + b] - p[i + a], y = p[i + b + 1] - p[i + a + 1], z = p[i + b + 2] - p[i + a + 2]
        return { length: x * x + y * y + z * z, rise: y * y, x }
      }).sort((a, b) => b.length - a.length)
      const { length, rise, x } = edges[1]
      const flat = Math.max(...edges.map(e => e.rise)) < length * 0.0004
      if (flat ? x * x > length / 2 : rise < length / 2) flags.fill(1, i / 3, i / 3 + 3)
    }
    return flags
  }
  geometry() {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geo.setAttribute('grain', new BufferAttribute(this.grain(), 1))
    geo.computeVertexNormals()
    return geo
  }
}
export function outer(x: number, y: number, z: number, r: number, a: number): Point {
  return [x + r * Math.sin(a), y, z + r * Math.cos(a)]
}
