import { Batch } from '../world/geometry.ts'
import { random } from '../world/field.ts'

const hide = '#bd3525',
  leather = '#572f29',
  gold = '#ffbc42',
  bone = '#fff2ca'
const skin = ['#da4126', '#ed552d', '#af2f28', '#529548', '#348fd0', '#9150b7', '#ffe4a3']
const cloth = ['#206862', '#813548', '#68412d', '#653e26', '#183a70', '#571650', '#317259']

export function trollHead(v: number) {
  const b = new Batch(),
    rand = random(89)
  const face = skin[v]
  if (v === 6) {
    b.blob(0, -.02, 0, .425, .36, .36, 10, face, rand)
    b.box(0, -.085, .35, .145, .045, .04, '#713441')
    for (const s of [-1, 1]) b.box(s * .274, -.057, .269, .106, .052, .07, '#ff8b79')
    b.column(0, .19, 0, .42, .73, .1, 16, '#fff0c1')
    b.column(0, .29, 0, .74, .44, .32, 16, '#ef3345')
    b.column(0, .61, 0, .44, .18, .085, 16, '#ff6450')
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI * 2 / 9
      const r = i % 2 ? .59 : .515
      const size = i % 2 ? .085 : .126
      b.blob(r * Math.sin(a), i % 2 ? .39 : .49, r * Math.cos(a), size, size, size, 7, bone, rand)
    }
    return b.geometry()
  }
  b.blob(0, 0.02, 0, 0.43, 0.375, 0.36, 10, face, rand)
  b.column(0, -0.245, 0.115, 0.227, 0.319, 0.19, 9, face)
  b.box(0, -0.126, 0.345, 0.39, 0.08, 0.09, '#471a25')
  b.blob(0, -0.027, 0.358, 0.207, 0.133, 0.151, 9, '#fa8460', rand)
  for (const s of [-1, 1]) {
    // Folded, leaf-shaped ears with a recessed inner plane.
    const tip = [s * 0.765, 0.285, -0.14] as const
    const a = [s * 0.3, 0.16, 0.05] as const
    const d = [s * 0.355, -0.116, 0.016] as const
    const ridge = [s * 0.58, -0.007, -0.026] as const
    b.quad([...a], [...tip], [...ridge], [...d], face)
    b.tri([...a], [...tip], [s * 0.33, 0, -0.19], v < 3 ? hide : face)
    b.quad([...tip], [...ridge], [...d], [s * 0.33, 0, -0.19], v < 3 ? hide : face)
    b.tri([s * 0.37, 0.104, 0.081], [s * 0.68, 0.222, -0.079], [s * 0.45, -0.05, 0.041], '#ff9d67')
    b.box(s * 0.193, 0.155, 0.302, 0.21, 0.058, 0.072, '#691d20', s * 0.31, s * 0.38)
    b.box(s * 0.074, -0.018, 0.495, 0.041, 0.065, 0.022, '#60202a', s * 0.34)
    b.column(s * 0.19, -0.182, 0.393, 0.054, 0.032, 0.089, 6, bone, s * 0.026, 0.019)
    b.column(s * 0.216, -0.093, 0.412, 0.032, 0, 0.09, 6, bone, -s * 0.013, -0.009)
    b.box(s * 0.31, -0.014, 0.222, 0.077, 0.03, 0.052, '#fcb271', s * 0.32, s * 0.65)
    if (v !== 1 || s === 1) b.column(s * 0.52, -0.09, 0, 0.04, 0.03, 0.117, 6, gold)
  }
  if (v === 5) {
    b.column(0, 0.22, 0, 0.38, 0.36, 0.13, 10, gold)
    for (let i = 0; i < 7; i++) {
      const a = (i * 2 * Math.PI) / 7
      b.column(0.3 * Math.sin(a), 0.34, 0.3 * Math.cos(a), 0.095, 0, 0.23, 5, gold)
    }
    b.box(0, 0.31, 0.37, 0.095, 0.095, 0.04, '#48f5f2', Math.PI / 4)
  } else if (v === 1 || v === 4) {
    b.column(0, 0.23, -0.028, 0.35, 0.283, 0.093, 10, cloth[v])
    b.box(0.27, 0.25, -0.248, 0.36, 0.073, 0.12, cloth[v], 0.45)
  } else {
    for (let i = -1; i <= 1; i++)
      b.column(
        i * 0.095,
        0.292,
        -0.04,
        0.117,
        0,
        0.17 + (1 - Math.abs(i)) * 0.11,
        5,
        leather,
        i * 0.081,
        -0.14,
      )
  }
  return b.geometry()
}

export function trollEyes() {
  const b = new Batch()
  for (const s of [-1, 1]) {
    b.box(s * 0.183, 0.086, 0.318, 0.133, 0.096, 0.058, '#301c28', s * 0.23, s * 0.36)
    b.box(s * 0.175, 0.087, 0.351, 0.068, 0.065, 0.03, '#65f3ff', s * 0.2, s * 0.36)
    b.box(s * 0.166, 0.099, 0.37, 0.027, 0.027, 0.016, '#ffffff')
  }
  return b.geometry()
}

export function trollBody(v: number) {
  const b = new Batch()
  b.column(0, -0.075, 0, 0.28, 0.185, 0.207, 8, cloth[v])
  b.column(0, 0.094, 0, 0.187, 0.314, 0.353, 9, skin[v])
  b.column(0, 0.41, 0, 0.313, 0.18, 0.103, 9, skin[v])
  b.column(0, 0.053, 0, 0.232, 0.222, 0.088, 9, leather)
  b.box(0, 0.098, 0.213, 0.113, 0.075, 0.052, gold)
  b.box(0, 0.31, 0.225, 0.099, 0.55, 0.066, leather, -0.83)
  b.column(0, 0.41, 0.028, 0.334, 0.285, 0.099, 9, cloth[v])
  b.column(0, 0.302, 0.293, 0.014, 0.07, 0.138, 5, bone)
  if (v === 6) {
    b.column(0, -.1, 0, .4, .23, .46, 10, cloth[v])
    b.column(0, .29, 0, .38, .25, .16, 10, '#84c745')
    b.box(0, .32, .36, .12, .12, .04, gold, Math.PI / 4)
  }
  if (v === 2) {
    b.box(0, 0.3, -0.266, 0.39, 0.4, 0.195, '#935638')
    b.box(0, 0.415, -0.38, 0.4, 0.109, 0.055, leather)
  }
  return b.geometry()
}

export function trollLimb(part: 'arm' | 'leg' | 'snack', variant = 0) {
  const tint = variant < 3 ? hide : skin[variant]
  const b = new Batch()
  if (part === 'arm') {
    b.column(0, -0.43, 0, 0.105, 0.132, 0.48, 7, tint)
    b.column(0, -0.43, 0, 0.115, 0.119, 0.149, 7, leather)
    b.column(0, -0.365, 0, 0.12, 0.12, 0.037, 7, '#c88a50')
    b.box(0, -0.495, 0.023, 0.193, 0.183, 0.206, variant < 3 ? '#882b23' : tint)
    b.box(0, -0.458, 0.123, 0.115, 0.09, 0.077, tint)
  } else if (part === 'leg') {
    b.column(0, -0.32, 0.014, 0.104, 0.132, 0.354, 7, tint)
    b.column(0, -0.403, 0, 0.119, 0.12, 0.159, 7, leather)
    b.box(0, -0.4, 0.04, 0.21, 0.135, 0.287, leather)
    for (const s of [-1, 1]) b.box(s * 0.054, -0.406, 0.18, 0.055, 0.063, 0.07, bone)
  } else {
    b.blob(0, 0, 0, 0.123, 0.127, 0.117, 7, '#ffb324', random(91))
    b.column(0, 0.09, 0, 0.018, 0.012, 0.072, 5, leather, 0.03)
  }
  return b.geometry()
}
