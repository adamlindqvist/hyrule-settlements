import { glow } from '../render/glow'
import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, Object3D, type InstancedMesh, type Mesh } from 'three'
import { height, smooth } from '../world/field'
import { fireOffset, type Camp } from '../world/camps'
import { campModel, fireModel } from './campModel'

function Fire({ offset }: { offset: number }) {
  const flames = useRef<Mesh>(null!)
  const smoke = useRef<InstancedMesh>(null!)
  const fire = useMemo(fireModel, [])
  const puff = useMemo(() => new Object3D(), [])
  useEffect(() => () => fire.dispose(), [fire])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + offset
    flames.current.scale.y = 1 + 0.16 * Math.sin(t * 13) + 0.08 * Math.cos(t * 23)
    flames.current.rotation.y = 0.3 * Math.sin(t * 5)
    const trail = smoke.current
    for (let i = 0; i < trail.count; i++) {
      const age = (t / 7 + i / trail.count) % 1
      const drift = 0.25 * Math.sin(9 * age - t * 1.3)
      puff.position.set(age * (3.25 + drift), 1.16 + age * 6.7, age * 0.38 + drift * 0.6)
      puff.scale.setScalar((0.117 + 0.49 * age) * smooth(0, 0.09, age) * (1 - smooth(0.67, 1, age)))
      puff.rotation.set(age * 5, age * 3, age * 2)
      puff.updateMatrix()
      trail.setMatrixAt(i, puff.matrix)
    }
    trail.instanceMatrix.needsUpdate = true
  })
  return (
    <group position-z={fireOffset}>
      <mesh ref={flames} geometry={fire} position-y={0.158}>
        <meshBasicMaterial vertexColors color={glow.fire} />
      </mesh>
      <instancedMesh ref={smoke} args={[undefined, undefined, 15]} frustumCulled={false}>
        <dodecahedronGeometry args={[1]} />
        <meshBasicMaterial color="#fff4e3" opacity={0.21} transparent depthWrite={false} />
      </instancedMesh>
    </group>
  )
}

export function Campsite({ site, lit }: { site: Camp; lit: boolean }) {
  const geometry = useMemo(() => campModel(site), [site])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <group position={[site.x, height(site.x, site.z), site.z]}>
      <mesh geometry={geometry} castShadow receiveShadow>
        <surfaceMaterial kind="craft" vertexColors side={DoubleSide} />
      </mesh>
      {lit && <Fire offset={site.id === 'east' ? 3.8 : 0} />}
    </group>
  )
}
