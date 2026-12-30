import { random } from '../world/field.ts'
import { Batch, tau, type Point } from '../world/geometry.ts'

const plank = ['#a6603c', '#8f4f33', '#b56d45'], iron = '#453540', brass = '#ffb444'
// An open tub that widens upwards, on two axles. It runs along Z.
export function cartModel() {
  const body = new Batch(), wheels = new Batch(), rand = random(511)
  const corner = (u: number, v: number, y: number): Point => {
    const t = (y - 0.32) / 0.68
    return [u * (0.4 + 0.12 * t), y, v * (0.62 + 0.13 * t)]
  }
  for (let row = 0; row < 3; row++) {
    const [lo, hi] = [0.34 + row * 0.22, 0.34 + (row + 1) * 0.22 - 0.015]
    for (const [a, c] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]])
      body.quad(corner(a[0], a[1], lo), corner(c[0], c[1], lo), corner(c[0], c[1], hi), corner(a[0], a[1], hi), plank[row])
  }
  body.quad(corner(-1, -1, 0.36), corner(1, -1, 0.36), corner(1, 1, 0.36), corner(-1, 1, 0.36), '#5c3024')
  for (const s of [-1, 1]) {
    body.box(s * 0.52, 1, 0, 0.09, 0.09, 1.56, iron)
    body.box(0, 1, s * 0.75, 1.12, 0.09, 0.09, iron)
    body.box(s * 0.3, 0.29, 0, 0.1, 0.1, 1.5, iron)
    for (const t of [-1, 1]) {
      body.box(s * 0.47, 0.68, t * 0.68, 0.1, 0.72, 0.1, iron)
      body.box(s * 0.53, 1, t * 0.72, 0.13, 0.13, 0.13, brass)
    }
    body.box(0, 0.3, s * 0.82, 0.2, 0.12, 0.16, iron)
  }
  wheels.box(0, 0, 0, 0.8, 0.07, 0.07, iron)
  for (const s of [-0.4, 0.4]) for (let i = 0; i < 10; i++) {
    const at = (k: number, r: number, x: number): Point => [s + x, r * Math.cos(k * tau / 10), r * Math.sin(k * tau / 10)]
    for (const x of [-0.05, 0.05]) wheels.tri([s + x, 0, 0], at(i, 0.2, x), at(i + 1, 0.2, x), i % 5 ? '#6a5a64' : brass)
    wheels.quad(at(i, 0.2, -0.05), at(i + 1, 0.2, -0.05), at(i + 1, 0.2, 0.05), at(i, 0.2, 0.05), '#8b7a82')
  }
  const heap = (colors: string[]) => {
    const b = new Batch()
    for (let i = 0; i < 11; i++) {
      const u = (rand() - 0.5) * 0.7, v = (rand() - 0.5) * 1.1, r = 0.17 + rand() * 0.11
      b.blob(u, 0.16 + 0.34 * (1 - Math.hypot(u / 0.6, v / 0.9)) * rand(), v, r, r * 0.85, r, 6, colors[i % colors.length], rand)
    }
    return b.geometry()
  }
  return { body: body.geometry(), wheels: wheels.geometry(), stone: heap(['#c9a58c', '#a98574', '#8f7068']), iron: heap(['#ff9732', '#77626b', '#5d4a54', '#ffbc45']) }
}
