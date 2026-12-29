import type { Matrix4 } from 'three'

// Project height in CSS pixels. The render governor can change the internal
// resolution without triggering a second change in model detail.
export class ActorLod {
  private near = new WeakSet<object>()
  private depth = [0, 0, 0, 0]
  private focal = 0

  setView(projection: Matrix4, inverse: Matrix4, height: number) {
    this.focal = height * projection.elements[5] / 2
    for (let i = 0; i < 4; i++) this.depth[i] = -inverse.elements[4 * i + 2]
  }

  detailed(actor: object, x: number, y: number, z: number, height: number) {
    const [a, b, c, d] = this.depth
    const depth = a*x + b*y + c*z + d
    const pixels = this.focal * height / Math.max(0.1, depth)
    if (pixels > 72) this.near.add(actor)
    else if (pixels < 55) this.near.delete(actor)
    return this.near.has(actor)
  }
}
