import { goron, goronHeight, lerp } from './field.ts'
import type { Point } from './geometry.ts'

// Angles run from the hall towards the forge. The open end of the horseshoe
// faces the meadow. Buildings, stair treads and residents use the same arcs.
export function ring(radius: number, angle: number, y: number): Point {
  return [radius * Math.sin(angle), y, 4 - 0.86 * radius * Math.cos(angle)]
}

export function arc(radius: number, start: number, end: number, y: number) {
  const count = Math.ceil((Math.abs(end - start) * radius) / 1.3)
  return Array.from({ length: count + 1 }, (_, i) => ring(radius, lerp(start, end, i / count), y))
}

export const levels = [
  { from: 8, to: 13 },
  { from: 15, to: 20 },
]

// A pair of winding paths. Offset is measured along the contour, leaving
// room for the returning miners and a Goron rolling downhill.
export function climb(radius: number, stairs: boolean, offset = 0): Point {
  const angle = stairs ? -1.51 + (radius - 8) * 0.064 : 0.595 + 0.16 * Math.cos(((radius - 14) * Math.PI) / 6)
  return ring(radius, angle + offset / radius, goronHeight(radius))
}

export function climbRoute(stairs: boolean, offset = 0) {
  return Array.from({ length: 49 }, (_, i) => climb(8 + i / 4, stairs, offset))
}

export const homes = [
  { angle: -0.57, door: ring(11.9, -0.57, goron.plaza), cloth: '#e04633' },
  { angle: -1.55, door: ring(18.5, -1.55, goron.middle), cloth: '#eda739' },
  { angle: -0.51, door: ring(18.4, -0.51, goron.middle), cloth: '#2798b7' },
  { angle: 0.11, door: ring(17.65, 0.11, goron.middle), cloth: '#ef5531' },
  { angle: -0.82, door: ring(23.95, -0.82, goron.upper), cloth: '#2797ad' },
  { angle: 0.67, door: ring(24.1, 0.67, goron.upper), cloth: '#f29c2e' },
]

export const bridgeZ = -4
export const hearth: Point = [0, goron.plaza + 0.68, 4]
export const forge: Point = [11.96, goron.plaza, 2.4]
// Measured from the door in the forge's local frame.
export const anvil = { x: 1.53, z: 2.36 }
export const hammerTempo = 3.15
