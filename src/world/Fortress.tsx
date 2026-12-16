import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, type MeshBasicMaterial, type MeshLambertMaterial } from 'three'
import { fortress } from './field'
import { fortressModel } from './fortressModel'
import type { Raids } from '../life/raids'

export function Fortress({ raids }: { raids: Raids }) {
  const model = useMemo(fortressModel, [])
  const walls = useRef<MeshLambertMaterial>(null!)
  const windows = useRef<MeshBasicMaterial>(null!)
  useEffect(
    () => () => {
      for (const part of Object.values(model)) part.dispose()
    },
    [model],
  )
  useFrame(({ clock }) => {
    const alarm = raids.phase === 'warning' && raids.boss
    walls.current.emissiveIntensity = alarm ? 0.24 + 0.16 * Math.sin(clock.elapsedTime * 5) : 0
    windows.current.color.set(alarm ? '#ff1717' : '#ffffff')
  })
  return (
    <group position={[fortress.x, fortress.y, fortress.z]} rotation-y={Math.PI / 2}>
      <mesh geometry={model.rock} receiveShadow>
        <meshLambertMaterial vertexColors side={DoubleSide} />
      </mesh>
      <mesh geometry={model.walls} castShadow receiveShadow>
        <meshLambertMaterial
          ref={walls}
          vertexColors
          side={DoubleSide}
          emissive="#ff100a"
          emissiveIntensity={0}
        />
      </mesh>
      <mesh geometry={model.lights}>
        <meshBasicMaterial ref={windows} vertexColors fog={false} />
      </mesh>
    </group>
  )
}
