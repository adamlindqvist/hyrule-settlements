import { DistantBatch, armyBody, armyHead, armyLimb } from './armyModels.ts'
import { Batch } from '../world/geometry.ts'
import { random } from '../world/field.ts'

const hide = '#bd3525',
  leather = '#572f29',
  gold = '#ffbc42',
  bone = '#fff2ca'
const skin = ['#da4126', '#ed552d', '#af2f28']
const cloth = ['#206862', '#813548', '#68412d']

const iron = '#39405b', edge = '#93a7bf', scarlet = '#c32e43'

function regalia(b: Batch, v: number, near: boolean) {
  for (const s of [-1, 1]) {
    if (v === 2) {
      b.box(s*.295, .101, .19, .105, .365, .189, iron, s*.25, s*.53)
      b.box(s*.29, .017, .194, .115, .052, .203, edge, s*.25, s*.53)
    } else {
      b.column(s*.185, -.19, .38, .069, .046, .136, 6, bone, s*.072, .052)
      b.column(s*.257, -.054, .432, .046, 0, .162, 6, bone, -s*.023, -.038)
    }
  }
  if (v === 2) {
    b.column(0, .17, -.019, .434, .306, .206, 10, iron)
    b.column(0, .163, -.019, .445, .433, .049, 10, edge)
    b.box(0, .173, .373, .101, .262, .067, edge)
    if (near) for (const x of [-.21, 0, .21])
      b.box(x, .203, x ? .35 : .414, .049, .049, .04, gold, Math.PI/4)
  }
}

export function trollHead(v: number, near = true) {
  if (v >= 3) return armyHead(v, near)
  const b = new Batch(),
    rand = random(89)
  const face = skin[v]
  regalia(b, v, near)
  if (!near) {
    b.blob(0, .02, 0, .43, .375, .36, 7, face, rand)
    b.column(0, -.245, .115, .227, .319, .19, 6, face)
    b.column(0,-.116,.358,.14,.184,.174,6,'#fa8460')
    for (const s of [-1, 1]) {
      b.tri([s*.047,.018,.521],[s*.105,.018,.51],[s*.083,-.061,.506],leather)
      b.column(s*.31, -.037, 0, .16, 0, .322, 4, face, s*.455, -.14)
      b.box(s*.186, .155, .306, .214, .059, .069, leather, s*.31)
      if (v === 2) b.column(s*.27, .216, 0, .112, 0, .294, 5, bone, s*.17)
    }
    if (v === 1)
      b.column(0, .212, 0, .38, .31, .154, 7, cloth[v])
    else if (v !== 2) b.column(0, .27, 0, .19, 0, .302, 5, leather, 0, -.18)
    return b.geometry()
  }
  // Distinct profiles from above: swept horns, streamers, or a crown fan.
  for (const s of [-1, 1]) {
    if (v === 2) {
      b.column(s * 0.27, 0.19, 0, 0.114, 0.073, 0.13, 6, '#d4a970', s * 0.13, -0.035)
      b.column(s * 0.4, 0.32, -0.035, 0.073, 0, 0.2, 6, bone, s * 0.036, -0.106)
    } else {
      b.column(s * 0.265, 0.176, -0.087, 0.078, 0, 0.176, 5, bone, s * 0.095, -0.089)
    }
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
    b.tri([...a], [...tip], [s * 0.33, 0, -0.19], hide)
    b.quad([...tip], [...ridge], [...d], [s * 0.33, 0, -0.19], hide)
    b.tri([s * 0.37, 0.104, 0.081], [s * 0.68, 0.222, -0.079], [s * 0.45, -0.05, 0.041], '#ff9d67')
    b.box(s * 0.193, 0.155, 0.302, 0.21, 0.058, 0.072, '#691d20', s * 0.31, s * 0.38)
    b.box(s * 0.074, -0.018, 0.495, 0.041, 0.065, 0.022, '#60202a', s * 0.34)
    if (v === 2) b.column(s*.19, -.182, .393, .054, 0, .168, 6, bone, s*.025, .019)
    b.box(s * 0.31, -0.014, 0.222, 0.077, 0.03, 0.052, '#fcb271', s * 0.32, s * 0.65)
    if (v !== 1 || s === 1) b.column(s * 0.52, -0.09, 0, 0.04, 0.03, 0.117, 6, gold)
  }
  if (v === 1) {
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

export function trollBody(v: number, near = true) {
  const b = new Batch()
  if (v >= 3) return armyBody(v, near)
  const width = v === 2 ? 1.27 : 1
  for (const s of [-1, 1]) {
    if (v === 2) {
      const rim = edge
      b.column(s*.313, .293, 0, .202, .177, .145, 7, iron)
      b.column(s*.313, .284, 0, .211, .206, .046, 7, rim)
      b.column(s*.391, .393, 0, .092, 0, .158, 5, rim, s*.192)
      if (near) for (const z of [-.12,.12])
        b.column(s*.376, .378, z, .057, 0, .112, 5, bone, s*.153, z*.52)
    }
  }
  if (v === 2) {
    b.box(0,.248,.24,.373,.249,.108,iron)
    b.box(0,.238,.303,.135,.135,.036,edge,Math.PI/4)
    if (near) b.box(0,.238,.325,.081,.081,.023,scarlet,Math.PI/4)
  } else {
    for (let i=0; i<10; i++) {
      const a=i*Math.PI/5, x=Math.sin(a), z=Math.cos(a)
      b.tri([.25*x-.11*z,.124,.25*z+.11*x],[.25*x+.11*z,.124,.25*z-.11*x],
        [.328*x,i%2 ? -.116 : -.194,.328*z],i%2 ? '#98532c' : leather)
    }
  }
  if (!near) {
    b.column(0,-.083,0,.249,.311,.517,6,skin[v])
    b.column(0,-.085,0,.285,.255,.24,6,cloth[v])
    b.column(0,.372,0,.342,.26,.12,6,cloth[v])
    return b.geometry().scale(width,1,1)
  }
  b.column(0, -0.075, 0, 0.28, 0.185, 0.207, 8, cloth[v])
  b.column(0, 0.094, 0, 0.187, 0.314, 0.353, 9, skin[v])
  b.column(0, 0.41, 0, 0.313, 0.18, 0.103, 9, skin[v])
  b.column(0, 0.053, 0, 0.232, 0.222, 0.088, 9, leather)
  b.box(0, 0.098, 0.213, 0.113, 0.075, 0.052, gold)
  b.box(0, 0.31, 0.225, 0.099, 0.55, 0.066, leather, -0.83)
  b.column(0, 0.41, 0.028, 0.334, 0.285, 0.099, 9, cloth[v])
  b.column(0, 0.302, 0.293, 0.014, 0.07, 0.138, 5, bone)
  for (const s of [-1, 1]) {
    b.column(s * 0.093, 0.418, 0.278, 0.043, 0, -0.097, 5, bone, s * 0.024, 0.039)
    if (v === 2) {
      b.column(s * 0.289, 0.349, 0, 0.183, 0.137, 0.118, 7, '#515068')
      b.column(s * 0.345, 0.465, 0, 0.078, 0, 0.134, 5, bone, s * 0.139)
    }
  }
  if (v === 2) {
    b.box(0, 0.3, -0.266, 0.39, 0.4, 0.195, '#935638')
    b.box(0, 0.415, -0.38, 0.4, 0.109, 0.055, leather)
  }
  return b.geometry().scale(width,1,1)
}

// Local +Y along the haft. Rotate the finished weapon into the fist.
export function trollWeapon(v: number, near = true) {
  const b = near ? new Batch() : new DistantBatch()
  const length = v === 4 ? .17 : v === 3 ? .56 : .69
  b.column(0,-.196,0,.048,.056,length+.21,6,leather)
  if (near) for (const y of [-.187,.107])
    b.column(0,y,0,.065,.065,.042,6,gold)
  if (v === 4) {
    for (const side of [-1, 1]) {
      b.column(0, .13, 0, .081, .059, .16, 5, gold, side*.219)
      b.column(side*.219, .29, 0, .06, 0, .256, 5, edge, side*.114)
    }
  } else if (v === 6) {
    b.column(0, .223, 0, .093, .241, .584, 8, '#814128')
    b.column(0, .807, 0, .241, .201, .104, 8, '#cc8549')
    if (near) for (const y of [.49, .749]) {
      const r = .11 + (y-.223)*.26
      b.column(0, y, 0, r, r+.012, .064, 8, iron)
      if (near) for (const side of [-1,1])
        b.column(side*r, y, 0, .063, 0, .095, 5, edge, side*.116)
    }
  } else if (v === 5) {
    b.column(0,.473,0,.064,.186,.253,7,gold)
    b.column(0,.72,0,.189,0,.333,7,'#29e8ed')
    for (const s of [-1,1]) {
      b.column(s*.106,.58,0,.083,0,.339,6,gold,s*.171)
      if (near) b.column(s*.098,.581,0,.077,0,-.213,5,scarlet,s*.104)
    }
  } else {
    b.column(0,.12,0,.067,.175,.448,7,'#9b542b')
    b.column(0,.563,0,.175,.122,.123,7,'#bc773e')
    if (near) b.column(0,.427,0,.151,.166,.078,7,iron)
    if (near) for (const s of [-1,1])
      b.column(s*.129,.487,0,.057,0,.098,5,bone,s*.14)
  }
  return b.geometry().rotateX(v === 4 ? .91 : .48).rotateZ(v === 4 ? 0 : -.56)
}

export function trollLimb(part: 'arm' | 'leg' | 'snack', variant = 0, near = true) {
  if (variant >= 3 && part !== 'snack') return armyLimb(variant, part === 'arm', near)
  const tint = hide
  const b = new Batch()
  if (!near) {
    const arm = part === 'arm'
    b.column(0,arm ? -.527 : -.42,0,.098,.135,arm ? .564 : .446,5,tint)
    b.box(0,arm ? -.469 : -.388,.037,.21,.157,arm ? .209 : .29,leather)
    return b.geometry()
  }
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
