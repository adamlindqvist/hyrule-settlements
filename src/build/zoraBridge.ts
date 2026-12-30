import { Color } from 'three'
import { bank } from '../world/field.ts'
import { Batch, outer, tau, type Point as Vertex } from '../world/geometry.ts'
import type { Section } from './planning.ts'

const pearl = '#fff9df', ice = '#d3f1ee', stone = '#73b5d4', cobalt = '#235997', gold = '#ffc759', teal = '#069fac'
const shine = new Color('#52fff9').multiplyScalar(2.2), glint = new Color('#c9fffb').multiplyScalar(2)

function lamp(b: Batch, x: number, y: number, z: number) {
  b.column(x, y, z, 0.2, 0.14, 0.5, 6, cobalt)
  b.column(x, y + 0.5, z, 0.2, 0.2, 0.07, 6, gold)
  b.column(x, y + 0.57, z, 0.08, 0.17, 0.22, 6, shine)
  b.column(x, y + 0.79, z, 0.17, 0, 0.34, 6, glint)
}
function pier(b: Batch, x: number, y: number, z: number, r: number) {
  b.column(x, -1.8, z, r * 0.9, r * 0.6, y + 1.1, 8, teal)
  b.column(x, y - 0.75, z, r * 0.6, r * 1.25, 0.55, 10, stone)
}

// The bridges of Zora: pearl paving between raised kerbs, on slender piers with lamps of
// crystal. `open` tells where another road joins, so that the kerb leaves a way through.
export function pearlBridge(b: Batch, line: Section[], start: number, end: number, open: (x: number, z: number) => boolean = () => false, lift = 0) {
  const at = (p: Section, side: number, up: number): Vertex => [p.x + p.nx * side, p.deck! + up + lift, p.z + p.nz * side]
  const half = line[start].radius - 0.2
  let walked = 0, next = 3
  for (let i = start; i < end; i++) {
    const p = line[i], q = line[i + 1], cross = (s: number, h: number, u: number, k: number, color: string) =>
      b.quad(at(p, s, h), at(p, u, k), at(q, u, k), at(q, s, h), color)
    cross(-half, 0, half, 0, Math.floor(i / 3) % 2 ? pearl : ice)
    cross(half, -0.42, -half, -0.42, stone)
    for (const s of [-1, 1]) {
      const w = s * half, edge = at(p, w * 1.3, 0)
      if (open(edge[0], edge[2])) {
        cross(w, -0.42, w, 0, stone)
        continue
      }
      cross(w * 1.02, -0.42, w * 1.06, -0.3, gold)
      cross(w * 1.06, -0.3, w * 1.06, 0.17, cobalt)
      cross(w * 1.06, 0.17, w * 0.9, 0.17, pearl)
      cross(w * 0.9, 0.17, w * 0.84, 0, teal)
    }
    walked += Math.hypot(q.x - p.x, q.z - p.z)
    if (walked < next || i === start) continue
    next = walked + 6.4
    if (bank(p.x, p.z) < 0) pier(b, p.x, p.deck!, p.z, half * 0.62)
    if (half < 0.5) continue
    for (const s of [-1, 1]) {
      const [x, y, z] = at(p, s * half * 1.02, 0.1)
      if (!open(x, z)) lamp(b, x, y, z)
    }
  }
  // A round landing finishes an end that stops out on the water.
  for (const i of [start, end]) {
    const p = line[i], before = line[i === start ? Math.min(end, i + 1) : Math.max(start, i - 1)]
    if (bank(p.x, p.z) > 0 || open(p.x + (p.x - before.x) * 3, p.z + (p.z - before.z) * 3)) continue
    const [x, y, z] = at(p, 0, 0), r = half * 1.06
    b.column(x, y - 0.42, z, r, r, 0.3, 20, cobalt)
    b.column(x, y - 0.12, z, r, r * 1.01, 0.06, 20, gold)
    b.column(x, y - 0.06, z, r, r * 0.98, 0.055, 20, pearl)
    for (let k = 0; k < 8; k++) b.column(...outer(x, y - 0.01, z, r * 0.8, k * tau / 8), 0.1, 0.1, 0.02, 6, k % 2 ? teal : gold)
    pier(b, x, y, z, half * 0.62)
  }
}
