import { MathUtils } from 'three'

export const WORLD_SEED = 12763
export const LIMIT = 100
export const SOUTH = 150
// Negative inside. The old northern and western origins also anchor save keys.
export function fieldEdge(x: number, z: number) {
  return Math.max(Math.abs(x) - LIMIT, -z - LIMIT, z - SOUTH)
}
export const SEA = 0
export const zora = { x: 144, z: 0 }
// The palace stands near the western shore. The lake opens out behind it.
export const zoraBasin = { x: 166, z: 0, radius: 56 }
// The lake on the Zora map. It shares the western shore with the basin seen from
// the meadow, but opens out much further east. Hyrule keeps the smaller basin.
export const zoraSea = { x: 200, z: 0, radius: 90 }
export const seaDistance = (x: number, z: number) => Math.hypot(x - zoraSea.x, z - zoraSea.z)
export const basinDistance = (x: number, z: number) => Math.hypot(x - zoraBasin.x, z - zoraBasin.z)
export const volcano = { x: 88, z: -173 }
export const goron = { x: 80, z: -140, plaza: 17, middle: 20.25, upper: 23.5 }

// Extend the camera into the mountain pass only. The meadow still ends at LIMIT.
export function northLimit(x: number) {
  return -LIMIT - 59 * (1 - smooth(23, 55, Math.abs(x - goron.x)))
}

export function goronHeight(radius: number) {
  if (radius < 13) return lerp(goron.plaza, goron.middle, clamp((radius - 8) / 5, 0, 1))
  return lerp(goron.middle, goron.upper, clamp((radius - 15) / 5, 0, 1))
}

export function passHeight(z: number) {
  // The curved plaza rim extends to about z = 16.3 at the entrance.
  return lerp(goron.plaza, 1.65, clamp((z - 16.3) / (39 - 16.3), 0, 1))
}
export const eastLimit = zoraSea.x + 66
// Leave room for the rock shelves beyond the north edge of the meadow.
export const northBluff = { x: -4, z: -LIMIT - 46 }
export const beacon = { x: -57, z: -LIMIT - 32 }
// Ganondorf's castle floats beyond the buildable meadow, above the crater it was
// torn from. `y` is the height of the terrace and `radius` the edge of the island.
export const fortress = { x: -158, z: 10, y: 27, terrace: 16, radius: 19 }
export const lookout = { x: fortress.x + fortress.terrace, z: fortress.z, y: fortress.y + 0.045 }

// The magic bridge comes down from the terrace to the western pass during raids.
export const stairs = { foot: fortress.x + 52, top: fortress.x + 18.6, count: 46 }

export function stairHeight(x: number) {
  const progress = clamp((stairs.foot - x) / (stairs.foot - stairs.top), 0, 1)
  return lerp(height(stairs.foot, fortress.z), fortress.y, progress)
}

// Two ridges of basalt flank the pass. Offsets are measured from the keep
// towards screen right and towards the village when looking west.
export const fortressPeaks = [
  // side, forward, base radius, summit elevation
  [-23, 37, 10, 12],
  [-16, 39, 10, 17.5],
  [-11, 34, 7, 14],
  [-7.5, 36, 5, 9.5],
  [-13, 44, 6, 10],
  [9, 33, 6, 12.5],
  [14, 37, 9, 15.5],
  [20, 35, 9, 18.5],
  [23, 42, 8, 11],
  [11, 41, 6, 8],
] as const

export function desert(x: number, z: number) {
  return ground ? 0 : meadowDesert(x, z)
}
// Ganondorf's land begins in the west, where the grass dies. His castle hangs over a lake
// of malice, which runs out between the peaks towards the meadow. Negative inside.
export const maliceLevel = 1.05
export function westMalice(x: number, z: number) {
  const lake = Math.hypot(x - fortress.x, z - fortress.z) - 11
  const end = Math.hypot((x + 116) * 0.8, z - fortress.z) - 4.6
  const across = Math.abs(z - fortress.z - 2.2 * Math.sin((x + 116) * 0.2)) - 3.3
  return Math.min(lake, end, Math.max(across, x + 116, fortress.x - x))
}
export function meadowDesert(x: number, z: number) {
  return smooth(80, 95, -x + 2 * Math.sin(z * 0.18)) * (1 - smooth(48, 87, Math.abs(z - fortress.z)))
}

export function focusHeight(x: number, z: number) {
  const ground = Math.max(1.7, height(x, z))
  if (z < -LIMIT) {
    const blend = smooth(20, 38, Math.abs(x - goron.x))
    const dz = z - goron.z
    const radius = Math.hypot(x - goron.x, (dz - 4) / 0.86)
    const town = lerp(goronHeight(radius), passHeight(dz), smooth(4, 13, dz))
    return lerp(town, ground, blend)
  }
  if (x > LIMIT) {
    // Only the Zora map has a focus this far east. Ignore the meadow's outer hills.
    const deck = 6 + 2.5 * (1 - smooth(8, 15, Math.hypot(x - zora.x - 6, z - zora.z)))
    return lerp(deck, 1.7, smooth(zoraSea.radius - 9, zoraSea.radius, seaDistance(x, z)))
  }
  const ledge = 1 - smooth(20, 46, Math.hypot(x - fortress.x, z - fortress.z))
  return lerp(ground, fortress.y + 0.5, ledge)
}
export const { lerp, clamp } = MathUtils
export const smooth = (lo: number, hi: number, x: number) => MathUtils.smoothstep(x, lo, hi)
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// A deep bend passes the clearing, then turns back towards the northern bluff.
export function channel(z: number) {
  const bend = 8.5 * smooth(-42, -23, z) * (1 - smooth(-7, 10, z))
  return (
    bend + 12 + 9 * Math.sin(z * 0.092 + 0.5) + 5 * Math.sin(z * 0.045 + 0.28) + 2.2 * Math.sin(z * 0.16)
  )
}
export function riverBank(x: number, z: number) {
  const width = 4.65 + 1.1 * Math.cos(z * 0.16) + 0.75 * Math.sin(z * 0.25)
  return Math.abs(x - channel(z)) - width + 0.32 * Math.cos(x * 1.12 + z * 0.8)
}

// Append rows only. Existing painted ponds keep their exact cell numbers.
export const waterSize = LIMIT * 4 + 1
export const waterRows = (LIMIT + SOUTH) * 2 + 1
export const waterCells = waterSize * waterRows
export const waterPoint = (key: number) => ({
  x: (key % waterSize) / 2 - LIMIT,
  z: Math.floor(key / waterSize) / 2 - LIMIT,
})

const dry = () => Infinity
export function waterDistance(keys?: number[]): (x: number, z: number) => number {
  if (!keys?.length) return dry
  const n = waterSize
  const wet = new Uint8Array(waterCells)
  for (const key of keys) wet[key] = 1
  const d = new Float32Array(wet.length).fill(n)
  function relax(i: number, j: number, step: number) {
    d[i] = Math.min(d[i], wet[i] === wet[j] ? d[j] + step : step / 2)
  }
  for (const dir of [1, -1]) {
    for (let z = 1; z < waterRows - 1; z++) {
      for (let x = 1; x < n - 1; x++) {
        const k = z * n + x
        const i = dir === 1 ? k : wet.length - 1 - k
        relax(i, i - dir, 0.5)
        relax(i, i - dir * n, 0.5)
        relax(i, i - dir * n - 1, Math.SQRT1_2)
        relax(i, i - dir * n + 1, Math.SQRT1_2)
      }
    }
  }
  for (const i of keys) d[i] *= -1
  return (x, z) => {
    if (fieldEdge(x, z) >= -0.5) return Infinity
    const u = (x + LIMIT) * 2, v = (z + LIMIT) * 2
    const i = Math.floor(v) * n + Math.floor(u)
    return lerp(lerp(d[i], d[i + 1], u % 1), lerp(d[i + n], d[i + n + 1], u % 1), v % 1)
  }
}

let painted = waterDistance()
export let terrainRevision = 0
export function setWater(keys?: number[]) {
  painted = waterDistance(keys)
  terrainRevision++
}

// Goron is a landscape of its own within the same bounds. While it is open, everything
// that asks about the ground gets its answer from there.
export type Ground = {
  height: (x: number, z: number) => number
  bank: (x: number, z: number) => number
  // Things that stay where they are. Buildings need more room around them than roads.
  fixtures: { x: number; z: number; room: number; road: number; problem: string }[]
  // Where a town can stand on the water, the height of its floors and bridges there.
  pier?: number
  // Where a road hangs in ropes instead of resting on posts.
  gorge?: (x: number, z: number) => boolean
  // The colours of a road and of its shoulders, and what bridges are built of.
  paving?: { road: Shade; edge: Shade; bridge: 'timber' | 'cedar' | 'bone' }
}
type Shade = [number, number, number]
let ground: Ground | null = null
export const currentGround = () => ground
export function setGround(next: Ground | null) {
  if (next === ground) return
  ground = next
  terrainRevision++
}

export function bank(x: number, z: number) {
  return ground ? ground.bank(x, z) : meadowBank(x, z)
}
export function meadowBank(x: number, z: number) {
  return Math.min(riverBank(x, z), painted(x, z))
}

const hills = [
  [-26, -15, 14, 4],
  [-48, -42, 17, 5],
  [30, -32, 23, 5],
  [46, 8, 19, 6],
  [-25, 31, 20, 4],
  [-65, 10, 26, 6],
  [36, 56, 24, 7],
  [-8, -70, 26, 4],
  [75, -58, 30, 7],
  [-74, 70, 30, 8],
  [-15, 89, 29, 8],
]
export function height(x: number, z: number, lake = painted(x, z)) {
  return ground ? ground.height(x, z) : meadowHeight(x, z, lake)
}
export function meadowHeight(x: number, z: number, lake = painted(x, z)) {
  const d = riverBank(x, z)
  if (d < -1) return -0.95
  if (lake <= 0) return Math.min(d * 0.43, Math.max(-0.95, lake * 0.8))
  const baseHeight = 1.55
  let h =
    baseHeight +
    0.52 * Math.sin(x * 0.087 + z * 0.075) +
    0.35 * Math.sin(z * 0.21 - x * 0.066) +
    0.14 * Math.sin(x * 0.37 + z * 0.12) +
    0.07 * Math.cos(z * 0.43 + x * 0.24)
  for (const [a, b, r, rise] of hills) {
    const t = 1 - ((x - a) ** 2 + (z - b) ** 2) / (r * r)
    if (t > 0) h += rise * t * t
  }
  // A gently undulating meadow on the western riverbank for the first village.
  const clearing = (1 - smooth(5, 14, Math.abs(x + 2))) * (1 - smooth(9, 20, Math.abs(z + 8)))
  h = lerp(h, 1.65 + 0.12 * Math.cos(x * 0.3 + z * 0.12), clearing * 0.72)
  // Soften building plots before adding the distant ridges and shaping the riverbank.
  h = lerp(baseHeight, h, 0.17)
  h +=
    smooth(0, 25, fieldEdge(x, z)) *
    (6 + 3.2 * Math.cos(z * 0.105 + x * 0.064) + 2.7 * Math.sin(x * 0.12 - z * 0.11))
  // Low grassy rises frame two broad, nearly level riverbank clearings.
  if (z > LIMIT) {
    const rise = smooth(LIMIT, LIMIT + 18, z)
    h += rise * (1.45 * Math.exp(-(((x + 73) / 17) ** 2 + ((z - 132) / 14) ** 2)) +
      1.15 * Math.exp(-(((x - 76) / 18) ** 2 + ((z - 115) / 16) ** 2)))
  }
  if (x > LIMIT) {
    // Carve only the outer hills. Painted lakes and village plots retain their original heights.
    h = lerp(-2, h, smooth(zoraBasin.radius - 1, zoraBasin.radius + 7, basinDistance(x, z)))
  }
  const sand = meadowDesert(x, z)
  if (sand > 0) {
    const crest = Math.sin(x * 0.24 + 1.8 * Math.cos(z * 0.093)) * 0.5 + 0.5
    // Keep the taller dunes behind the cliff and clear of the terrace.
    const dunes = smooth(-5, 28, fortress.x - x)
    h = lerp(h, 1.9 + dunes * (3 + crest ** 2 * 8), sand)
    // The crater under the island, with a low rim thrown up around it.
    const r = Math.hypot(x - fortress.x, z - fortress.z)
    h = lerp(0.9, h, smooth(8, 25, r)) + 2.6 * Math.exp(-(((r - 27) / 4.5) ** 2))
    if (x < -102) h = lerp(0.55, h, smooth(-1.5, 4.5, westMalice(x, z)))
  }
  // Keep the decorative rock shelves above the surrounding hills.
  const bluff = smooth(21, 38, Math.hypot(x - northBluff.x, z - northBluff.z))
  const tower = smooth(15, 27, Math.hypot(x - beacon.x + 6, z - beacon.z + 3))
  h = lerp(Math.min(4, h), h, Math.min(bluff, tower))
  const original = lerp(clamp(0.43 * d, -0.95, 0.6), h, smooth(0.25, 7, d))
  return original <= 0 || lake >= 1.5 ? original : original * smooth(0, 1.5, lake)
}

// A wide orbit can carry the eye beyond the playable area, even though its
// focus is bounded. Ease over the outlying landmarks before reaching them.
export function cameraFloor(x: number, z: number) {
  let ground = Math.max(SEA, height(x, z)) + 0.9
  if (x > LIMIT) {
    // Keep the lens above the approach while the individual blocks rise.
    if (x < zora.x - 24 && Math.abs(z - zora.z) < 2.5)
      ground = Math.max(ground, 2.6 + (x - LIMIT) * 0.19)
    const palace = Math.hypot(x - zora.x - 9, z - zora.z)
    ground = Math.max(ground, 28 * (1 - smooth(2, 10, palace)))
  }
  if (x < -74) {
    const dx = x - fortress.x
    const dz = Math.abs(z - fortress.z)
    if (x <= stairs.foot) ground = Math.max(ground, (stairHeight(x) + 0.9) * (1 - smooth(2.6, 11, dz)))
    for (const [side, forward, radius, summit] of fortressPeaks) {
      const d = Math.hypot(dx - forward, z - fortress.z + side)
      ground = Math.max(ground, (summit + 1.4) * (1 - smooth(radius * 0.32, radius * 1.3, d)))
    }
    // Ease up over the island, then over the towers around the keep.
    ground = Math.max(
      ground,
      (fortress.y + 1) * (1 - smooth(fortress.radius + 2, fortress.radius + 20, Math.hypot(dx, dz))),
      (fortress.y + 37) * (1 - smooth(14, 21, Math.hypot(dx + 5, dz))),
      (fortress.y + 48) * (1 - smooth(5, 15, Math.hypot(dx + 5, dz))),
    )
  }
  if (z > beacon.z + 33) return ground
  return Math.max(
    ground,
    21 * (1 - smooth(17, 41, Math.hypot(x - northBluff.x, z - northBluff.z))),
    31 * (1 - smooth(4, 33, Math.hypot(x - beacon.x, z - beacon.z))),
    42 * (1 - smooth(9, 60, Math.hypot(x - volcano.x, z - volcano.z))) *
      smooth(24, 35, Math.hypot(x - goron.x, z - goron.z)),
  )
}

export type Feature = {
  x: number
  z: number
  scale: number
  kind: 'Oak' | 'Pine' | 'Boulder'
  id: number
  // What the player calls it, where the kind only tells how it stands in the way.
  name?: string
}
export function landscape(seed: number) {
  const rand = random(seed)
  const items: Feature[] = []
  function add(x: number, z: number, scale: number, kind: Feature['kind']) {
    if (riverBank(x, z) < (kind === 'Boulder' ? -0.95 : 1.55)) return
    if (kind !== 'Boulder' && Math.hypot(x, z) > 65) {
      if (z < -87 && (Math.abs(x) < 27 || Math.abs(x + 58) < 19)) return
      scale *= 0.73
    }
    items.push({ x, z, scale, kind, id: items.length })
  }
  const oak = (x: number, z: number, s: number) => add(x, z, s, 'Oak')
  oak(-12.4, 1, 1.42)
  oak(-17.8, -1, 1.07)
  oak(-11, -9, 0.8)
  oak(-7, -23, 1)
  oak(-10, -24, 0.72)
  oak(12, -18, 1.04)
  oak(15, -21, 0.79)
  oak(27, -7, 1.5)
  oak(18, 3, 1.1)
  oak(10, 9, 1.15)
  oak(-9, 12, 1.35)
  const groves = [
    [-24, -13, 11],
    [-22, -44, 11],
    [30, -37, 12],
    [39, -13, 13],
    [-43, 17, 17],
    [-53, -35, 14],
    [52, 28, 15],
    [36, 55, 14],
    [-16, 64, 18],
    [-55, 46, 9],
    [-31, -68, 12],
    [64, -58, 19],
  ]
  for (const [cx, cz, size] of groves) {
    for (let i = 0; i < 29; i++) {
      const a = rand() * 6.28,
        r = Math.sqrt(rand()) * size
      add(
        cx + Math.cos(a) * r,
        cz + Math.sin(a) * r,
        0.62 + rand() * 0.63,
        rand() < 0.25 ? 'Pine' : 'Oak',
      )
    }
  }
  for (let i = 0; i < 1580; i++) {
    const x = (rand() - 0.5) * 295,
      z = (rand() - 0.5) * 295
    const radius = Math.hypot(x, z)
    if (radius < 32 || (radius < 78 && rand() < 0.74)) continue
    add(x, z, 0.55 + rand() * 0.84, rand() < 0.33 ? 'Pine' : 'Oak')
  }
  for (const [x, z, s] of [
    [-7, 4, 1.22],
    [-5.7, 4.4, 0.51],
    [6, 1, 0.77],
    [3.8, -15.6, 0.57],
    [-10.5, -5, 0.9],
    [5, 7, 0.55],
  ])
    add(x, z, s, 'Boulder')
  for (let i = 0; i < 218; i++) {
    const z = rand() * 190 - 95
    const x = i % 2 ? rand() * 190 - 95 : channel(z) + (rand() < 0.5 ? -1 : 1) * (3.6 + rand() * 2.2)
    if (Math.hypot(x, z) < 15 && riverBank(x, z) > 1) continue
    for (let j = 0; j < 3; j++)
      add(x + rand() * 2, z + rand() * 1.2, (j === 0 ? 0.52 : 0.16) + rand() * 0.6, 'Boulder')
  }
  // Append groves after all original IDs, including the river boulders.
  for (const [cx, cz, spread] of [[-78, 130, 12], [-52, 150, 9], [74, 115, 11], [58, 148, 10], [92, 142, 9]]) {
    for (let i = 0; i < 29; i++) {
      const a = rand() * 2 * Math.PI, r = spread * Math.sqrt(rand())
      add(cx + Math.sin(a) * r, cz + Math.cos(a) * r, 0.9 + rand() * 0.84, rand() < 0.45 ? 'Pine' : 'Oak')
    }
  }
  for (let i = 0; i < 46; i++) {
    const z = 105 + rand() * (SOUTH - 105)
    const x = channel(z) + (i % 2 ? 1 : -1) * (4 + rand() * 2)
    add(x, z, 0.26 + rand() * 0.72, 'Boulder')
  }
  // Filter after assigning IDs so old saves still refer to the same trees.
  return items.filter((f) => meadowDesert(f.x, f.z) < 0.12)
}
