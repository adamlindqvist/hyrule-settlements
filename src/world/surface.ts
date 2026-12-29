import { Ray, Vector3, type BufferGeometry } from 'three'
import { bank, basinDistance, fortress, goron, height, fieldEdge, LIMIT, riverBank, SEA, zora, zoraBasin } from './field.ts'
import type { goronModel } from './goronModel.ts'
import type { landscapeArt } from './landscapeGeometry.ts'

// Index only the outer scenery. Inside the field the fine mesh already
// follows height(), and the extra rock shelves never reach the plots.
function sampler(geometry: BufferGeometry, local = false) {
  const pos = geometry.getAttribute('position')
  const index = geometry.index
  const cells = new Map<number, number[]>()
  const cell = (v: number) => Math.floor(v / 4)
  const read = (v: Vector3, i: number) => v.fromBufferAttribute(pos, index ? index.getX(i) : i)
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
    read(a, i)
    read(b, i + 1)
    read(c, i + 2)
    const extent = Math.max(
      Math.abs(a.x), Math.abs(a.z), Math.abs(b.x), Math.abs(b.z), Math.abs(c.x), Math.abs(c.z),
    )
    if (!local && extent < LIMIT) continue
    const right = cell(Math.max(a.x, b.x, c.x)), bottom = cell(Math.max(a.z, b.z, c.z))
    for (let x = cell(Math.min(a.x, b.x, c.x)); x <= right; x++) {
      for (let z = cell(Math.min(a.z, b.z, c.z)); z <= bottom; z++) {
        const key = x * 1024 + z
        const bucket = cells.get(key)
        if (bucket) bucket.push(i)
        else cells.set(key, [i])
      }
    }
  }

  const ray = new Ray(new Vector3(), new Vector3(0, -1, 0))
  const hit = new Vector3()
  return (x: number, z: number) => {
    const faces = cells.get(cell(x) * 1024 + cell(z))
    let top = -Infinity
    if (!faces) return top
    ray.origin.set(x, 100, z)
    for (const i of faces) {
      if (ray.intersectTriangle(read(a, i), read(b, i + 1), read(c, i + 2), false, hit))
        top = Math.max(top, hit.y)
    }
    return top
  }
}

export function landscapeSurface(
  terrain: BufferGeometry,
  landmarks: ReturnType<typeof landscapeArt>,
  desertRock: BufferGeometry,
  domain: { city: BufferGeometry; cliffs?: BufferGeometry; falls?: BufferGeometry; lights: BufferGeometry },
  city?: ReturnType<typeof goronModel>,
) {
  const ground = sampler(terrain), hills = sampler(landmarks.stone)
  // The lava strips fill gaps between the rocky faces of the volcano.
  const cone = sampler(landmarks.volcano), lava = sampler(landmarks.glow)
  const cliffs = sampler(desertRock, true)
  const northern = city ? Object.values(city).map(g => sampler(g, true)) : []
  const eastern = [domain.cliffs, domain.city, domain.falls, domain.lights].flatMap(g => g ? [sampler(g, true)] : [])
  function rock(x: number, z: number) {
    // The keep and lake face the meadow. Goron uses the world axes.
    let y = Math.max(hills(x, z), cone(x, z), lava(x, z), fortress.y + cliffs(fortress.z - z, x - fortress.x))
    if (z < -LIMIT) for (const sample of northern) y = Math.max(y, sample(x - goron.x, z - goron.z))
    if (x > LIMIT) for (const sample of eastern) y = Math.max(y, sample(z - zora.z, zora.x - x))
    return y
  }
  function base(x: number, z: number) {
    const y = ground(x, z)
    return Number.isFinite(y) ? y : height(x, z)
  }
  return {
    top(x: number, z: number) {
      return Math.max(SEA, base(x, z), rock(x, z))
    },
    treeBase(x: number, z: number) {
      // Preserve the original river rocks, but hide newly flooded features.
      const d = bank(x, z)
      if (d < 0.5 && d < riverBank(x, z)) return undefined
      if (fieldEdge(x, z) <= 0) return height(x, z)
      if (x > LIMIT && basinDistance(x, z) < zoraBasin.radius + 3) return undefined
      if (z < -LIMIT && Math.abs(x - goron.x) < (z < -120 ? 32 : 10)) return undefined
      const y = base(x, z)
      return rock(x, z) > y ? undefined : y
    },
  }
}

export type LandscapeSurface = ReturnType<typeof landscapeSurface>

// Local maps have no meadow, trees, village roofs or user-painted water.
export function townSurface(map: 'goron' | 'zora', terrain: BufferGeometry[], models: BufferGeometry[]): LandscapeSurface {
  const ground = terrain.map(g => sampler(g, true))
  const town = models.map(g => sampler(g, true))
  return {
    treeBase: () => undefined,
    top(x, z) {
      let y = 0
      for (const sample of ground) y = Math.max(y, sample(x, z))
      const u = map === 'goron' ? x - goron.x : z - zora.z
      const v = map === 'goron' ? z - goron.z : zora.x - x
      for (const sample of town) y = Math.max(y, sample(u, v))
      return y
    },
  }
}
