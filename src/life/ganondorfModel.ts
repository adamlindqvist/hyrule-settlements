import { Batch } from '../world/geometry.ts'

const iron = '#26333e'
const edge = '#526371'
const gold = '#ffbc32'
const leather = '#79391e'
const hide = '#40232a'
const skin = '#91823d'
const hair = '#c02c14'
const linen = '#e7d4b8'

function jewel(b: Batch, y: number, z: number, size: number) {
  b.box(0, y, z, size, size, 0.036, gold, Math.PI / 4)
  b.box(0, y, z + 0.023, size * 0.63, size * 0.63, 0.025, '#2ebdf8', Math.PI / 4)
}

function head() {
  const b = new Batch()
  b.column(0, -0.22, 0.071, 0.158, 0.266, 0.158, 10, skin)
  b.column(0, -0.062, 0.04, 0.286, 0.297, 0.263, 10, skin)
  b.column(0, -0.134, -0.095, 0.231, 0.326, 0.337, 10, '#8a2016')
  b.column(0, 0.156, -0.013, 0.323, 0.243, 0.135, 10, hair, 0, -0.083)
  // Layer the swept locks over a solid hairline, including the back of the head.
  for (let i = -3; i <= 3; i++) {
    const fall = Math.abs(i) * 0.038
    b.column(
      i * 0.076,
      0.19 - fall,
      0.159 - fall,
      0.095,
      0,
      0.287 - fall,
      5,
      i % 2 ? '#f14616' : '#db3012',
      i * 0.025,
      -0.303,
    )
    b.column(i * 0.076, 0.16 - fall, -0.161, 0.108, 0, 0.241 - fall, 5, hair, i * 0.021, -0.269)
  }
  for (const s of [-1, 1]) {
    b.column(s * 0.26, -0.081, 0, 0.076, 0, 0.205, 5, skin, s * 0.165, -0.094)
    b.column(s * 0.315, -0.112, 0.025, 0.027, 0.034, 0.084, 6, gold)
    b.box(s * 0.226, 0.081, 0.197, 0.074, 0.245, 0.08, hair, -s * 0.19, s * 0.64)
    b.box(s * 0.123, 0.005, 0.3, 0.143, 0.066, 0.038, '#28161d', s * 0.23, s * 0.39)
    b.box(s * 0.117, 0.007, 0.321, 0.081, 0.037, 0.024, '#ffd759', s * 0.23, s * 0.39)
    b.box(s * 0.129, 0.066, 0.308, 0.208, 0.052, 0.043, '#8a2016', s * 0.4, s * 0.39)
    b.box(s * 0.148, 0.166, 0.293, 0.23, 0.036, 0.04, gold, s * 0.22, s * 0.49)
  }
  b.column(0, -0.102, 0.344, 0.061, 0.036, 0.178, 5, '#ab9449', 0, -0.046)
  b.box(0, -0.147, 0.289, 0.167, 0.024, 0.025, '#392021', 0.07)
  jewel(b, 0.151, 0.337, 0.127)
  return b.geometry()
}

function torso() {
  const b = new Batch()
  b.column(0, -0.092, 0, 0.313, 0.232, 0.234, 9, leather)
  b.column(0, 0.084, 0, 0.225, 0.351, 0.423, 10, hide)
  b.column(0, 0.323, 0, 0.302, 0.368, 0.175, 10, leather)
  b.column(0, 0.464, 0, 0.391, 0.273, 0.138, 10, iron)
  b.column(0, 0.56, 0, 0.321, 0.303, 0.049, 10, edge)
  b.column(0, 0.047, 0, 0.279, 0.275, 0.102, 10, iron)
  for (const s of [-1, 1]) {
    for (const [i, color] of [linen, '#26738a', gold].entries()) {
      b.box(s * 0.129, 0.314 + i * 0.065, 0.279 + i * 0.016, 0.32, 0.045, 0.043, color, s * 0.49, s * 0.37)
    }
    b.box(s * 0.126, 0.093, 0.251, 0.159, 0.04, 0.04, gold, s * 0.14, s * 0.49)
    b.box(s * 0.135, 0.326, -0.26, 0.092, 0.526, 0.067, leather, -s * 0.65)
  }
  jewel(b, 0.461, 0.354, 0.143)
  jewel(b, 0.091, 0.287, 0.108)
  return b.geometry()
}

function arm() {
  const b = new Batch()
  b.column(0, -0.508, 0, 0.109, 0.138, 0.533, 8, hide)
  b.column(0, -0.081, 0, 0.208, 0.217, 0.043, 8, gold)
  b.column(0, -0.04, 0, 0.221, 0.181, 0.134, 8, iron)
  b.column(0, 0.093, 0, 0.181, 0.082, 0.067, 8, edge)
  for (const s of [-1, 1]) b.box(s * 0.094, 0.031, 0.175, 0.066, 0.066, 0.037, gold, Math.PI / 4, s * 0.48)
  b.column(0, -0.499, 0, 0.124, 0.157, 0.244, 8, linen)
  for (const y of [-0.492, -0.329, -0.28])
    b.column(0, y, 0, 0.157, 0.157, 0.032, 8, y === -0.329 ? '#247181' : iron)
  b.box(0, -0.548, 0.025, 0.204, 0.17, 0.202, skin)
  b.box(0, -0.529, 0.127, 0.179, 0.076, 0.04, iron)
  b.box(0, -0.53, 0.152, 0.051, 0.051, 0.012, gold, Math.PI / 4)
  return b.geometry()
}

function leg() {
  const b = new Batch()
  b.column(0, -0.33, 0, 0.124, 0.147, 0.363, 8, hide)
  b.column(0, -0.567, 0, 0.105, 0.129, 0.288, 8, linen)
  for (const y of [-0.525, -0.435]) b.box(0, y, 0.102, 0.183, 0.032, 0.036, leather, -0.33)
  b.column(0, -0.39, 0, 0.138, 0.161, 0.141, 8, iron)
  b.box(0, -0.323, 0.145, 0.064, 0.064, 0.03, gold, Math.PI / 4)
  b.column(0, -0.681, 0.075, 0.164, 0.135, 0.129, 8, leather, 0, -0.048)
  b.box(0, -0.666, 0.087, 0.248, 0.051, 0.334, hide)
  return b.geometry()
}

export function ganondorfModel() {
  return { head: head(), torso: torso(), arm: arm(), leg: leg() }
}
