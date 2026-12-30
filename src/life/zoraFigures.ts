import { Batch } from '../world/geometry.ts'

const blue = '#147bc4', sky = '#44d6f1', pearl = '#effffc', gold = '#ffbf40'

function distantBody(armed: boolean) {
  const b = new Batch()
  b.column(0,-.091,0,.252,.263,.583,6,armed ? '#22437a' : sky)
  b.column(0,.394,0,.295,.261,.104,6,gold)
  b.column(0,.485,.04,.194,.329,.401,7,pearl)
  b.column(0,.819,0,.352,.274,.197,7,blue,0,-.119)
  b.column(0,1.012,-.122,.284,0,.152,6,sky,0,-.464)
  b.column(0,.932,-.258,.18,.063,-.619,5,blue,0,-.407)
  for (const s of [-1,1]) {
    b.box(s*.116,.712,.314,.067,.111,.049,'#112558')
    b.tri([s*.22,.59,0],[s*.246,.9,0],[s*.561,1.02,-.26],blue)
    if (armed) b.column(s*.301,.292,0,.189,.128,.187,6,gold)
  }
  if (armed) b.column(0,.942,-.052,.197,0,.434,6,'#ff7154',0,-.307)
  return b.geometry()
}

// The limbs from afar: one tapered shape each, and a foot.
function distantLimbs() {
  const arm = new Batch(), leg = new Batch()
  arm.column(0, -0.5, 0.05, 0.07, 0.092, 0.53, 4, blue, 0, -0.05)
  leg.column(0, -0.57, 0, 0.076, 0.115, 0.58, 4, blue)
  leg.box(0, -0.56, 0.07, 0.16, 0.11, 0.28, sky)
  return { distantArm: arm.geometry(), distantLeg: leg.geometry() }
}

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
  body.box(0, 0.89, 0.351, 0.066, 0.066, 0.024, '#31ffe9', Math.PI / 4)
  for (const s of [-1, 1]) {
    for (let i=0;i<3;i++) {
      body.column(s*(.226+i*.063),.435-i*.031,.098,.091,0,.201,6,
        armed ? gold : '#14afa8',s*(.147+i*.046),-.136)
      body.box(s*(.065+i*.054),.275+i*.044,.247-i*.019,.054,.053,.041,pearl,Math.PI/4)
    }
    body.column(s*.367,.695,-.062,.044,0,-.203,5,gold,s*.063,.024)
    body.column(s*.397,.579,-.039,.051,0,-.161,5,armed ? '#ff7049' : '#1ed4b3')
    body.tri([s * 0.284, 0.8, 0.012], [s * 0.516, 0.978, -0.212], [s * 0.395, 0.741, -0.13], pearl)
    body.box(s * 0.112, 0.74, 0.335, 0.022, 0.027, 0.01, pearl)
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
  body.box(0,.259,.26,.117,.117,.049,gold,Math.PI/4)
  body.box(0,.259,.291,.083,.083,.031,armed ? '#ff6347' : '#18dfbd',Math.PI/4)
  return { body: body.geometry(), distant: distantBody(armed), arm: arm.geometry(), leg: leg.geometry(), trail: trail.geometry(), ...distantLimbs() }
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
