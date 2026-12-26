import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three'

// Divide a large mesh into square tiles, so the renderer can skip those behind
// the camera. Tiles share the original vertices and only own their indices.
export function splitIntoTiles(geometry: BufferGeometry, span: number) {
  const position = geometry.getAttribute('position')
  const { index } = geometry
  const count = index ? index.count : position.count
  const groups = new Map<string, number[]>()
  for (let i = 0; i < count; i += 3) {
    const a = index ? index.getX(i) : i
    const key = Math.floor(position.getX(a) / span) + ',' + Math.floor(position.getZ(a) / span)
    let group = groups.get(key)
    if (!group) groups.set(key, (group = []))
    group.push(a, index ? index.getX(i + 1) : i + 1, index ? index.getX(i + 2) : i + 2)
  }
  const point = new Vector3()
  return Array.from(groups.values(), (list) => {
    const tile = new BufferGeometry()
    for (const [name, attribute] of Object.entries(geometry.attributes)) tile.setAttribute(name, attribute)
    tile.setIndex(new BufferAttribute(new Uint32Array(list), 1))
    const lo = new Vector3(Infinity, Infinity, Infinity), hi = new Vector3(-Infinity, -Infinity, -Infinity)
    for (const i of list) {
      point.fromBufferAttribute(position, i)
      lo.min(point)
      hi.max(point)
    }
    // Leave room for swaying grass and for lakes dug into the ground.
    tile.boundingSphere = new Sphere(lo.clone().add(hi).multiplyScalar(0.5), lo.distanceTo(hi) / 2 + 3)
    return tile
  })
}
