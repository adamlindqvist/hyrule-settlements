import { pineLog } from '../build/models.ts'
import { Batch, type Point } from '../world/geometry.ts'
import { heroArm, link, rhomam, royalSleeve, sword, zelda } from './heroes.ts'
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
  b.box(0, 0.73, -0.18, 0.45, 0.38, 0.18, hair)
  for (const s of [-1, 1]) {
    b.box(s * 0.108, 0.69, 0.244, 0.045, 0.077, 0.035, '#291c24')
    b.box(s * 0.265, 0.69, -0.018, 0.11, 0.125, 0.09, face, s * 0.52)
    b.box(s * 0.222, 0.82, 0.133, 0.094, 0.173, 0.119, hair)
    b.box(s * 0.163, 0.62, 0.206, 0.072, 0.038, 0.055, '#e4794b')
  }
  if (smith || role === 'logger') {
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
    b.box(0, 0.29, 0.247, 0.145, 0.145, 0.04, brass, Math.PI / 4)
  } else if (role === 'archer') {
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
      b.column(0, -0.544, 0, 0.418, 0.201, 0.548, 12, '#a91b65')
      b.column(0, -0.533, 0, 0.423, 0.412, 0.044, 12, brass)
      b.column(0, -0.48, 0, 0.405, 0.385, 0.046, 12, '#e569a0')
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
      for (const z of [-0.29, 0, 0.29]) {
        b.column(0, -0.29, z, 0.226, 0.385, 0.39, 9, wool)
        b.column(0, 0.1, z, 0.385, 0.242, 0.24, 9, wool)
      }
      break
    case 'muzzle':
      b.box(0, -0.01, 0.135, 0.372, 0.388, 0.357, '#493031')
      b.column(0, 0.168, 0.1, 0.259, 0.17, 0.119, 8, wool)
      for (const s of [-1, 1]) {
        b.box(s * 0.232, 0.1, 0.14, 0.18, 0.093, 0.105, '#352932', s * -0.39)
        b.box(s * 0.11, 0.057, 0.316, 0.057, 0.065, 0.032, cream)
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
