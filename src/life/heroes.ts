import { Batch, type Point } from '../world/geometry.ts'

const gold = '#ffcb47'
const blond = '#ffbf38'
const honey = '#d78a1b'
const leather = '#754021'
const green = '#528425'
const dress = '#b41c77'
const silver = '#d3dfed'

function portrait(b: Batch, zelda: boolean) {
  const skin = zelda ? '#ffcfad' : '#ffc184'
  b.column(0, 0.45, 0, 0.13, 0.14, 0.13, 8, skin)
  b.column(0, 0.51, 0.025, 0.164, 0.29, 0.14, 10, skin)
  b.column(0, 0.65, 0.025, 0.29, 0.292, 0.26, 10, skin)
  b.column(0, 0.89, 0, 0.321, 0.205, 0.144, 10, blond)
  b.column(0, 0.59, -0.126, 0.2, 0.273, 0.35, 9, honey)
  for (const s of [-1, 1]) {
    b.column(s * 0.254, 0.64, 0.02, 0.081, 0, 0.187, 5, skin, s * 0.22, -0.085)
    b.box(s * 0.115, 0.721, 0.299, 0.069, 0.096, 0.022, '#39212b')
    b.box(s * 0.115, 0.71, 0.313, 0.052, 0.064, 0.012, zelda ? '#00976e' : '#2469a7')
    b.box(s * 0.105, 0.744, 0.323, 0.023, 0.023, 0.009, 'white')
    b.box(s * 0.12, 0.8, 0.305, 0.102, 0.023, 0.02, honey, s * 0.16)
    b.column(s * 0.24, 0.58, 0.175, 0.03, 0.104, 0.364, 6, blond, -s * 0.024)
  }
  b.box(0, 0.592, 0.259, 0.072, 0.018, 0.025, '#b75a4c')
}

export function link(b: Batch) {
  portrait(b, false)
  b.column(0, -0.103, 0, 0.327, 0.199, 0.248, 9, green)
  b.column(0, 0.135, 0, 0.207, 0.26, 0.313, 9, green)
  b.box(0, 0.29, 0.227, 0.074, 0.46, 0.052, leather, -0.88)
  b.column(0, 0.093, 0, 0.249, 0.239, 0.088, 9, leather)
  b.box(0, 0.14, 0.245, 0.119, 0.091, 0.038, gold)
  for (const s of [-1, 1]) {
    b.column(0.082 * s, 0.804, 0.325, 0.002, 0.132, 0.154, 5, blond, s * 0.03, -0.1)
    b.column(s * 0.227, 0.89, 0.122, 0.115, 0, 0.04, 5, blond, s * 0.182, 0.028)
  }
  // Fold the pointed cap back over the shield.
  b.column(0, 0.914, -0.06, 0.366, 0.256, 0.247, 9, green, 0, -0.162)
  b.column(0, 0.799, -0.423, 0.193, 0.256, 0.362, 9, green, 0, 0.201)
  b.column(-0.15, 0.56, -0.681, 0.006, 0.193, 0.239, 9, '#426e20', 0.15, 0.258)
  const rim = [[0, 0.545], [0.373, 0.38], [0.29, -0.088], [0, -0.34], [-0.29, -0.088], [-0.373, 0.38]]
  function point(i: number, scale: number, z: number): Point {
    const [x, y] = rim[i % rim.length]
    return [x * scale, 0.1 + (y - 0.1) * scale, z]
  }
  for (let i = 0; i < rim.length; i++) {
    b.quad(point(i, 1, -0.24), point(i + 1, 1, -0.24), point(i + 1, 1, -0.33), point(i, 1, -0.33), '#8496b3')
    b.quad(point(i, 1, -0.33), point(i + 1, 1, -0.33), point(i + 1, 0.84, -0.36), point(i, 0.84, -0.36), silver)
    b.tri(point(i, 0.84, -0.36), point(i + 1, 0.84, -0.36), [0, 0.1, -0.36], '#244483')
  }
  for (const [x, y] of [[0, 0.228], [-0.092, 0.074], [0.092, 0.074]])
    b.tri([x, y + 0.156, -0.37], [x + 0.09, y, -0.37], [x - 0.09, y, -0.37], gold)
  b.box(0, -0.07, -0.37, 0.105, 0.105, 0.018, gold, Math.PI / 4)
}

export function zelda(b: Batch) {
  portrait(b, true)
  b.column(0, 0.09, 0, 0.185, 0.26, 0.354, 10, dress)
  b.column(0, 0.075, 0, 0.221, 0.209, 0.081, 10, '#693453')
  b.column(0, 0.397, 0, 0.27, 0.178, 0.112, 10, '#b872cc')
  b.column(0, 0.866, 0.025, 0.306, 0.313, 0.037, 10, gold)
  for (const y of [0.116, 0.417, 0.865]) {
    const z = y > 0.8 ? 0.326 : y > 0.4 ? 0.253 : 0.22
    b.box(0, y, z, 0.101, 0.101, 0.03, gold, Math.PI / 4)
    b.box(0, y, z + 0.021, 0.054, 0.054, 0.022, '#d41740', Math.PI / 4)
  }
  for (const s of [-1, 1]) {
    b.column(s * 0.207, 0.866, 0.185, 0.113, 0.116, 0.162, 7, blond, -s * 0.11, -0.026)
    b.column(s * 0.15, 0.38, 0.202, 0.046, 0.044, 0.072, 6, gold, -s * 0.14, 0.045)
    for (const x of [0.077, 0.213]) {
      let dx = x * s
      for (let i = 0; i < 5; i++) {
        const shift = (i % 2 ? -1 : 1) * s * 0.052
        b.column(dx, 0.04 + i * 0.178, -0.247, i ? 0.113 : 0.018, 0.113, 0.18, 7,
          x < 0.1 ? '#efaa2d' : blond, shift)
        dx += shift
      }
    }
    b.column(s * 0.226, 0.38, 0.147, 0.022, 0.074, 0.231, 6, blond, s * 0.034)
  }
}

export function heroArm(b: Batch, zelda: boolean) {
  b.column(0, -0.393, 0.017, 0.071, 0.082, 0.131, 7, '#ffc58c')
  b.column(0, -0.313, 0, 0.085, 0.105, 0.326, 7, zelda ? '#d291e1' : '#ffbe78')
  b.column(0, -0.307, 0, 0.09, 0.094, zelda ? 0.045 : 0.16, 8, zelda ? gold : leather)
  b.column(0, -0.091, 0, 0.14, 0.114, 0.139, 7, zelda ? '#ad6423' : green)
  if (zelda) {
    b.column(0, -0.038, 0, 0.17, 0.104, 0.132, 7, gold)
    b.column(0, -0.065, 0, 0.156, 0.17, 0.034, 7, '#ffe49a')
  }
}

export function sword(b: Batch, magic = false) {
  const blade = magic ? '#51ffff' : silver
  b.box(0, 0, 0, 0.066, 0.064, 0.31, leather)
  b.box(0, 0, 0.134, 0.098, 0.322, 0.063, magic ? '#ffbe37' : '#50526a')
  b.box(0, 0, 0.469, 0.05, 0.126, 0.623, blade)
  for (const s of [-1, 1]) {
    b.tri([s * 0.026, -0.063, 0.777], [s * 0.026, 0.063, 0.777], [0, 0, 0.928], blade)
    b.box(0, s * 0.056, 0.469, 0.052, 0.016, 0.623, '#fffaff')
  }
}

const mantle = '#007f9e'
const velvet = '#473135'
const pearl = '#fff8de'
const kingSkin = '#efac6b'

export function rhomam(b: Batch) {
  // Flared coat, ivory waistcoat and the jewelled belt.
  b.column(0, -0.233, -0.042, 0.402, 0.304, 0.341, 10, velvet)
  b.column(0, -0.242, -0.042, 0.41, 0.394, 0.045, 10, gold)
  b.column(0, 0.078, 0, 0.307, 0.366, 0.363, 10, velvet)
  b.box(0, 0.215, 0.282, 0.314, 0.404, 0.097, '#ffe4a0')
  b.column(0, 0.015, 0, 0.352, 0.333, 0.092, 10, leather)
  b.box(0, 0.063, 0.345, 0.14, 0.14, 0.04, gold, Math.PI / 4)
  b.box(0, 0.063, 0.372, 0.088, 0.088, 0.04, mantle, Math.PI / 4)
  b.column(0, 0.341, 0, 0.438, 0.433, 0.068, 10, gold)
  b.column(0, 0.4, 0, 0.441, 0.291, 0.142, 10, mantle)
  // Hair falls over the back of the cape. The beard projects over the collar.
  b.column(0, 0.41, -0.126, 0.425, 0.316, 0.514, 10, '#ddd8c2')
  b.column(0, 0.51, 0.07, 0.271, 0.31, 0.455, 10, kingSkin)
  b.column(0, 0.929, 0, 0.339, 0.25, 0.126, 10, pearl)
  b.column(0, 0.216, 0.32, 0.068, 0.303, 0.26, 10, '#e6dfc7')
  b.column(0, 0.455, 0.32, 0.3, 0.238, 0.139, 10, pearl)
  b.column(0, 0.291, 0.466, 0.052, 0.183, 0.224, 8, pearl)
  for (const s of [-1, 1]) {
    b.box(s * 0.17, 0.18, 0.31, 0.049, 0.41, 0.073, gold, -s * 0.08)
    b.box(s * 0.2, -0.102, 0.252, 0.052, 0.302, 0.056, gold, s * 0.27)
    b.column(s * 0.272, 0.623, 0.07, 0.102, 0, 0.194, 6, kingSkin, s * 0.227, -0.072)
    b.column(s * 0.28, 0.458, 0.178, 0.117, 0.079, 0.493, 7, pearl, -s * 0.041, -0.051)
    b.box(s * 0.113, 0.753, 0.34, 0.078, 0.081, 0.04, '#332436')
    b.box(s * 0.113, 0.743, 0.365, 0.055, 0.05, 0.015, '#00796c')
    b.box(s * 0.102, 0.767, 0.378, 0.021, 0.021, 0.01, 'white')
    b.box(s * 0.122, 0.825, 0.347, 0.177, 0.053, 0.065, pearl, s * 0.19)
    b.column(s * 0.159, 0.515, 0.421, 0.091, 0.1, 0.128, 7, pearl, -s * 0.103, 0.012)
  }
  b.column(0, 0.642, 0.372, 0.069, 0.045, 0.105, 7, kingSkin)
  b.column(0, 1.01, 0, 0.268, 0.312, 0.101, 10, gold)
  for (const s of [-1, 1]) {
    b.column(s * 0.256, 1.06, 0, 0.059, 0.032, 0.21, 5, gold, s * 0.145)
    b.box(s * 0.339, 1.168, 0, 0.143, 0.051, 0.062, gold, s * 0.44)
    b.box(s * 0.106, 1.121, 0.273, 0.042, 0.17, 0.044, gold, -s * 0.69)
  }
  b.box(0, 1.14, 0.29, 0.136, 0.136, 0.046, gold, Math.PI / 4)
  b.box(0, 1.14, 0.322, 0.079, 0.079, 0.03, '#cf1638', Math.PI / 4)
}

export function royalSleeve(b: Batch) {
  b.column(0, -0.431, 0.022, 0.082, 0.095, 0.159, 7, kingSkin)
  b.column(0, -0.319, 0, 0.122, 0.154, 0.363, 8, velvet)
  b.column(0, -0.326, 0, 0.14, 0.128, 0.096, 8, gold)
  b.column(0, -0.083, 0, 0.163, 0.182, 0.064, 8, gold)
  b.column(0, -0.026, 0, 0.182, 0.103, 0.133, 8, mantle)
}
