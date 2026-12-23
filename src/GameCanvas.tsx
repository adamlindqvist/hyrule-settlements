import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, DirectionalLight, Fog, HemisphereLight, PCFShadowMap } from 'three'
import { bloodMoonIntensity } from './world/bloodMoon'
import { Settlement } from './build/Settlement'
import { ZoraWarriors } from './life/ZoraWarriors'
import { VillageLife } from './life/VillageLife'
import { Raids } from './life/raids'
import { RaidOverlay } from './life/RaidOverlay'
import { ForestLife } from './life/ForestLife'
import { useGame } from './store'
import { Canvas, useFrame } from '@react-three/fiber'
import { AdaptiveDpr } from '@react-three/drei'
import { CameraController } from './CameraController'
import { Terrain, Water, Sky } from './world/Terrain'
import { ZoraDomain } from './world/ZoraDomain'
import { zoraLake } from './world/zoraLake'
import { zoraModel } from './world/zoraModel'
import { GoronCity } from './world/GoronCity'
import { goronModel } from './world/goronModel'
import { Fortress } from './world/Fortress'
import { fortressModel } from './world/fortressModel'
import { landscapeSurface } from './world/surface'
import { Ganondorf } from './life/Ganondorf'
import { editGround, ground, landscapeArt } from './world/landscapeGeometry'
import { Landmarks } from './world/Landmarks'
import { Vegetation } from './world/Vegetation'
import { LIMIT, height, waterDistance, waterPoint } from './world/field'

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
  const draft = useGame(s => s.action.mode === 'water' ? s.action.preview : null)
  const moving = useGame((s) => (s.action.mode === 'build' ? s.action.moving : null))
  useLayoutEffect(() => {
    sun.current.shadow.needsUpdate = true
  }, [world, moving, draft])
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
function Landscape({ terrain, surface }: {
  terrain: ReturnType<typeof ground>
  surface: ReturnType<typeof landscapeSurface>
}) {
  const draft = useGame(s => s.action.mode === 'water' ? s.action.preview : null)
  const lake = useMemo(() => draft?.allowed.length ? waterDistance(draft.water) : undefined, [draft])
  const blocked = useMemo(() => {
    if (!draft?.blocked.length) return null
    const vertices = new Float32Array(draft.blocked.length * 18)
    const corners = [[-1, -1], [-1, 1], [1, 1], [-1, -1], [1, 1], [1, -1]]
    let i = 0
    for (const key of draft.blocked) {
      const p = waterPoint(key)
      for (const [dx, dz] of corners) {
        const x = p.x + dx / 4, z = p.z + dz / 4
        vertices[i++] = x
        vertices[i++] = Math.max(0, height(x, z)) + 0.06
        vertices[i++] = z
      }
    }
    return vertices
  }, [draft])
  useLayoutEffect(() => {
    if (!lake || !draft) return
    return editGround(terrain, draft.allowed, lake)
  }, [terrain, draft, lake])
  return (
    <>
      <Terrain geometry={terrain} />
      <Water lake={lake} />
      <Vegetation surface={surface} lake={lake} />
      {blocked && (
        <mesh renderOrder={100} frustumCulled={false} raycast={() => null}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[blocked, 3]} />
          </bufferGeometry>
          <meshBasicMaterial transparent opacity={0.55} depthTest={false} depthWrite={false} color="#ff3838" />
        </mesh>
      )}
    </>
  )
}

export function GameCanvas() {
  const raids = useMemo(() => new Raids(), [])
  const water = useGame(s => s.world.water)
  const terrain = useMemo(ground, [water])
  const landmarks = useMemo(landscapeArt, [])
  const city = useMemo(goronModel, [])
  const keep = useMemo(fortressModel, [])
  const domain = useMemo(() => ({ ...zoraModel(), ...zoraLake() }), [])
  const surface = useMemo(() => landscapeSurface(terrain, landmarks, keep.rock, domain, city), [terrain, landmarks, keep, domain, city])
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
      <Landscape terrain={terrain} surface={surface} />
      <Landmarks {...landmarks} />
      <GoronCity model={city} />
      <ZoraDomain model={domain} />
      <Fortress raids={raids} model={keep} />
      <Ganondorf raids={raids} />
      <Settlement raids={raids} />
      <VillageLife raids={raids} />
      <ZoraWarriors raids={raids} />
      <ForestLife raids={raids} />
      <RaidOverlay raids={raids} />
      <AdaptiveDpr />
    </Canvas>
  )
}
