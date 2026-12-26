import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, Object3D, type InstancedMesh } from 'three'
import { random, smooth, volcano } from './field'
import { Batch, tau } from './geometry'
import { volcanoFog } from './volcanoFog'

const count = 24
const lifetime = 22
const young = new Color('#71526e'), old = new Color('#575275')

// Puffs swell out of the crater, drift east with the wind and shrink away.
export function VolcanoSmoke() {
  const mesh = useRef<InstancedMesh>(null!)
  const puff = useMemo(() => new Object3D(), [])
  const color = useMemo(() => new Color(), [])
  const { geometry, puffs } = useMemo(() => {
    const rand = random(5521)
    const b = new Batch()
    b.blob(0, 0, 0, 1.28, 0.81, 1, 6, '#ffffff', rand)
    return {
      geometry: b.geometry(),
      puffs: Array.from({ length: count }, (_, i) => ({
        phase: (i + 0.6 * rand()) / count,
        size: 1.5 + 2.6 * rand(),
        x: 3 * (rand() - 0.5),
        y: 3 * (rand() - 0.5),
        z: 3 * (rand() - 0.5),
        turn: tau * rand(),
      })),
    }
  }, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ clock }) => {
    const time = clock.elapsedTime
    puffs.forEach((p, i) => {
      const t = (time / lifetime + p.phase) % 1
      const sway = Math.sin(time * 0.5 + p.turn)
      puff.position.set(
        volcano.x + p.x + 25 * t ** 1.25,
        41 + (18 + p.y) * t,
        volcano.z + p.z + sway * t,
      )
      puff.rotation.y = p.turn + time * 0.12
      puff.scale.setScalar((p.size + 1.8 * t) * smooth(0, 0.14, t) * (1 - smooth(0.68, 1, t)))
      puff.updateMatrix()
      mesh.current.setMatrixAt(i, puff.matrix)
      mesh.current.setColorAt(i, color.lerpColors(young, old, smooth(0.1, 0.5, t)))
    })
    mesh.current.instanceMatrix.needsUpdate = true
    mesh.current.instanceColor!.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, count]} frustumCulled={false}>
      <surfaceMaterial kind="plaster" vertexColors flatShading onBeforeCompile={volcanoFog} />
    </instancedMesh>
  )
}
