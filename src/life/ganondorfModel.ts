import { Color } from 'three'
import { Batch, tau, type Point } from '../world/geometry.ts'

const iron = '#32334c', steel = '#555974', dark = '#1c1a2a'
const gold = '#edbd59', light = '#ffe69a', brass = '#ac7438', garnet = '#ab2247'
const leather = '#462634', hide = '#39303c', linen = '#f1dab1'
const skin = '#85875c', shadow = '#55583e', hair = '#c23b1e', copper = '#f26024'
const sides = [-1, 1]

// Elliptical sections, from the soles or chin upwards. Each row colours the
// band down to the previous row. Offsets let the profile lean or taper.
type Section = [y: number, width: number, depth: number, color: string, z?: number, x?: number]
function shape(b: Batch, sections: Section[], n = 12) {
  const rings = sections.map(([y, w, d, , z = 0, x = 0]) =>
    Array.from({ length: n }, (_, i): Point => {
      const a = i * tau / n
      return [x + w * Math.sin(a), y, z + d * Math.cos(a)]
    }))
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n
    for (let j = 1; j < rings.length; j++) {
      const lo = rings[j - 1], hi = rings[j]
      b.quad(lo[i], lo[k], hi[k], hi[i], sections[j][3])
    }
    for (const j of [0, sections.length - 1]) {
      const [y, , , color, z = 0, x = 0] = sections[j]
      b.tri([x, y, z], rings[j][i], rings[j][k], color)
    }
  }
}

// A raised, faceted centre and a narrow bevel follow the outline of each plate.
function plate(b: Batch, center: Point, outline: Point[], color: string, rim = gold, inset = .14) {
  const inner = outline.map(([x, y, z]): Point => [
    x + (center[0] - x) * inset, y + (center[1] - y) * inset, z + (center[2] - z) * inset,
  ])
  for (let i = 0; i < outline.length; i++) {
    const k = (i + 1) % outline.length
    b.quad(outline[i], outline[k], inner[k], inner[i], rim)
    b.tri(inner[i], inner[k], center, color)
  }
}

function stud(b: Batch, x: number, y: number, z: number, r: number, color: string, rim = gold) {
  const points = Array.from({ length: 10 }, (_, i): Point => {
    const a = tau * i / 10
    return [x + r * Math.cos(a), y + r * Math.sin(a), z]
  })
  plate(b, [x, y, z + r * .52], points, color, rim, .3)
}

// Follow the curvature of the breastplate with continuous raised gold lines.
function ridge(b: Batch, points: Point[], width: number, color: string) {
  const edges = points.map(([x, y, z], i) => {
    const prev = points[Math.max(0, i - 1)], next = points[Math.min(i + 1, points.length - 1)]
    const angle = Math.atan2(next[1] - prev[1], next[0] - prev[0])
    return sides.map((s): Point => [x - s*width*.6*Math.sin(angle), y + s*width*.6*Math.cos(angle), z])
  })
  for (let i = 1; i < points.length; i++) {
    b.quad(edges[i-1][0], edges[i][0], edges[i][1], edges[i-1][1], color)
  }
}

function head() {
  const b = new Batch()
  // Broad, squared jaw, a recessed eye line and tall bare forehead.
  shape(b, [
    [-.153, .106, .089, shadow, .063], [-.126, .145, .131, skin, .036],
    [-.058, .151, .148, skin, .024], [-.026, .174, .149, skin, .017],
    [.021, .166, .137, shadow, .02], [.062, .17, .15, skin, .015],
    [.148, .155, .141, skin, .007], [.186, .11, .108, skin],
  ])
  shape(b, [
    [-.127, .116, .102, '#85241c', -.059], [.001, .188, .159, hair, -.043],
    [.134, .183, .157, hair, -.037], [.184, .142, .135, copper, -.019],
    [.201, .089, .089, hair, -.034],
  ])
  // A low crest of swept locks, with alternating copper facets.
  for (let i = -3; i <= 3; i++) {
    const drop = i*i*.006
    const peak = .232 - drop + .005*Math.sin(i*2)
    const y = .159 - drop*.64 + .017*Math.sin(Math.abs(i))
    b.column(i*.043, y, .143 - drop, .022, .041, peak - y - .021,
      7, i % 2 ? hair : copper, .006*i, -.035)
    b.column(i*.049, peak - .021, .108 - drop, .041, .032, .021,
      7, i % 2 ? copper : hair, -.002*i, -.069)
    b.column(i*.047, peak, .039 - drop, .032, .021, -.035,
      7, i % 2 ? copper : hair, -.008*i, -.165 + drop)
  }
  for (const s of sides) {
    // Leaf-shaped ears with a hollow inner fold and a hanging gold ring.
    plate(b, [s*.184, -.012, .065], [
      [s*.133, .021, .067], [s*.254, .065, -.011], [s*.203, -.05, .027], [s*.161, -.061, .063],
    ], shadow, skin, .39)
    stud(b, s*.195, -.058, .049, .021, dark, light)
    for (let i = 0; i < 4; i++) {
      b.column(s*(.143 + .005*i), .137 - i*.045, .088, .042, .014, .037 - .025*i,
        6, i % 2 ? hair : copper, s*.035, -.136)
    }
    // Sideburns flow into the short, pointed beard under his chin.
    for (let i = 0; i < 4; i++)
      b.column(s*.141, -.037 - .023*i, .092, .035, .009, -.046, 6, i % 2 ? copper : hair, s*.025, -.078)
    b.column(s*.133, -.084, .092, .039, .026, -.083, 7, hair, -s*.033, .04)

    // Slanted sockets with a thin strip of amber beneath the overhanging brow.
    const yaw = s*.42
    plate(b, [s*.071, .003, .182], [
      [s*.019, -.009, .174], [s*.029, .018, .178], [s*.089, .033, .159],
      [s*.139, .04, .115], [s*.126, .002, .125], [s*.078, -.022, .163], [s*.037, -.021, .171],
    ], '#ffb21f', '#231921', .47)
    b.box(s*.065, .005, .183, .012, .023, .006, '#4b2019', s*.16, yaw)
    b.box(s*.055, .009, .188, .01, .01, .005, '#fff5a8', 0, yaw)
    plate(b, [s*.082, .047, .191], [
      [s*.012, .016, .185], [s*.04, .053, .181], [s*.11, .066, .146],
      [s*.177, .108, .092], [s*.131, .038, .141], [s*.047, .014, .181],
    ], hair, '#862414', .25)
    b.tri([s*.034, -.026, .169], [s*.148, -.004, .112], [s*.088, -.06, .151], '#a3a076')
    b.box(s*.048, -.105, .17, .102, .012, .016, '#362025', -s*.13, s*.27)
    b.box(s*.036, -.12, .17, .075, .011, .016, '#ada074', -s*.13, s*.26)
    b.box(s*.036, -.065, .185, .031, .025, .028, shadow, s*.26, yaw)

    // The diadem crosses the temples, continuing over the swept hair.
    b.box(s*.089, .125, .134, .15, .014, .016, gold, s*.34, s*.6)
    b.box(s*.163, .145, .023, .16, .017, .017, brass, -.15*s, 1.44*s)
    stud(b, s*.132, .143, .121, .023, steel, light)
    b.column(s*.16, .145, .072, .018, 0, .05, 5, gold, s*.028)
  }
  shape(b, [
    [-.081, .022, .021, shadow, .19], [-.062, .035, .04, '#a3a076', .192],
    [.035, .021, .02, skin, .166],
  ], 6)
  for (let i = -4; i <= 4; i++) {
    const z = .15 - .002*i*i
    b.column(i*.026, -.137, z, .026, .016, -.056 + .003*Math.abs(i), 5,
      i % 2 ? copper : hair, .005*i, .007)
  }
  for (let i = 0; i < 8; i++) {
    const a = tau*i/8
    b.box(.046*Math.sin(a), .099 + .046*Math.cos(a), .174, .011, .028, .013, gold, -a)
  }
  stud(b, 0, .099, .176, .042, '#4b2918', light)
  stud(b, -.006, .107, .194, .014, '#fff99c', gold)
  return b.geometry().scale(.92, 1, 1)
}

function mantle(b: Batch, near: boolean) {
  for (const s of sides) {
    // Raised wing plates, with the same outer edge at both distances.
    plate(b, [s*.513,.627,.103], [
      [s*.269,.572,.103], [s*.534,.536,.113], [s*.721,.769,-.057],
      [s*.533,.694,-.022], [s*.38,.706,-.067],
    ], garnet, gold, .21)
    if (near) {
      stud(b,s*.493,.615,.116,.048,'#f77cff',light)
      b.column(s*.419,.61,-.084,.078,0,.252,6,brass,s*.132,-.104)
      b.column(s*.398,.577,-.101,.086,0,.189,6,iron,s*.302,-.19)
    }
  }
}

function torso() {
  const b = new Batch()
  mantle(b, true)
  shape(b, [
    [-.115, .267, .179, hide], [-.02, .285, .195, hide], [.062, .252, .183, leather],
    [.15, .252, .188, dark], [.171, .275, .199, gold], [.316, .364, .235, iron],
    [.454, .397, .241, steel], [.541, .378, .196, iron], [.59, .25, .156, dark],
  ], 16)
  shape(b, [
    [.511, .192, .161, dark], [.614, .186, .155, dark], [.702, .126, .124, shadow, .026],
  ])
  // The collar flares up behind the jaw and opens at the throat.
  const collar = (i: number, t: number): Point => {
    const a = .72 + (tau - 1.44)*i/16
    return [(.209 + t*.058)*Math.sin(a), .5 + t*(.235 - .052*Math.cos(a)), (.181 + t*.026)*Math.cos(a)]
  }
  for (let i = 0; i < 16; i++) {
    const start = i === 0 ? .22 : i, end = i === 15 ? 15.78 : i+1
    for (const [low, high, color] of [[0, .91, iron], [.91, 1, gold]] as const)
      b.quad(collar(start, low), collar(end, low), collar(end, high), collar(start, high), color)
    if (i === 0 || i === 15) {
      const k = i === 0 ? 0 : 16, j = i === 0 ? start : end
      b.quad(collar(k, 0), collar(k, 1), collar(j, 1), collar(j, 0), light)
    }
  }

  plate(b, [0, .316, .295], [
    [0, .506, .246], [.271, .416, .194], [.208, .227, .171], [.119, .181, .2],
    [0, .096, .214], [-.119, .181, .2], [-.208, .227, .171], [-.271, .416, .194],
  ], iron, gold, .085)
  for (const s of sides) {
    // Layered pauldrons sit on the moving sleeves, under the collar clasps.
    for (let i = 0; i < 3; i++) {
      const x = s*(.461 - i*.074), y = .509 + .024*i, z = .004 + .048*i
      shape(b, [
        [y, .155, .161, dark, z, x], [y+.017, .161, .172, gold, z, x],
        [y+.065, .135, .131, iron, z, x-s*.026], [y+.081, .059, .082, steel, z, x-s*.054],
      ], 10)
      stud(b, x, y+.038, z+.159, .023, '#cc9db9', dark)
    }
    plate(b, [s*.245, .51, .249], [
      [s*.149, .421, .259], [s*.173, .545, .202], [s*.307, .616, .118],
      [s*.359, .58, .152], [s*.246, .44, .237],
    ], steel, gold)
    stud(b, s*.227, .492, .249, .038, garnet, light)
    ridge(b, [[s*.022, .323, .295], [s*.079, .363, .283], [s*.122, .336, .262],
      [s*.166, .348, .25], [s*.16, .376, .25], [s*.14, .375, .262]], .015, light)
    ridge(b, [[0, .315, .301], [s*.079, .301, .276], [s*.108, .262, .26],
      [s*.13, .273, .253]], .014, gold)
    ridge(b, [[0, .132, .235], [s*.043, .183, .248], [s*.07, .177, .238]], .013, gold)
  }
  // Folded, woven bib with a stepped olive and rust pattern.
  for (let i = 0; i < 2; i++) {
    const y = .368 + i*.061, z = .293 + .009*i, w = .136 + .035*i
    for (const s of sides) {
      b.quad([0, y, z], [s*w, y+.026, z-.034], [s*w, y+.099, z-.049], [0, y+.074, z-.013], linen)
      b.box(s*w*.5, y+.019, z-.014, w*1.04, .012, .012, brass, s*.18, s*.22)
      for (let k = 0; k < 3; k++) {
        const x = w*(k+.5)/3
        b.box(s*x, y+.04+.009*k, z-.007-.011*k, w/3, k === i ? .034 : .017,
          .009, (k+i)%2 ? '#ad603e' : '#697854', s*.16, s*.22)
      }
    }
  }
  stud(b, 0, .348, .301, .026, garnet, gold)

  // A wine-red sash and a belt of articulated gold links and pendants.
  shape(b, [
    [-.035, .304, .213, dark], [.026, .292, .21, leather], [.042, .283, .202, light],
    [.074, .26, .191, garnet],
  ], 20)
  for (let i = 0; i < 20; i++) {
    const a = i*tau/20, x = Math.sin(a), z = Math.cos(a)
    b.box(.304*x, -.007, .215*z, .061, .061, .025, gold, Math.PI/4, a)
    b.box(.316*x, -.007, .228*z, .034, .034, .016, dark, Math.PI/4, a)
    b.column(.306*x, -.068, .216*z, .008, .015, .034, 6, light)
  }
  return b.geometry()
}

export const elbowY = -.295

function sleeve() {
  const b = new Batch()
  shape(b, [
    [elbowY-.063, .083, .081, hide], [elbowY, .113, .106, hide],
    [-.22, .123, .121, hide], [-.205, .139, .13, brass], [-.187, .146, .135, linen],
    [-.168, .143, .138, dark], [-.155, .146, .14, garnet], [-.037, .157, .149, hide],
    [.045, .141, .14, hide], [.105, .078, .094, dark],
  ])
  return b.geometry()
}

function gauntlet(open: boolean) {
  const b = new Batch()
  shape(b, [
    [-.276, .074, .078, dark], [-.253, .083, .086, gold], [-.148, .101, .107, steel],
    [-.126, .115, .123, gold], [-.058, .123, .122, iron], [-.043, .126, .127, gold],
    [-.01, .119, .12, leather], [.036, .081, .093, hide],
  ], 10)
  // The outside of the raised forearm faces forward when the elbow folds.
  const face = open ? -1 : 1
  plate(b, [0, -.143, face*.146], [
    [-.092, -.034, face*.105], [.092, -.034, face*.105], [.075, -.163, face*.096],
    [.043, -.183, face*.106], [0, -.285, face*.083], [-.043, -.183, face*.106], [-.075, -.163, face*.096],
  ], iron)
  b.box(0, -.103, face*.133, .043, .043, .018, garnet, Math.PI/4)
  shape(b, [
    [-.379, .074, .041, shadow], [-.321, .088, .058, skin], [-.26, .066, .053, shadow],
  ], 9)
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5)*.037, length = open ? .087 - .014*Math.abs(i-1) : .045
    const spread = open ? x*.66 : 0
    b.column(x, -.355, .002, .023, .019, -length, 7, skin, spread, .01)
    b.column(x+spread, -.355-length, .012, .019, .014, open ? -.029 : .006, 7,
      shadow, open ? -.027 : -.008, open ? .046 : .057)
  }
  b.column(-.068, -.307, .015, .032, .022, -.067, 7, skin, open ? -.051 : .015, .034)
  b.column(open ? -.119 : -.053, -.374, .049, .022, .015, -.013, 6, shadow, .024, .031)
  return b.geometry()
}

export const stance = .097
function leg() {
  const b = new Batch()
  shape(b, [
    [-.408, .118, .119, dark], [-.344, .137, .134, hide], [-.298, .153, .15, '#483c49'],
    [-.151, .164, .164, hide], [-.075, .158, .157, dark], [.012, .129, .133, hide],
  ])
  // Overlapping hip plates. The other leg mirrors this one.
  for (let i = 0; i < 2; i++) {
    const y = -.157 + .083*i, z = .167 + .014*i
    plate(b, [.113, y, z], [
      [.026, y+.051, z-.003], [.123, y+.064, z-.027], [.187, y+.04, .019],
      [.191, y-.061, .015], [.132, y-.105, .109], [.053, y-.049, .16],
    ], i ? iron : steel)
    stud(b, .072, y+.008, z+.004, .016, garnet)
  }
  shape(b, [
    [-.731, .105, .116, dark], [-.65, .108, .114, iron], [-.575, .112, .11, iron],
    [-.462, .142, .142, steel], [-.447, .154, .154, gold], [-.394, .154, .154, iron],
    [-.379, .156, .155, light], [-.346, .142, .144, brass],
  ])
  plate(b, [0, -.532, .17], [
    [0, -.466, .164], [.112, -.428, .127], [.073, -.611, .104], [.105, -.696, .147],
    [0, -.66, .167], [-.105, -.696, .147], [-.073, -.611, .104], [-.112, -.428, .127],
  ], iron, gold, .105)
  plate(b, [0, -.37, .194], [
    [0, -.275, .158], [.082, -.314, .129], [.118, -.392, .115], [0, -.441, .168],
    [-.118, -.392, .115], [-.082, -.314, .129],
  ], steel)
  for (const s of sides) stud(b, s*.071, -.368, .163, .014, light)
  shape(b, [
    [-.794, .127, .193, dark, .075], [-.763, .134, .201, dark, .075],
    [-.714, .129, .186, steel, .071], [-.699, .126, .184, linen, .066],
    [-.681, .118, .148, leather, .053], [-.646, .096, .108, dark, .015],
  ])
  // Counter the splayed stance at the soles so both boots sit flat.
  for (let i = 0; i < b.positions.length; i += 3) {
    if (b.positions[i+1] < -.7) b.positions[i+1] -= b.positions[i] * Math.tan(stance)
  }
  return b.geometry()
}

export const capeLength = 1.29
function cape(near = true) {
  const b = new Batch()
  const columns = near ? 32 : 12, rows = near ? 14 : 4
  const point = (i: number, j: number): Point => {
    const u = i/columns*2 - 1, v = j/rows
    const fold = Math.cos(5*Math.PI*u + 1.3*v)
    const hem = .062*fold + .16*u*u - .102*u
    return [u*(.353 + .448*v) - .136*v*v, -v*capeLength + v**4*hem,
      -.09*(1-u*u) - .204*v + (.017 + .06*v)*fold]
  }
  const wine = new Color('#932f41'), plum = new Color('#411b39')
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const color = j === rows-1 || i === 0 || i === columns-1 ? brass
      : wine.clone().lerp(plum, j/rows).multiplyScalar(.83 + .17*Math.cos(5*tau*i/columns))
    b.quad(point(i, j), point(i+1, j), point(i+1, j+1), point(i, j+1), color)
  }
  return b.geometry()
}

// Held in the right hand, with the point ahead of him just above the ground.
function hilt() {
  const b = new Batch()
  b.box(0, 0, 0, 0.07, 0.07, 0.34, leather)
  b.box(0, 0, 0.19, 0.4, 0.09, 0.08, gold)
  for (const s of [-1, 1]) {
    b.box(s * .109, 0, .19, .062, .105, .093, iron, Math.PI / 4)
    stud(b, s * .109, 0, .239, .035, garnet, light)
  }
  for (const s of [-1, 1]) b.box(s * 0.21, 0, 0.23, 0.08, 0.1, 0.15, iron, 0, s * 0.4)
  b.box(0, 0, -0.2, 0.12, 0.12, 0.12, gold, Math.PI / 4)
  return b.geometry()
}
function blade() {
  const b = new Batch()
  const rim = '#a040ff', core = '#efd2ff'
  const wide = 0.105, thick = 0.03, long = 1.02, from = 0.22
  for (const s of [-1, 1]) {
    // Two bevels on each side, bright along the ridge.
    for (const t of [-1, 1]) {
      b.quad([0, t * thick, from], [s * wide, 0, from], [s * wide * 0.86, 0, from + long], [0, t * thick, from + long], s < 0 ? core : rim)
      b.tri([0, t * thick, from + long], [s * wide * 0.86, 0, from + long], [0, 0, from + long + 0.24], s < 0 ? core : rim)
    }
  }
  return b.geometry()
}

function distantModel() {
  const head = new Batch(), torso = new Batch(), sleeve = new Batch(), leg = new Batch(), glove = new Batch()
  shape(head,[[-.163,.111,.093,shadow,.047],[-.038,.171,.143,skin,.019],
    [.146,.162,.148,skin],[.199,.136,.14,hair]],8)
  head.column(0,-.125,-.069,.123,.192,.305,8,hair)
  head.column(0,.143,0,.192,.122,.083,8,copper)
  head.column(0,-.173,.083,.061,.126,.075,7,hair)
  head.box(0,.094,.147,.282,.052,.044,gold)
  head.box(0,.106,.171,.068,.068,.021,garnet,Math.PI/4)
  for (const s of sides) {
    head.box(s*.074,.027,.151,.097,.034,.036,dark,s*.28)
    head.column(s*.153,-.044,.034,.051,0,.113,4,skin,s*.104,-.055)
  }
  mantle(torso, false)
  shape(torso,[[-.319,.365,.255,dark],[-.036,.313,.228,iron],[.043,.283,.217,gold],
    [.431,.391,.263,iron],[.562,.289,.199,steel],[.688,.136,.132,skin]],8)
  for (const s of sides) {
    torso.box(s*.121,.374,.231,.033,.285,.044,gold,-s*.98,s*.35)
    torso.box(s*.112,.219,.225,.04,.239,.045,brass,-s*1.17,s*.25)
    torso.column(s*.439,.491,0,.187,.142,.08,7,steel)
  }
  torso.box(0,.324,.266,.072,.072,.041,garnet,Math.PI/4)
  sleeve.column(0,-.347,0,.111,.169,.426,7,hide)
  sleeve.column(0,-.032,0,.189,.154,.135,7,brass)
  glove.column(0,-.41,.016,.081,.13,.442,7,iron)
  glove.column(0,-.246,0,.112,.12,.064,7,gold)
  leg.column(0,-.781,0,.116,.155,.8,7,iron)
  leg.column(0,-.426,0,.155,.155,.081,7,brass)
  leg.box(0,-.727,.061,.239,.133,.379,dark)
  return { head:head.geometry(), torso:torso.geometry(), sleeve:sleeve.geometry(),
    hand:glove.geometry(), fist:glove.geometry(), leg:leg.geometry(), cape:cape(false), hilt:hilt(), blade:blade() }
}

export function ganondorfModel(near = true) {
  if (!near) return distantModel()
  return {
    head: head(), torso: torso(), sleeve: sleeve(), fist: gauntlet(false), hand: gauntlet(true),
    leg: leg(), cape: cape(), hilt: hilt(), blade: blade(),
  }
}
