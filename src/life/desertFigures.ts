import { Batch, tau, type Point } from '../world/geometry.ts'

// The people of the desert are all women: tall and strong, in loose pleated trousers, a wide woven sash
// and a drape over one shoulder. High red ponytails and gold bands stand out even at map scale.
// Each trade has colours and gear of its own, so that they can be told apart from a distance.
export const looks = {
  herder: { tall: 1, wide: 0.9, wrap: '#fff2db', drape: '#cf552d', cloth: '#fff4de', pleat: '#ead5bf', skin: '#ad6338', hair: '#f03525' },
  merchant: { tall: 0.97, wide: 1.02, wrap: '#b72245', drape: '#196b89', cloth: '#239dd1', pleat: '#1c82b4', skin: '#94522f', hair: '#e92432' },
  weaver: { tall: 1.04, wide: 0.84, wrap: '#deeee1', drape: '#898842', cloth: '#f4f2dc', pleat: '#d6d9bb', skin: '#894826', hair: '#d5241c' },
  elder: { tall: 0.91, wide: 0.88, wrap: '#53335f', drape: '#446233', cloth: '#ead9f7', pleat: '#bf9fdb', skin: '#844325', hair: '#c1223d' },
  child: { tall: 0.55, wide: 0.68, wrap: '#ffdbcf', drape: '#d74b40', cloth: '#ffceb9', pleat: '#e89694', skin: '#b86b3f', hair: '#f33231' },
  guard: { tall: 1.1, wide: 0.97, wrap: '#183936', drape: '#166556', cloth: '#233643', pleat: '#182735', skin: '#924520', hair: '#da1626' },
}
export type Look = keyof typeof looks
export const lookNames = Object.keys(looks) as Look[]
// How far the hip is above the ground.
export const hip = 0.95
const gilt = '#ffcb52', bronze = '#d18f35', amber = '#ff9a24', dark = '#2b1c24', leather = '#6d3f28'

// Cloth in folds: every other face is a shade darker. Each ring is a height and a radius.
function folds(b: Batch, rings: [number, number][], n: number, light: string, shade: string) {
  const at = (i: number, [y, r]: [number, number]): Point => [r * Math.sin(i * tau / n), y, r * Math.cos(i * tau / n)]
  for (let k = 1; k < rings.length; k++) for (let i = 0; i < n; i++)
    b.quad(at(i, rings[k - 1]), at(i + 1, rings[k - 1]), at(i + 1, rings[k]), at(i, rings[k]), i % 2 ? shade : light)
}

export function desertPeople(look: Look) {
  const { wrap, drape, cloth, pleat, skin, hair } = looks[look], child = look === 'child', guard = look === 'guard'
  const body = new Batch(), distant = new Batch(), arm = new Batch(), leg = new Batch(), even = () => 0.5
  // Children have larger heads for their size.
  const r = child ? 0.245 : 0.178, crown = child ? 0.93 : 0.87
  // The distant figure keeps the outline, with fewer sides and none of the details.
  for (const [b, n] of [[body, 10], [distant, 6]] as const) {
    b.column(0, -0.2, 0, 0.21, 0.245, 0.2, n, cloth)
    b.column(0, -0.02, 0, 0.25, 0.198, 0.095, n, drape)
    b.column(0, 0.075, 0, 0.202, 0.19, 0.025, n, gilt)
    b.column(0, 0.1, 0, 0.185, 0.157, 0.11, n, child || guard ? wrap : skin)
    b.column(0, 0.21, 0, 0.165, child ? 0.2 : 0.235, 0.1, n, wrap)
    b.column(0, 0.31, 0, child ? 0.2 : 0.235, 0.24, 0.09, n, wrap)
    b.column(0, 0.4, 0, 0.24, 0.09, 0.085, n, skin)
    b.column(0, 0.46, 0, 0.072, 0.068, 0.12, n, skin)
    b.column(0, 0.525, 0.025, r * 0.5, r * 0.97, 0.135, n, skin)
    b.column(0, 0.66, 0.02, r, r * 0.94, 0.14, n, skin)
    b.column(0, 0.74, -0.025, r * 1.1, r * 1.02, 0.08, n, hair)
    b.column(0, 0.82, -0.025, r * 1.02, r * 0.4, crown - 0.82, n, hair)
    b.column(0, 0.56, -0.07, r * 0.75, r * 0.95, 0.2, n, hair)
    // Crossed panels follow the flared top.
    for (const s of [-1, 1]) {
      b.quad([s * 0.2, 0.425, 0.13], [s * 0.115, 0.45, 0.17], [-s * 0.1, 0.31, 0.23], [0, 0.28, 0.24], drape)
      b.quad([0, 0.28, 0.24], [-s * 0.1, 0.31, 0.23], [-s * 0.15, 0.21, 0.09], [-s * 0.06, 0.21, 0.165], drape)
    }
    // A swept fringe, with a gold circlet below the hair tie.
    b.column(0, 0.79, -0.025, r * 1.12, r * 1.1, 0.028, n, gilt)
    b.column(-r * 0.82, 0.65, 0.1, 0.009, r * 0.55, 0.17, n, hair, r * 0.45, 0.025)
    if (child) {
      for (const s of [-1, 1]) {
        b.column(s * 0.24, 0.8, -0.05, 0.065, 0.065, 0.07, n, gilt, s * 0.035)
        b.blob(s * 0.31, 0.88, -0.06, 0.105, 0.115, 0.105, n, hair, even)
      }
    } else if (look === 'weaver' || look === 'elder') {
      const high = look === 'elder'
      b.column(0, 0.84, -0.07, 0.11, 0.125, 0.075, n, gilt)
      b.blob(0, high ? 1.035 : 0.98, -0.085, 0.158, high ? 0.21 : 0.135, 0.16, n, hair, even)
      b.column(0, 0.96, -0.085, 0.163, 0.167, 0.033, n, drape)
    } else {
      // The guard's long plume curls to one side. The herder wears a shorter tail.
      const length = guard ? 1.45 : look === 'herder' ? 0.65 : 1
      b.column(0, 0.82, -0.09, 0.095, 0.1, 0.16, n, hair, 0, -0.065)
      b.column(0, 0.87, -0.113, 0.105, 0.11, 0.06, n, gilt, 0, -0.025)
      b.blob(0, 0.99, -0.21, 0.16, 0.145, 0.19, n, hair, even)
      const tail = [[0, -0.26, 0.13], [0.12, -0.35, 0.17], [0.32, -0.39, 0.145],
        [0.5, -0.42, 0.105], [0.65, -0.44, 0.14], [0.82, -0.45, 0.095], [0.95, -0.52, 0.004]]
      const sweep = (t: number) => guard ? -0.47 * Math.sin(t * 2.2) + 0.07 * Math.sin(t * tau * 2) : 0
      for (let i = 1; i < tail.length; i++) {
        const [prev, back, wide] = tail[i - 1], [t, z, radius] = tail[i]
        b.column(sweep(t), 1 - t * length, z, radius, wide, (t - prev) * length, n, hair, sweep(prev) - sweep(t), back - z)
      }
      b.column(sweep(0.5), 1 - 0.5 * length, -0.42, 0.114, 0.124, 0.04, n, gilt)
    }
    if (look === 'herder') {
      // A scarf against the sand, loose around the neck, and a band around the head.
      b.column(0, 0.4, 0, 0.27, 0.16, 0.13, n, drape)
      b.column(0, 0.75, -0.015, 0.205, 0.205, 0.045, n, drape)
    } else if (look === 'merchant') {
      // Blue side panels edged in gold.
      for (const s of [-1, 1]) {
        b.quad([s * 0.24, 0, 0], [s * 0.14, 0, 0.21], [s * 0.2, -0.56, 0.23], [s * 0.36, -0.48, 0], drape)
        b.quad([s * 0.14, 0, 0.21], [s * 0.12, 0, 0.22], [s * 0.18, -0.56, 0.24], [s * 0.2, -0.56, 0.23], gilt)
      }
    } else if (look === 'elder') b.column(0, 0.16, -0.02, 0.35, 0.13, 0.33, n, drape)
    else if (guard) {
      // Bronze over the chest and shoulders, and a short cape.
      b.column(0, 0.2, 0, 0.2, 0.275, 0.18, n, bronze)
      for (const s of [-1, 1]) b.column(s * 0.29, 0.34, 0, 0.17, 0.09, 0.14, 7, gilt)
      b.column(0, 0.76, -0.015, 0.205, 0.205, 0.05, n, gilt)
      b.quad([-0.22, 0.43, -0.2], [0.22, 0.43, -0.2], [0.29, -0.3, -0.34], [-0.29, -0.3, -0.34], drape)
    }
  }
  const face = r + 0.012, eye = child ? 0.09 : 0.068
  for (const s of [-1, 1]) {
    body.box(s * eye, 0.68, face, 0.045, child ? 0.07 : 0.045, 0.03, dark)
    // Long lashes that sweep out past the eye, under a thin, arched brow.
    body.box(s * (eye + 0.012), child ? 0.72 : 0.708, face + 0.004, 0.062, 0.013, 0.03, dark, s * 0.08)
    body.box(s * (eye + 0.004), child ? 0.77 : 0.752, face, 0.058, 0.011, 0.03, hair, s * -0.2)
    body.box(s * eye, 0.674, face + 0.015, 0.018, 0.021, 0.006, gilt)
    if (!child) {
      body.blob(s * 0.167, 0.65, 0.045, 0.045, 0.055, 0.04, 6, skin, even)
      body.box(s * 0.198, 0.634, 0.075, 0.035, 0.035, 0.035, gilt, tau / 8)
      // Open hoops hang just below the ears.
      const hoop = (i: number, radius: number): Point => [
        s * (0.2 + radius * Math.cos(i * tau / 10)), 0.575 + radius * Math.sin(i * tau / 10), 0.08]
      for (let i = 0; i < 10; i++) body.quad(hoop(i, 0.04), hoop(i, 0.059), hoop(i + 1, 0.059), hoop(i + 1, 0.04), gilt)
    }
  }
  body.box(0, 0.582, face - 0.03, child ? 0.07 : 0.062, child ? 0.016 : 0.026, 0.03, child ? '#8a4436' : '#a63d5c')
  body.box(0, 0.637, face + 0.006, 0.024, 0.045, 0.03, skin)
  // A zigzag woven into the sash, with two loose ends at the hip.
  const teeth = 14, edge = (k: number, y: number, r: number): Point => [r * Math.sin(k * tau / teeth), y, r * Math.cos(k * tau / teeth)]
  for (let i = 0; i < teeth; i++) {
    body.tri(edge(i, 0.065, 0.213), edge(i + 1, 0.065, 0.213), edge(i + 0.5, -0.025, 0.26), gilt)
    body.tri(edge(i + 0.25, 0.052, 0.226), edge(i + 0.75, 0.052, 0.226), edge(i + 0.5, 0.01, 0.248), wrap)
  }
  body.box(0, 0.025, 0.24, 0.105, 0.105, 0.045, gilt, tau / 8)
  body.box(0, 0.025, 0.267, 0.065, 0.065, 0.02, '#b01834', tau / 8)
  body.box(0.14, -0.17, 0.25, 0.1, 0.36, 0.03, drape, 0.07)
  body.box(0.22, -0.12, 0.2, 0.08, 0.27, 0.03, wrap, 0.12, 0.6)
  body.box(0.128, -0.34, 0.25, 0.1, 0.04, 0.036, amber, 0.07)
  // A piece of amber holds the drape at the shoulder.
  if (!guard) {
    body.column(-0.14, 0.4, 0.17, 0.05, 0.05, 0.04, 8, gilt)
    body.blob(-0.14, 0.43, 0.2, 0.045, 0.045, 0.035, 7, amber, even)
  }
  if (look === 'herder') {
    body.quad([-0.02, 0.46, -0.2], [0.14, 0.46, -0.2], [0.2, 0.08, -0.36], [0.04, 0.02, -0.37], '#3ba5a2')
    body.blob(-0.27, -0.06, 0.1, 0.08, 0.12, 0.08, 7, leather, even)
  } else if (look === 'merchant') {
    body.blob(-0.25, -0.08, 0.2, 0.08, 0.1, 0.07, 7, leather, even)
    for (let i = -2; i <= 2; i++) body.column(i * 0.06, 0.34 - 0.07 * (1 - i * i / 4), 0.27 - 0.012 * i * i, 0.03, 0.03, 0.025, 7, gilt)
  } else if (look === 'weaver') {
    // A shuttle in the hair, and skeins of yarn at the belt.
    body.box(0, 0.9, -0.1, 0.44, 0.035, 0.035, bronze, 0.3)
    for (const [i, c] of ['#d9688a', '#3ba5a2', gilt].entries()) body.blob(-0.24 + i * 0.03, -0.1, 0.02 + i * 0.09, 0.05, 0.085, 0.05, 6, c, even)
  } else if (look === 'elder') {
    for (let i = 0; i < teeth; i++) body.tri(edge(i, 0.17, 0.355), edge(i + 1, 0.17, 0.355), edge(i + 0.5, 0.28, 0.285), i % 2 ? gilt : '#a9bfae')
  } else if (guard) {
    for (let row = 0; row < 2; row++) for (let i = -1; i <= 1; i++) body.box(i * 0.12, 0.24 + row * 0.09, 0.235 - 0.04 * Math.abs(i) + row * 0.02, 0.11, 0.08, 0.04, (row + i) % 2 ? gilt : '#e0a63c')
    // A rising sun on the brow.
    for (let i = -2; i <= 2; i++) body.tri([i * 0.065 - 0.03, 0.8, 0.19 - 0.014 * i * i], [i * 0.065 + 0.03, 0.8, 0.19 - 0.014 * i * i], [i * 0.1, 0.97 - 0.028 * i * i, 0.18], gilt)
    body.blob(0, 0.79, 0.195, 0.045, 0.045, 0.035, 7, amber, even)
  }
  // Bare, strong arms with a ring above the elbow and cloth wound around the wrist.
  arm.blob(0, -0.02, 0, 0.092, 0.085, 0.095, 8, skin, even)
  arm.column(0, -0.22, 0.01, 0.058, 0.08, 0.2, 7, skin)
  arm.column(0, -0.15, 0.01, 0.078, 0.083, 0.04, 7, gilt)
  arm.column(0, -0.48, 0.025, 0.046, 0.064, 0.28, 7, skin)
  arm.column(0, -0.47, 0.025, 0.057, 0.07, 0.15, 7, guard ? bronze : drape)
  arm.column(0, -0.57, 0.03, 0.045, 0.053, 0.11, 6, skin)
  // Wide trousers, gathered below the knee.
  folds(leg, [[-0.68, 0.07], [-0.61, 0.145], [-0.46, 0.18], [-0.24, 0.165], [-0.06, 0.135], [0.03, 0.09]], 12, cloth, pleat)
  // Diamonds wrap around each leg and move with the fabric.
  for (let i = 0; i < 6; i++) {
    const angle = i * tau / 6
    const stitch = (a: number, y: number, radius: number): Point => [radius * Math.sin(angle + a), y, radius * Math.cos(angle + a)]
    const dye = guard || look === 'merchant' ? gilt : drape
    leg.quad(stitch(-0.4, -0.39, 0.195), stitch(0, -0.515, 0.18), stitch(0.4, -0.39, 0.195), stitch(0, -0.265, 0.18), dye)
    leg.quad(stitch(-0.18, -0.39, 0.196), stitch(0, -0.447, 0.197), stitch(0.18, -0.39, 0.196), stitch(0, -0.333, 0.197), cloth)
  }
  leg.column(0, -0.735, 0, 0.074, 0.08, 0.028, 8, gilt)
  leg.column(0, -0.71, 0, 0.078, 0.078, 0.05, 8, guard ? gilt : drape)
  leg.column(0, 0.05 - hip, 0, 0.048, 0.068, 0.22, 7, guard ? bronze : skin)
  leg.box(0, 0.03 - hip, 0.045, 0.125, 0.055, 0.25, leather)
  leg.box(0, 0.068 - hip, 0.085, 0.13, 0.03, 0.05, guard ? gilt : drape)
  // The same limbs from afar: the outline and the largest fields of colour.
  const farArm = new Batch(), farLeg = new Batch()
  farArm.column(0, -0.24, 0.01, 0.062, 0.09, 0.3, 5, skin)
  farArm.column(0, -0.47, 0.025, 0.057, 0.068, 0.24, 5, guard ? bronze : drape)
  farArm.column(0, -0.57, 0.03, 0.045, 0.053, 0.11, 5, skin)
  folds(farLeg, [[-0.71, 0.075], [-0.5, 0.18], [-0.2, 0.165], [0.03, 0.09]], 6, cloth, pleat)
  farLeg.column(0, 0.05 - hip, 0, 0.05, 0.068, 0.24, 5, guard ? bronze : skin)
  farLeg.box(0, 0.035 - hip, 0.045, 0.125, 0.065, 0.25, leather)
  return {
    body: body.geometry(), distant: distant.geometry(), arm: arm.geometry(), leg: leg.geometry(),
    distantArm: farArm.geometry(), distantLeg: farLeg.geometry(),
  }
}

// A crooked stick with a piece of amber in its bend.
export function cane() {
  const b = new Batch()
  b.column(0, -1.08, 0, 0.035, 0.045, 1.73, 6, '#7d4a2b')
  b.column(0, 0.65, 0, 0.045, 0.04, 0.2, 6, '#7d4a2b', 0, 0.12)
  b.blob(0, 0.9, 0.13, 0.08, 0.1, 0.08, 7, amber, () => 0.5)
  return b.geometry()
}

// A woven basket that hangs from the hand by its handle, with the day's purchases on top.
export function basket() {
  const b = new Batch(), n = 9, even = () => 0.5
  b.column(0, -0.46, 0, 0.13, 0.185, 0.2, n, '#b98046')
  b.column(0, -0.37, 0, 0.17, 0.18, 0.04, n, '#a83235')
  b.column(0, -0.27, 0, 0.195, 0.195, 0.035, n, '#8a5632')
  for (let i = 0; i < 6; i++) {
    const at = (k: number, z: number): Point => [0.18 * Math.cos(k * Math.PI / 6), -0.25 + 0.26 * Math.sin(k * Math.PI / 6), z]
    for (const z of [-0.022, 0.022]) b.quad(at(i, z), at(i + 1, z), [at(i + 1, z)[0] * 0.86, at(i + 1, z)[1] - 0.025, z], [at(i, z)[0] * 0.86, at(i, z)[1] - 0.025, z], '#8a5632')
    b.quad(at(i, -0.022), at(i, 0.022), at(i + 1, 0.022), at(i + 1, -0.022), '#b98046')
  }
  // Oranges, dates and a roll of cloth.
  for (const [x, z, c] of [[-0.07, 0.07, '#f0892c'], [0.03, 0.1, '#e8b52c'], [-0.1, -0.05, '#8c3b2a']] as const) b.blob(x, -0.22, z, 0.07, 0.07, 0.07, 6, c, even)
  b.box(0.08, -0.2, -0.05, 0.09, 0.11, 0.2, '#239dd1')
  return b.geometry()
}

export function sunSpear() {
  const b = new Batch()
  b.column(0, -1.06, 0, 0.04, 0.04, 2.51, 7, '#7d4a2b')
  for (const y of [-1.06, 0.2, 1.3]) b.column(0, y, 0, 0.06, 0.06, 0.09, 7, gilt)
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
