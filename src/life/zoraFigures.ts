import { Batch } from '../world/geometry.ts'

const blue = '#147bc4', sky = '#44d6f1', pearl = '#effffc', gold = '#ffbf40'

export function residents(armed = false) {
  const body = new Batch(), arm = new Batch(), leg = new Batch(), trail = new Batch()
  body.column(0, -0.07, 0, 0.21, 0.24, 0.54, 8, sky)
  body.column(0, -0.1, 0, 0.29, 0.2, 0.23, 8, blue)
  body.column(0, 0.08, 0, 0.24, 0.24, 0.075, 8, gold)
  body.column(0, 0.39, 0, 0.27, 0.31, 0.1, 8, gold)
  body.column(0, 0.48, 0.04, 0.18, 0.31, 0.25, 9, pearl)
  body.column(0, 0.73, 0.04, 0.31, 0.28, 0.18, 9, pearl)
  body.column(0, 0.82, -0.03, 0.36, 0.29, 0.19, 9, blue, 0, -0.08)
  body.column(0, 1.01, -0.11, 0.29, 0, 0.16, 9, sky, 0, -0.48)
  body.column(0, 0.93, -0.26, 0.19, 0.07, -0.62, 7, blue, 0, -0.41)
  body.box(0, 0.89, 0.325, 0.11, 0.11, 0.048, gold, Math.PI / 4)
  for (const s of [-1, 1]) {
    body.box(s * 0.119, 0.715, 0.31, 0.062, 0.105, 0.048, '#112558')
    body.tri([s * 0.24, 0.64, 0], [s * 0.28, 0.86, 0], [s * 0.56, 1.02, -0.26], sky)
    body.tri([s * 0.24, 0.64, 0], [s * 0.56, 1.02, -0.26], [s * 0.44, 0.69, -0.22], blue)
    body.tri([0, 0.43, -0.59], [s * 0.22, 0.24, -0.76], [0, 0.31, -0.69], sky)
    trail.quad([s * 0.21, 0, 0], [s * 0.29, 0, 0.05],
      [s * 0.73, 0, -1.35], [s * 0.56, 0, -1.08], '#c6ffff')
  }
  arm.column(0, -0.5, 0.05, 0.064, 0.088, 0.53, 6, blue, 0, -0.05)
  arm.column(0, -0.42, 0.04, 0.087, 0.087, 0.06, 6, gold)
  leg.column(0, -0.57, 0, 0.072, 0.11, 0.58, 6, blue)
  leg.box(0, -0.56, 0.07, 0.16, 0.11, 0.28, sky)
  if (armed) {
    // Layered gold shoulder guards, pearl breastplate and a coral crest.
    for (const side of [-1, 1]) {
      body.column(side * 0.3, 0.29, 0, 0.18, 0.14, 0.16, 7, gold)
      body.column(side * 0.3, 0.45, 0, 0.14, 0, 0.095, 7, pearl)
    }
    body.column(0, 0.15, 0, 0.24, 0.28, 0.22, 8, '#22437a')
    body.box(0, 0.28, 0.26, 0.19, 0.19, 0.06, gold, Math.PI / 4)
    body.box(0, 0.28, 0.30, 0.105, 0.105, 0.04, sky, Math.PI / 4)
    body.column(0, 0.84, -0.035, 0.375, 0.35, 0.09, 9, gold, 0, -0.035)
    body.column(0, 0.93, -0.07, 0.34, 0.15, 0.21, 9, '#1b4876', 0, -0.08)
    body.column(0, 1.14, -0.15, 0.16, 0.1, 0.21, 7, '#ff7154', 0, -0.18)
    body.column(0, 1.35, -0.33, 0.1, 0, -0.12, 7, '#ffac62', 0, -0.45)
  }
  return { body: body.geometry(), arm: arm.geometry(), leg: leg.geometry(), trail: trail.geometry() }
}

export function spear() {
  const b = new Batch()
  b.column(0, -0.87, 0, 0.046, 0.046, 2.3, 7, '#163056')
  for (const y of [-0.88, 0.26, 1.21, 1.37])
    b.column(0, y, 0, 0.067, 0.067, 0.1, 7, gold)
  b.column(0, 1.45, 0, 0.06, 0.177, 0.2, 5, '#34dce7')
  b.column(0, 1.65, 0, 0.177, 0, 0.53, 5, pearl)
  for (const side of [-1, 1]) {
    b.column(0, 1.31, 0, 0.06, 0.052, 0.19, 6, gold, 0.21 * side)
    b.column(0.21 * side, 1.5, 0, 0.052, 0, 0.32, 6, sky, 0.05 * side)
  }
  return b.geometry()
}
