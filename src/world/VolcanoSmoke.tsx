import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, Object3D, type InstancedMesh } from 'three'
import { fountain, heat, type Eruption } from '../life/eruption'
import { random, smooth, volcano } from './field'
import { Batch, tau } from './geometry'
import { volcanoFog } from './volcanoFog'

const calm = 24, count = 64
const lifetime = 22
const young = new Color('#71526e'), old = new Color('#575275')
const ash = new Color('#2b2029'), lit = new Color('#ff7a35').multiplyScalar(2.2)

// Puffs swell out of the crater, drift east with the wind and shrink away.
// An eruption adds more of them, and drives a dark column straight up.
export function VolcanoSmoke({ eruption, haze = volcanoFog }: { eruption: Eruption; haze?: typeof volcanoFog }) {
  const mesh = useRef<InstancedMesh>(null!)
  const drift = useRef(0)
  const puff = useMemo(() => new Object3D(), [])
  const color = useMemo(() => new Color(), [])
  const { geometry, puffs } = useMemo(() => {
    const rand = random(5521)
    const b = new Batch()
    b.blob(0, 0, 0, 1.28, 0.81, 1, 6, '#ffffff', rand)
    return {
      geometry: b.geometry(),
      puffs: Array.from({ length: count }, (_, i) => ({
        phase: ((i % calm) + 0.6 * rand()) / calm + Math.floor(i / calm) * 0.37,
        size: 1.5 + 2.6 * rand(),
        x: 3 * (rand() - 0.5),
        y: 3 * (rand() - 0.5),
        z: 3 * (rand() - 0.5),
        turn: tau * rand(),
      })),
    }
  }, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ clock }, dt) => {
    const time = clock.elapsedTime
    const { age, active } = eruption
    const h = heat(age), glow = fountain(age)
    drift.current += Math.min(dt, 0.1) * (1 + 1.6 * h) / lifetime
    mesh.current.count = active ? count : calm
    for (let i = 0; i < mesh.current.count; i++) {
      const p = puffs[i]
      const t = (drift.current + p.phase) % 1
      const sway = Math.sin(time * 0.5 + p.turn)
      // Lean away from the meadow, so the column stands behind the fountain.
      const spread = 1 + h * (1.2 + 6 * t)
      puff.position.set(
        volcano.x + p.x * spread + 25 * t ** 1.25 + 5 * h,
        41 + (18 + p.y) * t * (1 + 1.5 * h),
        volcano.z + p.z * spread + sway * t - 11 * h,
      )
      puff.rotation.y = p.turn + time * 0.12
      const size = (p.size + 1.8 * t) * (1 + h * (0.15 + 0.95 * t)) * (i < calm ? 1 : smooth(0, 0.45, h))
      puff.scale.setScalar(size * smooth(0, 0.14, t) * (1 - smooth(0.68, 1, t)))
      puff.updateMatrix()
      mesh.current.setMatrixAt(i, puff.matrix)
      color.lerpColors(young, old, smooth(0.1, 0.5, t)).lerp(ash, 0.9 * smooth(0, 0.6, h))
      // The fountain lights the underside of the column.
      if (glow) color.lerp(lit, 0.6 * glow * (1 - smooth(0.04, 0.3, t)))
      mesh.current.setColorAt(i, color)
    }
    mesh.current.instanceMatrix.needsUpdate = true
    mesh.current.instanceColor!.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, count]} frustumCulled={false}>
      <surfaceMaterial kind="plaster" vertexColors flatShading onBeforeCompile={haze} />
    </instancedMesh>
  )
}
