import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Object3D, type InstancedMesh } from 'three'
import type { Raids } from '../life/raids'
import { bridgeOpen, bridgeSeconds, bridgeSlab, bridgeWidth } from './bridgeSpell'
import { stairs } from './field'
import { Batch } from './geometry'

function slabs() {
  const stone = new Batch(), light = new Batch()
  stone.box(0, -0.17, 0, bridgeWidth, 0.34, 0.92, '#4b3c5c')
  stone.box(0, -0.42, 0, bridgeWidth * 0.72, 0.24, 0.7, '#33293f')
  for (const s of [-1, 1]) {
    light.box(s * (bridgeWidth / 2 - 0.14), 0.02, 0, 0.16, 0.08, 0.92, '#c88bff')
    light.column(s * (bridgeWidth / 2 + 0.25), 0.1, 0, 0.13, 0, 0.55, 4, '#e2b4ff')
  }
  return { stone: stone.geometry(), light: light.geometry() }
}

export function MagicBridge({ raids }: { raids: Raids }) {
  const stone = useRef<InstancedMesh>(null!)
  const light = useRef<InstancedMesh>(null!)
  const span = useRef(0)
  const drawn = useRef(-1)
  const model = useMemo(slabs, [])
  const pose = useMemo(() => new Object3D(), [])
  useEffect(() => () => {
    model.stone.dispose()
    model.light.dispose()
  }, [model])
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.1) / bridgeSeconds
    span.current = Math.min(1, Math.max(0, span.current + (bridgeOpen(raids) ? step : -step)))
    if (drawn.current === span.current) return
    drawn.current = span.current
    let count = 0
    for (let i = 0; i < stairs.count; i++) {
      const { x, y, z, depth, grown } = bridgeSlab(i, span.current)
      if (!grown) continue
      // Tilt each stone a little, so feet meet it along its whole depth.
      pose.position.set(x, y - 3.5 * (1 - grown), z)
      pose.rotation.set(0.32, Math.PI / 2, 0, 'YXZ')
      pose.scale.set(grown, grown, depth * grown)
      pose.updateMatrix()
      stone.current.setMatrixAt(count, pose.matrix)
      light.current.setMatrixAt(count++, pose.matrix)
    }
    for (const mesh of [stone.current, light.current]) {
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
    }
  })
  return <>
    <instancedMesh ref={stone} args={[model.stone, undefined, stairs.count]} frustumCulled={false} raycast={() => null}>
      <surfaceMaterial kind="stone" vertexColors />
    </instancedMesh>
    <instancedMesh ref={light} args={[model.light, undefined, stairs.count]} frustumCulled={false} raycast={() => null}>
      <meshBasicMaterial color={[2.2, 2, 2.6]} vertexColors fog={false} />
    </instancedMesh>
  </>
}
