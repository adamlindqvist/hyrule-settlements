import { SurfaceMaterial } from '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { AdditiveBlending, CanvasTexture, DoubleSide, OctahedronGeometry, type Group, type MeshBasicMaterial } from 'three'
import { fortress, lookout } from './field'
import { CastleStorm } from './CastleStorm'
import { CastleToys } from './CastleToys'
import { rockFog, wallFog } from './fortressFog'
import { heart, type fortressModel } from './fortressModel'
import { MagicBridge } from './MagicBridge'
import type { Raids } from '../life/raids'
import { target } from '../save'
import { useGame } from '../store'

// Mist hides the seam between the crater and the island, and frames the terrace.
const mist = [
  // side, height above terrace, forward, width, height
  [-15, -6, 15, 27, 10],
  [16, -8, 13, 30, 11],
  [-6, -20, 25, 40, 10],
  [12, -21, 21, 36, 9],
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
  const core = useRef<Group>(null!)
  const crystal = useMemo(() => new OctahedronGeometry(2.1).scale(1, 1.75, 1), [])
  useEffect(
    () => () => {
      haze.dispose()
      crystal.dispose()
      for (const part of Object.values(model)) part.dispose()
    },
    [model, haze, crystal],
  )
  useFrame(({ clock }) => {
    const inFortress = Math.hypot(target.x - lookout.x, target.z - lookout.z) < 24
    if (inFortress !== useGame.getState().inFortress) useGame.setState({ inFortress })
    const alarm = raids.phase === 'warning' && raids.boss
    walls.current.emissiveIntensity = alarm ? 0.075 + 0.05 * Math.sin(clock.elapsedTime * 3.5) : 0
    windows.current.color.set(alarm ? '#ff3030' : '#ffffff').multiplyScalar(alarm ? 3.2 : 2.1)
    const t = clock.elapsedTime
    core.current.position.y = heart.y + 0.5 * Math.sin(t * 0.9)
    core.current.rotation.y = t * 0.5
    core.current.scale.setScalar(1 + 0.05 * Math.sin(t * (alarm ? 6 : 1.8)))
  })
  return (
    <>
    <MagicBridge raids={raids} />
    <group position={[fortress.x, fortress.y, fortress.z]} rotation-y={Math.PI / 2}>
      <CastleStorm />
      <CastleToys />
      {mist.map(([x, y, z, width, height]) => (
        <sprite key={z} position={[x, y, z]} scale={[width, height, 1]}>
          <spriteMaterial map={haze} color="#8a62bd" transparent opacity={0.42} depthWrite={false} />
        </sprite>
      ))}
      <mesh geometry={model.rock} castShadow receiveShadow>
        <surfaceMaterial kind="rock" vertexColors side={DoubleSide} onBeforeCompile={rockFog} />
      </mesh>
      <mesh geometry={model.walls} castShadow receiveShadow>
        <surfaceMaterial
          ref={walls}
          vertexColors
          side={DoubleSide}
          emissive="#ff100a"
          emissiveIntensity={0}
          onBeforeCompile={wallFog}
        />
      </mesh>
      <mesh geometry={model.lights}>
        <meshBasicMaterial ref={windows} vertexColors fog={false} />
      </mesh>
      <group ref={core} position={[0, heart.y, heart.z]}>
        <mesh geometry={crystal} raycast={() => null}>
          <meshBasicMaterial color={[1.7, 0.3, 3.4]} fog={false} />
        </mesh>
        <sprite scale={15} raycast={() => null}>
          <spriteMaterial map={haze} color="#9a3cff" transparent opacity={0.6} depthWrite={false} fog={false} blending={AdditiveBlending} />
        </sprite>
      </group>
    </group>
    </>
  )
}
