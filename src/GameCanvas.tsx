import { useEffect, useLayoutEffect, useMemo, useState, Fragment } from 'react'
import { PCFShadowMap } from 'three'
import { Settlement } from './build/Settlement'
import { ZoraWarriors } from './life/ZoraWarriors'
import { VillageLife } from './life/VillageLife'
import { Raids } from './life/raids'
import { RaidOverlay } from './life/RaidOverlay'
import { ForestLife } from './life/ForestLife'
import { useGame } from './store'
import { Canvas, useThree } from '@react-three/fiber'
import { Lighting } from './render/Lighting'
import { budget } from './render/quality'
import { PostProcessing } from './render/PostProcessing'
import { Sky } from './render/Sky'
import { CameraController } from './CameraController'
import { Terrain, Water } from './world/Terrain'
import { ZoraDomain } from './world/ZoraDomain'
import { GoronVillage } from './build/VillageBuildings'
import { Raiders } from './life/Raiders'
import { OreCarts } from './life/OreCarts'
import { GoronLife } from './life/GoronLife'
import { VolcanicLand } from './world/VolcanicLand'
import { LakeLand } from './world/LakeLand'
import { LakeTown } from './build/LakeTown'
import { LakeFolk } from './life/LakeFolk'
import { SnowFolk } from './life/SnowFolk'
import { SnowTown } from './build/SnowTown'
import { RitoLand } from './world/SnowLand'
import { ShadowLand } from './world/DuskLand'
import { ShadowTown } from './build/DuskTown'
import { AmberLand } from './world/AmberLand'
import { AmberTown } from './build/AmberTown'
import { AmberFolk } from './life/AmberFolk'
import { DuskFolk } from './life/DuskFolk'
import { Invaders } from './life/Invaders'
import { Rafts } from './life/Rafts'
import { LakeFishers } from './life/LakeFishers'
import { Fortress } from './world/Fortress'
import { WestPass } from './world/WestPass'
import { prepareWorld, type PreparedWorld } from './world/prepare'
import { renderCatalog, useThumbnails } from './build/thumbnails'
import { ConstructionEffect } from './build/ConstructionEffect'
import { Hud } from './Hud'
import { mapNames, type MapId } from './maps'
import { mounted, nextPaint, showProgress } from './splash'
import { landscapeSurface } from './world/surface'
import { Ganondorf } from './life/Ganondorf'
import { editGround, ground } from './world/landscapeGeometry'
import { TravelScenery } from './world/TravelScenery'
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

function Hyrule({ prepared, raids }: {
  prepared: Extract<PreparedWorld, { map: 'hyrule' }>
  raids: Raids
}) {
  const water = useGame(s => s.world.water)
  const { landmarks, keep, west, skyline } = prepared
  const terrain = useMemo(() => ground(), [water])
  const surface = useMemo(() => landscapeSurface(terrain, landmarks, keep.rock, skyline, prepared.distant),
    [terrain, landmarks, keep, skyline, prepared.distant])
  return <>
    <CameraController surface={surface} eruption={raids.eruption} />
    <Landscape raids={raids} terrain={terrain} surface={surface} />
    <Landmarks {...landmarks} eruption={raids.eruption} />
    <ZoraDomain model={skyline} />
    <WestPass model={west} />
    <Fortress raids={raids} model={keep} />
    <Ganondorf raids={raids} />
    <Settlement raids={raids} />
    <VillageLife raids={raids} />
    <ZoraWarriors raids={raids} />
    <ForestLife raids={raids} />
    <RaidOverlay raids={raids} />
  </>
}

// The meadow draws every picture in the menus. A game that opens in a town
// has not been there yet, so draw the pictures for its toolbar on arrival.
function TownCatalog() {
  const gl = useThree(s => s.gl)
  useLayoutEffect(() => {
    if (!useThumbnails.getState().images.shellHouse) renderCatalog(gl)
  }, [gl])
  return null
}

function WorldScene({ prepared, raids }: { prepared: PreparedWorld; raids: Raids }) {
  return <>
    <Lighting raids={raids} />
    <Sky />
    <TravelScenery parts={prepared.parts} />
    {prepared.map === 'hyrule' ? <Hyrule prepared={prepared} raids={raids} /> : <>
      <TownCatalog />
      <CameraController surface={prepared.surface} eruption={raids.eruption} />
      {prepared.map === 'zora' ? <>
        <LakeLand model={prepared.lakes} />
        <LakeTown raids={raids} />
        <LakeFolk raids={raids} />
        <LakeFishers />
        <Raiders raids={raids} />
        <Rafts raids={raids} />
        <RaidOverlay raids={raids} />
      </> : prepared.map === 'rito' ? <>
        <RitoLand model={prepared.snow} />
        <SnowTown raids={raids} />
        <SnowFolk raids={raids} />
        <Raiders raids={raids} />
        <RaidOverlay raids={raids} />
      </> : prepared.map === 'desert' ? <>
        <AmberLand model={prepared.sands} />
        <AmberTown raids={raids} />
        <AmberFolk raids={raids} />
        <Raiders raids={raids} />
        <RaidOverlay raids={raids} />
      </> : prepared.map === 'shadow' ? <>
        <ShadowLand model={prepared.dark} />
        <ShadowTown raids={raids} />
        <DuskFolk raids={raids} />
        <Invaders raids={raids} />
        <RaidOverlay raids={raids} />
      </> : <>
        <VolcanicLand model={prepared.land} eruption={raids.eruption} />
        <GoronVillage raids={raids} />
        <GoronLife raids={raids} />
        <OreCarts raids={raids} />
        <Raiders raids={raids} />
        <RaidOverlay raids={raids} />
      </>}
      <ConstructionEffect />
    </>}
  </>
}

export function GameCanvas() {
  const map = useGame(s => s.activeMap)
  // Simulations pause when their scene unmounts. They contain no GPU assets.
  const simulations = useMemo(() => new Map<MapId, Raids>(), [])
  const raids = useMemo(() => {
    if (!simulations.has(map)) simulations.set(map, new Raids(Math.random, map === 'goron', map === 'zora', map === 'desert', map === 'rito', map === 'shadow'))
    return simulations.get(map)!
  }, [simulations, map])
  const [prepared, setPrepared] = useState<PreparedWorld>()
  const [ready, setReady] = useState<MapId>()
  // Remove the old scene before building the destination. Retain the WebGL
  // context, so repeated trips never exhaust the browser's context limit.
  useEffect(() => {
    let cancelled = false
    setPrepared(undefined)
    setReady(undefined)
    nextPaint().then(() => {
      if (cancelled) return
      showProgress(mounted, 1800)
      setPrepared(prepareWorld(map, useGame.getState()))
    })
    return () => { cancelled = true }
  }, [map])
  return <>
    <Canvas
      flat
      shadows={{ type: PCFShadowMap }}
      gl={{ antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }}
      dpr={[1, budget.dpr]}
      camera={{ fov: 55, near: 0.25, far: 640 }}
    >
      {prepared?.map === map && <Fragment key={map}>
        <WorldScene prepared={prepared} raids={raids} />
        <PostProcessing onReady={() => setReady(map)} />
      </Fragment>}
    </Canvas>
    {ready === map ? <Hud /> : (
      <div className="map-loading" role="status" data-map={map}>
        <img src={import.meta.env.BASE_URL + 'crest.svg'} alt="" width="68" />
        Laddar {mapNames[map]}…
      </div>
    )}
  </>
}
