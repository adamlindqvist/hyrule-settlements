import { Color } from 'three'
import { lerp, riverBank, smooth } from './field.ts'

// Keep the fine grid on the playable map. In the direction of Hyrule, carry
// the same mesh past the keep, with enough samples to round off the ridges.
// Where the valley back to Hyrule opens, across the direction it runs in.
export const passCentre = { zora: 20, goron: 38, desert: -34, rito: 48, shadow: 22 }
export function terrainAxis(from: number, to: number, pass?: 'west' | 'south' | 'east') {
  const inside = Array.from({ length: 2 * (to - from) + 17 }, (_, i) => from - 4 + i / 2)
  const beyond = Array.from({ length: 15 }, (_, i) => 3 * (i + 1) + 0.42 * i * i)
  const left = beyond.map(d => from - 4 - d), right = beyond.map(d => to + 4 + d)
  if (pass) {
    const edge = pass === 'west' ? left : right, sign = pass === 'west' ? -1 : 1
    while (Math.abs(edge[edge.length - 1]) > 210) edge.pop()
    for (let depth = 212; depth <= 354; depth += depth < 284 ? 1 : 6) edge.push(sign * depth)
  }
  return [...left.reverse(), ...inside, ...right]
}

// A broad, uneven skyline continues across the valley, behind its nearer slopes.
export function ridgeHeight(depth: number, across: number) {
  return 5 + 19 * smooth(200, 290, depth)
    + 1.8 * Math.sin(across * 0.09 + depth * 0.06) + 1.3 * Math.cos(across * 0.15 - depth * 0.1)
}

export function meadowBlend(depth: number, across: number) {
  return smooth(202, 224, depth) * (1 - smooth(34, 79, Math.abs(across)))
}

export function passGround(height: number, depth: number, across: number) {
  if (depth <= 202) return height
  return lerp(height, ridgeHeight(depth, across), meadowBlend(depth, across))
}

// Look north up the river, as in the meadow's opening view. Fold the
// western desert back into the left shoulder so the keep stays in the pass.
const scale = 0.38, centre = 250, lengthScale = 0.27
export function fieldPosition(x: number, z: number) {
  const desert = Math.max(0, -x - 55)
  return {
    across: -scale * x - 0.27 * desert,
    depth: centre - lengthScale * z + 32 * smooth(85, 140, -x),
  }
}

const grass = new Color('#abd641'), meadow = new Color('#75ba53'), bank = new Color('#edd88e')
const river = new Color('#22b9de'), shade = new Color()
export function tintPass(paint: Color, depth: number, across: number) {
  if (depth <= 202) return
  const fade = meadowBlend(depth, across) * (1 - smooth(278, 316, depth))
  if (!fade) return
  // Paint directly on the continuous valley floor. Widen the banks slightly
  // so the river's bends survive the distance and the shallow viewing angle.
  const x = -across / scale, z = (centre - depth) / lengthScale
  const d = riverBank(x, z)
  const patch = 0.5 + 0.25 * Math.cos(x * 0.12 + z * 0.08) + 0.25 * Math.sin(z * 0.15 - x * 0.05)
  shade.copy(grass).lerp(meadow, patch).lerp(bank, 1 - smooth(1, 4, d)).lerp(river, 1 - smooth(0, 1.8, d))
  paint.lerp(shade, fade * (1 - smooth(19, 51, Math.abs(across))))
}
