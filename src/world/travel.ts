import { bell, landHeight as ritoHeight } from './ritoLand.ts'
import type { BufferGeometry, Vector3 } from 'three'
import { clamp, fortress, smooth, volcano, zora } from './field.ts'
import { fieldPosition, meadowBlend, passCentre, ridgeHeight } from './fieldPass.ts'
import { landHeight as desertHeight, sunRing } from './desertLand.ts'
import { crater, landHeight as goronHeight } from './goronLand.ts'
import { palace, landHeight as zoraHeight } from './zoraLand.ts'
import { landHeight as shadowHeight } from './shadowLand.ts'
import type { Point } from './geometry.ts'

// Fit the landscapes to the openings in the surrounding hills. Compress depth
// and lift the far bank so the rivers are visible even from the valley floor.
export type Projection = (x: number, y: number, z: number) => Point
export const toLake: Projection = (x, y, z) => [
  zora.x + 10 - z * 0.25, 0.12 + y * 0.4, zora.z + x * 0.26,
]
export const toMountain: Projection = (x, y, z) => [
  volcano.x + (x - crater.x) * 0.32,
  // Keep the summit aligned with the eruption and bury the foot in the hills.
  y * (42 / crater.y),
  volcano.z + (z - crater.z) * 0.32,
]

// The desert lies beyond the south-western corner of the meadow. Turn the ring to face it.
export const desertView = { x: -168, z: 186, scale: 0.44 }
export const toDesert: Projection = (x, y, z) => {
  const u = (x - sunRing.x) * desertView.scale, v = (z - sunRing.z) * desertView.scale
  return [desertView.x + (v - u) * Math.SQRT1_2, 2 + y * 0.56, desertView.z - (u + v) * Math.SQRT1_2]
}

// The bells hang above the north-west pass, facing the meadow.
export const ritoView = { x: -156, z: -175 }
export const toRito: Projection = (x, y, z) => {
  const u = (x - bell.x) * 0.38, v = (z - bell.z) * 0.38
  return [ritoView.x + (u + v) * Math.SQRT1_2, y * 0.68 + 7, ritoView.z + (v - u) * Math.SQRT1_2]
}

// Only transform newly generated meshes, before they enter the camera index.
export function projectGeometry(g: BufferGeometry, project: Projection) {
  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, ...project(pos.getX(i), pos.getY(i), pos.getZ(i)))
  if (g.hasAttribute('normal')) g.computeVertexNormals()
  return g
}

// In the distant view the ridge hides the underside of the floating keep.
const valleys = {
  rito: { place: (across: number, depth: number) => [passCentre.rito + across, depth], height: ritoHeight },
  zora: { place: (across: number, depth: number) => [-depth, passCentre.zora + across], height: zoraHeight },
  goron: { place: (across: number, depth: number) => [passCentre.goron + across, depth], height: goronHeight },
  desert: { place: (across: number, depth: number) => [depth, passCentre.desert - across], height: desertHeight },
  shadow: { place: (across: number, depth: number) => [depth, passCentre.shadow - across], height: shadowHeight },
}
export type Neighbour = keyof typeof valleys
export function toField(from: Neighbour): Projection {
  return (x, y, z) => {
    const { across, depth } = fieldPosition(x, z)
    const desert = smooth(100, 120, -x)
    // Nearer village towers can stand on the transition into the local valley.
    const [u, v] = valleys[from].place(across, depth)
    const ground = meadowBlend(depth, across) === 1 ? ridgeHeight(depth, across)
      : valleys[from].height(u, v)
    return [u, ground + (0.39 - 0.14 * desert) * (y - fortress.y * desert), v]
  }
}

export const destinations = {
  rito: toRito(bell.x, bell.y, bell.z),
  fromRito: toField('rito')(0, 28, -110),
  goron: toMountain(crater.x, crater.y, crater.z),
  zora: toLake(palace.x, 64, palace.z),
  desert: toDesert(sunRing.x, sunRing.y, sunRing.z),
  // His land begins behind the castle that floats in the west.
  shadow: [fortress.x, fortress.y + 26, fortress.z] as Point,
  fromZora: toField('zora')(0, 28, -110),
  fromGoron: toField('goron')(0, 28, -110),
  fromDesert: toField('desert')(0, 28, -110),
  fromShadow: toField('shadow')(0, 28, -110),
}

// Use the projected landmark itself for visibility, before making room for the label.
export function travelLabel(p: Vector3, width: number, height: number, margin: number, raid?: Pick<DOMRect, 'left' | 'right' | 'bottom'>) {
  if (!(Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 && Math.abs(p.z) <= 1)) return
  const x = (1 + p.x) * width / 2, y = (1 - p.y) * height / 2
  const inset = Math.min(margin, width / 2)
  let left = clamp(x, inset, width - inset)
  // Keep the buttons in the corners and the bottom toolbar usable in narrow views.
  const top = left + inset > width - 190 || left - inset < 285 ? 115 : 34
  const bottom = height - (width < 981 ? 154 : 108)
  let cy = clamp(y < top + 36 ? y + 42 : y - 38, Math.min(top, height * 0.49), Math.max(height * 0.51, bottom))
  if (raid && cy < raid.bottom + 30 && left + inset > raid.left && left - inset < raid.right) {
    // At landscape widths point across to the summit, keeping the view below it clear.
    if (raid.left - 2 * inset > 285) left = x <= width / 2 ? raid.left - inset : raid.right + inset
    else cy = raid.bottom + 30
  }
  return { left, cy, angle: Math.atan2(y - cy, x - left) }
}
