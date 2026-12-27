import { crystalHeight } from '../life/iceTowers.ts'
import { catapultPreview } from './catapultModel.ts'
import { Color } from 'three'
import { gem } from './zoraModels.ts'
import { castle } from './castle.ts'
import { Batch, tau } from '../world/geometry.ts'
import { random, height } from '../world/field.ts'
import { transform, footprint, type Structure, type Tool } from './planning.ts'
const ashlar = ['#b2a593', '#c4b598', '#a39b93', '#d6c6ab', '#bcb7ab']

const timber = '#794122',
  oak = '#a46032',
  dark = '#492a24',
  plaster = '#ffdfa1',
  gold = '#ffbe31'
const stone = ['#948782', '#b8aba0', '#d3c4ab', '#a19a91']
const red = ['#c0441e', '#e85a25', '#fc712f', '#df4824']
const blue = ['#244e78', '#3379a1', '#429bb7', '#326992']
type V3 = [number, number, number]
const straw = ['#d68516', '#f5b22d', '#ffcb43', '#e69623']

export const homeFront = 0.35
export const flowerRows = [1.52, 2.42]

export const marketStalls = [
  { x: -2.44, z: -0.5, color: '#1879b8' },
  { x: 0, z: -1.51, color: '#df3424' },
  { x: 2.44, z: -0.5, color: '#169364' },
]

// All buildings face local +Z, with the highest point of the plot at y=0.
class Workshop extends Batch {
  foundation(x: number, z: number, w: number, d: number) {
    // Keep the upper edge in place and extend the footing into sloping ground.
    this.box(x, -0.6, z, w, 1.65, d, '#796e60')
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
    const n = Math.ceil(length / 0.49)
    // Divide the full span, including the overhang, so coplanar bands never overlap.
    const bandWidth = (length + 0.078) / n
    for (const sign of [-1, 1]) {
      const angle = -sign * Math.atan2(h, w / 2)
      this.box(x + sign * w * 0.25, y + h * 0.5, z, length, 0.22, d, timber, angle)
      for (let i = 0; i < n; i++) {
        const f = 0.5 + ((i + 0.5 - n / 2) * bandWidth) / length
        this.box(
          x + sign * w * 0.5 * (1 - f),
          y + h * f + 0.145,
          z,
          bandWidth,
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
  heroHome(zelda: boolean, closed: boolean) {
    const roof = zelda
      ? ['#8151aa', '#b48add', '#ca9eec', '#9767c1']
      : ['#164e3b', '#267045', '#529548', '#216344']
    const rand = random(1843)
    const w = zelda ? 4.9 : 4.32
    const d = zelda ? 3.18 : 2.7
    const z = homeFront - d / 2
    const edge = zelda ? 3.2 : 2.7
    const trim = zelda ? gold : oak
    const colors = ['#fff8dd', '#fe4589', '#5289ff', '#b453ec', '#ffcc21']
    const bloom = (x: number, y: number, z: number, color: string) => {
      const h = 0.18 + rand() * 0.22
      this.column(x, y, z, 0.032, 0.023, h, 5, '#37782d')
      this.column(x, y + h, z, 0.048, 0.124, 0.09, 6, color)
      this.column(x, y + h + 0.09, z, 0.05, 0.035, 0.03, 5, '#ffb819')
    }
    // A raised lawn keeps the garden and its paths level on sloping plots.
    this.box(0, -0.5, 0, edge * 2 - 0.12, 1.26, edge * 2 - 0.12, '#856042')
    this.box(0, 0.1, 0, edge * 2 - 0.08, 0.16, edge * 2 - 0.08, '#7aa637')
    this.foundation(0, z, w + 0.09, d + 0.08)
    for (let i = 0; i < 9; i++) {
      const y = 0.34 + i * 0.25
      this.box(0, y, z, w, 0.244, d, zelda ? '#f5e4ce' : i % 2 ? '#a26334' : '#b57641')
      if (zelda) {
        for (const s of [-1, 1]) {
          for (let j = 0; j < 3; j++)
            this.box(s * w / 2, y, z + j - 1, 0.05, 0.236, 0.98, ashlar[(j + i) % 4 + 1])
          this.box(s * (w / 2 - 0.16), y, homeFront, i % 2 ? 0.51 : 0.36, 0.24, 0.12, stone[2])
        }
      }
    }
    this.roof(0, 2.5, z, w + 0.52, zelda ? 1.98 : 1.76, d + 0.52, roof)
    this.door(0, homeFront)
    if (closed) this.panel(0, homeFront)
    this.box(0, 0.18, 0.79, 2.14, 0.13, 0.9, oak)
    this.roof(0, 2.12, 0.85, 2.25, 0.57, 1.12, roof)
    for (const s of [-1, 1]) {
      this.box(s * 0.94, 1.16, 1.12, 0.14, 2.06, 0.14, timber)
      this.box(s * 0.94, 1.98, 1.12, 0.23, 0.18, 0.23, trim)
      if (!zelda) for (const end of [-1, 1])
        this.box(s * w / 2, 1.33, z + end * d / 2, 0.18, 2.42, 0.18, timber)
      this.window(s * w / 2, 1.27, z, true)
      this.window(s * 1.53, 1.38, homeFront)
      if (zelda) {
        this.box(s * 1.53, 0.79, 0.58, 1.03, 0.24, 0.32, timber)
        this.box(s * 1.53, 0.87, 0.58, 1.07, 0.055, 0.36, gold)
        for (let j = -2; j <= 2; j++) bloom(s * 1.53 + j * 0.19, 0.87, 0.64, colors[j + 2])
      }
    }
    for (let i = 0; i < (zelda ? 5 : 4); i++)
      this.box(0, 0.195, 1.41 + i * 0.39, 1.08, 0.063, 0.35, stone[(i + 2) % 4], 0, 0.09 * (rand() - 0.5))
    if (!zelda) {
      this.chimney(-1.14, 3.65, -1.47)
      this.pennant(0, 3.16, 0.58, 0.92)
      for (let i = 0; i < 5; i++) {
        const x = 1.24 + (i % 3) * 0.37 + (i > 2 ? 0.185 : 0)
        const y = i > 2 ? 0.67 : 0.36
        this.box(x, y, 1.21, 0.35, 0.34, 1.15, dark)
        this.box(x, y, 1.8, 0.28, 0.27, 0.05, '#e6ac66')
      }
      for (let i = 0; i < 9; i++)
        this.blob(-1.23 - rand() * 0.94, 0.38, 0.9 + rand() * 1.22, 0.44, 0.45, 0.43, 7,
          i % 2 ? '#346d32' : '#608f28', rand)
      return
    }
    this.box(0, 3.31, 0.46, 0.77, 0.77, 0.12, gold, Math.PI / 4)
    this.box(0, 3.31, 0.54, 0.55, 0.55, 0.08, '#952e74', Math.PI / 4)
    this.column(0, 4.6, 0.54, 0.15, 0, 0.42, 6, gold)
    for (const s of [-1, 1]) {
      for (let i = 0; i <= 5; i++) {
        this.box(s * (0.78 + i * 0.45), 0.49, 3.02, 0.105, 0.68, 0.11, oak)
        this.box(s * 3.03, 0.49, 2.56 - i * 0.46, 0.11, 0.68, 0.11, oak)
      }
      for (const y of [0.35, 0.64]) {
        this.box(s * 1.9, y, 3.02, 2.33, 0.104, 0.074, '#d79a52')
        this.box(s * 3.03, y, 1.66, 0.074, 0.104, 2.78, '#d79a52')
      }
      for (const [i, row] of flowerRows.entries()) {
        this.box(s * 2.23, 0.21, row, 1.29, 0.105, 0.77, '#703e27')
        this.box(s * 1.3, 0.196, row, 0.57, 0.06, 0.52, stone[i + 1])
        for (let j = 0; j < 12; j++) {
          const x = s * (1.71 + (j % 4) * 0.31)
          const dz = row - 0.26 + Math.floor(j / 4) * 0.26 + rand() * 0.05
          this.column(x, 0.25, dz, 0.145, 0.095, 0.19, 5, '#458829')
          bloom(x, 0.29, dz, colors[(j + i * 2 + s + 1) % colors.length])
        }
      }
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
  barracks() {
    this.foundation(0, -0.2, 5.9, 3.9)
    this.box(0, 1.45, -0.2, 5.7, 2.6, 3.7, plaster)
    this.roof(0, 2.78, -0.2, 6.15, 1.82, 4.18, blue)
    this.door(0, 1.65)
    this.panel(0, 1.65)
    this.box(0, -0.55, 2.2, 1.7, 1.42, 0.4, stone[2])
    this.pennant(0, 3.3, 1.81, 0.96)
    for (const z of [-2.05, 1.65]) this.box(0, 2.42, z, 5.78, 0.18, 0.16, timber)
    for (const s of [-1, 1]) {
      this.window(s * 2.85, 1.52, -0.25, true)
      this.window(s * 1.52, 1.5, -2.05)
      for (const z of [-2.05, 1.65]) {
        this.box(s * 0.82, 1.47, z, 0.17, 2.56, 0.17, timber)
      }
      // Paired stone turrets framing the entrance.
      const x = s * 2.14
      this.foundation(x, 1.2, 1.72, 1.85)
      this.box(x, 1.89, 1.2, 1.62, 3.54, 1.75, ashlar[0])
      this.window(x, 1.44, 2.08)
      this.pennant(x, 2.86, 2.12, 0.85)
      this.box(x, 3.61, 1.2, 1.87, 0.24, 1.98, stone[2])
      for (const i of [-1, 0, 1]) {
        for (const j of [-1, 1]) {
          this.box(x + i * 0.71, 3.96, 1.2 + j * 0.79, 0.4, 0.5, 0.4, ashlar[i + 2])
        }
        if (i !== 0) this.box(x + i * 0.71, 3.96, 1.2, 0.4, 0.5, 0.4, ashlar[1])
      }
    }
    this.column(0, 4.65, -0.9, 0.06, 0.05, 1.03, 6, timber)
    this.tri([0, 5.65, -0.9], [1.32, 5.38, -0.9], [0, 5.1, -0.9], red[1])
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
  // A smokehouse for the catch on a stone quay. The quay runs deep so it
  // still meets the riverbed where the bank drops steeply into the water.
  harborBase() {
    const d = 3.4
    this.box(0, -1.62, 0, 4.2, 3.3, d, '#7d7269')
    for (let i = 0; i < 6; i++) {
      this.box(-1.75 + i * 0.7, -0.08, -d / 2, 0.68, 0.32, 0.1, stone[i % 4])
      this.box(-1.75 + i * 0.7, -0.42, -d / 2, 0.68, 0.32, 0.1, stone[(i + 2) % 4])
      this.box(2.1, -0.08, -1.42 + i * 0.57, 0.1, 0.32, 0.55, stone[(i + 1) % 4])
      this.box(-2.1, -0.08, -1.42 + i * 0.57, 0.1, 0.32, 0.55, stone[(i + 3) % 4])
    }
    for (let i = 0; i < 7; i++) this.box(-1.8 + i * 0.6, 0.08, -0.25, 0.58, 0.04, 2.9, '#a98d6b')
    // Smokehouse
    const sx = -0.6
    this.box(sx, 0.85, 0.2, 2.5, 1.7, 2, plaster)
    for (const x of [-1.22, 1.22])
      for (const z of [-0.98, 0.98]) this.box(sx + x, 0.85, 0.2 + z, 0.16, 1.72, 0.16, timber)
    for (const z of [-0.8, 1.2]) this.box(sx, 1.68, z, 2.6, 0.14, 0.12, timber)
    this.roof(sx, 1.7, 0.2, 2.9, 1.05, 2.5, blue)
    this.chimney(sx - 0.75, 2.3, -0.35)
    this.door(sx, 1.22)
    this.panel(sx, 1.22)
    this.window(sx + 1.27, 1.05, 0.2, true)
    // Drying rack with nets and a few hanging fish
    const rx = 1.5
    for (const z of [-0.9, 1.1]) this.box(rx, 0.75, z, 0.1, 1.5, 0.1, timber)
    this.box(rx, 1.48, 0.1, 0.09, 0.09, 2.15, oak)
    for (let i = 0; i < 9; i++) this.box(rx, 1.05, -0.78 + i * 0.22, 0.03, 0.8, 0.02, '#4a5a5c')
    for (let i = 0; i < 4; i++) this.box(rx, 1.15, -0.6 + i * 0.5, 0.05, 0.42, 0.09, '#b9c3c6')
    this.box(rx, 0.7, 0.1, 0.035, 0.05, 2, '#4a5a5c')
    // Barrels and crates
    for (const [x, z] of [
      [1.25, 1.45],
      [1.75, 1.35],
    ])
      this.column(x, 0.1, z, 0.23, 0.22, 0.52, 8, oak)
    this.box(-1.8, 0.3, -1.2, 0.5, 0.42, 0.5, '#9b6a3a')
    this.box(-1.65, 0.68, -1.2, 0.4, 0.34, 0.42, '#b47a45')
    this.lantern(1.95, 1.6, 1.6)
    this.box(1.95, 0.9, 1.6, 0.08, 1.6, 0.08, dark)
  }
  // The jetty deck is level at y=0 and reaches out along local -Z from z=0.
  // It is wide enough for a villager to pass the lantern at its head.
  jetty(length = 4.6) {
    const n = Math.round(length / 0.26)
    for (let i = 0; i < n; i++)
      this.box(0, -0.04, -(i + 0.5) * (length / n), 1.62, 0.08, length / n - 0.035, i % 3 ? oak : '#b97a45')
    for (const s of [-1, 1]) this.box(s * 0.74, -0.13, -length / 2, 0.13, 0.13, length, timber)
    const piles = Math.round(length / 1.15)
    for (let i = 0; i <= piles; i++) {
      const z = -0.15 - (i * (length - 0.3)) / piles
      for (const s of [-1, 1])
        this.column(s * 0.76, -1.9, z, 0.1, 0.09, i === piles ? 2.45 : 1.9, 6, '#5d3a24')
    }
    this.lantern(0.76, 0.98, -length + 0.15)
    for (const s of [-1, 1]) {
      this.column(s * 0.76, 0.3, -length * 0.55, 0.11, 0.1, 0.3, 6, '#5d3a24')
      this.column(s * 0.76, 0.38, -length * 0.55, 0.13, 0.13, 0.06, 8, '#d9c79a')
    }
  }
  // A flight of steps from the quay down to the jetty, one unit tall and deep.
  stair() {
    const n = 5
    for (let i = 0; i < n; i++)
      this.box(0, (n - i - 0.5) / n - 0.5 / n, -(i + 0.5) / n, 1.4, 1 / n, 1 / n, i % 2 ? oak : '#b97a45')
    for (const s of [-1, 1]) this.box(s * 0.72, 0.5, -0.5, 0.08, 0.08, 1.41, timber)
  }
  harbor() {
    this.harborBase()
    this.translate(() => this.jetty(), 0, -0.08, -1.7)
  }
  translate(draw: () => void, x: number, y: number, z: number) {
    const from = this.positions.length
    draw()
    for (let i = from; i < this.positions.length; i += 3) {
      this.positions[i] += x
      this.positions[i + 1] += y
      this.positions[i + 2] += z
    }
  }
  // A clinker-built sailing dinghy sized for one seated villager. It faces
  // +Z with the waterline at y=0; the fisher is drawn with the village cast.
  fishingBoat() {
    const top: [number, number][] = [
      [0.55, -1.35],
      [0.66, -0.6],
      [0.64, 0.35],
      [0.43, 1.05],
      [0, 1.6],
    ]
    type V = [number, number, number]
    const ring = (y: number, k: number) => {
      const half = top.map(([x, z]) => [x * k, y, z * (0.82 + 0.18 * k)] as V)
      return [...half, ...half.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z] as V)]
    }
    const strakes = [ring(-0.16, 0.5), ring(0.1, 0.82), ring(0.3, 0.95), ring(0.5, 1)]
    const paint = ['#5a3420', '#2f6f92', '#a4602f', '#c27a3d']
    for (let j = 0; j < 3; j++) {
      const lo = strakes[j],
        hi = strakes[j + 1]
      for (let i = 0; i < lo.length - 1; i++) this.quad(lo[i], lo[i + 1], hi[i + 1], hi[i], paint[j + 1])
      this.quad(lo.at(-1)!, lo[0], hi[0], hi.at(-1)!, '#7a4526')
    }
    const keel = strakes[0]
    for (let i = 1; i < keel.length - 1; i++) this.tri(keel[0], keel[i + 1], keel[i], paint[0])
    // Gunwale rails, floorboards, thwarts and the catch
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const [x0, z0] = top[i],
          [x1, z1] = top[i + 1]
        const dx = x1 - x0,
          dz = z1 - z0
        this.box(
          (s * (x0 + x1)) / 2,
          0.52,
          (z0 + z1) / 2,
          Math.hypot(dx, dz) + 0.04,
          0.07,
          0.09,
          '#e8d2a0',
          0,
          Math.atan2(-dz, s * dx),
        )
      }
    this.box(0, 0.5, -1.33, 1.12, 0.07, 0.09, '#e8d2a0')
    // A watertight floor across the whole hull, well above the waterline, so
    // the river never shows through as the boat bobs and rolls.
    const floor = ring(0.13, 0.86)
    for (let i = 1; i < floor.length - 1; i++) this.tri(floor[0], floor[i], floor[i + 1], '#9a6c3e')
    for (let i = -2; i <= 2; i++) this.box(i * 0.2, 0.15, -0.05, 0.17, 0.03, 2.2 - Math.abs(i) * 0.35, '#b88a55')
    this.box(0, 0.27, -0.55, 1.26, 0.07, 0.36, oak)
    this.box(0, 0.33, 0.55, 1.22, 0.07, 0.26, oak)
    this.box(0.25, 0.12, 1.05, 0.42, 0.26, 0.36, '#8a6a43')
    for (let i = 0; i < 3; i++) this.box(0.13 + i * 0.12, 0.27, 1.05, 0.09, 0.05, 0.28, '#b9c3c6')
    this.column(-0.3, 0, 1.0, 0.16, 0.14, 0.12, 8, '#d9c79a')
    // Mast with a small gaff sail, clear above the fisher's head
    this.column(0, 0, 0.55, 0.05, 0.04, 2.65, 6, timber)
    this.box(0, 2.52, 0.2, 0.05, 0.05, 0.85, timber, 0, Math.PI / 2 + 0.25)
    this.quad([0.01, 0.95, 0.5], [0.01, 2.42, 0.5], [0.01, 2.62, -0.18], [0.01, 1.78, -0.12], '#d8603a')
    this.box(0, 1.78, 0.2, 0.04, 0.04, 0.7, timber, 0, Math.PI / 2 + 0.01)
  }
  // Rod and line for a boat that is fishing, in the same frame as the boat.
  tackle() {
    const stick = (a: V3, b: V3, t: number, color: string) => {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        dz = b[2] - a[2]
      const flat = Math.hypot(dx, dz)
      this.box(
        (a[0] + b[0]) / 2,
        (a[1] + b[1]) / 2,
        (a[2] + b[2]) / 2,
        Math.hypot(flat, dy),
        t,
        t,
        color,
        Math.atan2(dy, flat),
        Math.atan2(-dz, dx),
      )
    }
    const tip: V3 = [2.05, 1.75, 0.35]
    stick([0.05, 0.5, -0.12], tip, 0.045, '#6b3f22')
    this.box(tip[0], tip[1] / 2, tip[2], 0.014, tip[1], 0.014, '#f4f1e4')
    this.column(tip[0], -0.04, tip[2], 0.07, 0.05, 0.12, 8, '#e8452a')
  }
  market() {
    this.foundation(0, 0, 7.46, 5.06)
    const rand = random(173)
    const paving = ['#d7b889', '#e3ca9e', '#eacfa4', '#d2b68f', '#dfc497']
    for (let row = -5; row <= 5; row++) {
      for (let col = -5; col <= 5; col++) {
        this.box(col * 0.67, 0.24, row * 0.45, 0.655, 0.06, 0.436, paving[Math.floor(rand() * 5)])
      }
    }
    for (const { x, z, color } of marketStalls) {
      // Striped canvas over a ridge, with a pointed valance along both eaves.
      for (const side of [-1, 1]) {
        for (const end of [-1, 1]) {
          this.box(x + side * 0.94, 1.2, z + end * 0.62, 0.092, 1.9, 0.092, timber)
          this.box(x + side * 0.94, 1.83, z + end * 0.62, 0.12, 0.095, 0.12, gold)
        }
        this.box(x, 2.04, z + side * 0.62, 2.12, 0.11, 0.12, oak)
        for (let i = -3; i <= 3; i++) {
          const a = x + i * 0.32 - 0.16,
            b = a + 0.32,
            edge = z + side * 0.82
          const cloth = i % 2 ? color : '#fff1be'
          this.quad([a, 2.58, z], [a, 2, edge], [b, 2, edge], [b, 2.58, z], cloth)
          this.box(a + 0.16, 1.94, edge, 0.32, 0.13, 0.03, cloth)
          this.tri([a, 1.88, edge], [a + 0.16, 1.76, edge], [b, 1.88, edge], cloth)
        }
        this.column(x + side * 1.06, 2.51, z, 0.075, 0, 0.22, 6, gold)
      }
      this.box(x, 2.56, z, 2.26, 0.09, 0.09, timber)
      const counter = z + 0.6
      this.box(x, 0.6, counter, 1.86, 0.66, 0.49, timber)
      for (let i = -4; i <= 4; i++)
        this.box(x + i * 0.2, 0.61, counter + 0.25, 0.19, 0.63, 0.06, i % 2 ? oak : '#bc783b')
      this.box(x, 0.94, counter, 2.08, 0.095, 0.64, '#df974e')
      for (const bin of [-1, 0, 1]) {
        const cx = x + bin * 0.64
        this.box(cx, 1.02, counter, 0.61, 0.1, 0.54, dark)
        for (const s of [-1, 1]) this.box(cx, 1.075, counter + s * 0.265, 0.61, 0.13, 0.04, oak)
        if (x < 0) {
          for (const s of [-1, 1]) {
            const fx = cx + s * 0.127
            this.blob(fx, 1.15, counter, 0.105, 0.087, 0.21, 6, '#83cfec', rand)
            this.tri(
              [fx, 1.16, counter - 0.1],
              [fx - 0.1, 1.16, counter - 0.26],
              [fx + 0.1, 1.16, counter - 0.26],
              '#407994',
            )
            this.box(fx, 1.203, counter + 0.11, 0.038, 0.038, 0.038, dark)
          }
        } else if (x === 0) {
          for (const s of [-1, 1]) {
            this.blob(cx, 1.16, counter + s * 0.12, 0.28, 0.135, 0.115, 7, '#ec972c', rand)
            for (const dx of [-0.1, 0, 0.1])
              this.box(cx + dx, 1.273, counter + s * 0.12, 0.034, 0.02, 0.14, plaster, 0, 0.35)
          }
        } else {
          for (const s of [-1, 1])
            for (const t of [-1, 1])
              this.blob(
                cx + s * 0.13,
                1.17,
                counter + t * 0.12,
                0.139,
                0.145,
                0.14,
                6,
                ['#e83720', '#86be30', '#ff9821'][bin + 1],
                rand,
              )
        }
      }
    }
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
  // Stone courses step with the terrain. The recessed core fills the joints.
  wall(length = 4.5, rise: (x: number) => number = () => 0, enchanted = false) {
    const n = Math.max(1, Math.round(length / 1.1))
    const step = length / n
    for (let i = 0; i < n; i++) {
      const x = -length / 2 + (i + 0.5) * step,
        y = rise(x)
      this.box(x, y + 0.85, 0, step, 3, 0.82, '#756d6a')
      for (let row = 0; row < 5; row++) {
        const color = ashlar[(row * 7 + i * 3 + Math.floor(i / 3)) % ashlar.length]
        const level = y + row * 0.49 + 0.035
        if (row % 2 && step > 0.63) {
          for (const k of [-1, 1])
            this.box(
              x + (k * step) / 4,
              level,
              0,
              step / 2 - 0.017,
              0.471,
              0.904,
              k === 1 ? color : ashlar[(i + row) % 5],
            )
        } else this.box(x, level, 0, step - 0.018, 0.471, 0.91, color)
      }
      this.box(x, y + 2.32, 0, step, 0.14, 0.96, '#837976')
      this.box(x, y + 2.48, 0, step - 0.01, 0.2, 1.08, '#e1cda8')
      this.box(x, y + 2.8, 0, step * 0.58, 0.47, 0.93, ashlar[(i + 1) % 5])
      this.box(x, y + 3.06, 0, step * 0.64, 0.12, 1.01, '#f5dfb9')
      if (!enchanted) continue
      this.box(x, y + 2.32, 0, step, 0.22, 1.04, '#54ffff')
      if (i % 3 !== 0) continue
      this.box(x, y + 1.39, 0, 0.46, 2.24, 1.06, '#324b9b')
      this.box(x, y + 1.65, 0, 0.63, 0.63, 1.12, gold, Math.PI / 4)
      this.box(x, y + 1.65, 0, 0.43, 0.43, 1.16, '#54ffff', Math.PI / 4)
      gem(this, x, y + 3.06, 0, 0.26, '#a482ff')
    }
  }
  spire(x: number, y: number, r: number, h: number, colors: string[]) {
    this.column(x, y - 0.15, 0, r * 1.01, r, 0.16, 4, dark)
    for (let j = 0; j < 4; j++) {
      const bottom = r * (1 - j / 4),
        top = r * (0.75 - j / 4)
      this.column(
        x,
        y + (j * h) / 4,
        0,
        bottom + 0.095,
        top + 0.04,
        h / 4 + 0.025,
        4,
        colors[(j + 1) % 4],
      )
    }
    this.column(x, y + h, 0, 0.14, 0.035, 0.28, 7, gold)
  }
  lantern(x: number, y: number, z: number) {
    this.box(x, y + 0.27, z, 0.085, 0.32, 0.08, dark)
    this.box(x, y, z, 0.24, 0.32, 0.24, '#ffb724')
    this.column(x, y - 0.12, z, 0.146, 0.146, 0.25, 8, new Color('#ffcb5b').multiplyScalar(2))
    this.column(x, y + 0.16, z, 0.25, 0.09, 0.14, 6, '#354658')
    this.column(x, y - 0.23, z, 0.12, 0.21, 0.09, 6, '#354658')
  }
  iceTower() {
    const navy = '#193b78', lapis = '#2566b0', snow = '#e9ffff', frost = '#87daf9'
    this.column(0, -1.3, 0, 1.54, 1.54, 1.79, 12, navy)
    this.column(0, .48, 0, 1.54, 1.26, .38, 12, frost)
    this.column(0, .84, 0, 1.29, .83, 3.65, 12, lapis)
    for (const y of [.82, 1.08, 4.12, 4.39]) {
      const r = y < 2 ? 1.32 : 1.04
      this.column(0, y, 0, r, r, .12, 12, gold)
    }
    for (let i = 0; i < 8; i++) {
      const a = i * tau / 8, x = Math.sin(a), z = Math.cos(a)
      this.column(1.21*x, 1, 1.21*z, .2, .14, 3.38, 6, snow, -.35*x, -.35*z)
      this.column(1.32*x, .43, 1.32*z, .21, 0, 1.5, 5, frost)
      const mid = a + tau / 16
      this.box(Math.sin(mid)*1.13, 2.63, Math.cos(mid)*1.13, .35, .35, .14, '#6dffff', Math.PI/4, mid)
    }
    this.column(0, 4.45, 0, 1.01, 1.58, .48, 12, navy)
    this.column(0, 4.91, 0, 1.59, 1.59, .16, 12, gold)
    this.column(0, 5.07, 0, 1.62, 1.4, .26, 12, snow)
    for (let i = 0; i < 8; i++) {
      const a = i * tau / 8, x = Math.sin(a), z = Math.cos(a)
      this.column(1.23*x, 5.26, 1.23*z, .28, 0, i % 2 ? .72 : 1.16, 5, frost, .2*x, .2*z)
      this.column(1.46*x, 4.19, 1.46*z, .014, .19, .74, 5, '#a2faff')
    }
    // A cut sapphire suspended above the crown.
    for (let i = 0; i < 8; i++) {
      const edge = (j: number): V3 => [.89 * Math.sin(j * tau / 8), crystalHeight, .89 * Math.cos(j * tau / 8)]
      this.tri(edge(i), edge(i+1), [0, 8.18, 0], ['#61ffff', snow, '#12c9ff', frost][i % 4])
      this.tri(edge(i+1), edge(i), [0, 5.53, 0], i % 2 ? '#0da0e8' : '#426bff')
    }
  }

  tower() {
    this.foundation(0, 0, 2.95, 2.95)
    this.box(0, 2.12, 0, 2.57, 4.14, 2.57, '#b3a998')
    for (let i = 0; i < 9; i++) {
      const y = 0.36 + i * 0.44
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          this.box(
            s * 1.09,
            y,
            t * 1.09,
            i % 2 ? 0.55 : 0.73,
            0.422,
            i % 2 ? 0.73 : 0.55,
            ashlar[(i + (s + t) + 5) % 5],
          )
        }
    }
    for (const y of [0.46, 2.4, 4.04]) this.box(0, y, 0, 2.92, 0.16, 2.92, '#e4d1aa')
    this.door(0, 1.29)
    this.panel(0, 1.29)
    for (const s of [-1, 1]) {
      this.box(1.3 * s, 3.21, 0, 0.06, 0.8, 0.32, dark)
      this.box(1.34 * s, 3.21, 0, 0.03, 0.62, 0.17, '#ffbd42')
      this.box(0, 3.21, s * 1.3, 0.32, 0.8, 0.06, dark)
      for (const t of [-1, 1]) {
        this.box(s * 1.34, 5.08, t * 1.34, 0.18, 2.88, 0.18, timber)
        this.box(s * 1.43, 3.99, t * 1.37, 0.17, 0.91, 0.17, oak, -s * 0.61)
      }
      for (const y of [4.67, 5.09, 6.17]) {
        this.box(0, y, s * 1.35, 2.89, 0.13, 0.16, oak)
        this.box(s * 1.35, y, 0, 0.16, 0.13, 2.89, oak)
      }
      for (const j of [-0.71, 0, 0.71]) {
        this.box(j, 4.78, s * 1.35, 0.088, 0.72, 0.088, timber)
        this.box(s * 1.35, 4.78, j, 0.088, 0.72, 0.088, timber)
      }
    }
    this.box(0, 4.28, 0, 3.37, 0.25, 3.37, timber)
    this.box(0, 4.44, 0, 3.44, 0.12, 3.44, oak)
    this.pennant(0, 4.04, 1.79, 1.16)
    this.lantern(1.32, 5.74, 1.5)
    this.spire(0, 6.48, 2.55, 1.74, blue)
    this.column(0, 8.28, 0, 0.043, 0.043, 0.99, 6, timber)
    this.column(0, 9.23, 0, 0.087, 0, 0.16, 6, gold)
    this.tri([0, 9.19, 0], [0, 8.62, 0], [1.35, 8.94, 0.15], '#f24b25')
    this.tri([0, 8.62, 0], [1.35, 8.94, 0.15], [0.61, 8.88, 0.08], '#ffbc34')
  }
  gate() {
    for (const sign of [-1, 1]) {
      const x = sign * 1.74
      this.foundation(x, 0, 1.12, 1.72)
      this.box(x, 2, 0, 1.01, 3.8, 1.55, '#857b73')
      for (let j = 0; j < 9; j++) {
        this.box(x, j * 0.427 + 0.3, 0, 1.04, 0.414, 1.59, ashlar[(j * 3 + 1) % 5])
      }
      for (const y of [0.47, 2.21, 3.84]) this.box(x, y, 0, 1.19, 0.156, 1.76, '#e4cea9')
      this.spire(x, 4.08, 1.42, 0.96, red)
      for (const s of [-1, 1]) {
        this.box(x, 2.94, s * 0.94, 0.13, 0.13, 0.53, timber)
        this.lantern(x, 2.54, s * 1.08)
      }
    }
    // The fixed grille ends above the swing of the two oak leaves.
    const n = 11
    for (let j = 0; j < n; j++) {
      const angle = (Math.PI * (j + 0.5)) / n
      const x = 1.42 * Math.cos(angle),
        y = 2.14 + 1.42 * Math.sin(angle)
      this.box(
        x,
        y,
        0,
        0.49,
        j === 5 ? 0.58 : 0.44,
        j === 5 ? 1.66 : 1.55,
        j === 5 ? '#ffe1a3' : ashlar[(j * 3) % 5],
        angle - Math.PI / 2,
      )
    }
    for (let i = -5; i <= 5; i++) {
      const x = i * 0.213
      const y = 2.16 + Math.sqrt(1.21 ** 2 - x * x)
      this.box(x, (y + 3.84) / 2, 0, 0.215, 3.84 - y, 1.26, '#98897c')
      this.box(x, (y + 2.26) / 2, -0.56, 0.07, y - 2.26, 0.095, timber)
    }
    this.box(0, 2.32, -0.56, 2.5, 0.14, 0.16, dark)
    this.box(0, 3.81, 0, 2.65, 0.22, 1.54, timber)
    for (let j = -1; j <= 1; j++) {
      this.box(j * 0.89, 3.98, 0, 0.875, 0.21, 1.52, '#d7c3a6')
      this.box(j * 0.89, 4.26, 0, 0.47, 0.42, 1.34, ashlar[j + 2])
      this.box(j * 0.89, 4.5, 0, 0.54, 0.1, 1.46, '#f1dbb5')
    }
    this.pennant(0, 3.93, 0.91, 0.94)
  }
  sawmill(logs = 6) {
    this.foundation(0, 0, 5.55, 4.24)
    // An open timber shed, with the carriage and saw visible from the path.
    for (let i = 0; i < 16; i++)
      this.box((i - 7.5) * 0.34, 0.12, 0, 0.328, 0.11, 4.13, i % 2 ? '#c28a4c' : '#d49b5b')
    for (const x of [-2.32, 0.86]) {
      for (const z of [-1.65, 0.87]) {
        this.box(x, 1.45, z, 0.24, 2.7, 0.24, timber)
        this.box(x, 0.38, z, 0.37, 0.47, 0.37, stone[1])
        this.box(x, 2.34, z, 0.29, 0.16, 0.29, dark)
        const sign = x < 0 ? 1 : -1
        this.box(x + sign * 0.37, 2.39, z, 1.16, 0.15, 0.19, oak, sign * 0.79)
      }
      this.box(x, 2.77, -0.39, 0.26, 0.24, 3.28, dark)
    }
    for (let i = 0; i < 8; i++)
      this.box(-0.73, 0.32 + i * 0.31, -1.65, 3.1, 0.29, 0.17, i % 2 ? oak : timber)
    this.window(-0.68, 1.62, -1.53)
    this.roof(-0.73, 2.86, -0.43, 4.06, 1.21, 3.38, ['#903320', '#bb4425', '#e16230', '#cd5229'])
    this.box(-0.73, 2.78, 1.07, 3.65, 0.23, 0.22, dark)
    for (const x of [-1.84, 0.38])
      for (const z of [-0.12, 0.61]) this.box(x, 0.66, z, 0.17, 1, 0.17, dark)
    this.box(-0.73, 1.08, 0.26, 2.99, 0.19, 1.08, oak)
    this.box(-0.73, 1.19, 0.61, 3.44, 0.11, 0.26, '#ffce80')
    for (let i = 0; i < 20; i++) {
      const a = i * tau / 20
      const rim = (angle: number, r: number): V3 =>
        [-0.73 + r * Math.cos(angle), 1.18 + r * Math.sin(angle), 0.36]
      this.tri(rim(a, 0), rim(a, 0.65), rim(a + tau / 20, 0.65), i % 2 ? '#b1c2c8' : '#dce4df')
      this.tri(rim(a, 0.64), rim(a + 0.31, 0.64), rim(a + 0.28, 0.76), '#697788')
    }
    this.box(-0.73, 1.24, 0.42, 0.23, 0.23, 0.15, gold, Math.PI / 4)
    for (const z of [-1.04, 0.98]) {
      this.box(1.92, 0.28, z, 1.53, 0.21, 0.23, dark)
      for (const x of [1.21, 2.62]) this.box(x, 0.66, z, 0.13, 1.13, 0.15, oak)
    }
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 3 - row && logs > 0; i++, logs--)
        pineLog(this, 1.92 + (i - 1 + row * 0.5) * 0.435, 0.6 + row * 0.382, 0.09 * (i % 2), 3.3, 0.215)
    for (let i = 0; i < 4; i++)
      this.box(-1.51, 0.26 + 0.16 * i, 1.59, 1.91 + 0.14 * (i % 2), 0.14, 0.62, i % 2 ? '#ffc274' : '#e1a55b')
    this.box(-2.31, 2.06, 1.09, 0.32, 0.45, 0.32, '#ffdc6b')
    for (const y of [1.8, 2.32]) this.box(-2.31, y, 1.09, 0.41, 0.1, 0.41, dark)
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

export function pineLog(b: Batch, x: number, y: number, z: number, length: number, radius: number) {
  function rim(i: number, r: number, depth: number): V3 {
    return [x + r * Math.cos(i * tau / 9), y + r * Math.sin(i * tau / 9), z + depth]
  }
  const d = length / 2
  for (let i = 0; i < 9; i++) {
    b.quad(rim(i, radius, -d), rim(i + 1, radius, -d), rim(i + 1, radius, d), rim(i, radius, d),
      [timber, oak, '#914622'][i % 3])
    for (const end of [d, -d]) {
      b.tri(rim(i, radius, end), rim(i + 1, radius, end), rim(i, 0, end), dark)
      for (const scale of [0.85, 0.52, 0.36]) {
        const face = end + Math.sign(end) * (1 - scale) * 0.035
        b.tri(rim(i, radius * scale, face), rim(i + 1, radius * scale, face), rim(i, 0, face),
          scale === 0.52 ? '#c58240' : '#ffda94')
      }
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
  if (kind === 'catapult') return catapultPreview()
  const b = new Workshop()
  if (kind === 'cottage' || kind === 'manor') b.house(kind === 'manor', closed)
  else if (kind === 'linkHouse' || kind === 'zeldaHouse') b.heroHome(kind === 'zeldaHouse', closed)
  else if (kind === 'castle') castle(b)
  else b[kind]()
  return b.geometry()
}

export function sawmillGeometry(logs: number) {
  const b = new Workshop()
  b.sawmill(logs)
  return b.geometry()
}

export function harborGeometry() {
  const parts = { base: new Workshop(), jetty: new Workshop(), stair: new Workshop() }
  parts.base.harborBase()
  parts.jetty.jetty()
  parts.stair.stair()
  return {
    base: parts.base.geometry(),
    jetty: parts.jetty.geometry(),
    stair: parts.stair.geometry(),
  }
}
export function boatGeometry() {
  const hull = new Workshop(),
    rod = new Workshop()
  hull.fishingBoat()
  rod.tackle()
  return { hull: hull.geometry(), tackle: rod.geometry() }
}

export function wallGeometry(item: Structure) {
  const b = new Workshop()
  b.wall(footprint(item).width, (x) => {
    const p = transform(item, item.rotation, x, 0)
    return height(p.x, p.z) - 0.1
  }, item.enchanted)
  return b.geometry()
}

// Local origin is the hinge. Mirror the same leaf for the other pillar.
export function gateLeafGeometry() {
  const b = new Batch()
  b.box(0.58, 0.79, 0, 1.16, 2.85, 0.085, dark)
  for (let i = 0; i < 5; i++) {
    b.box((i + 0.5) * 0.232, 0.79, 0, 0.221, 2.85, 0.13, i % 2 ? '#a25026' : '#be7135')
  }
  for (const side of [-1, 1]) {
    for (const y of [0.38, 1.91]) {
      b.box(0.575, y, side * 0.084, 1.15, 0.152, 0.07, '#404052')
      for (const x of [0.12, 0.54, 1.02]) b.box(x, y, side * 0.13, 0.068, 0.068, 0.04, gold)
    }
    b.box(0.54, 1.14, side * 0.082, 0.14, 1.69, 0.06, timber, -0.51)
    b.box(0.974, 1.11, side * 0.087, 0.217, 0.217, 0.07, '#404052', Math.PI / 4)
    b.box(0.974, 1.11, side * 0.15, 0.128, 0.128, 0.093, gold)
  }
  return b.geometry()
}
