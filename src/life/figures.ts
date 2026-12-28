import { pineLog } from '../build/models.ts'
import { Batch, type Point } from '../world/geometry.ts'
import { heroArm, jewel, link, rhomam, royalSleeve, skirt, sword, zelda } from './heroes.ts'
import type { Role } from './routines.ts'

const leather = '#673618',
  sole = '#382126',
  cream = '#fff2ca',
  brass = '#ffc449'
const skin = '#ffbb7a',
  fur = '#cc6522',
  wool = '#fffae5'
const coats = {
  knight: '#174899',
  archer: '#08755c',
  farmer: '#4e992d',
  logger: '#b63e21',
  smith: '#593335',
  local: '#1381b8',
  carrier: '#ab4171',
  baker: '#d6452c',
  merchant: '#883e94',
  fisher: '#f0b631',
}

function wearsCoat(part: Part): part is keyof typeof coats {
  return Object.hasOwn(coats, part)
}

// Keep the large folds and the outline of each trade's clothing at both distances.
function costume(b: Batch, role: keyof typeof coats, royal: boolean, near: boolean) {
  const navy = '#193053', ruby = '#c32846', jade = '#13bd99'
  const scarf = role === 'fisher' ? navy : role === 'local' ? jade : role === 'farmer' ? ruby : '#ffa52d'
  if (role === 'local' || role === 'fisher' || role === 'farmer' || role === 'carrier') {
    b.column(0, .395, 0, .296, .269, .117, near ? 9 : 6, scarf)
    b.tri([-.214,.431,.234],[.181,.419,.247],[.071,.211,.284],scarf)
    if (near) {
      b.tri([-.184,.421,.247],[.066,.237,.288],[.018,.315,.295],cream)
      jewel(b, .142, .411, .257, .048, navy)
      b.column(0,-.093,0,.264,.253,.039,8,scarf)
    }
  }
  if (role === 'knight') {
    const trim = royal ? '#ffe173' : '#e5f4fc'
    for (const s of [-1,1]) {
      b.quad([0,.209,.266],[s*.194,.32,.201],[s*.198,.416,.186],[0,.336,.28],trim)
      b.tri([0,.181,.258],[s*.182,.287,.206],[0,.229,.278],brass)
      // Swept wings on the royal helmet and a steel visor on the patrol helmet.
      if (royal) {
        b.tri([s*.334,.423,.157],[s*.548,.368,.09],[s*.338,.158,.146],brass)
        b.tri([s*.334,.394,.161],[s*.506,.36,.113],[s*.338,.201,.154],'#174899')
        for (let i=0; i<(near ? 3 : 1); i++)
          b.column(s*.277,.866-i*.034,.103,.071,0,.325-i*.065,5,i===1 ? cream : brass,s*(.177+i*.044),-.127)
      } else {
        b.box(s*.274,.288,.139,.171,.245,.109,'#56698a',s*.317)
        b.box(s*.274,.233,.195,.184,.044,.025,trim,s*.317)
        b.box(s*.157,.789,.29,.26,.061,.092,navy,s*.17,s*.43)
        if (near) for (let i=0;i<3;i++)
          b.box(s*(.226+i*.032),.615,.229-i*.03,.027,.132,.029,navy,-s*.17)
      }
    }
    return
  }
  if (role === 'merchant') {
    b.column(0,.873,0,.355,.388,.133,9,'#592965')
    b.column(0,1.003,0,.388,.22,.187,9,coats.merchant,-.094,-.054)
    b.column(0,.949,0,.39,.39,.048,9,brass)
    b.column(-.218,1.105,0,.078,0,.325,5,jade,-.194,-.091)
    if (near) {
      jewel(b,0,1.006,.375,.104,jade, .54)
      for (const s of [-1,1]) for (let i=0;i<4;i++)
        b.box(s*(.033+i*.056),.303+i*i*.014,.287-i*.013,.055,.065,.037,brass,Math.PI/4)
    }
  } else if (role === 'baker') {
    b.column(0,.955,-.022,.33,.32,.192,9,wool)
    for (let i=-1;i<=1;i++) {
      b.column(i*.191,1.103,0,.163,.117,i ? .182 : .243,near ? 8 : 5,wool)
      if (near) b.box(i*.072,.31,.267,.044,.044,.025,ruby,Math.PI/4)
    }
    b.column(0,.942,-.022,.353,.35,.049,9,ruby)
    if (near) for (let i=0;i<3;i++) {
      b.column(-.198+i*.062,.03,.212,.048,.036,.241-i*.035,6,'#cb762a',-.049,.039)
      b.box(-.227+i*.062,.184-i*.034,.277,.057,.024,.019,cream,.49)
    }
  } else if (role === 'smith') {
    b.column(0,.863,0,.321,.299,.112,8,leather)
    for (const s of [-1,1]) {
      b.box(s*.139,.936,.282,.242,.184,.094,brass,0,s*.389)
      b.box(s*.139,.936,.332,.193,.139,.055,navy,0,s*.389)
      if (near) {
        b.box(s*.13,.955,.363,.114,.033,.011,'#68deef',.53,s*.389)
        b.column(s*.282,.354,0,.143,.098,.101,7,'#525167')
      }
    }
  } else if (role === 'logger') {
    b.column(0,1.134,0,.084,.067,.137,6,cream)
    if (near) for (const s of [-1,1]) {
      b.box(s*.269,.694,0,.104,.227,.28,'#742735')
      b.box(s*.291,.665,.017,.089,.133,.244,cream)
      for (let i=0;i<3;i++) b.box(s*(.047+i*.086),.961,.318-i*.027,.038,.139,.051,'#df6939',0,s*.313)
    }
  } else if (role === 'archer') {
    for (const s of [-1,1]) {
      b.tri([0,.31,.301],[s*.39,.272,.104],[s*.199,.513,.19],'#5baf55')
      b.tri([0,.31,.301],[s*.39,.272,.104],[s*.227,.16,.196],'#246243')
      if (near) b.column(s*.249,.891,.037,.075,0,.358,5,cream,s*.18,-.247)
    }
    if (near) jewel(b,0,.324,.304,.071,'#42d39b')
  } else if (role === 'carrier') {
    b.box(.172,.184,.219,.236,.227,.107,leather,0,.35)
    if (near) {
      b.box(.172,.242,.272,.232,.093,.069,'#cf7135',0,.35)
      jewel(b,.17,.202,.311,.043,brass)
      for (const s of [-1,1]) b.box(s*.157,.327,.218,.048,.304,.077,leather,s*.24)
      b.box(0,.503,-.33,.579,.133,.169,cream)
      for (const s of [-1,1]) b.box(s*.156,.505,-.33,.056,.152,.182,leather)
    }
  } else if (role === 'local') {
    for (const s of [-1,1]) {
      b.column(s*.242,.713,-.059,.118,.074,-.436,6,'#ec8e25',s*.076,.223)
      if (near) {
        b.column(s*.318,.278,.164,.081,.061,.061,6,ruby)
        b.column(s*.318,.282,.164,.071,0,-.137,6,'#ed8723',s*.053)
      }
    }
  } else if (role === 'farmer' || role === 'fisher') {
    for (const s of [-1,1]) {
      b.box(s*.132,.225,.21,.076,.365,.059,role==='farmer' ? leather : navy,s*.204)
      if (near) jewel(b,s*.124,.184,.245,.038,brass)
    }
    if (near && role==='farmer') {
      for (let i=0;i<6;i++) {
        const a=i*Math.PI/3
        b.column(-.268+.049*Math.sin(a),1.004+.052*Math.cos(a),.177,.043,0,.054,5,cream,0,.06)
      }
      jewel(b,-.268,1.031,.235,.049,'#f47721')
    } else if (near) {
      b.column(0,.977,0,.311,.269,.069,9,navy)
      jewel(b,0,1.001,.29,.077,'#3ed6d2')
      for (const s of [-1,1]) b.column(s*.109,.588,.225,.074,0,-.091,6,'#874220',s*.089,.013)
    }
  }
}

function royalCape(b: Batch) {
  const blue = '#1661d9'
  // The gold hem shares edges with the pleats so the two never overlap.
  for (const s of [-1, 1]) {
    const fold = (x: number, inset: number, drop: number): Point => [
      s * x * (0.32 + 0.1 * drop),
      0.45 - (0.85 - 0.09 * x) * drop,
      -0.29 - 0.17 * drop + inset,
    ]
    const panels = [
      [0, 0, blue],
      [0.42, 0, '#103d9e'],
      [0.67, 0.085, '#2675eb'],
      [0.89, 0.06, brass],
      [1, 0.12, brass],
    ] as const
    for (let i = 0; i < panels.length - 1; i++) {
      const [x, z, color] = panels[i], [u, v] = panels[i + 1]
      b.quad(fold(x, z, 0), fold(u, v, 0), fold(u, v, 0.92), fold(x, z, 0.92), color)
      b.quad(fold(x, z, 0.92), fold(u, v, 0.92), fold(u, v, 1), fold(x, z, 1), brass)
    }
    // Drape the mantle over the pauldrons and fasten it beside the breastplate.
    b.quad(fold(0, 0, 0), fold(0.42, 0, 0), [s * 0.21, 0.49, -0.035], [0, 0.49, -0.035], blue)
    b.quad(fold(0.42, 0, 0), fold(0.67, 0.085, 0), [s * 0.29, 0.44, -0.06], [s * 0.21, 0.49, -0.035], blue)
    b.column(s * 0.26, 0.34, 0, 0.19, 0.18, 0.045, 8, brass)
    b.column(s * 0.26, 0.385, 0, 0.18, 0.1, 0.12, 8, blue, -s * 0.06)
    b.box(s * 0.18, 0.41, 0.193, 0.085, 0.085, 0.055, brass, Math.PI / 4)
  }
  b.quad([0, 0.28, -0.34], [0.12, 0.09, -0.378], [0, -0.1, -0.416], [-0.12, 0.09, -0.378], brass)
}

// Figures face +Z. Bodies pivot at the waist, limbs at the shoulder or hip.
function villager(b: Batch, role: keyof typeof coats, royalGuard = false) {
  const coat = coats[role],
    smith = role === 'smith'
  const hair = smith ? '#41201e' : role === 'local' ? '#e79227' : '#843713'
  const face = smith ? '#c87847' : skin
  const hat = role === 'farmer' || role === 'fisher'
  costume(b,role,royalGuard,true)
  b.column(0, -0.09, 0, 0.255, 0.2, 0.27, 8, coat)
  b.column(0, 0.12, 0, 0.21, 0.255, 0.34, 8, coat)
  b.column(0, 0.1, 0, 0.233, 0.228, 0.08, 8, leather)
  b.box(0, 0.14, 0.22, 0.11, 0.09, 0.04, brass)
  b.column(0, 0.43, 0, 0.26, 0.19, 0.1, 8, smith ? '#db5925' : cream)
  if (smith || role === 'merchant' || role === 'baker' || role === 'carrier') {
    const apron = smith ? '#a15026' : '#fff3c9'
    b.box(0, 0.15, 0.224, 0.31, 0.54, 0.05, apron)
    b.box(0, 0.07, 0.258, 0.21, 0.13, 0.025, smith ? leather : '#efb96a')
  }
  b.column(0, 0.51, 0, 0.233, 0.296, 0.38, 9, face)
  b.column(0, 0.84, -0.02, 0.316, 0.22, 0.16, 9, hair)
  b.column(0, 0.54, -0.132, 0.175, 0.264, 0.34, 8, hair)
  // Tapered locks under the hat, also visible from the overhead camera.
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.096, z = -0.32 + i * i * 0.023
    b.column(x, 0.84, z, 0.093, 0, -0.28 - (i % 2 === 0 ? 0.05 : 0), 5, hair, x * 0.22, 0.026)
  }
  b.column(0, 0.663, 0.246, 0.039, 0, -0.051, 5, face, 0, 0.052)
  if (!smith && role !== 'logger')
    b.tri([-0.052, 0.595, 0.245], [0, 0.566, 0.241], [0.052, 0.595, 0.245], '#a44839')
  for (const s of [-1, 1]) {
    const x = s * 0.108
    b.box(x, 0.69, 0.246, 0.076, 0.085, 0.035, cream)
    b.box(x, 0.695, 0.265, 0.05, 0.076, 0.016, '#291c24')
    b.tri([x, 0.723, 0.275], [x - 0.022, 0.71, 0.275], [x, 0.7, 0.275], wool)
    b.box(x, 0.766, 0.247, 0.112, 0.024, 0.04, hair, s * (smith ? 0.3 : -0.12), s * 0.33)
    const tip: Point = [s * 0.397, 0.807, -0.078]
    b.column(s * 0.253, 0.648, 0, 0.078, 0, 0.159, 5, face, s * 0.144, -0.078)
    b.tri([s * 0.274, 0.668, 0.071], tip, [s * 0.271, 0.727, 0.033], '#da7449')
    b.box(s * 0.222, 0.82, 0.133, 0.094, 0.173, 0.119, hair)
    b.box(s * 0.163, 0.62, 0.206, 0.072, 0.038, 0.055, '#e4794b')
  }
  // Role-specific silhouettes and fastenings share the torso's instance.
  if (role === 'merchant' || role === 'local') {
    if (role === 'local') jewel(b, 0, 1.004, 0.237, 0.083, '#f65144', 0.82)
    for (const s of [-1, 1]) jewel(b, s * 0.304, 0.624, 0.027, 0.051, brass)
  } else if (role === 'carrier') {
    b.box(0, 0.177, -0.293, 0.433, 0.462, 0.203, leather)
    b.box(0, 0.318, -0.396, 0.451, 0.211, 0.055, '#ba6431')
    jewel(b, 0, 0.225, -0.425, 0.066, brass)
  } else if (role === 'farmer' || role === 'fisher') {
    for (let i = 0; i < 3; i++)
      b.column(-0.219, 0.973, 0.155, 0.053, 0, 0.148 + i * 0.051, 5,
        role === 'farmer' ? '#83ba39' : cream, -0.146 + i * 0.069, -0.048)
  }
  if (smith || role === 'logger') {
    for (const s of [-1, 1]) {
      b.column(s * 0.067, 0.557, 0.234, 0.084, 0, -0.177, 6, hair, s * 0.023, 0.036)
      jewel(b, s * 0.125, 0.353, 0.257, 0.032, brass)
    }
    if (role === 'logger') {
      b.column(0, 0.91, 0, 0.34, 0.21, 0.24, 9, coat)
      b.column(0, 0.9, 0, 0.35, 0.34, 0.084, 9, '#6d2630')
      for (const side of [-1, 1]) b.box(0.13 * side, 0.32, 0.2, 0.069, 0.34, 0.056, leather)
    }
    b.column(0, 0.455, 0.05, 0.15, 0.285, 0.17, 8, hair)
    b.box(0, 0.58, 0.22, 0.3, 0.08, 0.15, hair)
  } else if (role === 'carrier' || role === 'baker') {
    b.column(0, 0.9, -0.04, 0.325, 0.19, 0.19, 8, role === 'carrier' ? coat : cream)
    b.column(0, 0.63, -0.27, 0.095, 0.126, 0.3, 7, hair)
  } else if (role === 'knight') {
    const steel = '#a8bed2'
    b.column(0, 0.79, 0, 0.36, 0.26, 0.29, 9, steel)
    b.column(0, 0.8, 0, 0.37, 0.37, 0.065, 9, brass)
    b.box(0, 0.69, 0.286, 0.07, 0.22, 0.065, steel)
    b.column(0, 1.05, 0, 0.115, 0.15, 0.28, 7, '#ec412a', 0, -0.18)
    b.box(0, 1.22, -0.26, 0.14, 0.16, 0.32, '#c52a25')
    for (const s of [-1, 1]) {
      b.column(s * 0.275, 0.26, 0, 0.15, 0.1, 0.16, 7, steel)
      b.box(s * 0.29, 0.63, 0, 0.09, 0.29, 0.32, steel)
    }
    if (royalGuard) royalCape(b)
    else b.box(0, 0.05, -0.26, 0.49, 0.72, 0.09, '#c52929')
    jewel(b, 0, 0.29, 0.247, 0.106, royalGuard ? '#44eee0' : '#cd2943')
    for (const s of [-1, 1]) {
      b.tri([0, 0.97, 0.318], [s * 0.203, 0.94, 0.251], [0, 0.857, 0.354], brass)
      b.column(s * 0.275, 0.253, 0, 0.157, 0.149, 0.038, 7, brass)
    }
  } else if (role === 'archer') {
    jewel(b, 0.222, 0.922, 0.222, 0.061, '#51ebbf')
    b.column(0, 0.83, -0.02, 0.38, 0.32, 0.09, 10, '#105442')
    b.column(0, 0.9, -0.02, 0.32, 0.14, 0.24, 9, coat, 0, -0.12)
    b.column(0, 0.91, -0.02, 0.326, 0.29, 0.05, 9, brass)
    b.column(0.23, 0.94, 0, 0.04, 0.08, 0.26, 6, '#ff6734', 0.1, -0.17)
    b.column(0.33, 1.2, -0.17, 0.08, 0, 0.13, 6, '#ffb338', 0.04, -0.09)
    b.box(0, 0.25, 0.24, 0.08, 0.5, 0.035, leather, -0.91)
    b.column(0.08, 0, -0.26, 0.1, 0.14, 0.69, 8, leather, 0.22, 0)
    b.column(0.3, 0.69, -0.26, 0.15, 0.15, 0.06, 8, brass)
    for (const i of [-1, 0, 1]) {
      b.column(0.3 + i * 0.065, 0.75, -0.26, 0.028, 0.045, 0.19 - i * 0.045, 5, cream, 0.08, 0)
    }
  } else if (hat) {
    if (role === 'fisher') {
      // A sou'wester: a rounded crown and a brim that is longer at the back.
      b.column(0, 0.88, -0.05, 0.42, 0.38, 0.07, 10, '#f0b631', 0, -0.06)
      b.column(0, 0.93, 0, 0.32, 0.18, 0.2, 9, '#f6c443')
      b.column(0, 0.94, 0, 0.325, 0.31, 0.05, 9, '#d18f1c')
    } else {
      const color = role === 'farmer' ? '#ffca4c' : '#c56831'
      b.column(0, 0.89, 0, 0.46, 0.34, 0.072, 10, color)
      b.column(0, 0.95, 0, 0.293, 0.14, 0.22, 9, color)
      b.column(0, 0.946, 0, 0.31, 0.272, 0.076, 9, role === 'farmer' ? '#cb4726' : '#643729')
    }
  } else {
    b.column(0, 0.92, 0, 0.302, 0.19, 0.159, 9, coat, 0, -0.066)
    b.column(0, 1.072, -0.065, 0.19, 0, 0.06, 9, coat, 0, -0.22)
  }
}

function dog(b: Batch) {
  for (const s of [-1,1]) {
    b.tri([s*.213,.61,.388],[s*.113,.45,.421],[s*.26,.45,.398],'#a54731')
    b.column(s*.162,.237,.416,.089,0,.064,6,cream,s*.127,.046)
    b.box(s*.116,.356,.526,.021,.022,.011,wool)
    b.tri([s*.207,.141,.403],[0,-.167,.422],[0,.148,.403],'#ce2539')
    b.tri([s*.207,.139,.404],[0,-.181,.428],[0,-.139,.426],brass)
    b.column(s*.153,.136,-.146,.092,0,-.192,7,'#9b431e',s*.066,.078)
  }
  b.column(0,.201,.589,.046,.053,-.098,7,'#f9757a',0,.015)
  jewel(b, 0, 0.082, 0.361, 0.066, brass)
  b.box(0, 0, 0, 0.38, 0.35, 0.68, fur)
  b.box(0, -0.068, 0.29, 0.34, 0.26, 0.21, cream)
  b.box(0, 0.13, 0.23, 0.411, 0.105, 0.23, '#dd2520')
  b.box(0, 0.295, 0.31, 0.45, 0.37, 0.38, fur)
  b.box(0, 0.236, 0.53, 0.29, 0.171, 0.18, cream)
  b.box(0, 0.29, 0.627, 0.115, 0.077, 0.06, sole)
  b.box(0, 0.39, 0.508, 0.081, 0.21, 0.027, cream)
  for (const s of [-1, 1]) {
    b.column(s * 0.153, 0.44, 0.31, 0.13, 0.02, 0.25, 5, fur, 0.064 * s)
    b.box(s * 0.124, 0.34, 0.51, 0.052, 0.067, 0.024, sole)
  }
}

function hen(b: Batch) {
  for (let i=-2;i<=2;i++) {
    b.column(i*.033,.013,-.156,.098,0,.362-i*i*.04,6,i%2 ? '#327a78' : '#173e52',i*.047,-.24)
    b.column(0,.354,.141+i*.044,.045,0,.133-i*i*.016,6,'#ef3017',0,.036)
  }
  for (const s of [-1,1]) for (let i=0;i<3;i++)
    b.column(s*.197,.076,.074-i*.068,.065,0,-.125,6,i%2 ? cream : '#cf7335',s*.086,-.097)
  b.column(0, 0.168, 0.263, 0.042, 0, -0.094, 6, '#d42a22', 0, 0.033)
  b.column(0, -0.15, 0, 0.132, 0.233, 0.2, 8, cream)
  b.column(0, 0.05, 0, 0.233, 0.122, 0.13, 8, wool)
  b.box(0, 0.215, 0.151, 0.234, 0.232, 0.218, wool)
  b.box(0, 0.348, 0.149, 0.086, 0.117, 0.187, '#ef3017')
  b.box(0, 0.196, 0.299, 0.114, 0.084, 0.108, brass)
  b.box(0, 0.124, -0.21, 0.154, 0.228, 0.133, '#6b4034')
  for (const s of [-1, 1]) {
    b.box(s * 0.19, 0, 0, 0.112, 0.158, 0.195, '#e9b470')
    b.box(s * 0.092, 0.254, 0.257, 0.041, 0.042, 0.027, sole)
  }
}

export type Part =
  | Role
  | 'royalGuard'
  | 'linkArm'
  | 'zeldaArm'
  | 'royalSleeve'
  | 'linkBoot'
  | 'sword'
  | 'magicSword'
  | 'skirt'
  | 'can'
  | 'drop'
  | 'fisher'
  | 'bow'
  | 'arm'
  | 'boot'
  | 'axe'
  | 'log'
  | 'hammer'
  | 'produce'
  | 'catch'
  | 'bucket'
  | 'hoe'
  | 'paw'
  | 'tail'
  | 'hoof'
  | 'claw'
  | 'muzzle'
// Use the same joint origins as the close models. A null result keeps the
// existing batch for inexpensive pieces such as tools, paws and hooves.
export function distantFigure(part: Part) {
  const b = new Batch()
  if (part === 'dog') {
    b.box(0,0,0,.392,.358,.684,fur)
    b.box(0,.29,.315,.448,.373,.387,fur)
    b.box(0,.238,.527,.29,.173,.18,cream)
    b.box(0,.298,.622,.12,.081,.067,sole)
    b.tri([-.216,.143,.385],[.216,.143,.385],[0,-.17,.42],'#ce2539')
    for (const s of [-1,1]) {
      b.column(s*.15,.442,.31,.136,0,.248,4,fur,s*.069)
      b.box(s*.122,.349,.509,.058,.068,.024,sole)
    }
  } else if (part === 'hen') {
    b.column(0,-.15,0,.161,.238,.274,6,cream)
    b.box(0,.21,.153,.242,.24,.222,wool)
    b.box(0,.374,.141,.098,.143,.228,'#ef3017')
    b.box(0,.193,.294,.127,.089,.129,brass)
    b.column(0,.05,-.149,.159,0,.288,5,'#173e52',0,-.243)
    for (const s of [-1,1]) b.box(s*.092,.25,.26,.049,.048,.024,sole)
  } else if (part === 'sheep') {
    for (const z of [-.236,.236]) {
      b.column(0,-.289,z,.273,.418,.384,7,wool)
      b.column(0,.095,z,.418,.277,.243,7,wool)
    }
    b.column(0,.057,.414,.292,.301,.104,6,'#b52f45')
  } else if (part === 'muzzle') {
    b.box(0,0,.135,.372,.393,.366,sole)
    b.column(0,.157,.109,.274,.199,.158,6,wool)
    for (const s of [-1,1]) {
      b.column(s*.15,.19,.133,.107,0,.066,5,'#ca9255',s*.249,.09)
      b.box(s*.11,.057,.319,.063,.071,.032,cream)
    }
  } else if (part === 'skirt') {
    b.column(0,-.54,0,.435,.196,.563,8,'#b41c77')
    b.column(0,-.548,0,.44,.416,.064,8,brass)
    b.tri([-.182,-.492,.384],[.182,-.492,.384],[0,.008,.221],cream)
  } else if (part === 'linkArm' || part === 'zeldaArm' || part === 'royalSleeve') {
    const king = part === 'royalSleeve'
    b.column(0,-.401,0,.077,.094,.142,5,skin)
    b.column(0,-.286,0,.099,king ? .166 : .128,.322,6,
      king ? '#473135' : part === 'linkArm' ? '#578629' : '#dc8fc7')
    b.column(0,-.304,0,.108,.11,.064,5,brass)
  } else if (part === 'linkBoot') {
    b.column(0,-.381,0,.102,.107,.415,6,leather)
    b.box(0,-.409,.049,.206,.153,.296,leather)
  } else if (part === 'arm' || part === 'boot') {
    if (part === 'arm') {
      b.column(0,-.311,0,.085,.111,.356,4,cream)
      b.column(0,-.392,.021,.081,.087,.113,4,skin)
    } else {
      b.box(0,-.155,0,.154,.337,.165,'#48405c')
      b.box(0,-.377,.036,.179,.236,.253,leather)
    }
  } else if (part === 'link' || part === 'zelda' || part === 'rhomam' || part === 'royalGuard' || wearsCoat(part)) {
    const king = part === 'rhomam', hero = part === 'link', princess = part === 'zelda'
    const guard = part === 'royalGuard', knight = guard || part === 'knight'
    const role = guard ? 'knight' : part
    const coat = role === 'rhomam' ? '#473135' : role === 'link' ? '#528425' : role === 'zelda' ? '#b41c77'
      : coats[role]
    const hair = king ? wool : hero || princess ? '#ffbf38' : part === 'local' ? '#e79227' : '#843713'
    const face = part === 'smith' ? '#c87847' : skin
    b.column(0,king ? -.241 : -.097,0,king ? .406 : .27,king ? .34 : .258,king ? .705 : .563,7,coat)
    b.column(0,.441,0,king ? .405 : .241,.195,.12,6,king ? '#007f9e' : cream)
    b.column(0,.512,0,.237,.314,.407,8,face)
    b.column(0,.821,0,.319,.224,.19,7,hair)
    b.box(0,.728,-.177,.433,.398,.224,hair)
    for (const s of [-1,1]) {
      const y = king ? .752 : .697
      b.box(s*.111,y,.246,.089,.092,.032,cream)
      b.box(s*.111,y,.263,.056,.078,.018,sole)
      b.column(s*.251,.662,0,.096,0,.136,4,face,s*.155)
    }
    if (!king && part !== 'logger' && part !== 'smith')
      b.tri([-.052,.603,.247],[0,.567,.244],[.052,.603,.247],'#a44839')
    if (king) {
      b.column(0,.203,.3,.06,.298,.391,7,wool)
      b.column(0,.948,0,.311,.336,.199,7,brass)
      for (const s of [-1,1]) {
        b.column(s*.23,1.08,0,.087,0,.214,5,brass,s*.153)
        b.column(s*.343,.284,.092,.218,.153,.19,6,wool)
      }
    } else if (hero || princess) {
      b.column(0,.085,0,.263,.236,.099,7,leather)
      for (const s of [-1,1]) b.column(s*.212,.852,.148,.107,0,-.342,5,hair,s*.013,.072)
      if (hero) {
        b.column(0,.91,0,.373,.266,.202,8,coat,0,-.171)
        b.column(0,1.1,-.169,.245,0,-.438,6,coat,0,-.449)
        b.box(0,.173,-.296,.537,.622,.096,'#224793')
        b.column(0,.401,0,.302,.233,.119,6,'#25aeb9')
      } else {
        b.column(0,.27,-.206,.342,.311,.624,7,hair)
        b.column(0,.84,0,.332,.302,.089,8,brass)
        b.column(0,.248,0,.395,.227,.2,7,'#8653bb')
        jewel(b,0,.897,.319,.09,'#db1b45')
      }
    } else if (wearsCoat(role)) {
      costume(b,role,guard,false)
      if (knight) {
        for (const s of [-1,1]) b.column(s*.281,.253,0,.159,.114,.178,5,guard ? brass : '#a8bed2')
        b.column(0,.776,0,.371,.256,.311,7,'#a8bed2')
        b.column(0,.791,0,.378,.373,.07,7,brass)
        b.column(0,1.046,0,.123,.119,.275,5,'#ec412a',0,-.211)
        b.box(0,.048,-.306,.549,.768,.088,guard ? '#1661d9' : '#c52929')
      } else if (role === 'farmer' || role === 'fisher' || role === 'archer') {
        const tint = role === 'archer' ? coat : '#ffc94c'
        b.column(0,.871,0,.424,.328,.085,7,tint)
        b.column(0,.943,0,.299,.156,.211,7,tint)
        if (role === 'archer') b.column(.213,.914,0,.064,0,.41,5,'#ff6734',.132,-.203)
      } else if (role !== 'baker' && role !== 'merchant' && role !== 'smith') {
        b.column(0,.91,0,.333,.169,.205,7,coat)
      }
      if (role === 'logger' || role === 'smith') b.column(0,.413,.085,.12,.277,.204,6,hair)
      if (role === 'baker' || role === 'merchant' || role === 'carrier' || role === 'smith')
        b.box(0,.131,.217,.3,.484,.054,role === 'smith' ? leather : cream)
      if (role === 'carrier') b.box(0,.178,-.312,.443,.481,.21,leather)
      if (role === 'local' || role === 'farmer' || role === 'fisher' || role === 'logger')
        b.column(0,.082,0,.287,.276,.079,6,leather)
    }
  } else return null
  return b.geometry()
}

export function figure(part: Part) {
  const b = new Batch()
  switch (part) {
    case 'royalGuard':
      villager(b, 'knight', true)
      break
    case 'link':
      link(b)
      break
    case 'zelda':
      zelda(b)
      break
    case 'rhomam':
      rhomam(b)
      break
    case 'royalSleeve':
      royalSleeve(b)
      break
    case 'magicSword':
    case 'sword':
      sword(b, part === 'magicSword')
      break
    case 'linkArm':
    case 'zeldaArm':
      heroArm(b, part === 'zeldaArm')
      break
    case 'linkBoot':
      b.column(0, -0.31, 0, 0.086, 0.101, 0.34, 7, cream)
      b.column(0, -0.411, 0, 0.094, 0.114, 0.226, 7, leather)
      b.column(0, -0.274, 0, 0.122, 0.126, 0.085, 7, '#915124')
      b.box(0, -0.409, 0.049, 0.202, 0.133, 0.287, leather)
      b.box(0, -0.465, 0.049, 0.21, 0.045, 0.3, sole)
      break
    case 'skirt':
      skirt(b)
      break
    case 'can':
      b.column(0, -0.198, 0, 0.154, 0.137, 0.225, 9, '#28999c')
      b.column(0, 0.012, 0, 0.143, 0.143, 0.034, 9, brass)
      b.column(0, -0.151, 0.08, 0.054, 0.032, 0.21, 7, '#4abbbc', 0, 0.3)
      b.column(0, 0.052, 0.38, 0.042, 0.081, 0.063, 7, brass, 0, 0.044)
      for (const s of [-1, 1]) b.box(0, 0.075, 0.111 * s, 0.038, 0.133, 0.032, leather)
      b.box(0, 0.133, 0, 0.04, 0.039, 0.25, leather)
      return b.geometry().translate(0, -0.133, 0)
    case 'drop':
      b.column(0, 0, 0, 0.034, 0, 0.086, 5, '#8eeaff')
      break
    case 'bow': {
      // A curved gold silhouette in the archer's local YZ plane.
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 10
        const end = (i + 1) * Math.PI / 10
        const y = -0.59 * Math.cos(a)
        const z = 0.29 * (Math.sin(a) - 1)
        const dy = -0.59 * Math.cos(end) - y
        const dz = 0.29 * (Math.sin(end) - 1) - z
        const color = i === 4 || i === 5 ? leather : brass
        b.column(0, y, z, 0.038, 0.038, dy, 6, color, 0, dz)
      }
      b.column(0, -0.59, -0.29, 0.012, 0.012, 1.18, 5, cream)
      break
    }
    case 'arm':
      b.column(0, -0.298, 0, 0.086, 0.112, 0.347, 7, cream)
      b.column(0, -0.39, 0.02, 0.079, 0.082, 0.14, 7, skin)
      break
    case 'boot':
      b.box(0, -0.159, 0, 0.146, 0.33, 0.16, '#48405c')
      b.box(0, -0.37, 0.027, 0.168, 0.219, 0.234, leather)
      b.box(0, -0.453, 0.04, 0.18, 0.068, 0.256, sole)
      break
    case 'log':
      pineLog(b, 0, 0, 0, 1.75, 0.185)
      break
    case 'axe':
      b.box(0, 0, 0.15, 0.064, 0.065, 0.73, '#a86930')
      b.box(0, 0, 0.44, 0.13, 0.22, 0.15, '#495362')
      b.box(0, -0.13, 0.45, 0.094, 0.14, 0.25, '#93a5b1')
      b.box(0, -0.22, 0.45, 0.055, 0.066, 0.29, '#e0edeb')
      break
    case 'hammer':
      b.box(0, 0, 0.144, 0.068, 0.07, 0.55, leather)
      b.box(0, 0, 0.404, 0.164, 0.28, 0.191, '#607387')
      break
    case 'hoe':
      b.box(0, -0.112, 0.12, 0.061, 0.935, 0.065, '#a55b26')
      b.box(0, -0.559, 0.191, 0.258, 0.064, 0.182, '#4c525e')
      break
    case 'produce':
    case 'catch':
      b.box(0, 0, 0, 0.49, 0.19, 0.34, '#985228')
      for (const s of [-1, 1]) {
        b.box(0, 0.07, s * 0.17, 0.51, 0.08, 0.035, '#ebad5e')
        if (part === 'produce') {
          b.column(s * 0.11, 0.08, 0, 0.113, 0.075, 0.12, 6, s < 0 ? '#e74921' : '#93cc26')
        } else {
          b.box(0, 0.128, s * 0.077, 0.29, 0.08, 0.1, '#86cdeb')
          b.tri(
            [-0.09, 0.14, s * 0.077],
            [-0.22, 0.14, s * 0.077 - 0.07],
            [-0.22, 0.14, s * 0.077 + 0.07],
            '#487ab2',
          )
        }
      }
      break
    case 'bucket':
      b.column(0, -0.405, 0, 0.123, 0.177, 0.276, 8, '#a6612d')
      b.column(0, -0.162, 0, 0.176, 0.18, 0.055, 8, '#464352')
      b.column(0, -0.111, 0, 0.14, 0.14, 0.023, 8, '#4acbec')
      for (const s of [-1, 1]) b.box(0, -0.073, s * 0.096, 0.031, 0.208, 0.03, sole, -s * 0.52)
      break
    case 'dog':
      dog(b)
      break
    case 'paw':
      b.box(0, -0.115, 0, 0.1, 0.25, 0.103, fur)
      b.box(0, -0.23, 0.016, 0.115, 0.079, 0.146, cream)
      break
    case 'tail':
      b.column(0, 0, 0, 0.076, 0.107, 0.21, 6, fur, 0, -0.15)
      b.column(0, 0.2, -0.15, 0.111, 0.05, 0.145, 6, cream, 0, -0.068)
      break
    case 'hen':
      hen(b)
      break
    case 'claw':
      b.box(0, -0.08, 0, 0.044, 0.171, 0.052, '#ee821d')
      break
    case 'sheep':
      for (const s of [-1,1]) for (let i=-1;i<=1;i++) {
        b.column(s*.285,.044,i*.258,.16,.106,.192,7,'#f4dfbb',-s*.043)
        b.column(s*.274,.046,i*.258,.158,.096,-.192,7,'#e7cda6')
      }
      b.column(0,.057,.414,.292,.301,.104,9,'#b52f45')
      b.column(0,-.203,.659,.099,.062,.157,7,brass)
      b.column(0,-.239,.659,.037,.046,.05,6,leather)
      for (const z of [-0.29, 0, 0.29]) {
        b.column(0, -0.29, z, 0.226, 0.385, 0.39, 9, wool)
        b.column(0, 0.1, z, 0.385, 0.242, 0.24, 9, wool)
      }
      break
    case 'muzzle':
      for (const s of [-1,1]) {
        b.column(s*.158,.162,.126,.091,.073,.131,7,'#bd8246',s*.135,.031)
        b.column(s*.293,.293,.157,.073,.066,-.153,7,'#e8b36a',s*.081,.072)
        b.column(s*.374,.14,.229,.066,0,-.068,7,'#965c36',-s*.145,.03)
        b.column(s*.064,.238,.218,.088,.061,.099,7,wool)
      }
      b.column(0, -0.08, 0.308, 0.073, 0.048, 0.06, 6, '#d18b80')
      b.box(0, -0.01, 0.135, 0.372, 0.388, 0.357, '#493031')
      b.column(0, 0.168, 0.1, 0.259, 0.17, 0.119, 8, wool)
      for (const s of [-1, 1]) {
        b.box(s * 0.232, 0.1, 0.14, 0.18, 0.093, 0.105, '#352932', s * -0.39)
        b.box(s * 0.11, 0.057, 0.316, 0.057, 0.065, 0.032, cream)
        b.box(s * 0.11, 0.057, 0.334, 0.033, 0.039, 0.015, sole)
      }
      break
    case 'hoof':
      b.box(0, -0.175, 0, 0.127, 0.356, 0.14, '#483331')
      break
    default:
      villager(b, part)
  }
  return b.geometry()
}
