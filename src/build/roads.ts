import { BufferGeometry, BufferAttribute, Color } from 'three'
import { Batch, type Point as Vertex } from '../world/geometry.ts'
import { currentGround, height } from '../world/field.ts'
import { hangingBridge } from './ritoBridge.ts'
import { pearlBridge } from './zoraBridge.ts'
import { roadRadius, roadProfile, type RoadWidth, type Section, type Point } from './planning.ts'

function vertex(p: Section, side: number, up: number): Vertex {
  return [p.x + p.nx * side, p.deck! + up, p.z + p.nz * side]
}

// Extrude a beam between two cross-sections, including around bends.
function beam(
  batch: Batch,
  a: Section,
  b: Section,
  side: number,
  width: number,
  y: number,
  depth: number,
  top: string,
  edge: string,
) {
  const l = side - width / 2,
    r = side + width / 2
  const al = vertex(a, l, y),
    ar = vertex(a, r, y),
    bl = vertex(b, l, y),
    br = vertex(b, r, y)
  const u = vertex(a, l, y - depth),
    v = vertex(a, r, y - depth),
    w = vertex(b, l, y - depth),
    x = vertex(b, r, y - depth)
  batch.quad(al, ar, br, bl, top)
  batch.quad(u, w, x, v, edge)
  batch.quad(al, bl, w, u, edge)
  batch.quad(ar, v, x, br, edge)
  batch.quad(al, u, v, ar, edge)
  batch.quad(bl, br, x, w, edge)
}

const timber = { boards: ['#cf8a49', '#e4a95c', '#d89951', '#c7803e', '#e7ae65'], oak: '#8f4c27', dark: '#5b321e', trim: '#b36b34', rail: '#e1a359', cap: '#303749', roof: '#24577b' }
// Timber would burn over the lava. The Gorons lay slabs of basalt instead.
const basalt = { boards: ['#7d626b', '#8b6d74', '#75596a', '#93757a', '#6d545f'], oak: '#54404a', dark: '#362931', trim: '#9a7468', rail: '#a98474', cap: '#2c2128', roof: '#8b2f1f' }
const cedar = { boards: ['#b36a3e', '#c17949', '#d38c54', '#bb6d49'], oak: '#713d2d', dark: '#432c32', trim: '#20616a', rail: '#edf8ff', cap: '#b8343d', roof: '#236275' }
// Black timber and bones, over the malice.
const bones = { boards: ['#76586a', '#846477', '#6a4e62', '#8b6a7a'], oak: '#4f3a52', dark: '#33273f', trim: '#a06a45', rail: '#eadbc0', cap: '#d8c4a6', roof: '#7d2540' }
const amber = new Color('#ffd15a').multiplyScalar(2.4)

export function bridge(batch: Batch, line: Section[], start: number, end: number) {
  const ground = currentGround(), material = ground?.paving?.bridge
  const { boards, oak, dark, trim, rail: handrail, cap, roof } = material === 'cedar' ? cedar : material === 'bone' ? bones : ground && !material ? basalt : timber
  const radius = line[start].radius
  const rail = radius - 0.13
  const bays = Math.max(1, Math.round((end - start) / 8))
  for (let i = start; i < end; i++) {
    const a = line[i],
      b = line[i + 1]
    // Narrow seams reveal the darker timber under the planks.
    const lip = { ...b, x: b.x - b.nz * 0.016, z: b.z + b.nx * 0.016 }
    beam(
      batch,
      a,
      lip,
      0,
      radius * 2 + 0.024 * Math.sin(i * 4),
      0,
      0.064,
      boards[i % boards.length],
      trim,
    )
  }
  // Planks have individual seams, but rails and supporting beams can span
  // several planks unless the road bends sharply.
  for (let i = start; i < end; ) {
    const a = line[i]
    let j = i + 1
    while (j < end && j - i < 4 && a.nx * line[j + 1].nx + a.nz * line[j + 1].nz > 0.992) j++
    const b = line[j]
    beam(batch, a, b, 0, radius * 2, -0.035, 0.2, dark, oak)
    for (const sign of [-1, 1]) {
      beam(batch, a, b, sign * rail, 0.145, 0.82, 0.135, handrail, oak)
      beam(batch, a, b, sign * rail, 0.085, 0.43, 0.083, trim, trim)
      beam(batch, a, b, sign * (rail - 0.06), 0.18, -0.18, 0.21, oak, dark)
    }
    i = j
  }
  for (let i = 0; i <= bays; i++) {
    const p = line[start + Math.round((i * (end - start)) / bays)]
    const yaw = Math.atan2(p.nx, p.nz)
    const endPost = i === 0 || i === bays
    const pier = endPost || i % 2 === 0
    if (pier) batch.box(p.x, p.deck! - 0.3, p.z, 0.3, 0.23, radius * 2 + 0.22, dark, 0, yaw)
    for (const sign of [-1, 1]) {
      const [x, y, z] = vertex(p, sign * rail, 0)
      const foot = pier ? -1.15 : y - 0.18
      const size = endPost ? 0.235 : 0.17
      batch.box(x, (foot + y + 0.96) / 2, z, size, y + 0.96 - foot, size, oak, 0, yaw)
      batch.box(x, y + 0.91, z, size + 0.07, 0.12, size + 0.07, trim, 0, yaw)
      if (pier) batch.box(x, y - 0.41, z, 0.32, 0.18, 0.32, '#474656', 0, yaw)
      if (material === 'cedar' && !endPost && i % 2 === 0) {
        // Pennants on the outside of the snowy handrail follow the bend.
        const side = sign * (rail + 0.1)
        batch.tri(vertex(line[start + Math.round((i - 0.37) * (end - start) / bays)], side, 0.77),
          vertex(line[start + Math.round((i + 0.37) * (end - start) / bays)], side, 0.77),
          vertex(p, side + sign * 0.15, 0.03), i % 4 ? '#cb3845' : '#ffc45c')
      }
      if (endPost) {
        batch.box(x, y + 1, z, 0.32, 0.09, 0.32, cap, 0, yaw)
        batch.column(x, y + 1.04, z, 0.148, 0.148, 0.28, 6, amber)
        batch.column(x, y + 1.32, z, 0.244, 0.052, 0.178, 6, roof)
        batch.column(x, y + 1.48, z, 0.069, 0.018, 0.108, 6, '#ffb134')
      }
    }
  }
}

// `open` tells where other roads meet this one.
export function roadMesh(points: Point[], width?: RoadWidth, open?: (x: number, z: number) => boolean) {
  const line = roadProfile(points, width)
  const radius = roadRadius(width)
  const wood = new Batch()
  const pos: number[] = [],
    indices: number[] = [],
    color: number[] = []
  function add(x: number, z: number, edge: boolean, deck: number | null = null) {
    pos.push(x, deck ?? Math.max(0, height(x, z)) + 0.062, z)
    const { paving } = currentGround() ?? {}
    color.push(...paving ? edge ? paving.edge : paving.road : currentGround()?.pier !== undefined ? edge ? [0.5, 0.52, 0.42] : [0.82, 0.78, 0.62] : currentGround() ? edge ? [0.36, 0.2, 0.15] : [0.62, 0.38, 0.27] : edge ? [0.74, 0.47, 0.16] : [1, 0.675, 0.25])
  }
  for (let i = 0; i < line.length; i++) {
    const p = line[i]
    if (p.deck !== null && (i === 0 || line[i - 1].deck === null)) {
      let end = i
      while (end + 1 < line.length && line[end + 1].deck !== null) end++
      // Crossing decks share their height. A hair between them stops the paving from flickering.
      if (p.rope) hangingBridge(wood, line, i, end)
      else if (currentGround()?.pier === undefined) bridge(wood, line, i, end)
      else pearlBridge(wood, line, i, end, open, Math.abs(points[0].x * 7 + points[0].z * 13) % 1 * 0.02)
    }
    const w = radius + 0.031 * Math.sin(p.x * 3 - p.z * 4)
    for (let j = 0; j < 5; j++) {
      const side = (j - 2) * (j === 0 || j === 4 ? w / 2 : w - Math.min(0.25, radius / 2))
      add(p.x + p.nx * side, p.z + p.nz * side, j === 0 || j === 4, p.deck)
      const k = i * 5 + j
      if (i && j && (p.deck === null || line[i - 1].deck === null))
        indices.push(k - 6, k - 5, k - 1, k - 5, k, k - 1)
    }
  }
  for (const p of [line[0], line.at(-1)!]) {
    if (p.deck !== null) continue
    const center = pos.length / 3
    add(p.x, p.z, false)
    for (let i = 0; i <= 16; i++) {
      const a = (i * Math.PI) / 8
      const inner = radius - Math.min(0.25, radius / 2)
      add(p.x + inner * Math.cos(a), p.z + inner * Math.sin(a), false)
      add(p.x + radius * Math.cos(a), p.z + radius * Math.sin(a), true)
      const k = center + 1 + i * 2
      if (i) indices.push(center, k, k - 2, k - 2, k, k + 1, k - 2, k + 1, k - 1)
    }
  }
  // Keep both parts pickable as one road, even when the shared dirt surface
  // replaces the individual strips. Previews use one material for both groups.
  function combine(earth: number[], timber: number[]) {
    const data = new Float32Array(earth.length + timber.length)
    data.set(earth)
    data.set(timber, earth.length)
    return new BufferAttribute(data, 3)
  }
  const earthCount = indices.length
  const first = pos.length / 3
  for (let i = 0; i < wood.positions.length / 3; i++) indices.push(first + i)
  const geo = new BufferGeometry()
  geo.setAttribute('position', combine(pos, wood.positions))
  geo.setAttribute('color', combine(color, wood.colors))
  geo.setIndex(indices)
  geo.addGroup(0, earthCount, 0)
  if (wood.positions.length) geo.addGroup(earthCount, indices.length - earthCount, 1)
  geo.computeVertexNormals()
  return geo
}
