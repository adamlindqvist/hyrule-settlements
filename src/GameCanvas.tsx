import { useLayoutEffect, useMemo, useRef } from 'react'
import { PCFShadowMap } from 'three'
import { Settlement } from './build/Settlement'
import { ZoraWarriors } from './life/ZoraWarriors'
import { VillageLife } from './life/VillageLife'
import { Raids } from './life/raids'
import { RaidOverlay } from './life/RaidOverlay'
import { ForestLife } from './life/ForestLife'
import { useGame } from './store'
import { Canvas } from '@react-three/fiber'
import { Lighting } from './render/Lighting'
import { budget } from './render/quality'
import { PostProcessing } from './render/PostProcessing'
import { Sky } from './render/Sky'
import { CameraController } from './CameraController'
import { Terrain, Water } from './world/Terrain'
import { ZoraDomain } from './world/ZoraDomain'
import { GoronCity } from './world/GoronCity'
import { Fortress } from './world/Fortress'
import type { PreparedWorld } from './world/prepare'
import { landscapeSurface } from './world/surface'
import { Ganondorf } from './life/Ganondorf'
import { editGround, ground } from './world/landscapeGeometry'
import { Landmarks } from './world/Landmarks'
import { Vegetation } from './world/Vegetation'
import { height, waterDistance, waterPoint } from './world/field'

function Landscape({ terrain, surface, raids }: {
  raids: Raids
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
      <Vegetation raids={raids} surface={surface} lake={lake} />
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

export function GameCanvas({ prepared }: { prepared: PreparedWorld }) {
  const raids = useMemo(() => new Raids(), [])
  const water = useGame(s => s.world.water)
  const { landmarks, city, keep, domain } = prepared
  // The loading screen built the ground for the saved lakes. Painting new ones replaces it.
  const saved = useRef(water)
  const terrain = useMemo(() => water === saved.current ? prepared.terrain : ground(), [water, prepared])
  const surface = useMemo(() => terrain === prepared.terrain
    ? prepared.surface : landscapeSurface(terrain, landmarks, keep.rock, domain, city), [terrain, prepared, landmarks, keep, domain, city])
  return (
    <Canvas
      flat
      shadows={{ type: PCFShadowMap }}
      gl={{ antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }}
      dpr={[1, budget.dpr]}
      camera={{ fov: 55, near: 0.25, far: 640 }}
    >
      <CameraController surface={surface} eruption={raids.eruption} />
      <Lighting raids={raids} />
      <Sky />
      <Landscape raids={raids} terrain={terrain} surface={surface} />
      <Landmarks {...landmarks} eruption={raids.eruption} />
      <GoronCity model={city} eruption={raids.eruption} />
      <ZoraDomain model={domain} />
      <Fortress raids={raids} model={keep} />
      <Ganondorf raids={raids} />
      <Settlement raids={raids} />
      <VillageLife raids={raids} />
      <ZoraWarriors raids={raids} />
      <ForestLife raids={raids} />
      <RaidOverlay raids={raids} />
      <PostProcessing />
    </Canvas>
  )
}
