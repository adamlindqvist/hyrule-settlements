import { Batch, outer, tau, type Point } from '../world/geometry.ts'
import { deckRadius, type ZoraKind } from './zoraPlots.ts'

const white = '#fff9e6', ice = '#b2e7fa', blue = '#245898', ink = '#143965'
const sea = '#0895ab', mint = '#47eee2', gold = '#ffbf4c', pink = '#ff8498'

export function platform(distance: number, gangway = true) {
  const b = new Batch()
  const r = deckRadius
  // Local +Z points towards the nearest walkway. Leave the swimming lanes under the walkways open.
  const length = Math.max(3, distance - 1.1)
  if (gangway) {
  b.box(0, -0.34, length / 2, 1.88, 0.46, length, blue)
  for (let z = 2.8; z < length; z += 0.46)
    b.box(0, -0.115, z, 1.8, 0.12, 0.46, ice)
  const railStart = 2.93, center = (length + railStart) / 2
  for (const s of [-1, 1]) {
    b.box(s * 0.9, -0.01, center, 0.14, 0.21, length - railStart, gold)
    b.box(s * 0.9, 0.12, center, 0.18, 0.07, length - railStart, white)
  }
  if (length > 9) b.column(0, -5.9, length / 2 + 1.7, 0.62, 0.42, 5.4, 8, sea)
  }
  b.column(0, -5.9, 0, 1.74, 0.94, 4.12, 10, sea)
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8
    b.column(...outer(0, -5.9, 0, 1.45, a), 0.25, 0.13, 4.5, 6, ice)
  }
  b.column(0, -2.15, 0, 1.5, r, 1.57, 32, blue)
  b.column(0, -0.58, 0, r, r + 0.04, 0.15, 32, gold)
  b.column(0, -0.43, 0, r + 0.04, r, 0.33, 32, ice)
  b.column(0, -0.1, 0, r - 0.17, r - 0.19, 0.05, 32, sea)
  b.column(0, -0.05, 0, r - 0.52, r - 0.55, 0.05, 32, white)
  for (let i = 0; i < 16; i++) {
    const a = i * tau / 16
    b.quad(outer(0, 0.012, 0, 2.52, a), outer(0, 0.012, 0, 3.08, a - 0.066),
      outer(0, 0.012, 0, 3.28, a), outer(0, 0.012, 0, 3.08, a + 0.066), i % 2 ? ice : gold)
  }
  return b.geometry()
}

export function gem(b: Batch, x: number, y: number, z: number, r: number, color: string) {
  b.column(x, y, z, 0.06, r, r * 1.35, 6, blue)
  b.column(x, y + r * 1.35, z, r, r * 0.82, r * 1.45, 6, color)
  b.column(x, y + r * 2.8, z, r * 0.82, 0, r * 1.41, 6, ice)
}

// A scallop shell with a raised ridge between each pair of coloured panels.
function shell(b: Batch, x: number, y: number, z: number, r: number, h: number, coral: boolean) {
  const profile = [[1, 0], [0.92, 0.39], [0.67, 0.7], [0.32, 0.9], [0.04, 1]]
  const p = (i: number, j: number): Point => {
    const [scale, rise] = profile[j]
    return outer(x, y + rise * h + (i % 2 ? 0 : 0.1 * scale), z - rise * r * 0.21,
      r * scale * (i % 2 ? 0.92 : 1), i * tau / 24)
  }
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < profile.length - 1; j++) {
      const color = coral ? [pink, '#d95a80'] : ['#13b6ca', '#2473bd']
      b.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), color[i % 2])
      if (i % 2) continue
      const [u, v, w] = p(i, j), [a, d, c] = p(i, j + 1)
      b.column(u, v, w, 0.08, 0.05, d - v, 5, white, a - u, c - w)
    }
    const a = p(i, 0), d = p(i + 1, 0)
    b.quad(a, d, [d[0], y - 0.12, d[2]], [a[0], y - 0.12, a[2]], gold)
  }
  gem(b, x, y + h - 0.1, z - r * 0.21, 0.24, mint)
}

function house(b: Batch) {
  b.column(0, 0, 0, 2.23, 2.08, 0.34, 16, blue)
  b.column(0, 0.34, 0, 2.08, 1.84, 1.94, 16, white)
  for (let i = 1; i < 8; i++) {
    const a = i * tau / 8
    const [x, , z] = outer(0, 0, 0, 1.97, a)
    b.box(x, 1.37, z, 0.82, 1.14, 0.18, blue, 0, a)
    b.box(x, 1.37, z, 0.61, 0.9, 0.21, mint, 0, a)
    b.box(x, 1.37, z, 0.08, 0.95, 0.22, gold, 0, a)
  }
  b.box(0, 1.02, 2, 1.13, 1.75, 0.31, ink)
  b.box(0, 1.04, 2.17, 0.9, 1.6, 0.06, sea)
  b.box(0, 1.53, 2.23, 0.4, 0.4, 0.11, gold, Math.PI / 4)
  b.box(0, 0.12, 2.26, 1.58, 0.24, 0.56, ice)
  shell(b, 0, 2.24, 0, 2.44, 2.12, false)
  shell(b, 0, 1.96, 1.92, 0.94, 0.68, true)
}

function pool(b: Batch) {
  b.column(0, 0, 0, 2.45, 2.62, 0.55, 24, blue)
  b.column(0, 0.55, 0, 2.64, 2.64, 0.15, 24, gold)
  b.column(0, 0.7, 0, 2.42, 2.42, 0.04, 24, '#17c7cf')
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8
    b.column(...outer(0, 0.4, 0, 2.52, a), 0.14, 0.1, 0.64, 6, white)
    b.column(...outer(0, 1.04, 0, 2.52, a), 0.16, 0, 0.25, 6, gold)
  }
  for (let i = 0; i < 5; i++)
    b.box(0, 0.84, -1.02 - i * 0.3, 2.46, 0.19, 0.28, i % 2 ? '#c57539' : '#e69e4f')
  for (const s of [-1, 1]) b.column(s, 0.88, -1.57, 0.15, 0.1, 1.25, 7, gold)
  for (let i = -3; i <= 3; i++)
    b.box(i * 0.42, 2.18 - Math.abs(i) * 0.08, -1.48, 0.45, 0.2, 1.9, i % 2 ? white : '#f47757', -i * 0.1)
  b.column(-0.49, 0.9, -1.35, 0.33, 0.4, 0.55, 8, '#87512b')
  b.column(-0.49, 1.42, -1.35, 0.42, 0.42, 0.08, 8, gold)
}

function spire(b: Batch) {
  b.column(0, 0, 0, 2.29, 1.76, 0.65, 8, blue)
  b.column(0, 0.65, 0, 1.81, 1.74, 0.16, 8, gold)
  b.column(0, 0.81, 0, 1.74, 0.83, 1.73, 8, ice)
  b.column(0, 2.54, 0, 0.83, 1.55, 0.66, 8, blue)
  b.column(0, 3.2, 0, 1.57, 1.48, 0.16, 8, gold)
  gem(b, 0, 3.35, 0, 0.96, '#8850ee')
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6
    const [x, , z] = outer(0, 0, 0, 1.96, a)
    b.column(x, 0.36, z, 0.34, 0.12, 3.44, 6, sea, -x * 0.3, -z * 0.3)
    gem(b, x * 0.7, 3.8, z * 0.7, 0.28, mint)
  }
}

function spring(b: Batch) {
  for (const [y, r] of [[0, 2.61], [1.73, 1.56]]) {
    b.column(0, y, 0, r * 0.64, r, 0.62, 24, ice)
    b.column(0, y + 0.62, 0, r, r, 0.14, 24, gold)
    b.column(0, y + 0.76, 0, r * 0.92, r * 0.92, 0.035, 24, mint)
    b.column(0, y + 0.79, 0, 0.83, 0.47, 1, 10, blue)
  }
  for (let i = 0; i < 10; i++) {
    const a = i * tau / 10
    const p = (t: number, d: number) => outer(0, 2.49 + t * (1.14 - 2.82 * t), 0, 1.4 + t * 0.64, a + d)
    for (let j = 0; j < 8; j++) {
      const t = j / 8, u = t + 0.125
      b.quad(p(t, -0.055), p(t, 0.055), p(u, 0.055), p(u, -0.055), '#b2ffff')
    }
    const [x, , z] = outer(0, 0, 0, 1.36, a)
    b.column(0, 3.09, 0, 0.26, 0.32, 0.5, 7, pink, x * 0.68, z * 0.68)
    b.column(x * 0.68, 3.59, z * 0.68, 0.32, 0, 0.66, 7, '#ffb4ba', x * 0.32, z * 0.32)
  }
  gem(b, 0, 3.41, 0, 0.54, mint)
}

function porthole(b: Batch, r: number, y: number, a: number, size = 1) {
  const [x, , z] = outer(0, 0, 0, r, a)
  b.box(x, y, z, 0.78 * size, 1.05 * size, 0.18, blue, 0, a)
  b.box(x, y, z, 0.57 * size, 0.82 * size, 0.21, mint, 0, a)
  b.box(x, y, z, 0.08, 0.86 * size, 0.23, gold, 0, a)
}

// Two storeys with a balcony, a pearl dome and a coral porch.
function villa(b: Batch) {
  b.column(0, 0, 0, 2.86, 2.7, 0.34, 20, blue)
  b.column(0, 0.34, 0, 2.62, 2.4, 2.1, 20, white)
  for (let i = 1; i < 10; i++) porthole(b, 2.5, 1.42, i * tau / 10)
  b.column(0, 2.44, 0, 2.5, 2.95, 0.3, 20, sea)
  b.column(0, 2.74, 0, 2.95, 2.95, 0.12, 20, gold)
  for (let i = 0; i < 14; i++) {
    const [x, , z] = outer(0, 0, 0, 2.8, i * tau / 14)
    b.column(x, 2.86, z, 0.08, 0.06, 0.5, 6, white)
    b.column(x, 3.36, z, 0.1, 0, 0.16, 6, mint)
  }
  b.column(0, 2.86, 0, 1.95, 1.75, 1.72, 18, white)
  for (let i = 0; i < 8; i++) porthole(b, 1.85, 3.7, i * tau / 8, 0.86)
  shell(b, 0, 4.58, 0, 2.2, 2.05, false)
  b.box(0, 1.1, 2.5, 1.2, 1.9, 0.34, ink)
  b.box(0, 1.12, 2.68, 0.95, 1.74, 0.06, sea)
  b.box(0, 1.62, 2.74, 0.42, 0.42, 0.11, gold, Math.PI / 4)
  b.box(0, 0.12, 2.8, 1.6, 0.24, 0.5, ice)
  shell(b, 0, 2.1, 2.3, 0.95, 0.66, true)
}

// Striped awnings around a round counter heaped with the day's catch.
function market(b: Batch) {
  b.column(0, 0, 0, 2.9, 2.8, 0.2, 20, blue)
  b.column(0, 0.2, 0, 2.8, 2.8, 0.06, 20, gold)
  b.column(0, 0.26, 0, 0.34, 0.24, 3.1, 8, white)
  gem(b, 0, 3.3, 0, 0.26, mint)
  const folds = 16, awning = [[0.3, 3.3], [1.5, 2.88], [2.72, 2.28]]
  for (let i = 0; i < folds; i++) for (let j = 0; j < 2; j++) {
    const p = (k: number, t: number, drop = 0) => outer(0, awning[k][1] - drop, 0, awning[k][0], (i + t) * tau / folds)
    const color = i % 2 ? white : '#f47757'
    b.quad(p(j, 0), p(j + 1, 0), p(j + 1, 1), p(j, 1), color)
    if (j) b.quad(p(2, 0), p(2, 0, 0.26), p(2, 1, 0.26), p(2, 1), color)
  }
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * tau / 4
    b.column(...outer(0, 0.26, 0, 2.5, a), 0.1, 0.08, 2.12, 7, gold)
    const [x, , z] = outer(0, 0, 0, 1.55, a)
    // Each crate faces outwards with its own colour of fish.
    b.box(x, 0.66, z, 1.5, 0.8, 0.86, '#c57539', 0, a)
    b.box(x, 1.08, z, 1.62, 0.1, 0.98, '#e69e4f', 0, a)
    for (let j = 0; j < 5; j++) {
      const [u, , v] = outer(x, 0, z, (j - 2) * 0.28, a + Math.PI / 2)
      const color = ['#ff8f62', '#6fd8f0', '#ffcf5a', '#8f8cff'][i]
      b.column(u, 1.13, v, 0.13, 0.09, 0.16, 6, color, Math.sin(a) * 0.12, Math.cos(a) * 0.12)
      b.column(u + Math.sin(a) * 0.12, 1.29, v + Math.cos(a) * 0.12, 0.09, 0.15, 0.1, 5, color)
    }
  }
}

// An open shed under an upturned hull, with drying nets and barrels.
function boatHouse(b: Batch) {
  b.box(0, 0.1, 0, 4.4, 0.2, 4.2, '#c57539')
  for (let i = -5; i <= 5; i++) b.box(i * 0.4, 0.22, 0, 0.35, 0.06, 4.2, i % 2 ? '#e69e4f' : '#d58a45')
  for (const s of [-1, 1]) for (const z of [-1.8, 0, 1.8]) {
    b.column(s * 1.85, 0.2, z, 0.17, 0.13, 2.2, 7, white)
    b.column(s * 1.85, 2.3, z, 0.2, 0.2, 0.14, 7, gold)
  }
  const ribs = 10
  const roof = (i: number, end: number, out = 0): Point => {
    const a = (i / ribs - 0.5) * Math.PI
    return [Math.sin(a) * (2.15 + out), 2.36 + Math.cos(a) * (1.75 + out), end * (2.35 - 0.3 * Math.abs(Math.sin(a)))]
  }
  for (let i = 0; i < ribs; i++) {
    b.quad(roof(i, 1), roof(i + 1, 1), roof(i + 1, -1), roof(i, -1), i % 2 ? '#13b6ca' : '#2473bd')
    for (const end of [1, -1]) b.quad(roof(i, end), roof(i + 1, end), roof(i + 1, end, 0.14), roof(i, end, 0.14), gold)
  }
  b.box(0, 4.15, 0, 0.2, 0.2, 4.5, white)
  gem(b, 0, 3.55, 2.1, 0.16, mint)
  // A net hangs from the ridge beside a keel under repair.
  for (let i = 0; i < 7; i++) {
    b.box(-1.55, 1.3, -1.5 + i * 0.5, 0.04, 1.7, 0.04, ice)
    b.box(-1.55, 0.55 + i * 0.27, 0, 0.04, 0.04, 3.1, ice)
  }
  b.column(0.5, 0.42, -1.2, 0.16, 0.5, 0.46, 8, '#87512b', 0, 0.3)
  b.box(0.5, 0.86, 0, 0.98, 0.12, 2.3, '#a5653a')
  b.box(0.5, 0.95, 0, 0.7, 0.08, 1.9, ink)
  for (const [x, z] of [[1.35, 1.3], [1.3, 0.55]]) {
    b.column(x, 0.24, z, 0.3, 0.36, 0.42, 9, '#a5653a')
    b.column(x, 0.66, z, 0.36, 0.3, 0.42, 9, '#87512b')
    b.column(x, 0.62, z, 0.38, 0.38, 0.08, 9, gold)
  }
}

// A slender lookout with a lantern room. It guards the lake in looks only.
function lakeTower(b: Batch) {
  b.column(0, 0, 0, 2.3, 1.8, 1, 12, blue)
  b.column(0, 1, 0, 1.75, 1.2, 6.6, 12, white)
  for (const h of [1, 3.4, 5.8]) b.column(0, h, 0, 1.86 - h * 0.075, 1.82 - h * 0.075, 0.2, 12, gold)
  for (let i = 0; i < 3; i++) {
    const a = i * tau / 3, y = 2.4 + i * 1.7, r = 1.72 - y * 0.078
    porthole(b, r, y, a, 0.72)
  }
  b.box(0, 0.75, 1.92, 0.95, 1.5, 0.4, ink)
  b.box(0, 0.75, 2.14, 0.72, 1.3, 0.05, sea)
  b.column(0, 7.6, 0, 1.2, 2.1, 0.7, 12, sea)
  b.column(0, 8.3, 0, 2.1, 2.1, 0.15, 12, gold)
  for (let i = 0; i < 8; i++) {
    const [x, , z] = outer(0, 0, 0, 1.72, i * tau / 8)
    b.column(x, 8.45, z, 0.13, 0.1, 1.75, 6, white)
  }
  gem(b, 0, 8.45, 0, 0.36, mint)
  shell(b, 0, 10.2, 0, 2.15, 1.75, false)
}

export function zoraBuilding(kind: ZoraKind) {
  const b = new Batch()
  const draw = { shellHouse: house, fishPool: pool, crystalSpire: spire, spring, villa, fishMarket: market, boatHouse, lakeTower }
  draw[kind](b)
  return b.geometry()
}
