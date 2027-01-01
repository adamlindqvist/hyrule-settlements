import { Float32BufferAttribute, BufferGeometry } from 'three'
import { fortress, fortressPeaks, height, LIMIT, maliceLevel, random, smooth, westMalice } from './field.ts'
import { Batch, tau } from './geometry.ts'
import { massif } from './goronLandModel.ts'
import { guardian, shardModel, shroomModel, snagModel, spikeModel, stamp, thornModel } from './shadowLandModel.ts'

// Where the meadow ends in the west, Ganondorf's land takes over. This is what can be
// seen of it from Hyrule: the same dead trees, crystals and guardians as on his own map.
const gates = [-1, 1].map(s => ({ x: -LIMIT - 7, z: fortress.z + s * 9.5 }))
const batch = (g: BufferGeometry) => {
  const b = new Batch()
  for (const key of ['position', 'color'] as const) {
    const from = g.getAttribute(key), to = key === 'position' ? b.positions : b.colors
    for (let i = 0; i < from.count; i++) to.push(from.getX(i), from.getY(i), from.getZ(i))
  }
  g.dispose()
  return b
}

function growth() {
  const rand = random(7313), list: { x: number; z: number; near: number }[] = []
  for (let tries = 0; list.length < 92 && tries < 4000; tries++) {
    const x = -LIMIT - 4 - 78 * rand(), z = fortress.z + 128 * (rand() - 0.5)
    // Leave the way to the bridge open, and the ground under the castle bare.
    if (Math.abs(z - fortress.z) < 7 && x > -128) continue
    if (Math.hypot(x - fortress.x, z - fortress.z) < 21 || westMalice(x, z) < 2.5) continue
    if (Math.abs(z - fortress.z) > 52 + 8 * rand()) continue
    if (fortressPeaks.some(([side, forward, radius]) => Math.hypot(x - fortress.x - forward, z - fortress.z + side) < radius * 1.05)) continue
    if (gates.some(g => Math.hypot(g.x - x, g.z - z) < 5) || list.some(p => Math.hypot(p.x - x, p.z - z) < 4.4)) continue
    list.push({ x, z, near: smooth(-170, -104, x) })
  }
  return list
}

function malice() {
  const [left, top, columns, rows] = [fortress.x - 18, fortress.z - 18, 84, 37]
  const positions: number[] = [], depth: number[] = [], index: number[] = []
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const x = left + i * 0.82, z = top + j
    positions.push(x, maliceLevel, z)
    depth.push(-westMalice(x, z))
    const a = j * columns + i, cell = [a - columns - 1, a - 1, a - columns, a]
    // The sheet reaches in under its banks.
    if (i && j && cell.some(k => depth[k] > -2.6)) index.push(cell[0], cell[1], cell[2], cell[1], cell[3], cell[2])
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setAttribute('depth', new Float32BufferAttribute(depth, 1))
  g.setIndex(index)
  return g
}

// Jagged mountains close off the land behind the castle.
function horizon() {
  const b = new Batch(), rand = random(909), colors = ['#54465f', '#463a54', '#63536c', '#3b3049']
  for (let i = 0; i < 15; i++) {
    const z = fortress.z - 98 + i * 14 + 5 * rand(), middle = Math.abs(z - fortress.z) < 24
    const x = -206 - 20 * rand() - (middle ? 14 : 0), w = 11 + 7 * rand(), h = (middle ? 20 : 27) + 17 * rand()
    for (let k = 0; k < 4; k++) {
      const a = k * 2.1 + rand(), out = k ? w * 0.7 : 0
      massif(b, rand, x + out * Math.sin(a), z + out * Math.cos(a), w * (k ? 0.72 : 1.2), h * (k ? 0.45 + 0.35 * rand() : 1.1),
        (spur, layer) => colors[(i + k + Math.floor(spur * 7) + (layer > 2 ? 2 : 0)) % 4], [[1, 0], [0.62, 0.2], [0.4, 0.42], [0.25, 0.64], [0.1, 0.86]])
    }
  }
  return b.geometry()
}

export function westPassModel() {
  const stone = new Batch(), light = new Batch()
  const shard = shardModel(), shroom = shroomModel(0), crystal = { b: batch(shard.stone), light: batch(shard.glow) }
  const cap = { b: batch(shroom.stone), light: batch(shroom.glow) }
  const bare = [snagModel(0), snagModel(1), thornModel(0), spikeModel(0), spikeModel(1)].map(batch)
  const rand = random(417)
  for (const [i, { x, z, near }] of growth().entries()) {
    const y = height(x, z), turn = rand() * tau, kind = i % 9
    // Far away, everything is larger than life so that it can still be made out.
    const size = (0.95 + 0.5 * rand()) * (1.75 - 0.6 * near)
    if (kind < 3) for (const [to, part] of [[stone, crystal.b], [light, crystal.light]] as const) stamp(to, part, [x, y, z], turn, size * 1.25)
    else if (kind === 3) for (const [to, part] of [[stone, cap.b], [light, cap.light]] as const) stamp(to, part, [x, y, z], turn, size)
    else stamp(stone, bare[kind - 4], [x, y, z], turn, size)
  }
  const guard = guardian()
  for (const g of gates) for (const [to, part] of [[stone, guard.b], [light, guard.light]] as const)
    stamp(to, part, [g.x, height(g.x, g.z), g.z], Math.PI / 2, 1.15)
  return { stone: stone.geometry(), glow: light.geometry(), peaks: horizon(), malice: malice() }
}
