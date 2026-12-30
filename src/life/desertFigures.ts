import { Batch, tau, type Point } from '../world/geometry.ts'

// The people of the desert. Each trade has a build, a dress and headgear of its own, so
// that they can be told apart from a distance. All of them wear a piece of amber.
export const looks = {
  herder: { tall: 1, wide: 1, robe: '#f3e2c0', trim: '#c4553c', skin: '#9c6240' },
  merchant: { tall: 0.97, wide: 1.24, robe: '#d9932f', trim: '#2f6f78', skin: '#7d4a2f' },
  weaver: { tall: 1.06, wide: 0.9, robe: '#4a4f96', trim: '#f0d9ae', skin: '#a86e47' },
  elder: { tall: 0.88, wide: 0.98, robe: '#f1ead8', trim: '#3f8f8a', skin: '#8a5638' },
  child: { tall: 0.62, wide: 0.74, robe: '#5fae9f', trim: '#ffcb52', skin: '#b57a50' },
  guard: { tall: 1.2, wide: 1.1, robe: '#26525c', trim: '#ffcb52', skin: '#8a5434' },
}
export type Look = keyof typeof looks
export const lookNames = Object.keys(looks) as Look[]
const gilt = '#ffcb52', amber = '#ff9a24', dark = '#2b1c24', hair = '#2a2230', silver = '#dcd8d2'

export function desertPeople(look: Look) {
  const { robe, trim, skin } = looks[look], child = look === 'child', short = child || look === 'guard'
  const body = new Batch(), distant = new Batch(), arm = new Batch(), leg = new Batch(), even = () => 0.5
  // The distant figure keeps the outline, with fewer sides and none of the details.
  for (const [b, n] of [[body, 10], [distant, 6]] as const) {
    const hem = short ? -0.24 : -0.47
    b.column(0, hem, 0, short ? 0.33 : 0.35, 0.21, 0.08 - hem, n, robe)
    b.column(0, hem - 0.02, 0, short ? 0.34 : 0.36, short ? 0.33 : 0.345, 0.07, n, trim)
    b.column(0, 0.08, 0, 0.23, 0.28, 0.36, n, robe)
    b.column(0, 0.03, 0, 0.245, 0.25, 0.14, n, trim)
    b.column(0, 0.43, 0, 0.13, 0.12, 0.12, n, skin)
    // Children have larger heads for their size.
    const r = child ? 0.27 : 0.21
    b.column(0, 0.5, 0.02, r * 0.76, r, 0.14, n, skin)
    b.column(0, 0.64, 0.02, r, r * 0.96, 0.18, n, skin)
    if (look === 'herder') {
      // A scarf wound twice around the head, and once around the neck.
      b.column(0, 0.42, 0, 0.3, 0.2, 0.12, n, '#2f8f93')
      b.column(0, 0.76, -0.01, 0.27, 0.29, 0.1, n, '#2f8f93')
      b.column(0, 0.86, -0.02, 0.29, 0.21, 0.11, n, '#3ba5a2')
      b.column(0, 0.97, -0.03, 0.2, 0.05, 0.08, n, '#2f8f93')
    } else if (look === 'merchant') {
      // A round belly, a full beard and a wide hat with a low crown.
      b.blob(0, 0.08, 0.1, 0.28, 0.27, 0.24, n, robe, even)
      b.column(0, 0.03, 0.03, 0.3, 0.29, 0.13, n, trim)
      b.column(0, 0.4, 0.13, 0.05, 0.17, 0.2, n, hair)
      b.column(0, 0.8, 0, 0.43, 0.38, 0.05, n, trim)
      b.column(0, 0.85, 0, 0.24, 0.2, 0.17, n, '#e8b04a')
    } else if (look === 'weaver') {
      // Dark hair in one long plait, under a band of cloth.
      b.column(0, 0.74, -0.03, 0.23, 0.23, 0.12, n, hair)
      b.column(0, 0.86, -0.03, 0.23, 0.08, 0.1, n, hair)
      for (let i = 0; i < 5; i++) b.blob(0, 0.68 - i * 0.17, -0.25 - i * 0.022, 0.085 - i * 0.008, 0.115, 0.08, 6, hair, even)
      b.column(0, 0.77, -0.02, 0.24, 0.24, 0.06, n, '#d9688a')
      b.column(0, 0.36, 0, 0.33, 0.17, 0.12, n, trim)
    } else if (look === 'elder') {
      // Silver hair in a knot, a long beard and a mantle over the shoulders.
      b.column(0, 0.74, -0.03, 0.225, 0.2, 0.12, n, silver)
      b.column(0, 0.86, -0.03, 0.2, 0.07, 0.07, n, silver)
      b.blob(0, 0.98, -0.05, 0.1, 0.09, 0.1, 6, silver, even)
      b.column(0, 0.24, 0.24, 0.02, 0.14, 0.4, 6, silver, 0, -0.06)
      b.column(0, 0.16, -0.02, 0.36, 0.17, 0.34, n, trim)
    } else if (child) {
      // Two knots of hair, and a scarf that is a little too large.
      b.column(0, 0.76, -0.03, 0.275, 0.25, 0.1, n, hair)
      b.column(0, 0.86, -0.03, 0.25, 0.08, 0.1, n, hair)
      for (const s of [-1, 1]) b.blob(s * 0.21, 0.96, -0.05, 0.115, 0.115, 0.115, 7, hair, even)
      b.column(0, 0.38, 0, 0.29, 0.2, 0.13, n, '#e0703c')
    } else {
      // A bronze helmet with a rising sun on the brow, and plates on the shoulders.
      b.column(0, 0.74, -0.01, 0.255, 0.25, 0.12, n, gilt)
      b.column(0, 0.86, -0.01, 0.25, 0.05, 0.19, n, '#e0a63c')
      for (const s of [-1, 1]) {
        b.column(s * 0.29, 0.29, 0, 0.19, 0.11, 0.17, 7, gilt)
        b.box(s * 0.235, 0.63, 0.03, 0.05, 0.22, 0.2, gilt)
      }
      b.quad([-0.24, 0.42, -0.2], [0.24, 0.42, -0.2], [0.33, -0.42, -0.42], [-0.33, -0.42, -0.42], '#c4742f')
    }
  }
  const face = child ? 0.275 : 0.215, eye = child ? 0.1 : 0.08
  for (const s of [-1, 1]) {
    body.box(s * eye, 0.67, face, 0.045, child ? 0.075 : 0.055, 0.03, dark)
    body.box(s * eye, 0.735, face, 0.08, 0.018, 0.03, look === 'elder' ? silver : hair)
  }
  body.box(0, 0.555, face - 0.02, child ? 0.1 : 0.08, 0.018, 0.03, '#6d342c')
  if (look === 'herder') {
    body.quad([-0.13, 0.84, -0.25], [0.13, 0.84, -0.25], [0.2, 0.12, -0.42], [-0.16, 0.05, -0.38], '#2f8f93')
    body.box(0, 0.82, 0.29, 0.09, 0.09, 0.04, amber, Math.PI / 4)
    body.box(0.17, -0.16, 0.24, 0.13, 0.44, 0.05, trim)
  } else if (look === 'merchant') {
    // Stripes down the coat, a purse and a chain of coins.
    for (const x of [-0.17, 0, 0.17]) body.box(x, -0.24, 0.31 - 0.25 * Math.abs(x), 0.05, 0.4, 0.05, trim)
    body.blob(0.31, -0.06, 0.12, 0.09, 0.11, 0.08, 7, '#7d4a2b', even)
    for (let i = -2; i <= 2; i++) body.column(i * 0.075, 0.33 - 0.09 * (1 - i * i / 4), 0.31 - 0.015 * i * i, 0.035, 0.035, 0.025, 7, gilt)
    body.box(0, 0.94, 0.225, 0.09, 0.09, 0.04, amber, Math.PI / 4)
  } else if (look === 'weaver') {
    // A zigzag woven into the hem, and beads of amber along the plait.
    for (let i = 0; i < 14; i++) {
      const at = (k: number, y: number): Point => [0.355 * Math.sin(k * tau / 14), y, 0.355 * Math.cos(k * tau / 14)]
      body.tri(at(i, -0.4), at(i + 1, -0.4), at(i + 0.5, -0.24), i % 2 ? '#d9688a' : '#f0d9ae')
    }
    for (const i of [1, 2, 3]) body.box(0, 0.59 - i * 0.17, -0.335 - i * 0.022, 0.07, 0.07, 0.05, amber, Math.PI / 4)
    for (const s of [-1, 1]) body.box(s * 0.225, 0.58, 0.03, 0.04, 0.09, 0.04, gilt)
  } else if (look === 'elder') {
    for (const s of [-1, 1]) body.box(s * 0.13, -0.18, 0.27, 0.06, 0.5, 0.04, trim)
    body.box(0, 0.42, 0.24, 0.1, 0.1, 0.05, amber, Math.PI / 4)
  } else if (child) {
    body.box(0, 0.42, 0.25, 0.09, 0.09, 0.05, amber, Math.PI / 4)
    body.quad([-0.1, 0.42, -0.2], [0.1, 0.42, -0.2], [0.2, 0.02, -0.42], [-0.02, -0.02, -0.4], '#e0703c')
  } else {
    // Scales of bronze across the chest.
    for (let row = 0; row < 3; row++) for (let i = -1; i <= 1; i++) body.box(i * 0.13, 0.17 + row * 0.095, 0.25 - 0.05 * Math.abs(i) + row * 0.01, 0.12, 0.085, 0.05, (row + i) % 2 ? gilt : '#d18f35')
    for (let i = -2; i <= 2; i++) body.tri([i * 0.09 - 0.04, 0.86, 0.24 - 0.02 * i * i], [i * 0.09 + 0.04, 0.86, 0.24 - 0.02 * i * i], [i * 0.14, 1.1 - 0.035 * i * i, 0.22], gilt)
    body.blob(0, 0.86, 0.245, 0.06, 0.06, 0.04, 7, amber, even)
  }
  const cuff = look === 'guard' || look === 'weaver' ? gilt : trim
  arm.column(0, -0.36, 0.02, look === 'weaver' ? 0.15 : 0.11, 0.08, 0.38, 7, robe)
  arm.column(0, -0.38, 0.02, look === 'weaver' ? 0.155 : 0.115, 0.115, 0.05, 7, cuff)
  arm.column(0, -0.5, 0.03, 0.06, 0.06, 0.13, 6, skin)
  leg.column(0, -0.56, 0, 0.085, short ? 0.13 : 0.11, 0.42, 7, short ? trim === gilt && child ? '#f0d9ae' : '#1f3f48' : skin)
  leg.box(0, -0.575, 0.05, 0.14, 0.07, 0.27, look === 'guard' ? gilt : '#6d3f28')
  return { body: body.geometry(), distant: distant.geometry(), arm: arm.geometry(), leg: leg.geometry() }
}

// A crooked stick with a piece of amber in its bend.
export function cane() {
  const b = new Batch()
  b.column(0, -0.8, 0, 0.035, 0.045, 1.45, 6, '#7d4a2b')
  b.column(0, 0.65, 0, 0.045, 0.04, 0.2, 6, '#7d4a2b', 0, 0.12)
  b.blob(0, 0.9, 0.13, 0.08, 0.1, 0.08, 7, amber, () => 0.5)
  return b.geometry()
}

export function sunSpear() {
  const b = new Batch()
  b.column(0, -0.85, 0, 0.04, 0.04, 2.3, 7, '#7d4a2b')
  for (const y of [-0.85, 0.2, 1.3]) b.column(0, y, 0, 0.06, 0.06, 0.09, 7, gilt)
  // A leaf-shaped blade with a crescent below it.
  for (const s of [-1, 1]) {
    b.tri([0, 1.42, 0.03 * s], [0.13, 1.68, 0], [0, 2.1, 0], '#e6ecef')
    b.tri([0, 1.42, 0.03 * s], [-0.13, 1.68, 0], [0, 2.1, 0], '#cfd8dc')
    b.box(s * 0.13, 1.42, 0, 0.2, 0.06, 0.05, gilt, s * 0.6)
  }
  return b.geometry()
}

// A dromedary, walking towards +Z. Legs swing from the shoulder and hang from the origin.
export function camelModel() {
  const body = new Batch(), leg = new Batch(), half = () => 0.5, coat = '#cf9a5f', pale = '#e2b57d'
  body.blob(0, 1.6, 0, 0.5, 0.52, 1.02, 11, coat, half)
  body.blob(0, 2.12, -0.06, 0.34, 0.5, 0.46, 10, pale, half)
  body.column(0, 1.5, 0.78, 0.3, 0.17, 0.5, 9, coat, 0, 0.52)
  body.column(0, 1.94, 1.26, 0.17, 0.13, 0.78, 9, coat, 0, 0.12)
  body.blob(0, 2.78, 1.52, 0.17, 0.18, 0.36, 9, pale, half)
  body.blob(0, 2.7, 1.82, 0.13, 0.12, 0.16, 8, pale, half)
  body.column(0, 1.7, -0.98, 0.05, 0.03, -0.7, 5, coat, 0, -0.1)
  for (const s of [-1, 1]) {
    body.column(s * 0.13, 2.9, 1.34, 0.06, 0, 0.18, 5, coat, s * 0.05)
    body.box(s * 0.15, 2.82, 1.62, 0.04, 0.06, 0.07, dark)
    // Saddle bags, with a rolled carpet and jars on top.
    body.box(s * 0.56, 1.52, -0.02, 0.24, 0.6, 0.78, '#b03f3a')
    body.box(s * 0.69, 1.52, -0.02, 0.04, 0.4, 0.5, gilt)
    body.box(s * 0.72, 1.52, -0.02, 0.03, 0.22, 0.3, '#2f8f93')
    for (const z of [-0.36, -0.02, 0.32]) body.column(s * 0.62, 1.22, z, 0.05, 0.02, -0.16, 5, gilt)
  }
  const ring = (t: number, r: number, z: number): Point => [r * Math.sin(t), 1.62 + r * 0.98 * Math.cos(t), z]
  for (let i = -4; i < 4; i++) body.quad(ring(i * 0.36, 0.55, -0.42), ring((i + 1) * 0.36, 0.55, -0.42), ring((i + 1) * 0.36, 0.55, 0.36), ring(i * 0.36, 0.55, 0.36), i % 2 ? '#c4553c' : '#f0d3a0')
  body.box(0, 2.24, -0.52, 0.94, 0.22, 0.22, '#2f8f93')
  body.box(0, 2.24, 0.42, 0.8, 0.2, 0.2, '#d98f3a')
  body.box(0, 2.62, 1.56, 0.36, 0.05, 0.06, '#b03f3a')
  leg.column(0, -0.7, 0, 0.1, 0.17, 0.74, 7, coat)
  leg.column(0, -1.42, 0, 0.075, 0.09, 0.74, 7, pale)
  leg.column(0, -1.46, 0.03, 0.15, 0.1, 0.1, 7, '#a9764a')
  const shadow = new Batch()
  shadow.column(0, 0, 0, 1, 1, 0.001, 14, '#4a2a18')
  return { body: body.geometry(), leg: leg.geometry(), shadow: shadow.geometry() }
}
export const camelLegs = [[-0.27, 0.62, 0], [0.27, 0.62, 0.5], [-0.27, -0.62, 0.25], [0.27, -0.62, 0.75]].map(([x, z, phase]) => ({ x, z, phase: phase * tau }))
