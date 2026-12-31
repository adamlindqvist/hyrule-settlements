import { random } from '../world/field.ts'
import { Batch, tau, type Point } from '../world/geometry.ts'

const cream = '#fff1d6', ink = '#252338', gold = '#ffbd36', leather = '#713931', red = '#d63842'
export const looks = ['lagoon', 'mint', 'macaw', 'indigo', 'eagle', 'rose', 'slate'] as const
export type Look = typeof looks[number]
// Plumage, face, crest, flight band, tips, vest, sash and beak.
const dress = {
  lagoon: ['#39aca1', '#79d8be', '#51c6b6', cream, ink, cream, '#bb76d4', gold],
  mint: ['#45b384', '#71d5a2', '#ffe290', cream, '#403344', '#892b37', red, '#ffcb52'],
  macaw: ['#2186a0', '#badffa', '#2195a7', '#ffa52d', ink, '#8a302c', cream, '#392e33'],
  indigo: ['#344372', '#445788', '#27365f', cream, '#1b233c', '#9d3425', '#109be3', gold],
  eagle: ['#e9dfce', cream, '#fff3de', '#bea998', '#39313b', '#654032', '#b52935', gold],
  rose: ['#c889dc', '#f7d8ee', '#ed95bd', '#58c3f5', '#ab356c', cream, '#16898d', '#ed8394'],
  slate: ['#494564', '#68769b', '#242138', '#7aa6cb', '#b4cee3', cream, '#443757', gold],
}

// The long feathers have a raised spine, tapered tip and a contrasting last band.
function feather(b: Batch, a: Point, tip: Point, span: Point, ridge: Point, color: string, end = color) {
  const at = (t: number, w: number, h = 0): Point => [
    a[0] + (tip[0] - a[0]) * t + span[0] * w + ridge[0] * h,
    a[1] + (tip[1] - a[1]) * t + span[1] * w + ridge[1] * h,
    a[2] + (tip[2] - a[2]) * t + span[2] * w + ridge[2] * h,
  ]
  for (const s of [-1, 1]) {
    const mid = at(0.42, s), edge = at(0.78, s * 0.7), spine = at(0.45, 0, 1), last = at(0.74, 0, 0.66)
    b.tri(a, mid, spine, color)
    b.quad(mid, edge, last, spine, color)
    b.tri(edge, tip, last, end)
    b.quad(a, mid, edge, tip, color)
  }
}

function portrait(look: Look) {
  const b = new Batch(), rand = random(513)
  const [plume, face, crest, , , , scarf, bill] = dress[look]
  const tall = look === 'indigo' || look === 'eagle', round = look === 'rose' || look === 'mint'
  b.blob(0, 0.26, 0.03, 0.312, 0.33, 0.313, 10, plume, rand)
  b.blob(0, 0.14, 0.13, 0.23, 0.2, 0.21, 8, face, rand)
  for (let i = -2; i <= 2; i++) {
    const k = Math.abs(i)
    feather(b, [0.07 * i, 0.36, 0.21], [0.17 * i, (tall ? 0.94 : 0.71) - 0.14 * k, tall ? -0.37 : -0.57],
      [0.135, 0, 0], [0, 0.2, 0.05], crest, look === 'macaw' ? red : crest)
  }
  if (look === 'macaw') for (const i of [0, 1])
    feather(b, [-0.208, 0.34, 0], [-0.22, 0.83 - i * 0.23, -0.55 - i * 0.1],
      [0, 0.083, 0.04], [-0.072, 0, 0], red, gold)
  if (look === 'rose') for (const i of [0, 1])
    b.blob(0, 0.22 - i * 0.16, -0.31 - i * 0.062, 0.23 - i * 0.04, 0.21, 0.192, 8, crest, rand)
  for (const s of [-1, 1]) {
    if (round) b.blob(s * 0.22, 0.23, -0.18, 0.19, 0.32, 0.21, 8, crest, rand)
    else for (let i = 0; i < 3; i++)
      feather(b, [0.14 * s, 0.18 + i * 0.08, 0], [s * (0.32 + i * 0.048), 0.06 + i * 0.18, -0.45],
        [0, 0.125, 0], [s * 0.1, 0, 0], plume, i === 2 ? crest : face)
    b.blob(0.165 * s, 0.25, 0.208, 0.159, 0.168, 0.129, 8, face, rand)
    const eye = (z: number, w: number, h: number, color: string) =>
      b.blob(0.174 * s, 0.274, z, w, h, 0.032, 7, color, rand)
    eye(0.317, 0.091, 0.096, ink)
    eye(0.336, 0.069, 0.077, look === 'rose' ? '#1cd9e3' : gold)
    eye(0.352, 0.031, 0.061, ink)
    b.box(s * 0.155, 0.301, 0.385, 0.023, 0.025, 0.012, cream)
    feather(b, [s * 0.062, 0.303, 0.358], [s * 0.315, tall ? 0.444 : 0.405, 0.16], [0, 0.048, 0], [0, 0, 0.05], look === 'lagoon' ? cream : ink)
    // Ear discs, bound braids and hanging beads.
    b.blob(s * 0.307, 0.195, 0.041, 0.074, 0.09, 0.092, 6, gold, rand)
    if (look === 'rose') {
      for (let j = 0; j < 10; j++) {
        const a = j * tau / 10
        b.box(0.337 * s, 0.043 + 0.132 * Math.cos(a), 0.043 + 0.132 * Math.sin(a), 0.093, 0.04, 0.04, gold, -a, Math.PI / 2)
      }
      continue
    }
    b.column(s * 0.32, -0.069, 0.042, 0.032, 0.044, 0.24, 5, leather)
    for (let k = 0; k < 3; k++) b.column(s * 0.32, k * 0.074 - 0.072, 0.042, 0.047, 0.05, 0.04, 6, k === 1 ? cream : scarf)
    b.blob(s * 0.32, -0.098, 0.042, 0.062, 0.071, 0.06, 6, look === 'indigo' ? '#31ba68' : red, rand)
  }
  // Facets follow the curve from the cere down to the hook.
  const length = look === 'macaw' ? 0.73 : round ? 0.55 : 0.64
  for (const s of [-1, 1]) {
    const root: Point = [s * 0.152, 0.156, 0.275], edge: Point = [s * 0.114, 0.127, length - 0.116]
    const bridge: Point = [0, 0.321, 0.322], bend: Point = [0, 0.247, length - 0.079]
    const tip: Point = [0, -0.01, length - 0.051], lip: Point = [0, 0.129, length]
    b.quad(root, edge, bend, bridge, bill)
    b.tri(edge, lip, bend, bill)
    b.tri(edge, tip, lip, look === 'rose' ? '#b54b69' : leather)
    b.tri(edge, [0, 0.086, length - 0.082], tip, leather)
    b.quad(root, [0, 0.024, 0.32], [0, 0.086, length - 0.082], edge, ink)
  }
  return b.geometry()
}

export const hip = 0.66, shoulder = 1.34, neck = 1.56
export function birdModel(look: Look) {
  const b = new Batch(), wing = new Batch(), leg = new Batch(), rand = random(591)
  const [plume, , , band, tips, vest, scarf] = dress[look]
  const broad = look === 'macaw', width = broad ? 0.35 : 0.28
  b.column(0, 0.62, 0, 0.235, 0.185, 0.36, 9, leather)
  b.column(0, 0.93, 0, 0.19, width, 0.38, 9, vest)
  b.column(0, 1.31, 0, width, 0.145, 0.12, 9, vest)
  b.column(0, 1.37, 0, 0.133, 0.163, 0.32, 8, plume, 0, 0.064)
  b.column(0, 0.59, 0, 0.33, 0.218, 0.185, 12, scarf)
  b.column(0, 0.75, 0, 0.235, 0.222, 0.099, 10, leather)
  b.box(0, 0.802, 0.229, 0.112, 0.112, 0.045, gold, Math.PI / 4)
  for (let i = 0; i < 12; i++) {
    const p = (j: number, y: number, r: number): Point => [r * Math.sin(j * tau / 12), y, r * Math.cos(j * tau / 12)]
    b.tri(p(i - 0.46, 0.61, 0.326), p(i + 0.46, 0.61, 0.326), p(i, 0.704, 0.268), i % 2 ? cream : gold)
  }
  for (let i = -2; i <= 2; i++)
    feather(b, [0, 0.85, -0.135], [i * 0.17, 0.19 + Math.abs(i) * 0.085, -0.81],
      [0.116, 0, 0], [0, 0.075, -0.08], plume, i % 2 ? band : tips)
  b.box(0, 1.17, width - 0.035, 0.088, 0.55, 0.076, leather, 0.79)
  b.column(0, 1.313, 0, width + 0.014, 0.204, 0.146, 10, scarf)
  feather(b, [-0.19, 1.414, 0.139], [0.26, 0.873, 0.267], [0.102, -0.054, 0], [0, 0, 0.138], scarf, gold)
  b.box(-0.15, 1.34, width, 0.134, 0.134, 0.065, gold, Math.PI / 4)
  if (look === 'indigo' || broad) {
    for (const s of [-1, 1])
      feather(b, [-0.07, 1.409, -0.125], [-0.38 + s * 0.146, 0.61 + s * 0.1, -0.6],
        [0.125, -0.064, 0], [0, 0, -0.12], scarf, broad ? '#d9c9ad' : cream)
  }
  if (broad) {
    b.box(0.17, 0.92, -0.273, 0.39, 0.36, 0.195, leather)
    b.box(0.17, 0.988, -0.382, 0.35, 0.17, 0.026, cream)
  }
  // Local +X follows the extended arm. The outer vanes overlap like shingles.
  wing.blob(0.257, 0, 0, 0.338, 0.137, 0.177, 7, plume, rand)
  for (let i = 0; i < 5; i++) {
    const z = 0.21 - 0.114 * i
    feather(wing, [0.19, 0, z * 0.45], [1.01 - 0.038 * (i - 1) ** 2, 0.04, z * 1.58 - 0.15],
      [0, 0, 0.108], [0, 0.108, 0], band, tips)
    feather(wing, [0.04, 0.04, 0], [0.766 - 0.057 * i, 0.109, z * 1.34 - 0.106],
      [0, 0, 0.108], [0, 0.108, 0], plume, plume)
  }
  wing.blob(0.073, 0.004, 0, 0.181, 0.194, 0.223, 7, gold, rand)
  wing.blob(0.059, 0.047, 0, 0.169, 0.178, 0.231, 7, scarf, rand)
  leg.blob(0, -0.119, 0, 0.17, 0.236, 0.188, 8, look === 'rose' ? '#b4d7fa' : cream, rand)
  leg.column(0, -0.595, 0, 0.062, 0.096, 0.358, 7, leather)
  for (let i = 0; i < 3; i++) leg.column(0, -0.542 + 0.085 * i, 0, 0.081 + i * 0.007, 0.08 + i * 0.007, 0.043, 6, i ? scarf : gold)
  for (const s of [-1, 0, 1]) {
    leg.column(0, -0.556, 0, 0.066, 0.046, -0.053, 6, '#915039', s * 0.092, 0.172 - Math.abs(s) * 0.04)
    leg.column(s * 0.092, -0.609, 0.172 - Math.abs(s) * 0.04, 0.047, 0, -0.051, 5, ink, s * 0.015, 0.074)
  }
  return { body: b.geometry(), head: portrait(look), wing: wing.geometry(), leg: leg.geometry() }
}

export function glider() {
  const b = new Batch()
  for (const s of [-1, 1]) {
    b.box(s * 0.88, 1.91, -0.18, 2.26, 0.08, 0.09, '#653326', s * 0.13, s * 0.36)
    b.box(s * 0.26, 1.36, -0.13, 0.07, 1.15, 0.07, '#653326', -s * 0.36)
    for (let i = 0; i < 4; i++) {
      const u = i * 0.5
      b.tri([s * u, 1.8 + u * 0.13, 0.16 - u * 0.36], [s * (u + 0.51), 1.87 + u * 0.13, -0.02 - u * 0.36],
        [s * 0.25, 1.66, -1.32], i % 2 ? '#902044' : '#e6552c')
    }
  }
  return b.geometry()
}
