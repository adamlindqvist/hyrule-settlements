import { Color } from 'three'
import { Batch, tau } from '../world/geometry.ts'
import { random } from '../world/field.ts'
import type { Tool } from './planning'

const timber = '#794122',
  oak = '#a46032',
  dark = '#492a24',
  plaster = '#ffdfa1',
  gold = '#ffbe31'
const stone = ['#948782', '#b8aba0', '#d3c4ab', '#a19a91']
const red = ['#c0441e', '#e85a25', '#fc712f', '#df4824']
const blue = ['#244e78', '#3379a1', '#429bb7', '#326992']
const straw = ['#d68516', '#f5b22d', '#ffcb43', '#e69623']

// All buildings face local +Z, with the highest point of the plot at y=0.
class Workshop extends Batch {
  foundation(x: number, z: number, w: number, d: number) {
    this.box(x, -0.45, z, w, 1.35, d, '#796e60')
    const n = Math.ceil(w / 0.65)
    for (let i = 0; i < n; i++)
      for (const side of [-1, 1]) {
        this.box(
          x - w / 2 + ((i + 0.5) * w) / n,
          0.03,
          z + (side * d) / 2,
          w / n - 0.018,
          0.45,
          0.085,
          stone[i % 4],
        )
        this.box(
          x + (side * w) / 2,
          0.03,
          z - d / 2 + ((i + 0.5) * d) / n,
          0.085,
          0.45,
          d / n - 0.018,
          stone[(i + 2) % 4],
        )
      }
  }
  roof(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    palette: string[],
    closed = true,
  ) {
    if (closed)
      for (const side of [-1, 1]) {
        const zz = z + side * (d / 2 - 0.26)
        this.tri([x - w / 2 + 0.19, y, zz], [x + w / 2 - 0.19, y, zz], [x, y + h, zz], plaster)
        this.box(x, y + h * 0.45, zz, 0.13, h * 0.98, 0.12, timber)
        this.box(x, y, zz, w - 0.32, 0.17, 0.13, timber)
      }
    const length = Math.hypot(w / 2, h)
    for (const sign of [-1, 1]) {
      const angle = -sign * Math.atan2(h, w / 2)
      const n = Math.ceil(length / 0.49)
      this.box(x + sign * w * 0.25, y + h * 0.5, z, length, 0.22, d, timber, angle)
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n
        this.box(
          x + sign * w * 0.5 * (1 - f),
          y + h * f + 0.145,
          z,
          length / n + 0.078,
          0.152,
          d + 0.09,
          palette[(i + 1) % 4],
          angle,
        )
      }
      for (const end of [-1, 1])
        this.box(
          x + sign * w * 0.25,
          y + h * 0.5 + 0.016,
          z + end * d * 0.5,
          length + 0.07,
          0.206,
          0.135,
          oak,
          angle,
        )
      this.box(x + sign * (w / 2 - 0.1), y - 0.08, z, 0.19, 0.2, d + 0.13, dark)
    }
    this.box(x, y + h + 0.13, z, 0.34, 0.23, d + 0.25, palette[2])
  }
  window(x: number, y: number, z: number, side = false) {
    const part = (
      ox: number,
      oy: number,
      oz: number,
      w: number,
      h: number,
      d: number,
      color: string,
    ) => {
      if (side) this.box(x + Math.sign(x) * oz, y + oy, z + ox, d, h, w, color)
      else this.box(x + ox, y + oy, z + oz, w, h, d, color)
    }
    part(0, 0, 0.03, 0.77, 0.94, 0.13, dark)
    part(0, 0, 0.11, 0.58, 0.73, 0.05, '#ffb83b')
    part(0, 0.14, 0.14, 0.58, 0.43, 0.018, '#ffdc64')
    part(0, 0, 0.16, 0.057, 0.8, 0.05, timber)
    part(0, 0.02, 0.16, 0.67, 0.062, 0.047, timber)
    for (const s of [-1, 1]) {
      part(0, s * 0.47, 0.11, 0.91, 0.105, 0.25, oak)
      part(s * 0.47, 0, 0.036, 0.16, 0.81, 0.085, '#218789')
    }
  }
  panel(x: number, z: number) {
    for (let j = 0; j < 5; j++)
      this.box(x + (j - 2) * 0.185, 1, z + 0.13, 0.179, 1.68, 0.06, j % 2 ? '#91542d' : '#ac6838')
    for (const y of [0.5, 1.49]) this.box(x, y, z + 0.18, 0.93, 0.12, 0.08, timber)
    this.box(x + 0.27, 1.04, z + 0.24, 0.105, 0.105, 0.11, gold)
  }
  door(x: number, z: number) {
    this.box(x, 1.03, z, 1.13, 1.86, 0.24, dark)
    this.box(x, 1, z + 0.12, 0.93, 1.68, 0.02, '#251619')
    this.box(x, 1.97, z + 0.055, 1.34, 0.16, 0.37, oak)
    this.box(x, 0.042, z + 0.24, 1.34, 0.24, 0.56, '#c7ab82')
    this.box(x, -0.26, z + 0.41, 1.49, 0.47, 0.45, '#9b8b73')
  }
  pennant(x: number, y: number, z: number, s: number) {
    this.box(x, y + 0.42 * s, z, 1.13 * s, 0.09 * s, 0.11, oak)
    for (const [w, col, dz] of [
      [0.88, gold, 0],
      [0.8, '#1563a5', 0.022],
    ] as const) {
      this.box(x, y, z + dz, w * s, 0.89 * s, 0.04, col)
      this.tri(
        [x - w * s * 0.5, y - 0.43 * s, z + dz + 0.02],
        [x, y - (w * 0.38 + 0.42) * s, z + dz + 0.02],
        [x + w * s * 0.5, y - 0.43 * s, z + dz + 0.02],
        col,
      )
    }
    for (const [dx, dy] of [
      [0, 0.09],
      [-0.13, -0.14],
      [0.13, -0.14],
    ]) {
      const p = x + dx * s,
        q = y + dy * s
      this.tri(
        [p - 0.122 * s, q - 0.12 * s, z + 0.06],
        [p + 0.122 * s, q - 0.12 * s, z + 0.06],
        [p, q + 0.1 * s, z + 0.06],
        gold,
      )
    }
  }
  chimney(x: number, y: number, z: number) {
    this.box(x, y - 0.07, z, 0.57, 1.82, 0.57, '#9e8e7c')
    for (let i = 0; i < 5; i++)
      this.box(x, y - 0.74 + i * 0.35, z, 0.615, 0.327, 0.61, stone[(i + 2) % 4])
    this.box(x, y + 0.9, z, 0.8, 0.23, 0.8, '#c2af93')
    this.box(x, y + 1.025, z, 0.48, 0.025, 0.5, dark)
  }
  house(big: boolean, closed: boolean) {
    const w = big ? 4.94 : 3.74,
      d = houseDepth(big),
      y = big ? 3.72 : 2.41
    this.foundation(0, 0, w + 0.14, d + 0.12)
    this.box(0, y / 2, 0, w, y, d, plaster)
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        this.box(side * w * 0.495, y / 2 + 0.1, end * d * 0.5, 0.204, y, 0.23, timber)
        this.box(side * (w * 0.5 - 0.35), y - 0.4, end * d * 0.5, 0.137, 1, 0.17, oak, -side * 0.78)
      }
      this.box(side * w * 0.5, y / 2, 0, 0.16, y, 0.17, oak)
      this.box(0, y - 0.1, side * d * 0.5, w + 0.22, 0.22, 0.21, timber)
      this.box(side * w * 0.5, y - 0.1, 0, 0.19, 0.22, d, timber)
      this.window(side * w * 0.5, 1.27, -d * 0.24, true)
      this.window(side * w * 0.5, 1.27, d * 0.24, true)
      this.window(side * w * 0.305, 1.28, d * 0.5)
      if (big) {
        this.box(0, 2.18, side * d * 0.5, w + 0.31, 0.24, 0.24, timber)
        this.box(side * w * 0.5, 2.18, 0, 0.24, 0.24, d + 0.2, timber)
        this.window(side * w * 0.305, 2.96, d * 0.5)
        this.window(side * w * 0.5, 2.96, d * 0.2, true)
        this.window(side * w * 0.5, 2.96, -d * 0.2, true)
      }
    }
    this.door(0, d * 0.5)
    if (closed) this.panel(0, d * 0.5)
    this.roof(0, y, 0, w + 0.53, big ? 1.83 : 1.52, d + 0.52, big ? blue : red)
    this.pennant(0, y + 0.34, d * 0.5 + 0.24, big ? 1.15 : 0.94)
    this.chimney(-w * 0.26, y + (big ? 1.43 : 1.25), -0.54)
    if (big) {
      for (const side of [-1, 1]) this.box(side * 0.86, 1.15, d * 0.5 + 0.38, 0.16, 2.21, 0.16, timber)
      this.roof(0, 2.17, d * 0.5 + 0.18, 2.05, 0.53, 0.78, red)
      this.chimney(w * 0.3, y + 1.37, -1.05)
    }
  }
  well() {
    this.box(0, -0.18, 1.12, 1.12, 0.48, 0.54, stone[2])
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 12; i++) {
        const a = ((i + j * 0.5) * tau) / 12,
          r = j === 3 ? 0.92 : 0.87
        this.box(
          Math.sin(a) * r,
          j * 0.248 + 0.07,
          Math.cos(a) * r,
          0.47,
          0.235,
          j === 3 ? 0.37 : 0.29,
          stone[(i + j * 3) % 4],
          0,
          a,
        )
      }
    this.column(0, -0.7, 0, 1.01, 1.01, 0.71, 12, '#776a5d')
    this.column(0, 0.03, 0, 0.755, 0.755, 0.54, 12, '#248fbd')
    for (const s of [-1, 1]) this.box(s * 0.86, 1.61, 0, 0.2, 1.81, 0.24, timber)
    this.box(0, 1.88, 0, 2.14, 0.135, 0.14, oak)
    this.box(0, 1.39, 0, 0.037, 1, 0.04, dark)
    this.column(0, 0.82, 0, 0.175, 0.22, 0.35, 8, oak)
    this.box(1.05, 1.72, 0, 0.13, 0.42, 0.13, timber)
    this.roof(0, 2.44, 0, 2.34, 0.76, 1.82, straw, false)
  }
  forge() {
    this.foundation(0, 0, 4.35, 3.35)
    this.box(0, -0.19, 1.92, 1.7, 0.56, 0.63, stone[2])
    this.box(0, 1.27, -1.49, 4.24, 2.25, 0.25, '#99613d')
    for (const x of [-1.96, 1.96])
      for (const z of [-1.48, 1.48]) {
        this.box(x, 1.37, z, 0.27, 2.74, 0.26, timber)
        this.box(x, 0.3, z, 0.47, 0.61, 0.45, stone[2])
        this.box(x - Math.sign(x) * 0.37, 2.16, z, 0.17, 1.14, 0.19, oak, -Math.sign(x) * 0.78)
      }
    this.roof(0, 2.54, 0, 4.84, 1.43, 3.9, red, false)
    this.chimney(0.93, 3.45, -0.76)
    this.box(0.89, 1.37, -0.7, 1.68, 2.61, 1.21, '#635556')
    this.box(0.89, 1.05, -0.015, 1.22, 1.3, 0.25, '#4e2523')
    for (const x of [0.12, 1.66])
      for (let i = 0; i < 5; i++) this.box(x, 0.3 + i * 0.32, -0.07, 0.35, 0.3, 0.49, stone[i % 4])
    this.box(0.89, 1.86, -0.04, 1.94, 0.34, 0.46, stone[1])
    this.box(0.89, 0.51, 0.17, 1.73, 0.63, 0.94, '#794437')
    this.box(0.89, 0.84, 0.17, 1.86, 0.13, 0.95, '#ff5316')
    for (let i = 0; i < 5; i++)
      this.column(
        0.4 + i * 0.24,
        0.86,
        0.27,
        0.25,
        0,
        [0.45, 0.75, 0.91, 0.55, 0.72][i],
        6,
        new Color(i % 2 ? '#ffb513' : '#ff6807').multiplyScalar(3.2),
        0.13,
      )
    this.column(0.92, 0.9, 0.51, 0.22, 0.02, 0.46, 6, new Color('#ffcb42').multiplyScalar(3.5), -0.09)
    this.column(-1.11, 0.22, 0.91, 0.42, 0.38, 0.54, 8, oak)
    this.box(-1.11, 0.94, 0.91, 0.5, 0.4, 0.42, '#393751')
    this.box(-1.11, 1.16, 0.91, 1.14, 0.2, 0.48, '#575975')
    this.box(-1.11, 0.77, 0.91, 0.79, 0.14, 0.47, '#474456')
    this.pennant(-1.1, 2.44, 1.62, 0.92)
  }
  farm() {
    const rand = random(55)
    this.foundation(0, 0, 6.12, 4.63)
    this.box(0, -0.16, 2.48, 1.54, 0.56, 0.48, oak)
    this.box(0, 0.235, 0, 6.13, 0.14, 4.64, '#ac702f')
    for (let i = -3; i <= 3; i++)
      for (const end of [-1, 1]) {
        if (i !== 0 || end === -1) this.box(i, 0.7, end * 2.26, 0.14, 0.94, 0.14, oak)
        if (i < 3 && (end < 0 || i > 0 || i < -1))
          for (const y of [0.61, 0.91]) this.box(i + 0.5, y, end * 2.26, 1, 0.11, 0.1, '#c1803d')
      }
    for (const x of [-3, 3]) {
      for (const z of [-1.13, 0, 1.13]) this.box(x, 0.69, z, 0.14, 0.94, 0.14, oak)
      for (const y of [0.61, 0.91]) this.box(x, y, 0, 0.11, 0.11, 4.5, '#c1803d')
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const x = s * (0.87 + 0.78 * i)
        this.box(x, 0.32, 0, 0.61, 0.115, 3.94, '#7e4928')
        for (let j = -3; j <= 3; j++) {
          const z = j * 0.55
          if (s < 0) {
            this.blob(x, 0.61, z, 0.35, 0.31, 0.34, 5, j % 2 ? '#86bf25' : '#58a126', rand)
            this.blob(x + 0.1, 0.78, z, 0.19, 0.18, 0.18, 4, '#bdd333', rand)
          } else {
            for (let k = 0; k < 4; k++) {
              const h = 0.71 + rand() * 0.36
              this.column(
                x + ((k % 2) - 0.5) * 0.24,
                0.36,
                z + (k < 2 ? 0.13 : -0.13),
                0.125,
                0.074,
                h,
                5,
                k % 2 ? '#f8aa1c' : '#ffce32',
                rand() * 0.17 - 0.08,
              )
            }
          }
        }
      }
    this.box(-2.18, 1.32, -1.68, 0.144, 2.09, 0.14, timber)
    this.box(-2.18, 1.95, -1.68, 1.19, 0.13, 0.13, oak, 0.11)
    this.box(-2.14, 1.81, -1.68, 0.58, 0.6, 0.36, '#167ca3')
    this.column(-2.14, 2.14, -1.68, 0.245, 0.27, 0.44, 7, '#eaa44d')
    this.column(-2.14, 2.55, -1.68, 0.53, 0.22, 0.3, 9, '#ffcc42')
  }
  road() {
    const rand = random(733)
    const curve = (t: number) => 1.2 * Math.sin(t * 5.7 - 2.85)
    for (let i = 0; i < 25; i++) {
      const a = i / 25,
        c = (i + 1) / 25,
        z = a * 5 - 2.5
      this.quad(
        [curve(a) - 0.74, 0, z],
        [curve(c) - 0.74, 0, z + 0.2],
        [curve(c) + 0.74, 0, z + 0.2],
        [curve(a) + 0.74, 0, z],
        '#ffd080',
      )
      const x = curve(a) + (i % 2 ? -0.83 : 0.83)
      this.blob(x, 0.035, z, 0.13, 0.13, 0.17, 4, i % 3 ? '#98c539' : '#d99b53', rand)
    }
  }
}

export const houseDepth = (big: boolean) => (big ? 3.77 : 3.01)
export function doorGeometry() {
  const b = new Workshop()
  b.panel(0.465, -0.13)
  return b.geometry()
}

export function modelGeometry(kind: Tool, closed = true) {
  const b = new Workshop()
  if (kind === 'cottage' || kind === 'manor') b.house(kind === 'manor', closed)
  else b[kind]()
  return b.geometry()
}
