import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { createTrolls, drawRaiders } from './ForestLife'
import { FallenMonsters } from './FallenMonsters'
import { FrozenMonsters } from './FrozenMonsters'
import type { Raids } from './raids'
import { RaidTriumph } from './RaidTriumph'
import { maxRaidSize } from './waves'

// The attackers on a map without camps or guards of its own.
export function Raiders({ raids }: { raids: Raids }) {
  const cast = useMemo(() => createTrolls(maxRaidSize), [])
  useEffect(() => () => cast.dispose(), [cast])
  useFrame(({ clock, camera, size }, dt) => {
    cast.setView(camera.projectionMatrix, camera.matrixWorldInverse, size.height, dt)
    for (const mesh of cast.meshes) mesh.count = 0
    drawRaiders(cast, raids, clock.elapsedTime)
    for (const mesh of cast.meshes) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    }
  })
  return <group>
    <FrozenMonsters raids={raids} />
    <FallenMonsters raids={raids} />
    <RaidTriumph raids={raids} />
    {cast.meshes.map(mesh => <primitive key={mesh.uuid} object={mesh} />)}
  </group>
}
