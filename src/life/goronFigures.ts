import { Batch, tau, type Point } from '../world/geometry.ts'
import { random } from '../world/field.ts'

const amber = '#ff9b20',
  honey = '#ffb52e',
  hair = '#fff2d6',
  cuff = '#5c3430',
  brass = '#ffc032'

// Rounded limbs and cheeks against the rougher, broken faces of the shell.
function oval(b: Batch, x: number, y: number, z: number, w: number, h: number, d: number, color: string, n = 8) {
  function vertex(i: number, j: number): Point {
    const a = (i * tau) / n,
      v = (j / 5 - 0.5) * Math.PI
    return [x + w * Math.sin(a) * Math.cos(v), y + h * Math.sin(v), z + d * Math.cos(a) * Math.cos(v)]
  }
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < n; i++) {
      const a = vertex(i, j),
        c = vertex(i + 1, j + 1)
      if (j) b.tri(a, vertex(i + 1, j), c, color)
      if (j < 4) b.tri(a, c, vertex(i, j + 1), color)
    }
}

export function goronFigures() {
  const rand = random(354)
  const body = new Batch(),
    arm = new Batch(),
    leg = new Batch(),
    sash = new Batch()
  const beard = new Batch(),
    hammer = new Batch(),
    ore = new Batch(),
    shadow = new Batch()
  oval(body, 0, 0.04, 0, 0.67, 0.69, 0.56, amber, 12)
  oval(body, 0, 0, 0.15, 0.545, 0.574, 0.49, '#ffd56d', 12)
  for (let j = 0; j < 3; j++) {
    for (let i = -1; i <= 1; i++) {
      if (j === 2 && i) continue
      body.blob(
        i * 0.345,
        -0.17 + j * 0.36,
        -0.46 + Math.abs(i) * 0.13,
        0.31,
        0.32,
        0.24,
        6,
        ['#693939', '#88442d', '#a05a35'][j],
        rand,
      )
    }
  }
  oval(body, 0, 0.63, 0.18, 0.47, 0.4, 0.395, honey, 12)
  for (const s of [-1, 1]) {
    oval(body, s * 0.17, 0.698, 0.546, 0.037, 0.055, 0.027, '#271d32', 6)
    body.box(s * 0.17, 0.792, 0.51, 0.12, 0.034, 0.03, cuff, -s * 0.24)
    oval(body, s * 0.268, 0.608, 0.491, 0.066, 0.03, 0.028, '#f67925', 6)
    beard.blob(s * 0.127, 0.383, 0.519, 0.149, 0.19, 0.115, 7, hair, rand)
    oval(body, s * 0.084, 1.005, 0.138, 0.106, 0.108, 0.155, hair, 6)
  }
  oval(body, 0, 1.04, 0.18, 0.096, 0.135, 0.185, hair)
  oval(body, 0, 0.64, 0.572, 0.082, 0.05, 0.052, amber)
  oval(body, 0, 0.52, 0.556, 0.159, 0.084, 0.038, '#7c312b')
  body.box(0, 0.55, 0.584, 0.225, 0.042, 0.018, hair)
  beard.column(0, 0.075, 0.58, 0.012, 0.16, 0.41, 7, hair)
  sash.column(0, -0.483, 0.026, 0.54, 0.691, 0.228, 12, '#ffffff')
  sash.box(0, -0.5, 0.54, 0.35, 0.31, 0.08, '#ffffff')
  body.column(0, -0.318, 0.034, 0.701, 0.68, 0.081, 12, cuff)
  body.box(0, -0.282, 0.707, 0.225, 0.225, 0.07, brass, Math.PI / 4)
  body.box(0, -0.282, 0.75, 0.115, 0.115, 0.035, '#ed5020', Math.PI / 4)
  oval(arm, 0, -0.23, 0, 0.243, 0.39, 0.245, amber)
  arm.column(0, -0.55, 0.015, 0.235, 0.248, 0.146, 8, cuff)
  arm.column(0, -0.51, 0.015, 0.24, 0.247, 0.034, 8, brass)
  oval(arm, 0, -0.674, 0.06, 0.245, 0.24, 0.252, honey)
  for (let i = -1; i <= 1; i++) oval(arm, i * 0.116, -0.7, 0.223, 0.078, 0.107, 0.084, amber, 5)
  oval(leg, 0, -0.19, 0, 0.197, 0.23, 0.198, amber)
  leg.column(0, -0.35, 0, 0.166, 0.175, 0.069, 8, cuff)
  oval(leg, 0, -0.408, 0.091, 0.212, 0.121, 0.26, honey)
  hammer.column(0, -0.32, 0, 0.064, 0.065, 1.05, 6, cuff)
  hammer.box(0, 0.66, 0, 0.37, 0.32, 0.59, '#49414d')
  hammer.box(0, 0.66, 0, 0.388, 0.34, 0.17, brass)
  ore.blob(0, 0, 0, 0.52, 0.442, 0.43, 7, '#705a61', rand)
  ore.blob(-0.15, 0.215, 0.15, 0.19, 0.22, 0.2, 5, '#ffb134', rand)
  shadow.column(0, 0, 0, 0.72, 0.72, 0.001, 12, '#431f24')
  return {
    body: body.geometry(),
    arm: arm.geometry(),
    leg: leg.geometry(),
    sash: sash.geometry(),
    beard: beard.geometry(),
    hammer: hammer.geometry(),
    ore: ore.geometry(),
    shadow: shadow.geometry(),
  }
}
