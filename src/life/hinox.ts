import { Batch, tau } from '../world/geometry.ts'
import { random } from '../world/field.ts'

const skin = '#43796d', belly = '#599685', dark = '#244940'
const hair = '#e0d9a1', leather = '#925632', gold = '#e9b64d'
const round = () => .52

export function hinoxHead(near = true) {
  const b = new Batch()
  for (const s of [-1,1]) {
    b.column(s*.158,-.214,.228,.053,.034,.091,6,'#fff0c1',s*.035,.079)
    b.column(s*.193,-.123,.307,.034,0,.112,6,'#fff0c1',-s*.027,.013)
    b.column(s*.095,.221,0,.121,0,.231,6,'#d46a38',s*.096,-.156)
  }
  if (!near) {
    b.blob(0,0,0,.301,.311,.25,7,dark,round)
    b.blob(0,-.138,.108,.233,.158,.176,6,skin,round)
    b.blob(0,.115,.237,.152,.162,.083,7,'#ffce39',round)
    b.box(0,.098,.312,.112,.128,.045,'#191735')
    for (const s of [-1,1]) b.column(.29*s,-.028,.015,.069,0,.11,5,skin,.174*s,-.032)
    return b.geometry()
  }
  const rand = random(174)
  b.blob(0, 0, 0, .29, .302, .245, 14, dark, rand)
  b.blob(0, -.125, .075, .237, .178, .18, 12, skin, round)
  // Recessed mouth, lower lip and snout.
  b.blob(0, -.153, .237, .166, .095, .045, 12, '#351e2b', round)
  b.blob(0, -.19, .262, .11, .049, .023, 10, '#b36d83', round)
  b.blob(0, -.062, .281, .102, .052, .06, 10, '#ed9391', round)
  for (const s of [-1, 1]) {
    b.blob(.044*s, -.07, .332, .021, .023, .012, 7, '#632c39', round)
    b.column(.129*s, -.176, .267, .023, 0, .07, 6, '#fff2ca', .008*s)
    b.column(.19*s, -.14, .17, .044, .058, .295, 8, dark, .038*s)
    b.column(.29*s, -.028, .015, .062, 0, .11, 7, skin, .174*s, -.032)
    b.column(.303*s, -.013, .053, .042, 0, .07, 7, '#dc9967', .114*s)
    b.column(.328*s, -.081, .03, .018, .013, .077, 7, gold)
    for (let i = 0; i < 4; i++) {
      const x = s*(.164 + i*.027)
      b.column(x, .193 - i*.054, .208, .048, 0, -.16 - rand()*.07, 6, hair, s*.056, .064)
    }
    b.box(.124*s, .235, .204, .21, .044, .065, skin, -.39*s)
  }
  b.column(0, .25, .143, .057, 0, .138, 6, hair, -.02, -.03)
  // Layer the socket and iris so the single eye reads at village zoom.
  b.blob(0, .115, .209, .171, .18, .082, 16, '#172e31', round)
  b.blob(0, .115, .245, .144, .15, .081, 16, '#ffce39', round)
  b.blob(0, .091, .31, .081, .091, .032, 14, '#2973af', round)
  b.blob(0, .087, .337, .044, .062, .013, 12, '#191735', round)
  b.blob(-.026, .126, .35, .02, .021, .009, 8, '#ffffff', round)
  return b.geometry()
}

export const shoulder = .585
export function hinoxParts(near = true) {
  const body = new Batch(), arm = new Batch(), leg = new Batch()
  // A salvaged iron shoulder guard, opposite a bare, scarred shoulder.
  body.column(-.566,.814,0,.313,.248,.251,8,'#393349')
  body.column(-.566,.802,0,.324,.315,.064,8,gold)
  for (let i=-1; i<=1; i++)
    body.column(-.584,1.012,i*.151,.098,0,.245,6,hair,-.187,i*.093)
  arm.column(0,-.824,.05,.164,.182,.284,8,'#493847')
  arm.column(0,-.598,.033,.192,.197,.062,8,gold)
  if (!near) {
    body.blob(0,.69,-.058,.649,.608,.46,8,skin,round)
    body.blob(0,.385,.055,.567,.488,.498,8,belly,round)
    body.column(0,-.113,0,.536,.523,.252,8,leather)
    body.box(0,.122,.535,.158,.158,.058,gold,Math.PI/4)
    arm.column(0,-.992,.07,.131,.209,1.092,6,skin,0,-.07)
    arm.box(0,-1.041,.124,.275,.25,.188,skin)
    leg.column(0,-.38,0,.128,.17,.42,6,dark)
    leg.box(0,-.37,.061,.295,.171,.407,skin)
    return { body:body.geometry(), arm:arm.geometry(), leg:leg.geometry() }
  }
  for (let i=-1; i<=1; i++) {
    body.box(-.566+i*.146,.947,.264-Math.abs(i)*.041,.064,.064,.051,gold,Math.PI/4)
    arm.column(i*.088,-.714,.192,.059,0,.038,5,hair,i*.037,.103)
    body.box(.302+i*.058,.62-i*.044,.456-i*.019,.035,.238,.034,'#bb7256',-.62)
  }
  for (const s of [-1,1]) {
    body.blob(s*.45,.572,.119,.162,.222,.193,9,skin,round)
    body.column(s*.115,.598,.49,.038,0,-.139,6,hair,s*.024,.061)
    arm.blob(s*.089,-.309,.014,.112,.194,.151,8,skin,round)
  }
  const rand = random(327)
  // Torso pivots at the hips. The hump rises behind the forward-set head.
  body.blob(0, .72, -.095, .646, .586, .431, 16, skin, round)
  body.blob(0, .384, .057, .56, .507, .49, 18, belly, round)
  body.blob(0, .304, .533, .028, .034, .012, 7, dark, round)
  body.column(0, -.052, 0, .435, .515, .184, 16, '#613b2a')
  body.column(0, .103, .024, .509, .535, .063, 16, '#392e24')
  body.box(0, .129, .558, .166, .166, .043, gold, Math.PI/4)
  body.box(0, .129, .585, .102, .102, .034, '#ab3732', Math.PI/4)
  for (let i = 0; i < 17; i++) {
    const a = i*tau/17
    body.column(.432*Math.sin(a), .075, .432*Math.cos(a), .103, .02, -.105-rand()*.13,
      6, i % 3 ? '#c29852' : leather, .046*Math.sin(a), .046*Math.cos(a))
  }
  for (const s of [-1, 1]) {
    body.blob(s*.243, .711, .234, .337, .239, .214, 11, skin, round)
    body.box(s*.477, .91, .195, .127, .481, .195, leather, -.245*s)
    body.box(s*.489, .92, .304, .11, .084, .027, gold, -.245*s)
    for (let i = 0; i < 5; i++)
      body.blob(s*(i+.5)*.069, .59+i*i*.008, .487-i*.015, .039, .043, .039, 7, dark, rand)
  }
  body.column(0, .6, .49, .043, 0, -.125, 6, hair, 0, .054)
  arm.blob(0, 0, 0, .21, .217, .218, 11, skin, rand)
  arm.column(0, -.49, 0, .113, .174, .484, 10, skin)
  arm.column(0, -.234, 0, .161, .17, .066, 10, gold)
  arm.column(0, -.93, .073, .09, .125, .484, 10, skin, 0, -.073)
  arm.column(0, -.902, .067, .117, .132, .18, 9, leather, 0, -.027)
  for (const i of [0, 1])
    arm.column(0, -.902+i*.144, .067-i*.022, .124+i*.012, .127+i*.012, .036, 9, gold)
  arm.blob(0, -.979, .083, .148, .138, .109, 10, skin, rand)
  for (let i = -1; i <= 1; i++) {
    arm.column(i*.091, -1.16, .14, .036, .05, .161, 7, skin, -i*.012, -.063)
    arm.column(i*.091, -1.16, .14, .037, 0, -.056, 6, hair, -i*.015, .041)
  }
  leg.column(0, -.343, 0, .123, .18, .388, 9, dark)
  leg.blob(0, -.215, .042, .147, .14, .139, 9, skin, rand)
  leg.blob(0, -.378, .06, .171, .103, .21, 10, skin, round)
  for (let i = -1; i <= 1; i++)
    leg.blob(i*.085, -.403, .222, .054, .041, .082, 7, hair, round)
  return { body: body.geometry(), arm: arm.geometry(), leg: leg.geometry() }
}
