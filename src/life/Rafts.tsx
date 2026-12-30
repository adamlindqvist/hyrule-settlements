import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, Object3D, type InstancedMesh } from 'three'
import { Batch } from '../world/geometry'
import { afloat, raftHeight, type Raids } from './raids'
import { maxRaidSize, raiderTypes } from './waves'
import { residents } from './zoraFigures'

// Logs lashed together, with a skull on a pole at the bow.
export function raftModel() {
  const b = new Batch(), bark = ['#8a5a34', '#74482a', '#9a683d', '#6b4227']
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.34, long = 2.3 + 0.24 * Math.sin(i * 2.3)
    b.box(x, 0, 0.06 * Math.cos(i * 1.9), 0.31, 0.24, long, bark[i % 4])
    for (const s of [-1, 1]) b.box(x, 0, 0.06 * Math.cos(i * 1.9) + s * (long / 2 + 0.01), 0.22, 0.16, 0.03, '#e0b273')
  }
  for (const z of [-0.72, 0.72]) {
    b.box(0, 0.15, z, 2.16, 0.1, 0.16, '#5b321e')
    for (const x of [-0.85, 0, 0.85]) b.box(x, 0.17, z, 0.12, 0.13, 0.22, '#ffdb91')
  }
  b.column(0.8, 0.1, 1, 0.06, 0.045, 1.05, 6, '#5b321e')
  b.blob(0.8, 1.26, 1, 0.19, 0.17, 0.2, 7, '#f3e2bd', () => 0.5)
  for (const s of [-1, 1]) {
    b.box(0.8 + s * 0.075, 1.28, 1.17, 0.07, 0.07, 0.05, '#33201c')
    b.column(0.8 + s * 0.13, 1.36, 0.98, 0.05, 0, 0.26, 5, '#c94f35', s * 0.12)
  }
  return b.geometry()
}

export function Rafts({ raids }: { raids: Raids }) {
  const model = useMemo(raftModel, []), trail = useMemo(() => {
    const { trail, ...rest } = residents()
    for (const g of Object.values(rest)) g.dispose()
    return trail
  }, [])
  useEffect(() => () => { model.dispose(); trail.dispose() }, [model, trail])
  const rafts = useRef<InstancedMesh>(null!), wakes = useRef<InstancedMesh>(null!), o = useMemo(() => new Object3D(), [])
  useFrame(({ clock }) => {
    rafts.current.count = wakes.current.count = 0
    for (const [i, t] of raids.trolls.entries()) {
      const { scale } = raiderTypes[t.kind]
      if (!t.hp || scale >= 2 || !afloat(t)) continue
      const time = clock.elapsedTime * 1.7 + i * 1.3
      o.position.set(t.x, raftHeight - 0.14 + 0.03 * Math.sin(time), t.z)
      o.rotation.set(0.03 * Math.sin(time * 0.8), t.heading, 0.04 * Math.cos(time), 'YXZ')
      o.scale.set(0.72 + 0.3 * scale, 1, 0.72 + 0.3 * scale)
      o.updateMatrix()
      rafts.current.setMatrixAt(rafts.current.count++, o.matrix)
      if (!t.walking && raids.phase === 'battle') continue
      o.position.y = 0.05
      o.rotation.set(0, t.heading, 0)
      o.scale.setScalar(2.1 * scale)
      o.updateMatrix()
      wakes.current.setMatrixAt(wakes.current.count++, o.matrix)
    }
    for (const mesh of [rafts.current, wakes.current]) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
    }
  })
  return <>
    <instancedMesh ref={rafts} args={[model, undefined, maxRaidSize]} frustumCulled={false} receiveShadow raycast={() => null}>
      <surfaceMaterial kind="craft" vertexColors side={DoubleSide} />
    </instancedMesh>
    <instancedMesh ref={wakes} args={[trail, undefined, maxRaidSize]} frustumCulled={false} raycast={() => null}>
      <meshBasicMaterial vertexColors side={DoubleSide} />
    </instancedMesh>
  </>
}
