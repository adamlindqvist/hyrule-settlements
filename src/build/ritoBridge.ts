import { Color } from 'three'
import { type Batch, type Point as Vertex } from '../world/geometry.ts'
import type { Section } from './planning.ts'

const boards = ['#b36a3e', '#c98350', '#a9603a', '#d3935d'], rope = '#e6cf9d', twine = '#a98a5e'
const oak = '#6b3a2b', teal = '#20616a', red = '#c93a42', gold = '#ffc04f', cream = '#f9e6b8', snow = '#edf8ff'
const flags = [red, gold, teal, cream]
const amber = new Color('#ffd15a').multiplyScalar(2.4)

// Planks slung between two cliffs. The cables run from tall posts at either end, dip to
// the height of a hand at the middle and carry the deck in short lengths of twine.
export function hangingBridge(b: Batch, line: Section[], start: number, end: number) {
  const n = end - start, half = line[start].radius - 0.16
  const at = (i: number, side: number, up: number): Vertex => {
    const k = Math.min(Math.floor(i), end - 1), t = i - k, p = line[k], q = line[k + 1]
    const mix = (u: number, v: number) => u + (v - u) * t
    return [mix(p.x + p.nx * side, q.x + q.nx * side), mix(p.deck!, q.deck!) + up, mix(p.z + p.nz * side, q.z + q.nz * side)]
  }
  // A bar with four sides between two places along the bridge.
  function bar(i: number, j: number, side: number, up: number, until: number, w: number, h: number, color: string) {
    const ends = [at(i, side - w, up), at(i, side + w, up), at(j, side + w, until), at(j, side - w, until)]
    const low = ends.map(([x, y, z]): Vertex => [x, y - h, z])
    b.quad(ends[0], ends[1], ends[2], ends[3], color)
    b.quad(low[3], low[2], low[1], low[0], color)
    b.quad(low[0], ends[0], ends[3], low[3], color)
    b.quad(low[1], low[2], ends[2], ends[1], color)
  }
  for (let i = start; i < end; i++) {
    // Uneven boards with a sliver of air between them.
    const wide = half + 0.05 * Math.sin(i * 2.7), a = i + 0.05, c = i + 0.93, dip = 0.016 * Math.sin(i * 4.1)
    const top = [at(a, -wide, dip), at(a, wide, -dip), at(c, wide, -dip), at(c, -wide, dip)]
    const low = top.map(([x, y, z]): Vertex => [x, y - 0.09, z])
    b.quad(top[0], top[1], top[2], top[3], boards[i * 7 % 4])
    b.quad(low[3], low[2], low[1], low[0], oak)
    for (const [u, v] of [[0, 1], [1, 2], [2, 3], [3, 0]]) b.quad(low[u], low[v], top[v], top[u], oak)
  }
  const post = 2.25, cable = (i: number) => 0.98 + (post - 0.98) * Math.abs(2 * (i - start) / n - 1) ** 2.2
  const bays = Math.max(2, Math.round(n / 4)), stop = (k: number) => start + n * k / bays
  for (const side of [-half, half]) for (let k = 0; k < bays; k++) {
    const i = stop(k), j = stop(k + 1), sign = Math.sign(side)
    bar(i, j, side, cable(i), cable(j), 0.045, 0.09, rope)
    bar(i, j, side, 0.5, 0.5, 0.028, 0.056, twine)
    bar(i, j, side * 0.93, -0.08, -0.08, 0.05, 0.1, rope)
    if (k) {
      const w = 0.09
      b.quad(at(i - w, side, -0.1), at(i + w, side, -0.1), at(i + w, side, cable(i)), at(i - w, side, cable(i)), twine)
      b.blob(...at(i, side, cable(i) - 0.03), 0.08, 0.08, 0.08, 5, twine, () => 0.5)
    }
    // Pennants flutter on the outside of the cables.
    const m = (i + j) / 2, out = side + sign * 0.07, reach = (j - i) * 0.36
    b.tri(at(m - reach, out, cable(m - reach) - 0.05), at(m + reach, out, cable(m + reach) - 0.05),
      at(m, out + sign * 0.12, cable(m) - 0.55), flags[(k + (side > 0 ? 2 : 0)) % 4])
  }
  for (const i of [start, end]) {
    const p = line[i], yaw = Math.atan2(p.nx, p.nz), y = p.deck!
    for (const sign of [-1, 1]) {
      const [x, , z] = at(i, sign * (half + 0.06), 0)
      b.column(x, y - 1.7, z, 0.24, 0.16, 4.15, 7, oak)
      for (const h of [0.15, 1.3, 2.12]) b.column(x, y + h, z, 0.24, 0.24, 0.13, 7, h > 1 && h < 2 ? gold : teal)
      b.column(x, y + 2.62, z, 0.13, 0.13, 0.26, 6, amber)
      b.column(x, y + 2.88, z, 0.27, 0.05, 0.2, 6, red)
      b.column(x, y + 3.02, z, 0.16, 0, 0.16, 6, snow)
    }
    b.box(p.x, y + 2.5, p.z, 0.2, 0.2, half * 2 + 0.9, oak, 0, yaw)
    b.box(p.x, y + 2.63, p.z, 0.26, 0.08, half * 2 + 0.96, snow, 0, yaw)
    b.box(p.x, y + 2.42, p.z, 0.26, 0.42, 0.42, gold, 0, yaw)
  }
}
