import { Frustum, Matrix4, Sphere, Vector3, type Camera } from 'three'
import type { Fighter, Raids } from '../life/raids.ts'
import { raiderTypes } from '../life/waves.ts'

// Test the finite sightline, including the space occupied by the fighter.
// A tree beyond the fighter or directly behind the camera must stay solid.
function intersects(eye: Vector3, target: Vector3, x: number, y: number, z: number, radius: number) {
  const dx = eye.x - target.x, dy = eye.y - target.y, dz = eye.z - target.z
  const a = x - target.x, b = y - target.y, c = z - target.z
  const projection = a*dx + b*dy + c*dz
  if (projection < 0 || projection > dx*dx + dy*dy + dz*dz) return false
  const t = projection / (dx*dx + dy*dy + dz*dz || 1)
  return (a-t*dx)**2 + (b-t*dy)**2 + (c-t*dz)**2 < radius*radius
}

export class CanopySightlines {
  private view = new Frustum()
  private matrix = new Matrix4()
  private eye = new Vector3()
  private targets: Sphere[] = []
  private count = 0

  private add(f: Fighter, scale: number) {
    if (f.hp <= 0) return
    const target = this.targets[this.count] ??= new Sphere()
    target.center.set(f.x, f.y + scale, f.z)
    target.radius = .48 * scale
    if (this.view.intersectsSphere(target)) this.count++
  }

  update(camera: Camera, raids: Raids) {
    this.count = 0
    if (raids.phase !== 'battle' && raids.phase !== 'triumph' && raids.phase !== 'march') return
    this.eye.setFromMatrixPosition(camera.matrixWorld)
    this.view.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const f of raids.trolls) if (!f.gateDelay) this.add(f, raiderTypes[f.kind].scale)
    for (const f of raids.defenders.values()) if (f.role !== 'zora') this.add(f, .9)
    for (const f of raids.zora.warriors)
      if (f.state === 'defend' || f.state === 'march' || f.state === 'rally') this.add(f, 1)
  }

  get active() { return this.count > 0 }

  // Read the current instance transform so hidden, growing and falling trees
  // follow the same rules as mature ones. Approximate pine tiers separately.
  blocks(m: ArrayLike<number>, index: number, pine: boolean, wasBlocking: boolean) {
    const i = index * 16
    if (m[i+13] < -400) return false
    const scale = Math.sqrt(m[i]**2 + m[i+1]**2 + m[i+2]**2)
    for (let j = 0; j < this.count; j++) {
      const { center, radius } = this.targets[j]
      const margin = radius + (wasBlocking ? .14 : 0)
      for (let layer = 0; layer < (pine ? 3 : 1); layer++) {
        const h = pine ? 1.98 + layer*1.12 : 3.48
        const r = pine ? 1.42 - layer*.24 : 2.21
        if (intersects(this.eye, center, m[i+12]+h*m[i+4], m[i+13]+h*m[i+5],
          m[i+14]+h*m[i+6], r*scale + margin)) return true
      }
    }
    return false
  }
}
