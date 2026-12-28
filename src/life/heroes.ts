import { Batch, type Point, tau } from '../world/geometry.ts'

const gold = '#ffcb47'
const blond = '#ffbf38'
const honey = '#d78a1b'
const leather = '#754021'
const green = '#528425'
const dress = '#b41c77'
const silver = '#d3dfed'
const cream = '#fff1c8'
const ruby = '#d41740'

// Open rings keep the seams between cloth panels and bands free of overlapping caps.
function oval(x: number, y: number, z: number, width: number, depth: number, tilt = 0, sides = 12) {
  return Array.from({ length: sides }, (_, i): Point => {
    const a = (i + 0.5) * tau / sides
    const d = depth * Math.cos(a)
    return [x + width * Math.sin(a), y + d * Math.sin(tilt), z + d * Math.cos(tilt)]
  })
}

function join(b: Batch, lower: Point[], upper: Point[], color: string) {
  for (let i = 0; i < lower.length; i++) {
    const j = (i + 1) % lower.length
    b.quad(lower[i], lower[j], upper[j], upper[i], color)
  }
}

function taper(b: Batch, ring: Point[], end: Point, color: string) {
  for (let i = 0; i < ring.length; i++) b.tri(ring[i], ring[(i + 1) % ring.length], end, color)
}

function lock(b: Batch, root: Point, bend: Point, end: Point, width: number, color = blond) {
  const top = oval(...root, width * 0.72, width * 0.54, 0, 6)
  const middle = oval(...bend, width, width * 0.78, 0, 6)
  taper(b, top, [root[0], root[1] + width * 0.42, root[2] - width * 0.28], color)
  join(b, middle, top, color)
  taper(b, middle, end, color)
}

export function jewel(b: Batch, x: number, y: number, z: number, size: number, color: string, slope = 0) {
  const depth = Math.sign(z) * size
  const corners = (r: number, d: number): Point[] =>
    [[x, y + r, d - r * slope], [x + r, y, d], [x, y - r, d + r * slope], [x - r, y, d]]
  const inset = corners(size * 0.66, z + depth * 0.24)
  join(b, corners(size, z), inset, gold)
  taper(b, inset, [x, y + size * 0.15, z + depth * 0.6], color)
}

function portrait(b: Batch, zelda: boolean) {
  const skin = zelda ? '#ffcfad' : '#ffc184'
  b.column(0, 0.45, 0, 0.13, 0.14, 0.13, 8, skin)
  const chin = oval(0, 0.51, 0.043, 0.145, 0.157)
  const jaw = oval(0, 0.566, 0.039, 0.231, 0.217)
  const cheeks = oval(0, 0.625, 0.025, 0.275, 0.28)
  const temples = oval(0, 0.755, 0.025, 0.295, 0.294)
  taper(b, chin, [0, 0.491, 0.016], skin)
  join(b, chin, jaw, skin)
  join(b, jaw, cheeks, skin)
  join(b, cheeks, temples, skin)
  join(b, temples, oval(0, 0.93, 0.008, 0.287, 0.297), skin)
  b.column(0, 0.59, -0.126, 0.2, 0.273, 0.35, 10, honey)
  for (const s of [-1, 1]) {
    const ear: Point[] = [[s * 0.235, 0.72, 0.089], [s * 0.48, 0.816, -0.049],
      [s * 0.325, 0.627, 0.058], [s * 0.236, 0.598, 0.067]]
    taper(b, ear, [s * 0.287, 0.678, -0.069], skin)
    taper(b, ear, [s * 0.317, 0.69, 0.103], skin)
    b.tri([s * 0.298, 0.702, 0.105], [s * 0.43, 0.781, 0.012], [s * 0.328, 0.656, 0.096], '#ed8967')
    jewel(b, s * 0.324, 0.616, 0.074, zelda ? 0.048 : 0.032, '#12a8bc')

    // Set each eye against the sloping cheek, with a dark lid and a bright lower iris.
    const eye = (x: number, y: number, depth = 0): Point =>
      [s * x, y, 0.287 - (x - 0.118) * 0.57 + (y - 0.718) * 0.11 + depth]
    const ink = '#34202d'
    b.quad(eye(0.073, 0.759), eye(0.16, 0.758), eye(0.152, 0.672), eye(0.078, 0.672), ink)
    b.quad(eye(0.073, 0.759), eye(0.097, 0.777), eye(0.146, 0.777), eye(zelda ? 0.188 : 0.16, 0.758), ink)
    b.quad(eye(0.084, 0.724, 0.004), eye(0.146, 0.724, 0.004),
      eye(0.141, 0.674, 0.004), eye(0.088, 0.674, 0.004), zelda ? '#00976e' : '#217ecc')
    b.box(s * 0.101, 0.744, 0.302, 0.025, 0.026, 0.01, 'white', 0, s * 0.52)
    b.box(s * 0.119, 0.803, 0.282, 0.123, 0.02, 0.021, '#a95821', s * (zelda ? -0.08 : 0.19), s * 0.52)
    b.box(s * 0.161, 0.645, 0.225, 0.07, 0.021, 0.024, '#ee8d65', 0, s * 0.52)
    b.tri([0, 0.676, 0.306], [s * 0.024, 0.637, 0.297], [0, 0.639, 0.327], skin)
    b.box(s * 0.019, 0.586, 0.271, 0.042, 0.012, 0.012, '#a44942', s * 0.22, -s * 0.22)
  }
}

function cap(b: Batch) {
  // Rotate the cross sections as the cloth folds back, then droops behind the head.
  const brim = oval(0, 0.916, -0.018, 0.365, 0.377)
  const band = oval(0, 0.979, -0.032, 0.361, 0.37, 0.027)
  const crown = oval(0, 1.058, -0.123, 0.322, 0.307, 0.38)
  const fold = oval(0, 1.006, -0.347, 0.237, 0.204, 1.5)
  const tail = oval(-0.049, 0.846, -0.517, 0.151, 0.13, 2.24)
  join(b, oval(0, 0.921, -0.018, 0.294, 0.306), brim, '#345d21')
  join(b, brim, band, '#80ab36')
  join(b, band, crown, green)
  join(b, crown, fold, green)
  join(b, fold, tail, '#477a20')
  taper(b, tail, [-0.168, 0.559, -0.68], '#396923')
}

function shield(b: Batch) {
  const rim = [[0, 0.545], [0.373, 0.38], [0.29, -0.088], [0, -0.34], [-0.29, -0.088], [-0.373, 0.38]]
  const outline = (scale: number, z: number) =>
    rim.map(([x, y]): Point => [x * scale, 0.1 + (y - 0.1) * scale, z])
  const back = outline(1, -0.24), edge = outline(1, -0.319)
  const bevel = outline(0.92, -0.35), field = outline(0.81, -0.362)
  taper(b, back, [0, 0.1, -0.24], '#664432')
  join(b, back, edge, '#6d7f9e')
  join(b, edge, bevel, silver)
  join(b, bevel, field, '#90a9cc')
  taper(b, field, [0, 0.1, -0.362], '#244483')
  for (const [x, y, z] of outline(0.897, -0.357)) jewel(b, x, y, z, 0.023, cream)
  for (const [x, y] of [[0, 0.285], [-0.073, 0.162], [0.073, 0.162]])
    b.tri([x, y + 0.12, -0.37], [x + 0.069, y, -0.37], [x - 0.069, y, -0.37], gold)
  for (const s of [-1, 1]) {
    b.quad([0, 0.028, -0.37], [s * 0.273, 0.206, -0.37],
      [s * 0.224, 0.091, -0.37], [0, -0.039, -0.37], '#ff533b')
    b.tri([s * 0.045, -0.022, -0.37], [s * 0.207, 0.047, -0.37], [s * 0.143, -0.042, -0.37], '#ef3530')
  }
  jewel(b, 0, 0.002, -0.375, 0.077, ruby)
  b.tri([-0.059, -0.063, -0.37], [0.059, -0.063, -0.37], [0, -0.21, -0.37], '#ff533b')
}

export function link(b: Batch) {
  // Travel scarf with a short, split tail and a clasp over the baldric.
  b.column(0,.419,0,.302,.227,.098,10,'#18768a')
  b.tri([-.216,.422,.206],[.192,.43,.224],[-.038,.232,.304],'#25aeb9')
  b.tri([-.216,.422,.206],[-.038,.232,.304],[-.129,.371,.266],'#88f4ce')
  for (const s of [-1,1]) {
    b.tri([-.119,.469,-.228],[-.303,.442,-.162],[-.47+s*.078,.066+s*.106,-.296],'#25aeb9')
    b.column(s*.26,.296,0,.139,.11,.092,7,'#8e4a29')
    b.column(s*.26,.287,0,.144,.139,.034,7,gold)
  }
  jewel(b,.168,.407,.252,.051,'#137d72')
  portrait(b, false)
  b.column(0, 0.835, -0.025, 0.333, 0.31, 0.134, 12, blond)
  for (const s of [-1, 1]) {
    lock(b, [s * 0.23, 0.921, 0.179], [s * 0.248, 0.807, 0.198], [s * 0.218, 0.535, 0.21], 0.087)
    lock(b, [s * 0.231, 0.917, -0.166], [s * 0.225, 0.773, -0.18], [s * 0.301, 0.577, -0.2], 0.094, honey)
  }
  lock(b, [-0.103, 0.946, 0.235], [-0.131, 0.891, 0.274], [-0.202, 0.754, 0.273], 0.099)
  lock(b, [0.124, 0.946, 0.242], [0.133, 0.886, 0.28], [0.207, 0.716, 0.256], 0.106)
  lock(b, [0.031, 0.956, 0.242], [-0.009, 0.877, 0.298], [-0.067, 0.773, 0.323], 0.103, '#ffce4d')
  cap(b)
  b.column(0, -0.103, 0, 0.327, 0.199, 0.248, 10, green)
  b.column(0, -0.093, 0, 0.33, 0.313, 0.032, 10, '#9cc54a')
  b.column(0, 0.135, 0, 0.207, 0.26, 0.313, 10, green)
  b.column(0, 0.425, 0, 0.245, 0.16, 0.065, 10, cream)
  for (const s of [-1, 1]) {
    b.tri([0, 0.32, 0.251], [s * 0.14, 0.455, 0.246], [0, 0.455, 0.253], cream)
    b.tri([0, 0.32, 0.251], [s * 0.197, 0.359, 0.206], [s * 0.14, 0.455, 0.246], '#8db63a')
  }
  // Wrap the baldric around the torso and tuck it under the belt.
  b.quad([-0.204, 0.164, 0.122], [-0.116, 0.15, 0.195], [0.064, 0.282, 0.264], [-0.058, 0.29, 0.256], leather)
  b.quad([-0.058, 0.29, 0.256], [0.064, 0.282, 0.264], [0.242, 0.432, 0.224], [0.151, 0.461, 0.261], leather)
  b.quad([0.151, 0.461, 0.261], [0.242, 0.432, 0.224], [0.235, 0.453, 0.07], [0.14, 0.476, 0.07], leather)
  b.box(0.073, 0.345, 0.261, 0.095, 0.028, 0.021, gold, -0.88)
  b.column(0, 0.093, 0, 0.249, 0.239, 0.088, 10, leather)
  b.box(0, 0.14, 0.245, 0.136, 0.097, 0.038, gold)
  b.box(0, 0.14, 0.267, 0.079, 0.048, 0.013, '#482421')
  jewel(b, 0, 0.14, 0.274, 0.034, '#35dfc6')
  b.box(-0.221, 0.078, 0.151, 0.144, 0.151, 0.091, leather, -0.09, -0.62)
  b.box(-0.234, 0.111, 0.174, 0.151, 0.075, 0.077, '#ac5e28', -0.09, -0.62)
  b.box(-0.261, 0.088, 0.207, 0.033, 0.033, 0.019, gold, 0, -0.62)
  shield(b)
}

function royalHair(b: Batch) {
  const hairline = oval(0, 0.896, -0.024, 0.326, 0.344)
  const crown = oval(0, 1.029, -0.055, 0.258, 0.281)
  join(b, hairline, crown, blond)
  taper(b, crown, [0, 1.083, -0.072], '#ffcd53')
  for (const s of [-1, 1]) {
    // Layer the long locks beneath two plaits drawn together at the back.
    const wave = oval(s * 0.129, 0.495, -0.239, 0.199, 0.175, 0, 8)
    const ends = oval(s * 0.102, 0.143, -0.292, 0.156, 0.122, 0, 8)
    join(b, wave, oval(s * 0.12, 0.922, -0.172, 0.143, 0.12, 0, 8), '#efa22b')
    join(b, ends, wave, '#efa22b')
    taper(b, ends, [s * 0.154, -0.019, -0.317], '#efa22b')
    lock(b, [s * 0.197, 0.894, -0.174], [s * 0.257, 0.441, -0.221],
      [s * 0.242, 0.075, -0.322], 0.126)
    lock(b, [s * 0.208, 0.937, 0.168], [s * 0.254, 0.787, 0.191],
      [s * 0.223, 0.382, 0.196], 0.084, '#ffd45c')
    b.column(s * 0.236, 0.548, 0.199, 0.058, 0.067, 0.045, 8, gold)
    lock(b, [s * 0.059, 1.004, 0.183], [s * 0.154, 0.947, 0.222],
      [s * 0.323, 0.765, 0.139], 0.117)
    for (let i = 0; i < 5; i++) {
      const a = i * 0.32
      const x = s * 0.289 * Math.cos(a), y = 0.899 - i * 0.046, z = -0.061 - 0.309 * Math.sin(a)
      lock(b, [x, y + 0.031, z + 0.038], [x, y, z], [x - s * 0.091, y - 0.106, z - 0.065],
        0.086, i % 2 ? blond : '#ffda66')
    }
    b.box(s * 0.099, 0.65, -0.397, 0.161, 0.103, 0.071, dress, s * 0.35)
    b.box(s * 0.071, 0.543, -0.396, 0.067, 0.229, 0.036, dress, s * 0.37)
  }
  jewel(b, 0, 0.642, -0.435, 0.079, ruby)
}

function tiara(b: Batch) {
  for (const s of [-1, 1]) {
    const arc = (a: number, y: number): Point => [s * 0.36 * Math.sin(a), y, 0.346 * Math.cos(a)]
    for (let i = 0; i < 4; i++) {
      const a = i * 0.37, next = a + 0.37
      const left = arc(a, 0.919), right = arc(next, 0.919)
      b.quad(arc(a, 0.873), arc(next, 0.873), right, left, gold)
      const peak = arc(a + 0.185, 1.106 - i * 0.044)
      const ridge = arc(a + 0.185, 0.919)
      b.tri(left, peak, ridge, '#fff2a1')
      b.tri(ridge, peak, right, '#eda52b')
    }
    b.box(s * 0.129, 0.907, 0.329, 0.047, 0.047, 0.025, '#10a98d', Math.PI / 4, s * 0.37)
  }
  jewel(b, 0, 0.915, 0.349, 0.106, ruby)
}

export function zelda(b: Batch) {
  for (const s of [-1,1]) {
    // Double scallops of the mantle meet at the existing necklace.
    b.quad([0,.409,.282],[s*.269,.452,.144],[s*.397,.316,.102],[s*.163,.208,.228],'#8653bb')
    b.tri([0,.409,.282],[s*.163,.208,.228],[0,.278,.269],'#b790e1')
    b.quad([0,.279,.271],[s*.163,.209,.23],[s*.163,.177,.23],[0,.248,.273],gold)
    b.quad([s*.163,.209,.23],[s*.397,.316,.103],[s*.407,.29,.105],[s*.163,.177,.23],gold)
    b.column(s*.276,.357,0,.141,.083,.101,8,cream)
    jewel(b,s*.242,.321,.198,.064,'#5ad4da')
    b.column(s*.303,.616,.047,.039,0,-.139,5,'#4de3da')
  }
  portrait(b, true)
  royalHair(b)
  tiara(b)
  b.column(0, 0.09, 0, 0.185, 0.26, 0.354, 10, dress)
  b.column(0, 0.075, 0, 0.221, 0.209, 0.081, 10, '#693453')
  b.column(0, 0.397, 0, 0.27, 0.178, 0.112, 10, '#b872cc')
  for (const s of [-1, 1]) {
    b.quad([0, 0.153, 0.2], [s * 0.047, 0.153, 0.2], [s * 0.151, 0.414, 0.226], [0, 0.414, 0.261], cream)
    b.quad([s * 0.047, 0.153, 0.2], [s * 0.07, 0.153, 0.2],
      [s * 0.176, 0.414, 0.211], [s * 0.151, 0.414, 0.226], gold)
    b.box(s * 0.112, 0.435, 0.218, 0.044, 0.217, 0.041, gold, -s * 1.23, s * 0.44)
  }
  jewel(b, 0, 0.116, 0.222, 0.075, ruby)
  jewel(b, 0, 0.397, 0.266, 0.087, ruby)
  for (const s of [-1, 1]) {
    jewel(b, s * 0.098, 0.36, 0.239, 0.039, '#69dedc')
    jewel(b, s * 0.157, 0.387, 0.195, 0.029, cream)
  }
}

// The skirt sways independently of the bodice. All trim follows the same pleats.
export function skirt(b: Batch) {
  const pleat = (i: number, y: number): Point => {
    const a = i * tau / 24
    const radius = 0.201 - y * (i % 2 ? 0.43 : 0.364)
    return [Math.sin(a) * radius, y, Math.cos(a) * radius]
  }
  for (let i = -12; i < 12; i++) {
    const panel = Math.abs(i + 0.5)
    const color = panel < 2 ? '#ffecd1' : panel < 4 ? '#ea679a' : i % 2 ? dress : '#94165b'
    const band = (low: number, high: number, paint: string) =>
      b.quad(pleat(i, low), pleat(i + 1, low), pleat(i + 1, high), pleat(i, high), paint)
    band(-0.544, -0.505, gold)
    band(-0.505, -0.461, panel < 2 ? dress : '#ff94ad')
    band(-0.461, -0.445, gold)
    band(-0.445, 0.024, color)
  }
  for (const s of [-1, 1]) {
    const seam = (offset: number, y: number): Point => {
      const [x, , z] = pleat(s * 2, y)
      return [x + s * offset, y, z + 0.013 - offset * 0.58]
    }
    b.quad(seam(-0.011, -0.445), seam(0.011, -0.445), seam(0.011, 0), seam(-0.011, 0), gold)
  }
  for (const y of [-0.169, -0.326]) {
    const [, , z] = pleat(0, y)
    jewel(b, 0, y, z + 0.007, 0.061, dress, 0.364)
  }
}

export function heroArm(b: Batch, zelda: boolean) {
  const skin = zelda ? '#ffcfad' : '#ffc184'
  b.column(0, -0.393, 0.017, 0.071, 0.082, 0.112, 8, skin)
  taper(b, oval(0, -0.393, 0.017, 0.071, 0.071, 0, 8), [0, -0.412, 0.017], skin)
  b.column(0, -0.304, 0, 0.082, 0.105, 0.317, 8, zelda ? '#d291e1' : cream)
  if (zelda) {
    b.column(0, -0.31, 0, 0.1, 0.097, 0.054, 8, gold)
    b.column(0, -0.119, 0, 0.117, 0.143, 0.081, 8, '#b872cc')
    b.column(0, -0.067, 0, 0.153, 0.171, 0.035, 8, '#ad6423')
    b.column(0, -0.032, 0, 0.171, 0.111, 0.104, 8, gold)
    b.column(0, 0.072, 0, 0.111, 0.052, 0.036, 8, '#ffe49a')
    jewel(b, 0, 0.002, 0.158, 0.052, ruby)
  } else {
    b.column(0, -0.309, 0, 0.096, 0.108, 0.16, 8, leather)
    for (const y of [-0.298, -0.184]) b.column(0, y, 0, 0.11, 0.112, 0.028, 8, '#bb7437')
    b.column(0, -0.108, 0, 0.133, 0.14, 0.034, 8, '#9cc54a')
    b.column(0, -0.074, 0, 0.14, 0.12, 0.122, 8, green)
    b.column(0, 0.048, 0, 0.12, 0.066, 0.044, 8, green)
  }
}

export function sword(b: Batch, magic = false) {
  const blade = magic ? '#51ffff' : silver
  const guard = magic ? '#ffbe37' : '#454481'
  b.box(0, 0, 0, 0.066, 0.064, 0.31, leather)
  b.box(0, 0, -0.142, 0.085, 0.085, 0.061, guard, Math.PI / 4)
  b.box(0, 0, 0.134, 0.098, 0.141, 0.071, guard)
  for (const s of [-1, 1]) {
    b.box(0, 0.107 * s, 0.153, 0.065, 0.155, 0.054, guard)
    b.box(0, 0.168 * s, 0.177, 0.069, 0.054, 0.088, guard)
    b.box(0.051 * s, 0, 0.137, 0.018, 0.068, 0.068, gold)
    const ridge: Point = [s * 0.035, 0, 0.789]
    for (const t of [-1, 1]) {
      const edge: Point = [0, t * 0.063, 0.789]
      const color = t > 0 ? '#fffaff' : blade
      b.quad([s * 0.035, 0, 0.165], [0, t * 0.063, 0.165], edge, ridge, color)
      b.tri(ridge, edge, [0, 0, 0.928], color)
    }
  }
}

const mantle = '#007f9e'
const velvet = '#473135'
const pearl = '#fff8de'
const kingSkin = '#efac6b'

export function rhomam(b: Batch) {
  // Ermine over the shoulders, with a matching train at the back.
  for (const s of [-1,1]) {
    b.quad([0,.432,-.384],[s*.428,.387,-.13],[s*.535,-.364,-.346],[0,-.441,-.504],mantle)
    b.quad([s*.4,.387,-.158],[s*.432,.388,-.128],[s*.535,-.364,-.346],[s*.493,-.37,-.371],gold)
    for (let i=0;i<5;i++) {
      const x = .202 + i*.073, z = .327 - i*.061
      b.column(s*x,.297+i*.011,z,.118,.089,.147,7,pearl)
      b.column(s*x,.328+i*.011,z+.094,.028,0,-.068,5,velvet)
    }
    jewel(b,s*.349,.323,.334,.077,'#cf1638')
  }
  // Flared coat, ivory waistcoat and the jewelled belt.
  b.column(0, -0.233, -0.042, 0.402, 0.304, 0.341, 10, velvet)
  b.column(0, -0.242, -0.042, 0.41, 0.394, 0.045, 10, gold)
  b.column(0, 0.078, 0, 0.307, 0.366, 0.363, 10, velvet)
  b.box(0, 0.215, 0.282, 0.314, 0.404, 0.097, '#ffe4a0')
  b.column(0, 0.015, 0, 0.352, 0.333, 0.092, 10, leather)
  b.box(0, 0.063, 0.345, 0.14, 0.14, 0.04, gold, Math.PI / 4)
  b.box(0, 0.063, 0.372, 0.088, 0.088, 0.04, mantle, Math.PI / 4)
  for (const y of [0.18, 0.261, 0.342]) jewel(b, 0, y, 0.335, 0.034, mantle)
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
