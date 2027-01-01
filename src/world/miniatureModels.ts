import type { BufferGeometry } from 'three'
import { features, footprint, type World } from '../build/planning.ts'
import { beacon, fieldEdge, fortress, northBluff, random, riverBank } from './field.ts'
import { fortressModel } from './fortressModel.ts'
import { Batch } from './geometry.ts'
import { plateau, sandfall } from './desertLand.ts'
import { ringModel } from './desertLandModel.ts'
import { projectGeometry, toDesert, toField, toLake, type Neighbour, type Projection } from './travel.ts'
import * as lakes from './zoraLandModel.ts'

export type Miniature = {
  geometry: BufferGeometry
  material: 'land' | 'meadow' | 'water' | 'light' | 'falls' | 'lava'
}

function scene(project: Projection) {
  const parts: Miniature[] = []
  function add(material: Miniature['material'], ...meshes: BufferGeometry[]) {
    for (const mesh of meshes) parts.push({ geometry: projectGeometry(mesh, project), material })
  }
  return { parts, add }
}

// Keep the wooded bluffs, beacon and clearings that frame the river in
// Hyrule's opening view. At this scale one crown stands for several trees.
function meadowSkyline(world: World) {
  const b = new Batch(), rand = random(world.seed)
  for (const [{ x, z }, h] of [[northBluff, 16], [beacon, 14]] as const) {
    b.column(x, -2, z, 25, 16, h + 1, 11, '#537478')
    b.column(x, h - 1, z, 16, 15, 1, 11, '#83b951')
    for (const dx of [-13, -9, 6, 11])
      b.column(x + dx, h - 1, z + 4, 2.5, 0, 4 + rand() * 3, 5, '#377051')
  }
  b.column(beacon.x, 14, beacon.z, 3, 2, 8, 7, '#268fac')
  b.column(beacon.x, 22, beacon.z, 4, 4, 1.4, 7, '#f4b65b')
  b.column(beacon.x, 23.4, beacon.z, 4, 0, 5, 7, '#325073')

  const gone = new Set([...world.removed, ...(world.floodedTrees ?? [])])
  for (const { id, kind, scale, x, z } of features(world.seed)) {
    if (kind === 'Boulder' || gone.has(id) || fieldEdge(x, z) > 0 || riverBank(x, z) < 5) continue
    if (id % 5 || x < -73 || z > 106) continue
    const r = 4.3 * scale
    if (kind === 'Pine') b.column(x, -0.5, z, r, 0, 3 * r, 6, '#206548')
    else {
      b.column(x, -1, z, 0.85, 0.7, r, 5, '#664e33')
      b.blob(x, r, z, r, r * 0.84, r, 5, rand() > 0.5 ? '#569c33' : '#31823f', rand)
    }
  }
  for (const item of world.buildings) {
    const { x, z, rotation, kind } = item, { width, depth } = footprint(item)
    if (kind === 'cottage' || kind === 'manor' || kind === 'linkHouse') {
      const h = kind === 'cottage' ? 3 : 4
      b.box(x, h / 2, z, width, h, depth, '#f2dfb6', 0, rotation)
      b.column(x, h, z, width * 0.75, 0, 3, 4, kind === 'linkHouse' ? '#267045' : '#a24e35')
    }
    if (kind === 'castle') {
      b.box(x, 2.5, z, width, 6, depth, '#ded5bd', 0, rotation)
      for (const side of [-1, 1]) for (const end of [-1, 1]) {
        const u = side * width * 0.4, v = end * depth * 0.4
        const tx = x + u * Math.cos(rotation) + v * Math.sin(rotation)
        const tz = z - u * Math.sin(rotation) + v * Math.cos(rotation)
        b.column(tx, 0, tz, 2, 1.8, 8, 8, '#fff0d9')
        b.column(tx, 8, tz, 2.3, 0, 5, 8, '#375475')
      }
      b.column(x, 5, z, 4, 3.5, 7, 8, '#fff0d9')
      b.column(x, 12, z, 4.5, 0, 7, 8, '#375475')
      continue
    }
    if (kind === 'tower' || kind === 'iceTower') {
      b.column(x, 0, z, 2, 1.8, 7, 6, '#b0b4ab')
      b.column(x, 7, z, 2.4, 0, 4, 6, '#475d73')
    }
  }
  return b.geometry()
}

export function lakeMiniature() {
  const { parts, add } = scene(toLake)
  const cliffs = lakes.cliffsModel(false), palace = lakes.palaceModel()
  // The crossing still ends at a small landing in the open water.
  const island = new Batch()
  island.column(0, -2, 8, 14, 9, 4.5, 12, '#7eb8ab')
  add('land', cliffs.rock, palace.city, island.geometry())
  add('light', palace.lights)
  add('water', cliffs.basin)
  add('falls', cliffs.falls)
  return parts
}

// The ring on its plateau, with a few mesas at its foot. It stands beyond the hills in
// the south-west, so the sand around it hides the grass.
export function desertMiniature() {
  const { parts, add } = scene(toDesert)
  const ring = ringModel(false), land = new Batch(), rand = random(88)
  const { x, z, half, height } = plateau
  for (const [y, h, r, color] of [[-6, 9, 1.3, '#c4704a'], [3, 7, 1.06, '#d58b58'], [10, height - 10, 1, '#b45a3c']] as const)
    land.column(x, y, z - 6, half * r, half * r * 0.97, h, 15, color)
  land.column(x, height - 0.2, z - 6, half * 0.95, half * 0.93, 0.8, 15, '#e6b878')
  for (const [u, v, r, h] of [[-74, -168, 14, 30], [70, -158, 12, 24], [-52, -122, 8, 14], [48, -118, 9, 17]]) {
    land.column(u, -4, v, r * 1.4, r, 9, 9, '#c4704a')
    land.column(u, 5, v, r, r * 0.86, h * 0.6, 9, '#cf7d4e')
    land.column(u, 5 + h * 0.6, v, r * 0.9, r * 0.8, h * 0.4, 9, '#e0a067')
  }
  for (let i = 0; i < 9; i++) land.blob(-70 + i * 17, -1, -128 + 14 * rand(), 17, 7 + 3 * rand(), 13, 9, '#edc48c', rand)
  const fall = new Batch()
  fall.quad([sandfall.x - 7, 0, z + half + 4], [sandfall.x + 7, 0, z + half + 4], [sandfall.x + 6, height + 1, z + half - 6], [sandfall.x - 6, height + 1, z + half - 6], '#ffe3ae')
  add('land', land.geometry(), ring.stone)
  add('light', ring.glow, fall.geometry())
  return parts
}

export function fieldMiniature(from: Neighbour, world: World) {
  const { parts, add } = scene(toField(from))
  // In his own land, Ganondorf's castle hangs overhead instead.
  if (from !== 'shadow') {
    const { walls, lights } = fortressModel()
    // Compensate for the compressed width of the desert at the edge.
    for (const mesh of [walls, lights]) mesh.rotateY(Math.PI / 2).scale(1.75, 1, 1).translate(fortress.x, fortress.y, fortress.z)
    add('land', walls)
    add('light', lights)
  }
  add('meadow', meadowSkyline(world))
  return parts
}
