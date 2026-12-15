import { useLayoutEffect, useMemo, useRef } from 'react'
import { DirectionalLight } from 'three'
import { Settlement } from './build/Settlement'
import { VillageLife } from './life/VillageLife'
import { Raids } from './life/raids'
import { RaidOverlay } from './life/RaidOverlay'
import { ForestLife } from './life/ForestLife'
import { useGame } from './store'
import { Canvas } from '@react-three/fiber'
import { AdaptiveDpr } from '@react-three/drei'
import { PCFShadowMap } from 'three'
import { CameraController } from './CameraController'
import { Terrain, Water, Sky } from './world/Terrain'
import { Landmarks } from './world/Landmarks'
import { Vegetation } from './world/Vegetation'

function Lighting() {
  const sun = useRef<DirectionalLight>(null!)
  const world = useGame((s) => s.world)
  const moving = useGame((s) => (s.action.mode === 'build' ? s.action.moving : null))
  useLayoutEffect(() => {
    sun.current.shadow.needsUpdate = true
  }, [world, moving])
  return (
    <>
      <hemisphereLight args={['#fffefa', '#a5bada', 1.45]} />
      <directionalLight
        ref={sun}
        position={[76, 92, 40]}
        color="#fff4d6"
        intensity={2.48}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-105}
        shadow-camera-right={105}
        shadow-camera-top={105}
        shadow-camera-bottom={-105}
        shadow-camera-far={260}
        shadow-bias={-0.00035}
        shadow-normalBias={0.075}
        shadow-radius={1.4}
        shadow-autoUpdate={false}
        shadow-needsUpdate={true}
      />
      <fog attach="fog" args={['#78bff3', 4, 236]} />
    </>
  )
}
export function GameCanvas() {
  const raids = useMemo(() => new Raids(), [])
  return (
    <Canvas
      flat
      shadows={{ type: PCFShadowMap }}
      gl={{ antialias: true, alpha: false }}
      dpr={[1, 1.75]}
      camera={{ fov: 55, near: 0.25, far: 640 }}
      performance={{ min: 0.72, debounce: 700 }}
    >
      <CameraController />
      <Lighting />
      <Sky />
      <Terrain />
      <Water />
      <Landmarks />
      <Vegetation />
      <Settlement />
      <VillageLife raids={raids} />
      <ForestLife raids={raids} />
      <RaidOverlay raids={raids} />
      <AdaptiveDpr />
    </Canvas>
  )
}
