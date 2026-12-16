import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, DirectionalLight, Fog, HemisphereLight, PCFShadowMap } from 'three'
import { bloodMoonIntensity } from './world/bloodMoon'
import { Settlement } from './build/Settlement'
import { VillageLife } from './life/VillageLife'
import { Raids } from './life/raids'
import { RaidOverlay } from './life/RaidOverlay'
import { ForestLife } from './life/ForestLife'
import { useGame } from './store'
import { Canvas, useFrame } from '@react-three/fiber'
import { AdaptiveDpr } from '@react-three/drei'
import { CameraController } from './CameraController'
import { Terrain, Water, Sky } from './world/Terrain'
import { Fortress } from './world/Fortress'
import { fortressModel } from './world/fortressModel'
import { landscapeSurface } from './world/surface'
import { Ganondorf } from './life/Ganondorf'
import { ground, landscapeArt } from './world/landscapeGeometry'
import { Landmarks } from './world/Landmarks'
import { Vegetation } from './world/Vegetation'
import { LIMIT } from './world/field'

const daylight = new Color('#fff4d6'), moonlight = new Color('#ff926e')
const blueHaze = new Color('#78bff3'), redHaze = new Color('#db4946')
const skylight = new Color('#fffefa'), dusk = new Color('#ffadbb')
const shadowExtent = LIMIT * Math.SQRT2

function Lighting({ raids }: { raids: Raids }) {
  const sun = useRef<DirectionalLight>(null!)
  const ambient = useRef<HemisphereLight>(null!)
  const fog = useRef<Fog>(null!)
  const wasAnimating = useRef(false)
  useFrame(() => {
    const t = bloodMoonIntensity(raids)
    fog.current.color.lerpColors(blueHaze, redHaze, t)
    ambient.current.color.lerpColors(skylight, dusk, t)
    sun.current.color.lerpColors(daylight, moonlight, t)
    // The shadow map is cached. Refresh through the final frame of a collapse or rebuild.
    let animating = false
    for (const id of raids.damage.keys()) {
      const scale = raids.buildingScale(id)
      if (scale > 0 && scale < 1) {
        animating = true
        break
      }
    }
    if (animating || wasAnimating.current) sun.current.shadow.needsUpdate = true
    wasAnimating.current = animating
  })
  const world = useGame((s) => s.world)
  const moving = useGame((s) => (s.action.mode === 'build' ? s.action.moving : null))
  useLayoutEffect(() => {
    sun.current.shadow.needsUpdate = true
  }, [world, moving])
  return (
    <>
      <hemisphereLight ref={ambient} args={['#fffefa', '#a5bada', 1.45]} />
      <directionalLight
        ref={sun}
        position={[76, 92, 40]}
        color="#fff4d6"
        intensity={2.48}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-camera-far={260}
        shadow-bias={-0.00035}
        shadow-normalBias={0.075}
        shadow-radius={1.4}
        shadow-autoUpdate={false}
        shadow-needsUpdate={true}
      />
      <fog ref={fog} attach="fog" args={['#78bff3', 4, 236]} />
    </>
  )
}
export function GameCanvas() {
  const raids = useMemo(() => new Raids(), [])
  const terrain = useMemo(ground, [])
  const landmarks = useMemo(landscapeArt, [])
  const keep = useMemo(fortressModel, [])
  const surface = useMemo(() => landscapeSurface(terrain, landmarks, keep.rock), [terrain, landmarks, keep])
  return (
    <Canvas
      flat
      shadows={{ type: PCFShadowMap }}
      gl={{ antialias: true, alpha: false }}
      dpr={[1, 1.75]}
      camera={{ fov: 55, near: 0.25, far: 640 }}
      performance={{ min: 0.72, debounce: 700 }}
    >
      <CameraController surface={surface} />
      <Lighting raids={raids} />
      <Sky raids={raids} />
      <Terrain geometry={terrain} />
      <Water />
      <Landmarks {...landmarks} />
      <Fortress raids={raids} model={keep} />
      <Ganondorf raids={raids} />
      <Vegetation surface={surface} />
      <Settlement raids={raids} />
      <VillageLife raids={raids} />
      <ForestLife raids={raids} />
      <RaidOverlay raids={raids} />
      <AdaptiveDpr />
    </Canvas>
  )
}
