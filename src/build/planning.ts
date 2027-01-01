import type { GoronPlots } from './goronPlots.ts'
import type { ZoraKind, ZoraPlot, ZoraSpan } from './zoraPlots.ts'
import type { Forestry } from '../life/forestry.ts'
import { CatmullRomCurve3, Vector3 } from 'three'
import { GORON_SEED, landFeatures } from '../world/goronLand.ts'
import * as lakes from '../world/zoraLand.ts'
import * as rito from '../world/ritoLand.ts'
import * as shadow from '../world/shadowLand.ts'
import * as desert from '../world/desertLand.ts'
import { bank, channel, clamp, currentGround, height, landscape, lerp, smooth, LIMIT, SOUTH, fieldEdge, riverBank, terrainRevision, waterPoint, waterSize, WORLD_SEED, zora, type Feature } from '../world/field.ts'

export type Point = { x: number; z: number }
export type Model =
  | 'cottage'
  | 'manor'
  | 'linkHouse'
  | 'castle'
  | 'barracks'
  | 'catapult'
  | 'sawmill'
  | 'forge'
  | 'well'
  | 'farm'
  | 'market'
  | 'harbor'
  | 'wall'
  | 'tower'
  | 'iceTower'
  | 'gate'
  | GoronModel
  | ZoraKind
  | DesertKind
  | RitoKind
  | ShadowKind
export type ShadowKind = 'bokoHut' | 'mobHouse' | 'trollCave' | 'shadowKeep' | 'nightMarket' | 'witchHut' | 'boarPen' | 'gloomGarden' | 'darkForge' | 'crystalMine' | 'warCamp' | 'eyeTower'
export type RitoKind = 'nestHome' | 'loftHome' | 'windHall' | 'skyMarket' | 'postRoost' | 'grainMill' | 'herbLodge' | 'fletcher' | 'wingHall' | 'frostSpire'
export type DesertKind = 'domeHome' | 'windHome' | 'travelTent' | 'sunHall' | 'bazaar' | 'camelYard' | 'dateGarden' | 'glassHouse' | 'amberMine' | 'wellHouse' | 'spearHall' | 'mirrorTower'
export type GoronModel = 'rockHouse' | 'caveHome' | 'chiefHall' | 'hotSpring' | 'stoneMine' | 'ironMine' | 'lavaForge' | 'oreMill' | 'guardHall' | 'cannonTower'
export type Tool = Model | 'road' | 'rail'
export type Structure = Point & {
  id: string
  kind: Model
  rotation: number
  length?: number
  strokeId?: string
  boats?: number
  enchanted?: boolean // undefined until unlocked, then on or off
}
export const roadWidths = [
  { width: 0.6, name: 'Stig' },
  { width: 1, name: 'Grusväg' },
  { width: 2, name: 'Landsväg' },
] as const
export type RoadWidth = (typeof roadWidths)[number]['width']
// The Gorons lay tracks for their ore carts by the same rules.
export type Road = { id: string; kind: 'road'; points: Point[]; width?: RoadWidth; rail?: true }
export type Item = Feature | Structure | Road
export type World = {
  water?: number[]
  floodedTrees?: number[]
  seed: number
  buildings: Structure[]
  roads: Road[]
  removed: number[]
  clearedCamps?: string[]
  zoraPlots?: ZoraPlot[]
  zoraSpans?: ZoraSpan[]
  goronPlots?: GoronPlots
  forestry?: Forestry
}

function definition(id: Model, name: string, width: number, depth: number, relief: number) {
  return { id, name, width, depth, relief, model: id, thumbnail: id, entrance: { x: 0, z: depth / 2 } }
}
export const catalog = {
  cottage: definition('cottage', 'Litet hus', 4.4, 3.8, 1.12),
  manor: definition('manor', 'Stort hus', 5.9, 4.6, 1.35),
  linkHouse: definition('linkHouse', 'Links hus', 5.6, 5.4, 1),
  castle: definition('castle', 'Kung Rhomams och Zeldas slott', 16.8, 14, 1.8),
  catapult: definition('catapult', 'Katapult', 4.8, 4.8, 1.15),
  barracks: definition('barracks', 'Kasern', 6.4, 4.8, 1.2),
  sawmill: definition('sawmill', 'Sågverk', 5.8, 4.6, 1.2),
  forge: definition('forge', 'Smedja', 4.9, 4, 1.1),
  well: definition('well', 'Brunn', 2.45, 2.4, 0.7),
  farm: definition('farm', 'Bondgård', 6.4, 5, 1),
  market: definition('market', 'Marknadstorg', 7.6, 5.2, 1),
  harbor: definition('harbor', 'Hamn', 4.2, 3.4, 2.1),
  wall: definition('wall', 'Mur', 4.5, 1, 1),
  iceTower: definition('iceTower', 'Istorn', 3, 3, 1.15),
  tower: definition('tower', 'Vakttorn', 3, 3, 1.15),
  gate: definition('gate', 'Port', 4.5, 1.8, 0.9),
  // The Gorons build on thick plinths of stone, which even out a slope.
  rockHouse: definition('rockHouse', 'Goron-bostad', 6.7, 5.5, 3),
  caveHome: definition('caveHome', 'Grottbostad', 6.5, 5.3, 3),
  chiefHall: definition('chiefHall', 'Hövdingahall', 8.8, 7, 3),
  hotSpring: definition('hotSpring', 'Varm källa', 5.1, 4.4, 3),
  stoneMine: definition('stoneMine', 'Stengruva', 6.2, 4.3, 3),
  ironMine: definition('ironMine', 'Järngruva', 6.2, 4.3, 3),
  lavaForge: definition('lavaForge', 'Lavasmedja', 6.7, 6.4, 3),
  oreMill: definition('oreMill', 'Malmkross', 6.7, 5.7, 3),
  guardHall: definition('guardHall', 'Krigarhall', 6.7, 5.5, 3),
  cannonTower: definition('cannonTower', 'Kanontorn', 4.8, 4.8, 3),
  // The Zora build on round platforms, on piles in the water or on a base of stone.
  shellHouse: definition('shellHouse', 'Zora-bostad', 6, 6, 3),
  villa: definition('villa', 'Zora-villa', 6.8, 6.8, 3),
  fishPool: definition('fishPool', 'Fiskodling', 6.2, 6.2, 3),
  fishMarket: definition('fishMarket', 'Fiskmarknad', 6.8, 6.8, 3),
  boatHouse: definition('boatHouse', 'Båthus', 6.6, 6.6, 3),
  crystalSpire: definition('crystalSpire', 'Kristalltorn', 5.8, 5.8, 3),
  spring: definition('spring', 'Helig källa', 6.2, 6.2, 3),
  lakeTower: definition('lakeTower', 'Fyrtorn', 5.8, 5.8, 3),
  nestHome: definition('nestHome', 'Fågelbo', 5.4, 5.2, 3),
  loftHome: definition('loftHome', 'Lofthus', 6.4, 6, 3),
  windHall: definition('windHall', 'Vindhall', 9, 8, 3),
  skyMarket: definition('skyMarket', 'Fjälltorg', 7.6, 6, 3),
  postRoost: definition('postRoost', 'Flygpost', 5.8, 5.6, 3),
  grainMill: definition('grainMill', 'Väderkvarn', 6.6, 6, 3),
  herbLodge: definition('herbLodge', 'Örtstuga', 5.6, 5.4, 3),
  fletcher: definition('fletcher', 'Pilverkstad', 6.2, 5.4, 3),
  wingHall: definition('wingHall', 'Vinggarde', 7, 6.2, 3),
  frostSpire: definition('frostSpire', 'Frosttorn', 4.2, 4.2, 3),
  // The people of the desert build on terraces of clay brick.
  domeHome: definition('domeHome', 'Kupolhus', 5.6, 5.2, 3),
  windHome: definition('windHome', 'Vindhus', 6.4, 5.4, 3),
  travelTent: definition('travelTent', 'Karavantält', 5.6, 5, 3),
  sunHall: definition('sunHall', 'Solpalats', 9.6, 8, 3),
  bazaar: definition('bazaar', 'Basar', 8, 6.2, 3),
  camelYard: definition('camelYard', 'Kamelgård', 7.6, 6.4, 3),
  dateGarden: definition('dateGarden', 'Dadelträdgård', 7, 6, 3),
  glassHouse: definition('glassHouse', 'Glasbruk', 6.4, 5.8, 3),
  amberMine: definition('amberMine', 'Bärnstensgruva', 6.4, 5.2, 3),
  wellHouse: definition('wellHouse', 'Brunnshus', 4.8, 4.8, 3),
  spearHall: definition('spearHall', 'Spjuthall', 6.8, 5.8, 3),
  mirrorTower: definition('mirrorTower', 'Spegeltorn', 4.8, 4.8, 3),
  // Ganondorf's monsters build with bones, hides, rough timber and black stone.
  bokoHut: definition('bokoHut', 'Bokoblinkoja', 5.6, 5.2, 3),
  mobHouse: definition('mobHouse', 'Moblinhus', 6.4, 5.6, 3),
  trollCave: definition('trollCave', 'Trollgrotta', 7, 6, 3),
  shadowKeep: definition('shadowKeep', 'Skuggborg', 10, 8.6, 3),
  nightMarket: definition('nightMarket', 'Nattmarknad', 8, 6.2, 3),
  witchHut: definition('witchHut', 'Häxstuga', 6, 5.6, 3),
  boarPen: definition('boarPen', 'Vildsvinsgård', 7.6, 6.4, 3),
  gloomGarden: definition('gloomGarden', 'Svampodling', 7, 6, 3),
  darkForge: definition('darkForge', 'Skuggsmedja', 6.6, 6, 3),
  crystalMine: definition('crystalMine', 'Kristallgruva', 6.4, 5.2, 3),
  warCamp: definition('warCamp', 'Monsterkasern', 7.2, 6, 3),
  eyeTower: definition('eyeTower', 'Ögontorn', 4.8, 4.8, 3),
}
// These follow the same rules on both maps, but look different on each.
type FortTool = 'road' | 'rail' | 'wall' | 'tower' | 'gate'
export const isFort = (kind: string): kind is Exclude<FortTool, 'road' | 'rail'> => kind === 'wall' || kind === 'tower' || kind === 'gate'
export const goronCategories: { name: string; icon: Tool; items: (GoronModel | FortTool)[] }[] = [
  { name: 'Hem', icon: 'rockHouse', items: ['rockHouse', 'caveHome', 'chiefHall', 'hotSpring'] },
  { name: 'Gruva & smedja', icon: 'ironMine', items: ['stoneMine', 'ironMine', 'lavaForge', 'oreMill', 'rail'] },
  { name: 'Borg', icon: 'tower', items: ['wall', 'tower', 'gate', 'guardHall', 'cannonTower'] },
  { name: 'Väg', icon: 'road', items: ['road'] },
]
export const goronModels = goronCategories.flatMap(c => c.items).filter((kind): kind is GoronModel => kind !== 'road' && kind !== 'rail' && !isFort(kind))
export const isGoronModel = (kind: string): kind is GoronModel => goronModels.includes(kind as GoronModel)
export const zoraCategories: { name: string; icon: Tool; items: (ZoraKind | Exclude<FortTool, 'rail'>)[] }[] = [
  { name: 'Hem & fiske', icon: 'shellHouse', items: ['shellHouse', 'villa', 'fishPool', 'fishMarket', 'boatHouse'] },
  { name: 'Magi', icon: 'crystalSpire', items: ['crystalSpire', 'spring'] },
  { name: 'Borg', icon: 'tower', items: ['wall', 'tower', 'gate', 'lakeTower'] },
  { name: 'Väg & bro', icon: 'road', items: ['road'] },
]
export const zoraKinds = zoraCategories.flatMap(c => c.items).filter((kind): kind is ZoraKind => kind !== 'road' && !isFort(kind))
export const isZoraKind = (kind: string): kind is ZoraKind => zoraKinds.includes(kind as ZoraKind)
export const ritoCategories: { name: string; icon: Tool; items: (RitoKind | Exclude<FortTool, 'rail'>)[] }[] = [
  { name: 'Hem', icon: 'nestHome', items: ['nestHome', 'loftHome', 'windHall'] },
  { name: 'Byliv', icon: 'grainMill', items: ['skyMarket', 'postRoost', 'grainMill', 'herbLodge', 'fletcher'] },
  { name: 'Borg', icon: 'tower', items: ['wall', 'tower', 'gate', 'wingHall', 'frostSpire'] },
  { name: 'Väg', icon: 'road', items: ['road'] },
]
export const ritoKinds = ritoCategories.flatMap(c => c.items).filter((kind): kind is RitoKind => kind !== 'road' && !isFort(kind))
export const isRitoKind = (kind: string): kind is RitoKind => ritoKinds.includes(kind as RitoKind)
export const desertCategories: { name: string; icon: Tool; items: (DesertKind | Exclude<FortTool, 'rail'>)[] }[] = [
  { name: 'Hem', icon: 'domeHome', items: ['domeHome', 'windHome', 'travelTent', 'sunHall'] },
  { name: 'Handel', icon: 'bazaar', items: ['bazaar', 'camelYard', 'dateGarden', 'glassHouse', 'amberMine', 'wellHouse'] },
  { name: 'Borg', icon: 'tower', items: ['wall', 'tower', 'gate', 'spearHall', 'mirrorTower'] },
  { name: 'Väg', icon: 'road', items: ['road'] },
]
export const desertKinds = desertCategories.flatMap(c => c.items).filter((kind): kind is DesertKind => kind !== 'road' && !isFort(kind))
export const isDesertKind = (kind: string): kind is DesertKind => desertKinds.includes(kind as DesertKind)
export const shadowCategories: { name: string; icon: Tool; items: (ShadowKind | Exclude<FortTool, 'rail'>)[] }[] = [
  { name: 'Hem', icon: 'bokoHut', items: ['bokoHut', 'mobHouse', 'trollCave', 'shadowKeep'] },
  { name: 'Byliv', icon: 'nightMarket', items: ['nightMarket', 'witchHut', 'boarPen', 'gloomGarden', 'darkForge', 'crystalMine'] },
  { name: 'Borg', icon: 'tower', items: ['wall', 'tower', 'gate', 'warCamp', 'eyeTower'] },
  { name: 'Väg', icon: 'road', items: ['road'] },
]
export const shadowKinds = shadowCategories.flatMap(c => c.items).filter((kind): kind is ShadowKind => kind !== 'road' && !isFort(kind))
export const isShadowKind = (kind: string): kind is ShadowKind => shadowKinds.includes(kind as ShadowKind)
export const categories = [
  { name: 'Bostäder', icon: 'cottage', items: ['cottage', 'manor', 'linkHouse', 'castle'] },
  { name: 'Byliv', icon: 'farm', items: ['farm', 'well', 'forge', 'market', 'sawmill'] },
  { name: 'Vägar & Vatten', icon: 'road', items: ['road', 'harbor'] },
  { name: 'Försvar', icon: 'tower', items: ['barracks', 'wall', 'tower', 'gate', 'catapult', 'iceTower'] },
] satisfies { name: string; icon: Tool; items: Tool[] }[]
export const isTower = (kind: Tool) => kind === 'tower' || kind === 'iceTower'
export const tools: Tool[] = categories.flatMap<Tool>((category) => category.items)
export function nameOf(kind: Item['kind'] | 'rail') {
  if (kind === 'rail') return 'Räls'
  if (kind === 'road') return 'Grusväg'
  if (kind === 'Oak') return 'Ek'
  if (kind === 'Pine') return 'Tall'
  if (kind === 'Boulder') return 'Sten'
  return catalog[kind].name
}
export const emptyWorld = (): World => ({ seed: WORLD_SEED, buildings: [], roads: [], removed: [] })
export const spells: Partial<Record<Model, string>> = {
  tower: 'Magiska pilar',
  wall: 'Starkare mur',
  well: 'Läkande vatten',
  forge: 'Magiska vapen',
  castle: 'Skyddsbarriär',
}
// A crystal spire in Zora unlocks magic in Hyrule.
export const hasMagic = (zora: World) => zora.buildings.some(b => b.kind === 'crystalSpire')
export function canEnchant(b: Structure, magic: boolean) {
  return !!spells[b.kind] && (b.enchanted !== undefined || magic)
}
export const halfPath = 0.57
export const roadRadius = (width: RoadWidth = 1) => halfPath * width
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

export function transform(center: Point, angle: number, x: number, z: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return { x: center.x + c * x + s * z, z: center.z - s * x + c * z }
}
export function entrance(b: Structure, offset = 0) {
  const p = catalog[b.kind].entrance
  return transform(b, b.rotation, p.x, p.z + offset)
}
export function footprint(b: Structure) {
  const d = catalog[b.kind]
  return b.kind === 'wall' && b.length ? { ...d, width: b.length } : d
}
export function contains(b: Structure, p: Point, pad = 0) {
  const d = footprint(b)
  const local = transform({ x: 0, z: 0 }, -b.rotation, p.x - b.x, p.z - b.z)
  const dx = Math.max(0, Math.abs(local.x) - d.width / 2)
  const dz = Math.max(0, Math.abs(local.z) - d.depth / 2)
  return dx * dx + dz * dz <= pad * pad
}

// Separating axes for two rotated rectangular footprints.
export function overlap(a: Structure, b: Structure) {
  const ad = footprint(a),
    bd = footprint(b)
  for (const angle of [a.rotation, b.rotation]) {
    for (const axis of [angle, angle + Math.PI / 2]) {
      const project = (t: number, w: number, h: number) =>
        Math.abs(Math.cos(t)) * w + Math.abs(Math.sin(t)) * h
      const extent =
        project(axis - a.rotation, ad.width, ad.depth) + project(axis - b.rotation, bd.width, bd.depth)
      if (Math.abs((a.x - b.x) * Math.cos(axis) - (a.z - b.z) * Math.sin(axis)) * 2 > extent + 0.1)
        return false
    }
  }
  return true
}

export function plotHeight(b: Structure) {
  return Math.max(0, footing(b).top) - 0.1
}

// How high a bridge or a floor lies in a town that builds on the water. It depends on the
// place alone, so that everything meets at the same level: up at the pier over open
// water, and down on the ground where the beach begins.
export const landing = 1.45
export function pierLevel(x: number, z: number, gap = bank(x, z)) {
  const pier = currentGround()?.pier
  if (pier === undefined || gap >= landing) return
  return lerp(Math.max(0.3, height(x, z)) + 0.05, pier, 1 - smooth(-1.4, landing, gap))
}
export const floorAt = (x: number, z: number) => pierLevel(x, z) ?? height(x, z)
// Whether a building stands on piles.
export const overWater = (b: Structure) => currentGround()?.pier !== undefined && footing(b).wet

export function footing(b: Structure) {
  const { width: w, depth: d } = footprint(b)
  let top = -Infinity,
    bottom = Infinity,
    wet = false,
    outside = false
  const nx = Math.ceil(w / 0.6),
    nz = Math.ceil(d / 0.6)
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) {
      const { x, z } = transform(b, b.rotation, w * (i / nx - 0.5), d * (j / nz - 0.5))
      const y = height(x, z)
      top = Math.max(top, y)
      bottom = Math.min(bottom, y)
      wet ||= bank(x, z) < 0.28
      outside ||= fieldEdge(x, z) > 0
    }
  const { pier } = currentGround() ?? {}
  if (pier !== undefined && wet) top = Math.max(top, pier + 0.1)
  return { top, bottom, wet, outside }
}

const samples = new WeakMap<Point[], Point[]>()
export function path(points: Point[]) {
  if (points.length < 2) return points
  let result = samples.get(points)
  if (!result) {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(p.x, 0, p.z)))
    let length = 0
    for (let i = 1; i < points.length; i++) length += distance(points[i - 1], points[i])
    curve.arcLengthDivisions = Math.max(100, Math.ceil(length * 5))
    result = curve.getSpacedPoints(Math.max(2, Math.ceil(length / 0.24))).map(({ x, z }) => ({ x, z }))
    samples.set(points, result)
  }
  return result
}

// Leave the same space for rails and posts on either side of every crossing.
const bridgeRadius = (width: RoadWidth) => roadRadius(width) + 0.37
const bankClearance = (width: RoadWidth = 1) => Math.max(0.88, roadRadius(width) + 0.31)
export type Section = Point & { nx: number; nz: number; deck: number | null; radius: number; rope?: boolean; steep?: boolean }
const profiles = new WeakMap<Point[], { revision: number; widths: Map<RoadWidth, Section[]> }>()

// The same cross-sections drive the mesh, obstacle checks and walking height.
export function roadProfile(points: Point[], width: RoadWidth = 1) {
  let profile = profiles.get(points)
  if (!profile || profile.revision !== terrainRevision) {
    profile = { revision: terrainRevision, widths: new Map() }
    profiles.set(points, profile)
  }
  const variants = profile.widths
  const cached = variants.get(width)
  if (cached) return cached
  const line = path(points)
  const minBank = bankClearance(width)
  const shore = line.map((p) => bank(p.x, p.z))
  const sections: Section[] = line.map((p, i) => {
    const a = line[Math.max(0, i - 1)],
      b = line[Math.min(line.length - 1, i + 1)]
    const angle = Math.atan2(b.z - a.z, b.x - a.x)
    return { ...p, nx: -Math.sin(angle), nz: Math.cos(angle), deck: null, radius: roadRadius(width) }
  })
  for (let i = 0; i < line.length; i++) {
    if (shore[i] >= minBank) continue
    // Continue a little way up each bank to seat the bridge on solid ground.
    let first = i,
      last = i
    while (first > 0 && shore[first] < 1.45) first--
    while (last < line.length - 1 && shore[last] < 1.45) last++
    i = last
    if (first === last) continue
    const { gorge } = currentGround() ?? {}
    if (gorge && line.slice(first, last + 1).some(p => gorge(p.x, p.z))) {
      hang(sections, shore, first, last, bridgeRadius(width))
      continue
    }
    const a = line[first],
      b = line[last]
    const start = Math.max(0.32, height(a.x, a.z) + 0.05)
    const end = Math.max(0.32, height(b.x, b.z) + 0.05)
    const arch = Math.min(1.05, 0.019 * (last - first))
    for (let j = first; j <= last; j++) {
      const t = (j - first) / (last - first)
      sections[j].radius = bridgeRadius(width)
      sections[j].deck = currentGround()?.pier === undefined ? start + (end - start) * t + 4 * arch * t * (1 - t)
        : pierLevel(sections[j].x, sections[j].z, shore[j]) ?? height(sections[j].x, sections[j].z) + 0.05
    }
  }
  variants.set(width, sections)
  return sections
}

// A bridge between two cliffs starts right at the rim and sags under its own weight.
// Where the rock is in the way it is stretched tighter, clear of the edge.
const steepest = 0.82
function hang(sections: Section[], shore: number[], first: number, last: number, radius: number) {
  while (first + 1 < last && shore[first + 1] > 0.7) first++
  while (last - 1 > first && shore[last - 1] > 0.7) last--
  const rise = (p: Section) => Math.max(...[-radius, 0, radius].map(side => height(p.x + side * p.nx, p.z + side * p.nz)))
  const start = height(sections[first].x, sections[first].z) + 0.05
  const end = height(sections[last].x, sections[last].z) + 0.05
  const span = sections.slice(first, last + 1), n = span.length - 1
  const sag = Math.min(1.5, 0.012 * n)
  for (const [j, p] of span.entries()) {
    const t = j / n
    p.radius = radius
    p.rope = true
    p.deck = Math.max(lerp(start, end, t) - 4 * sag * t * (1 - t), j && j < n ? rise(p) + 0.06 : -Infinity)
  }
  for (let j = 1; j <= n; j++) span[j].deck = Math.max(span[j].deck!, span[j - 1].deck! - steepest * distance(span[j], span[j - 1]))
  for (let j = n - 1; j >= 0; j--) span[j].deck = Math.max(span[j].deck!, span[j + 1].deck! - steepest * distance(span[j], span[j + 1]))
  // If it can't come down to the lower end at that slope, there is no bridge.
  if (Math.max(span[0].deck! - start, span[n].deck! - end) > 0.3) for (const p of span) p.steep = true
}

export function hasBridge(points: Point[], width?: RoadWidth) {
  return roadProfile(points, width).some((s) => s.deck !== null)
}

type DeckSection = Section & { deck: number }
const bridgeCache = new WeakMap<World, DeckSection[]>()
export function bridgeSections(w: World) {
  let cached = bridgeCache.get(w)
  if (!cached) {
    cached = w.roads.flatMap((r) =>
      roadProfile(r.points, r.width).filter((s): s is DeckSection => s.deck !== null),
    )
    bridgeCache.set(w, cached)
  }
  return cached
}

export function itemName(item: Item) {
  if (item.kind !== 'road') return 'name' in item && item.name || nameOf(item.kind)
  if (item.rail) return hasBridge(item.points) ? 'Räls och bro' : nameOf('rail')
  if (hasBridge(item.points, item.width)) return 'Väg och bro'
  return roadWidths.find((option) => option.width === item.width)?.name ?? nameOf('road')
}

const seedCache = new Map<number, Feature[]>()
export function features(seed: number) {
  if (!seedCache.has(seed)) seedCache.set(seed, seed === GORON_SEED ? landFeatures() : seed === lakes.ZORA_SEED ? lakes.landFeatures() : seed === desert.DESERT_SEED ? desert.landFeatures() : seed === rito.RITO_SEED ? rito.landFeatures() : seed === shadow.SHADOW_SEED ? shadow.landFeatures() : landscape(seed))
  return seedCache.get(seed)!
}
// Keyed by what has been cleared, which copies of the same village share.
const featureIndex = new WeakMap<number[], Map<number, Feature[]>>()
export function nearby(w: World, p: Point) {
  let grid = featureIndex.get(w.removed)
  const key = (x: number, z: number) => Math.floor(x / 8) * 1000 + Math.floor(z / 8)
  if (!grid) {
    grid = new Map()
    const removed = new Set(w.removed)
    for (const f of features(w.seed)) {
      if (removed.has(f.id)) continue
      const k = key(f.x, f.z)
      if (!grid.has(k)) grid.set(k, [])
      grid.get(k)!.push(f)
    }
    featureIndex.set(w.removed, grid)
  }
  const bucket = key(p.x, p.z)
  const result: Feature[] = []
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const list = grid.get(bucket + i * 1000 + j)
      if (list) result.push(...list)
    }
  return result
}
const radius = (f: Feature) => f.scale * (f.kind === 'Boulder' ? 1.12 : 0.84)
// Only the two pillars of an open gate obstruct pedestrians and dirt roads.
function blocksPassage(b: Structure, p: Point, pad: number) {
  if (!contains(b, p, pad)) return false
  if (b.kind !== 'gate') return true
  const side = (p.x - b.x) * Math.cos(b.rotation) - (p.z - b.z) * Math.sin(b.rotation)
  return Math.abs(side) + pad > 1.18
}

// A harbour stands on the bank with its jetty reaching out behind it (local -Z)
// into the river. Its fishing boats moor at the far end.
export const PIER = 4.6
export const DECK = 0.42 // World height of the jetty deck above the river.
export const MAX_BOATS = 4
export const boatCount = (b: Structure) => clamp(Math.round(b.boats ?? 1), 1, berths(b))
export function pier(b: Structure) {
  const start = catalog.harbor.depth / 2
  const n = Math.ceil(PIER / 0.4)
  return Array.from({ length: n + 1 }, (_, i) =>
    transform(b, b.rotation, 0, -start - (PIER * i) / n),
  )
}
// Two boats tie up either side of the jetty head. Further boats lie at
// anchor off the head, up- and downstream, where the bank leaves room.
const BERTHS = [
  [1.72, 1.6],
  [-1.72, 1.6],
  [3.5, 1.2],
  [-3.5, 1.2],
]
export function mooring(b: Structure, i = 0) {
  const [x, back] = BERTHS[i]
  return transform(b, b.rotation, x, -catalog.harbor.depth / 2 - PIER + back)
}
// Bow and stern of a moored boat, which lies parallel to the jetty.
function berthClear(b: Structure, i: number) {
  return [-1.4, 0, 1.6].every((d) => {
    const p = transform(mooring(b, i), b.rotation, 0, -d)
    return bank(p.x, p.z) < -0.7 && fieldEdge(p.x, p.z) < -1
  })
}
export function berths(b: Structure) {
  let n = 0
  while (n < MAX_BOATS && berthClear(b, n)) n++
  return Math.max(1, n)
}
function piers(w: World, except = '') {
  return w.buildings.filter((o) => o.kind === 'harbor' && o.id !== except).flatMap(pier)
}
function checkPier(w: World, b: Structure) {
  const jetty = pier(b)
  const tip = jetty.at(-1)!
  if (jetty.some((p) => fieldEdge(p.x, p.z) > -1))
    return 'Utanför byggområdet'
  if (bank(tip.x, tip.z) > -1.1 || !berthClear(b, 0) || !berthClear(b, 1))
    return 'Vänd bryggan mot djupt vatten'
  for (const p of jetty) {
    if (w.buildings.some((o) => o.id !== b.id && o.kind !== 'harbor' && contains(o, p, 0.5)))
      return 'En annan byggnad är i vägen'
    if (bridgeSections(w).some((q) => distance(p, q) < q.radius + 1.3)) return 'Bron är i vägen'
    if (piers(w, b.id).some((q) => distance(p, q) < 2.2)) return 'En annan brygga är i vägen'
  }
  return ''
}

const steepTerrain = 'Marken lutar för mycket'
const wallSpan = 1.5

function inspectTerrain(b: Structure) {
  const { top, bottom, wet, outside } = footing(b)
  if (outside) return 'Utanför byggområdet'
  const fixture = currentGround()?.fixtures.find(f => contains(b, f, f.room))
  if (fixture) return fixture.problem
  // The harbour's stone quay may stand in the shallows; its front must be dry.
  if (b.kind === 'harbor') {
    const front = [-1, 0, 1].map((s) => transform(b, b.rotation, s * 1.9, catalog.harbor.depth / 2))
    if (front.some((p) => bank(p.x, p.z) < 0.35) || bank(b.x, b.z) < 0.6)
      return 'Ställ boden på stranden'
  } else if (currentGround()?.pier !== undefined && wet && b.kind !== 'wall') {
    // Piles reach any depth, but the floor must clear the land beside the water.
    if (top - currentGround()!.pier! > 1.6) return steepTerrain
    return ''
  } else if (wet && currentGround()?.pier === undefined) return 'Välj fast mark'
  if (b.kind === 'wall') {
    const width = footprint(b).width
    const n = Math.ceil(width / wallSpan)
    const length = width / n
    for (let i = 0; i < n; i++) {
      const center = transform(b, b.rotation, (i + 0.5 - n / 2) * length, 0)
      const span = footing({ ...b, ...center, length })
      // Over water the wall is level. Only the ground beside it can be too high.
      if (span.wet && currentGround()?.pier !== undefined ? span.top - currentGround()!.pier! > 1.2 : span.top - span.bottom > catalog.wall.relief) return steepTerrain
    }
  // Towers and gates in Goron have footings as deep as the houses.
  } else if (top - Math.max(bottom, b.kind === 'harbor' ? 0 : -Infinity) > (currentGround() && isFort(b.kind) ? 2.4 : catalog[b.kind].relief))
    return steepTerrain
  return ''
}

function blocksRoad(b: Structure, p: Section) {
  // Bridges in a town on the water lead right up to the doors. A wide avenue narrows
  // between the pillars of a gate, so that it does not have to be drawn to the inch.
  if (currentGround()?.pier !== undefined) {
    const pad = p.radius - (p.deck === null ? 0.05 : 0.42)
    return blocksPassage(b, p, b.kind === 'gate' ? Math.min(pad, 0.55) : pad)
  }
  return p.deck === null ? blocksPassage(b, p, p.radius - 0.05) : contains(b, p, p.radius)
}

function roadConflict(w: World, b: Structure) {
  for (const road of w.roads) {
    const hit = roadProfile(road.points, road.width).find((p) => blocksRoad(b, p))
    if (hit) return hit
  }
}

export function alreadyBuilt(w: World, kind: Tool, except?: string) {
  return (kind === 'linkHouse' || kind === 'castle') &&
    w.buildings.some((o) => o.kind === kind && o.id !== except)
}

export function inspect(w: World, b: Structure) {
  if (alreadyBuilt(w, b.kind, b.id)) return nameOf(b.kind) + ' finns redan'
  const terrain = inspectTerrain(b)
  if (terrain) return terrain
  if (w.buildings.some((o) => o.id !== b.id && overlap(b, o) && !joined(b, o)))
    return 'En annan byggnad är i vägen'
  if (roadConflict(w, b)) return 'Håll vägen fri'
  if (b.kind === 'harbor') return checkPier(w, b)
  return ''
}

export function checkRoad(w: World, points: Point[], width?: RoadWidth, replacing?: string) {
  return roadFeedback(w, points, width, replacing).problem
}

// Keep the marker and the reason for rejecting the road on the same cross-section.
export function roadFeedback(w: World, points: Point[], width?: RoadWidth, replacing?: string):
  { problem: string; blocked?: Section } {
  const sections = roadProfile(points, width)
  if (!sections.length) return { problem: '' }
  const first = sections[0], last = sections.at(-1)!
  const minBank = bankClearance(width)
  const afloat = currentGround()?.pier !== undefined
  if (!afloat && bank(first.x, first.z) < minBank)
    return { problem: replacing ? 'Vägen behöver mer plats på land' : 'Börja på fast mark', blocked: first }
  if (!afloat && bank(last.x, last.z) < minBank)
    return { problem: replacing ? 'Vägen behöver mer plats på land' : 'Fortsätt till fast mark', blocked: last }
  // An existing bridge can expand into its own footprint.
  const others = replacing ? { ...w, roads: w.roads.filter((r) => r.id !== replacing) } : w
  for (const p of sections) {
    const problem = roadObstacle(others, p, !!replacing)
    if (problem) return { problem, blocked: p }
  }
  return { problem: '' }
}

function roadObstacle(w: World, p: Section, replacing = false) {
  if (fieldEdge(p.x, p.z) + p.radius > 0) return 'Utanför byggområdet'
  const fixture = currentGround()?.fixtures.find(f => distance(p, f) < f.road + p.radius)
  if (fixture) return fixture.problem
  if (w.buildings.some((b) => blocksRoad(b, p)))
    return replacing ? 'En byggnad är i vägen' : 'Dra vägen runt byggnaden'
  if (p.steep) return 'För brant för en hängbro'
  if (currentGround()?.pier !== undefined) return ''
  if (p.deck !== null && bridgeSections(w).some((q) => distance(p, q) < p.radius + q.radius))
    return 'En annan bro är i vägen'
  if (p.deck !== null && piers(w).some((q) => distance(p, q) < p.radius + 1.3))
    return 'En brygga är i vägen'
  return ''
}

export type StrokePart = { points: Point[]; valid: boolean }

// Cut the sampled curve, not the original control polygon. A bridge needs
// two dry landings, so a failed crossing stays red across the whole span.
export function planRoad(w: World, points: Point[], width?: RoadWidth) {
  const feedback = roadFeedback(w, points, width)
  const parts: StrokePart[] = []
  if (points.length < 2) return { ...feedback, parts }
  if (!feedback.problem) return { ...feedback, parts: [{ points, valid: true }] }

  const sections = roadProfile(points, width)
  const blocked = sections.map(p => !!roadObstacle(w, p))
  const wet = (p: Point) => currentGround()?.pier === undefined && bank(p.x, p.z) < bankClearance(width)
  for (let i = 0; i < sections.length; i++) {
    if (sections[i].deck === null) continue
    const start = i
    while (i + 1 < sections.length && sections[i + 1].deck !== null) i++
    if (wet(sections[start]) || wet(sections[i]) || blocked.slice(start, i + 1).some(Boolean)) {
      for (let j = start; j <= i; j++) if (wet(sections[j])) blocked[j] = true
    }
  }

  // Every edge needs two usable ends. Share a point at a colour change
  // so the preview has no gaps, but never save the red connecting stretch.
  let start = 0
  let transition: Section | undefined
  for (let end = 1; end < sections.length; end++) {
    const valid = !blocked[end - 1] && !blocked[end]
    if (end + 1 < sections.length && valid === (!blocked[end] && !blocked[end + 1])) continue
    // A clipped straight road still only needs its two endpoints in the save.
    const samples = points.length === 2 ? [sections[start], sections[end]] : sections.slice(start, end + 1)
    const run = samples.map(({ x, z }) => ({ x, z }))
    // Recheck the new spline, including its new endpoints, before offering it.
    const buildable = valid && !checkRoad(w, run, width)
    if (parts.length && parts.at(-1)!.valid !== buildable) transition ??= sections[start]
    parts.push({ points: run, valid: buildable })
    start = end
  }
  return { ...feedback, blocked: transition ?? feedback.blocked, parts }
}

// Trees and boulders along a new road are cleared when it is built.
export function roadClearing(w: World, points: Point[], width?: RoadWidth) {
  const ids = new Set<number>()
  if (points.length < 2) return []
  for (const p of roadProfile(points, width)) {
    for (const f of nearby(w, p)) if (distance(f, p) < radius(f) + p.radius - 0.06) ids.add(f.id)
  }
  return [...ids]
}

// Both long walls and deep plots can extend beyond the centre's spatial bucket.
export function buildingClearing(w: World, plots: Structure[]) {
  const ids = new Set<number>()
  for (const b of plots) {
    const { width, depth } = footprint(b)
    const nx = Math.ceil(width / 8), nz = Math.ceil(depth / 8)
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const center = transform(b, b.rotation, width * ((i + 0.5) / nx - 0.5), depth * ((j + 0.5) / nz - 0.5))
        for (const f of nearby(w, center)) if (contains(b, f, radius(f))) ids.add(f.id)
      }
    if (b.kind === 'harbor')
      for (const p of pier(b))
        for (const f of nearby(w, p)) if (distance(f, p) < radius(f) + 1.7) ids.add(f.id)
  }
  return [...ids]
}

function nearestRoad(w: World, p: Point, range: number) {
  let hit: { point: Point; angle: number; radius: number } | undefined
  for (const road of w.roads) {
    // Houses and roads never turn towards a railway.
    if (road.rail) continue
    const line = roadProfile(road.points, road.width)
    for (let i = 1; i < line.length; i++) {
      // Only a town on the water has houses along its bridges.
      if (line[i - 1].deck !== null && line[i].deck !== null && currentGround()?.pier === undefined) continue
      const a = line[i - 1],
        b = line[i],
        dx = b.x - a.x,
        dz = b.z - a.z
      const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1)
      const point = { x: a.x + t * dx, z: a.z + t * dz }
      const d = distance(point, p)
      if (d < range) {
        range = d
        hit = { point, angle: Math.atan2(-dz, dx), radius: roadRadius(road.width) }
      }
    }
  }
  return hit
}
const doorReach = 1.9
const doorstep = (b: Structure, width?: RoadWidth) => entrance(b, roadRadius(width) + 0.07)

export function zoraLanding(width?: RoadWidth) {
  return { x: LIMIT - roadRadius(width) - 0.02, z: zora.z }
}

export function snapWaypoint(w: World, point: Point, width?: RoadWidth) {
  const landing = zoraLanding(width)
  if (!currentGround() && point.x > LIMIT - 2.4 && point.x < LIMIT + 5 && Math.abs(point.z - zora.z) < 2.25 &&
    !checkRoad(w, [landing], width)) return landing
  const road = nearestRoad(w, point, 0.95)
  if (road) return road.point
  let closest = point, range = doorReach
  for (const b of w.buildings) {
    if (b.kind === 'wall') continue
    if (b.kind === 'gate') {
      if (contains(b, point, 0.12)) return { x: b.x, z: b.z }
      continue
    }
    const door = doorstep(b, width)
    // Use the plot on the ground, so a tall roof or fence cannot steal
    // taps intended for the strip of land behind it.
    const d = distance(door, point)
    const onPlot = contains(b, point)
    if (d >= range && !onPlot) continue
    if (checkRoad(w, [door], width)) continue
    if (onPlot) return door
    closest = door
    range = d
  }
  return closest
}

// Keep snapped entrances connected while choosing the width of an unfinished road.
export function resizeDoorsteps(w: World, points: Point[], from: RoadWidth | undefined, to: RoadWidth) {
  const plots = w.buildings.filter((b) => b.kind !== 'wall' && b.kind !== 'gate')
  return points.map((p) => {
    if (distance(p, zoraLanding(from)) < 0.001) return zoraLanding(to)
    const owner = plots.find((b) => distance(p, doorstep(b, from)) < 0.001)
    return owner ? doorstep(owner, to) : p
  })
}

// Fast swipes can cross the whole entrance between two pointer events.
// Insert missed doorsteps in travel order, leaving the endpoints in place.
function passingDoors(w: World, a: Point, b: Point, width?: RoadWidth) {
  const length = distance(a, b)
  if (length < 2.4) return []
  const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length
  const doors: Point[] = []
  for (const plot of w.buildings) {
    if (plot.kind === 'wall' || plot.kind === 'gate') continue
    const door = doorstep(plot, width)
    const x = door.x - a.x, z = door.z - a.z
    const along = x * dx + z * dz
    if (along < 1.2 || along > length - 1.2 || Math.abs(x * dz - z * dx) > doorReach) continue
    doors.push(door)
  }
  const progress = (p: Point) => p.x * dx + p.z * dz
  return doors.sort((p, q) => progress(p) - progress(q))
}

// Keep the road spline's rounding local to a turn, even on very long runs.
function supportTurn(points: Point[], corner: number) {
  const center = points[corner]
  function toward(p: Point) {
    const length = distance(center, p)
    if (length < 1.6) return []
    const t = 0.8 / length
    return [{ x: center.x + (p.x - center.x) * t, z: center.z + (p.z - center.z) * t }]
  }
  points.splice(corner, 1, ...toward(points[corner - 1]), center, ...toward(points[corner + 1]))
}

export function extendRoad(
  w: World, previous: Point[], raw: Point, snap: boolean, width?: RoadWidth, snapWorld = w,
  drag = false,
) {
  const last = previous.at(-1)
  const point = snap ? snapWaypoint(snapWorld, raw, width) : raw
  if (last && distance(last, point) < 0.35) return
  const doors = snap && last ? passingDoors(w, last, point, width) : []
  function route(points: Point[]) {
    if (drag && previous.length >= 2) supportTurn(points, previous.length - 1)
    return { points, problem: checkRoad(w, points, width) }
  }
  const proposed = route([...previous, ...doors, point])
  if (!proposed.problem || (!doors.length && point === raw)) return proposed

  // A spline between two doorsteps can bow into the buildings. Shorten long
  // spans with a midpoint to keep the curve closer to the straight segment.
  if (last) {
    const supported = previous.slice()
    for (const end of [...doors, point]) {
      const start = supported.at(-1)!
      if (distance(start, end) > 3)
        supported.push({ x: (start.x + end.x) / 2, z: (start.z + end.z) / 2 })
      supported.push(end)
    }
    const smoother = route(supported)
    if (!smoother.problem) return smoother
  }
  // Never turn a valid stroke red just to reach a door.
  if (doors.length) {
    const direct = route([...previous, point])
    if (!direct.problem) return direct
  }
  const fallback = route([...previous, raw])
  return fallback.problem ? proposed : fallback
}

// Search outwards from the finger, at most about one large plot away.
// Pre-sort once so a small overlap usually takes just a few attempts.
const plotReach = 6.5
const plotOffsets: Point[] = []
for (let x = -plotReach; x <= plotReach; x += 0.25)
  for (let z = -plotReach; z <= plotReach; z += 0.25)
    if (Math.hypot(x, z) <= plotReach) plotOffsets.push({ x, z })
plotOffsets.sort((a, b) => a.x ** 2 + a.z ** 2 - b.x ** 2 - b.z ** 2)

// The closest spot where a building can stand, on a coarse grid around the one asked for.
export function openPlot(w: World, b: Structure, reach: number) {
  for (let d = 0; d <= reach; d++) for (let i = 0; i < Math.max(1, d * 6); i++) {
    const turn = i * Math.PI / (d * 3 || 1), candidate = { ...b, x: b.x + d * Math.sin(turn), z: b.z + d * Math.cos(turn) }
    if (!inspect(w, candidate)) return candidate
  }
}

export function freePlot(w: World, b: Structure) {
  if (b.kind === 'wall' || b.kind === 'harbor') return b
  const { width, depth } = footprint(b)
  const radius = plotReach + Math.hypot(width, depth) / 2 + 0.1
  const blockers = w.buildings.filter((o) => o.id !== b.id && contains(o, b, radius))
  if (!blockers.some((o) => overlap(b, o) && !joined(b, o)))
    // Among the hills and the lava of Goron, slide to the closest place that will do.
    return currentGround() && inspectTerrain(b) ? openPlot(w, b, plotReach) ?? b : b
  // Repeated toolbar taps target exactly the same spot. Try side by side
  // first so the previous roof doesn't hide the new preview or its handle.
  const centered = blockers.find((o) => o.kind !== 'wall' && distance(o, b) < 0.25)
  if (centered) {
    const gap = (footprint(centered).width + width) / 2 + 0.12
    for (const side of [1, -1]) {
      const neighbor = { ...b, ...transform(centered, b.rotation, side * gap, 0) }
      if (distance(b, neighbor) <= plotReach && !inspect(w, neighbor)) return neighbor
    }
  }
  // Neighbouring attempts usually hit the very same stretch of road. Reuse
  // those samples before scanning each road or sampling the terrain again.
  const hits: Section[] = []
  for (const offset of plotOffsets) {
    const candidate = { ...b, x: b.x + offset.x, z: b.z + offset.z }
    if (blockers.some((o) => overlap(candidate, o) && !joined(candidate, o))) continue
    if (hits.some((p) => blocksRoad(candidate, p))) continue
    const hit = roadConflict(w, candidate)
    if (hit) hits.push(hit)
    else if (!inspectTerrain(candidate)) return candidate
  }
  return b
}

export function align(w: World, b: Structure) {
  if (b.kind === 'harbor') return shore(w, b)
  const aligned = alignToFront(w, b)
  if (aligned !== b && !inspect(w, aligned)) return aligned
  return freePlot(w, b)
}

function alignToFront(w: World, b: Structure) {
  if (b.kind === 'wall') return b
  if (b.kind === 'gate' || isTower(b.kind)) {
    if (b.kind === 'gate') {
      const hit = nearestRoad(w, b, 1.3)
      if (hit) return { ...b, ...hit.point, rotation: hit.angle + Math.PI / 2 }
    }
    let best = 1.32,
      placed = b
    for (const wall of w.buildings) {
      if (wall.kind !== 'wall') continue
      const half = footprint(wall).width / 2
      const side = catalog[b.kind].width / 2
      const local = transform({ x: 0, z: 0 }, -wall.rotation, b.x - wall.x, b.z - wall.z)
      const offsets = [-half - side, half + side]
      if (isTower(b.kind)) offsets.push(-half, half)
      if (half >= side) offsets.push(clamp(local.x, -half + side, half - side))
      for (const x of offsets) {
        const d = Math.hypot(x - local.x, local.z)
        if (d < best) {
          best = d
          placed = { ...b, ...transform(wall, wall.rotation, x, 0), rotation: wall.rotation }
        }
      }
    }
    return placed
  }
  const front = catalog[b.kind].depth / 2 + 0.12
  const road = nearestRoad(w, b, front + roadRadius(2) + 1)
  const setback = front + (road?.radius ?? halfPath)
  if (road && Math.abs(distance(b, road.point) - setback) < 1) {
    const angle =
      road.angle +
      (Math.sin(road.angle) * (road.point.x - b.x) + Math.cos(road.angle) * (road.point.z - b.z) < 0
        ? Math.PI
        : 0)
    const aligned = transform(road.point, angle, 0, -setback)
    if (distance(b, aligned) < 1) return { ...b, ...aligned, rotation: angle }
  }
  for (const o of w.buildings) {
    if (o.kind === 'wall' || o.kind === 'gate' || o.id === b.id || distance(o, b) > 8) continue
    const a = transform({ x: 0, z: 0 }, -o.rotation, b.x - o.x, b.z - o.z)
    const dz = (catalog[o.kind].depth - catalog[b.kind].depth) / 2
    if (Math.abs(a.z - dz) < 0.54)
      return { ...b, ...transform(o, o.rotation, a.x, dz), rotation: o.rotation }
    if (Math.abs(a.x) < 0.54) return { ...b, ...transform(o, o.rotation, 0, a.z), rotation: o.rotation }
  }
  return b
}

function harborSites(water: number[] = []) {
  const sites: (Point & { rotation: number })[] = []
  function add(x: number, z: number, span: number) {
    const rotation = Math.atan2(
      bank(x + span, z) - bank(x - span, z),
      bank(x, z + span) - bank(x, z - span),
    )
    sites.push({ ...transform({ x, z }, rotation, 0, catalog.harbor.depth / 2), rotation })
  }
  for (let z = -LIMIT; z <= SOUTH; z += 0.25) {
    const center = channel(z)
    for (const side of [-1, 1]) {
      let low = 0, high = 8
      for (let i = 0; i < 12; i++) {
        const mid = (low + high) / 2
        if (riverBank(center + side * mid, z) < -0.1) low = mid
        else high = mid
      }
      const x = center + side * high
      if (bank(x, z) >= -0.1) add(x, z, 0.05)
    }
  }
  const wet = new Set(water)
  const neighbors = [-1, 1, -waterSize, waterSize]
  for (const key of water) {
    for (const offset of neighbors) {
      if (wet.has(key + offset)) continue
      const land = waterPoint(key + offset)
      if (bank(land.x, land.z) <= 0) continue
      const cell = waterPoint(key)
      add((cell.x + land.x) / 2, (cell.z + land.z) / 2, 1.25)
    }
  }
  return sites
}
let shoreline: ReturnType<typeof harborSites> = []
let shorelineRevision = -1
function shore(w: World, b: Structure) {
  if (shorelineRevision !== terrainRevision) {
    shoreline = harborSites(w.water)
    shorelineRevision = terrainRevision
  }
  const sites = shoreline.filter((p) => Math.abs(p.z - b.z) <= 7 && distance(p, b) <= 7)
  sites.sort((p, q) => distance(p, b) - distance(q, b))
  for (const site of sites) {
    const candidate = { ...b, ...site }
    if (!inspect(w, candidate)) return candidate
  }
  return b
}

// Short outdoor walks use the same obstacle index as plot validation.
export function walkable(w: World, p: Point, owner: string) {
  return (
    fieldEdge(p.x, p.z) <= 0 &&
    bank(p.x, p.z) > 0.5 &&
    !currentGround()?.fixtures.some(f => distance(p, f) < f.road - 0.3) &&
    !w.buildings.some((b) => b.id !== owner && blocksPassage(b, p, 0.28)) &&
    !nearby(w, p).some((f) => distance(f, p) < radius(f) + 0.24)
  )
}

function joints(b: Structure) {
  if (b.kind !== 'wall' && b.kind !== 'gate' && !isTower(b.kind)) return []
  const half = footprint(b).width / 2
  const points = [transform(b, b.rotation, -half, 0), transform(b, b.rotation, half, 0)]
  if (isTower(b.kind))
    points.push(transform(b, b.rotation, 0, -half), transform(b, b.rotation, 0, half))
  return points
}

export function snapWall(w: World, p: Point, points: Point[]) {
  let nearest = 1.28,
    result = p
  function consider(q: Point) {
    // Let short extensions leave their starting joint before snapping back to close a loop.
    if (points.length > 0 && points.length < 3 && distance(points[0], q) < 0.001) return
    const d = distance(p, q)
    if (d < nearest) {
      nearest = d
      result = q
    }
  }
  for (const b of w.buildings) for (const q of joints(b)) consider(q)
  if (points.length >= 3) consider(points[0])
  return result
}

// Simplify the stroke so straight stretches stay long enough for gates.
// Split at the largest deviation, skipping corners that create tiny runs.
export function strokeCorners(samples: Point[]) {
  if (samples.length < 3) return samples
  const corners = [samples[0]]
  function trace(start: number, end: number) {
    const a = samples[start], b = samples[end]
    const dx = b.x - a.x, dz = b.z - a.z
    const lengthSq = dx * dx + dz * dz
    let split = -1, tolerance = 0.4
    for (let i = start + 1; i < end; i++) {
      const p = samples[i]
      if (distance(a, p) < 0.7 || distance(b, p) < 0.7) continue
      const x = p.x - a.x, z = p.z - a.z
      const t = lengthSq ? clamp((x * dx + z * dz) / lengthSq, 0, 1) : 0
      const deviation = Math.hypot(x - t * dx, z - t * dz)
      if (deviation > tolerance) {
        split = i
        tolerance = deviation
      }
    }
    if (split === -1) corners.push(b)
    else {
      trace(start, split)
      trace(split, end)
    }
  }
  trace(0, samples.length - 1)
  return corners
}

// Look back around bends, but limit the length erased in one move so a
// crossing or the far side of a loop cannot swallow the intervening stroke.
export function dragSamples(samples: Point[], previous: Point, p: Point) {
  const margin = 1.5
  const corners = strokeCorners(samples)
  const tip = corners.at(-1)!
  // A cut leaves the projected endpoint in the trace and the pointer off it.
  const retracing = previous !== tip
  const reach = distance(tip, p) * 1.6 + 0.5
  let walked = 0, nearest = margin
  let match: { start: Point; cut: Point; along: number } | undefined
  for (let i = corners.length - 1; i > 0 && walked < reach; i--) {
    const a = corners[i - 1], b = corners[i]
    const dx = b.x - a.x, dz = b.z - a.z
    const length = Math.hypot(dx, dz)
    if (!length) continue
    const along = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / length, 0, length)
    walked += length
    if (walked - along > reach) break
    const cut = { x: a.x + dx * along / length, z: a.z + dz * along / length }
    const gap = distance(p, cut)
    if (gap >= nearest) continue
    nearest = gap
    // Starting a turn sideways should still extend the stroke. Once erasing,
    // allow the pointer to round a corner ahead of the projected endpoint.
    const back = distance(tip, cut)
    if (back > 0.01 && (retracing || back >= distance(tip, p) * 0.4))
      match = { start: a, cut, along }
  }
  if (match) {
    const kept = samples.slice(0, samples.lastIndexOf(match.start) + 1)
    if (match.along > 0.7) kept.push(match.cut)
    return kept
  }
  if (retracing && distance(p, tip) <= margin) return samples
  return [...samples, p]
}

export function wallBetween(a: Point, b: Point, id: string): Structure {
  return {
    kind: 'wall',
    id,
    x: (a.x + b.x) / 2,
    z: (a.z + b.z) / 2,
    length: distance(a, b),
    rotation: Math.atan2(a.z - b.z, b.x - a.x),
  }
}
// Older saves contain individual walls with no stroke information.
export function sameWallStroke(a: Structure, b: Structure) {
  return a.kind === 'wall' && b.kind === 'wall' && (a.strokeId ?? a.id) === (b.strokeId ?? b.id)
}

export function wallRuns(points: Point[]) {
  return points.slice(1).map((p, i) => wallBetween(points[i], p, 'preview-' + i))
}

// Cut the opening only on confirmation. The preview uses the same side pieces.
export function splitWall(wall: Structure, insert: Structure) {
  if (wall.kind !== 'wall' || (insert.kind !== 'gate' && !isTower(insert.kind))) return
  const [a, b] = joints(wall)
  // A corner tower trims each run meeting at its centre, including diagonals.
  if (isTower(insert.kind) && (distance(a, insert) < 0.001 || distance(b, insert) < 0.001)) {
    const angle = insert.rotation - wall.rotation
    const radius =
      (catalog[insert.kind].width * 0.5) / Math.max(Math.abs(Math.sin(angle)), Math.abs(Math.cos(angle)))
    const half = footprint(wall).width / 2
    if (half * 2 <= radius) return []
    return [
      distance(a, insert) < 0.001
        ? wallBetween(transform(wall, wall.rotation, -half + radius, 0), b, wall.id)
        : wallBetween(a, transform(wall, wall.rotation, half - radius, 0), wall.id),
    ]
  }
  if (Math.abs(Math.sin(insert.rotation - wall.rotation)) > 0.001) return
  const local = transform({ x: 0, z: 0 }, -wall.rotation, insert.x - wall.x, insert.z - wall.z)
  const half = footprint(wall).width / 2,
    side = catalog[insert.kind].width / 2
  if (Math.abs(local.z) > 0.001 || Math.abs(local.x) + side > half + 0.001) return
  const [l, r] = joints({ ...insert, rotation: wall.rotation })
  return [wallBetween(a, l, wall.id), wallBetween(r, b, wall.id + '-end')].filter(
    (s) => s.length! > 0.01,
  )
}

export function installBuilding(w: World, b: Structure) {
  const buildings = w.buildings.flatMap(o => {
    if (o.id === b.id) return [b]
    const pieces = splitWall(o, b)
    if (!pieces) return [o]
    return pieces.map((piece, i) => ({
      ...piece, id: b.id + '-' + o.id + '-' + i, strokeId: o.strokeId ?? o.id,
      ...(o.enchanted !== undefined && { enchanted: o.enchanted }),
    }))
  })
  if (!w.buildings.some(o => o.id === b.id)) buildings.push(b)
  const cleared = buildingClearing(w, [b])
  return {
    ...w, buildings,
    removed: cleared.length ? [...w.removed, ...cleared] : w.removed,
  }
}

// Shared ends can meet at a corner, but a new run may not double back
// through the previous run or through a tower.
function joined(a: Structure, b: Structure): boolean {
  if (a.kind !== 'wall') return b.kind === 'wall' && (!!splitWall(b, a) || joined(b, a))
  const ends = joints(a),
    other = joints(b)
  for (const [i, p] of ends.entries())
    for (const [j, q] of other.entries()) {
      if (distance(p, q) > 0.055) continue
      const to = ends[1 - i]
      const away = b.kind === 'wall' ? other[1 - j] : b
      const dot = (to.x - p.x) * (away.x - q.x) + (to.z - p.z) * (away.z - q.z)
      return dot < distance(p, to) * distance(q, away) * (b.kind === 'wall' ? 0.55 : -0.35)
    }
  return false
}

const minWallLength = 0.7

function wallProblem(w: World, wall: Structure, previous: Structure[]) {
  const problem = inspect(w, wall)
  if (problem) return problem
  if (previous.some(run => overlap(wall, run) && !joined(wall, run))) return 'Muren korsar sig själv'
  return ''
}

export function checkWall(w: World, points: Point[]) {
  const runs = wallRuns(points)
  for (const [i, wall] of runs.entries()) {
    if (wall.length! < minWallLength) return 'Gör muren lite längre'
    const problem = wallProblem(w, wall, runs.slice(0, i))
    if (problem) return problem
  }
  return ''
}

export function planWall(w: World, points: Point[]) {
  const parts: StrokePart[] = []
  const accepted: Structure[] = []
  let problem = ''
  let blocked: Point | undefined

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    const id = 'preview-' + i
    const spans: StrokePart[] = []
    // Subdivide only obstructed spans. Merge neighbours on the same straight
    // run so long walls still accept gates and towers across the split points.
    function scan(from: Point, to: Point) {
      const wall = wallBetween(from, to, id)
      const issue = wallProblem(w, wall, accepted)
      const resolution = issue === steepTerrain ? wallSpan : 0.12
      const beyond = Math.min(from.x, to.x) >= LIMIT || Math.max(from.x, to.x) <= -LIMIT ||
        Math.min(from.z, to.z) >= SOUTH || Math.max(from.z, to.z) <= -LIMIT
      if (issue && !beyond && wall.length! > resolution) {
        const mid = { x: wall.x, z: wall.z }
        scan(from, mid)
        scan(mid, to)
        return
      }
      const last = spans.at(-1)
      if (last && last.valid === !issue) last.points[1] = to
      else spans.push({ points: [from, to], valid: !issue })
      if (issue) problem ||= issue
    }
    scan(a, b)
    for (const span of spans) {
      const [from, to] = span.points
      const wall = wallBetween(from, to, id)
      if (span.valid) {
        // Check the final footprint, including slope sampling and minimum length.
        const issue = wall.length! < minWallLength ? 'Gör muren lite längre' :
          spans.length > 1 && wallProblem(w, wall, accepted)
        if (issue) {
          problem ||= issue
          span.valid = false
        } else accepted.push(wall)
      }
      const last = parts.at(-1)
      if (last && last.valid !== span.valid) blocked ??= from
      parts.push(span)
    }
  }
  if (problem && !blocked) blocked = points[0]
  return { parts, problem, blocked }
}
