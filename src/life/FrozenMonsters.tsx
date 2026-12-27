import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { InstancedMesh, Object3D } from 'three'
import { Batch, tau } from '../world/geometry'
import { smooth } from '../world/field'
import { maxRaidSize, raiderTypes } from './waves'
import type { Raids } from './raids'

// Faceted ice encloses the monster but leaves its face visible.
function shell() {
  const b = new Batch()
  b.column(0, .04, 0, .82, 1, .53, 7, '#63bbff')
  b.column(0, .57, 0, 1, .88, 1.06, 7, '#77ebff')
  b.column(0, 1.63, 0, .88, .37, .44, 7, '#c6ffff')
  for (let i = 0; i < 7; i++) {
    const x = Math.sin(i * tau / 7), z = Math.cos(i * tau / 7)
    b.column(.76*x, .04, .76*z, .31, 0, i % 2 ? .82 : 1.23, 5, '#d7ffff', .47*x, .47*z)
  }
  return b.geometry()
}

export function FrozenMonsters({ raids }: { raids: Raids }) {
  const ice = useRef<InstancedMesh>(null!)
  const geometry = useMemo(shell, [])
  const pose = useMemo(() => new Object3D(), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(() => {
    const mesh = ice.current
    mesh.count = 0
    for (const t of raids.trolls) {
      if (!t.hp || !t.frozen) continue
      pose.position.set(t.x, t.y, t.z)
      pose.rotation.y = t.heading
      pose.scale.setScalar(raiderTypes[t.kind].scale)
      if (t.kind === 'stone') pose.scale.x *= 1.55
      pose.scale.y *= smooth(0, .32, t.frozen)
      pose.updateMatrix()
      mesh.setMatrixAt(mesh.count++, pose.matrix)
    }
    mesh.visible = mesh.count > 0
    if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ice} args={[geometry, undefined, maxRaidSize]} frustumCulled={false} raycast={() => null}>
    <meshBasicMaterial vertexColors transparent opacity={.59} depthWrite={false} toneMapped={false} />
  </instancedMesh>
}
