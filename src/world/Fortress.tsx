import { SurfaceMaterial } from '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { CanvasTexture, DoubleSide, type MeshBasicMaterial, } from 'three'
import { fortress, lookout } from './field'
import { fortressModel } from './fortressModel'
import type { Raids } from '../life/raids'
import { target } from '../save'
import { useGame } from '../store'

// Keep the mist low in the pass and frame the lookout with higher wisps.
const mist = [
  // side, height above terrace, forward, width, height
  [-9, 3, 10, 21, 9],
  [10, 5, 9, 23, 11],
  [-4, -4, 17, 26, 7],
  [5, -6, 22, 23, 6],
] as const

function mistTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, 'white')
  gradient.addColorStop(1, 'transparent')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  return new CanvasTexture(canvas)
}

export function Fortress({ raids, model }: { raids: Raids; model: ReturnType<typeof fortressModel> }) {
  const haze = useMemo(mistTexture, [])
  const walls = useRef<SurfaceMaterial>(null!)
  const windows = useRef<MeshBasicMaterial>(null!)
  useEffect(
    () => () => {
      haze.dispose()
      for (const part of Object.values(model)) part.dispose()
    },
    [model, haze],
  )
  useFrame(({ clock }) => {
    const inFortress = Math.hypot(target.x - lookout.x, target.z - lookout.z) < 24
    if (inFortress !== useGame.getState().inFortress) useGame.setState({ inFortress })
    const alarm = raids.phase === 'warning' && raids.boss
    walls.current.emissiveIntensity = alarm ? 0.24 + 0.16 * Math.sin(clock.elapsedTime * 5) : 0
    windows.current.color.set(alarm ? '#ff1717' : '#ffffff').multiplyScalar(2.4)
  })
  return (
    <group position={[fortress.x, fortress.y, fortress.z]} rotation-y={Math.PI / 2}>
      {mist.map(([x, y, z, width, height]) => (
        <sprite key={z} position={[x, y, z]} scale={[width, height, 1]}>
          <spriteMaterial map={haze} color="#9375bc" transparent opacity={0.55} depthWrite={false} />
        </sprite>
      ))}
      <mesh geometry={model.rock} castShadow receiveShadow>
        <surfaceMaterial kind="rock" vertexColors side={DoubleSide} />
      </mesh>
      <mesh geometry={model.walls} castShadow receiveShadow>
        <surfaceMaterial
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
