import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { DoubleSide, type Mesh, type Points } from 'three'
import { buildingClearing } from '../build/planning'
import { target } from '../save'
import { useGame } from '../store'
import { farHaze } from './farHaze'
import { random } from './field'
import { blizzard, landFeatures, landHeight, type Growth } from './ritoLand'
import { growthModel, hub, meadow, type ritoLandModel } from './ritoLandModel'
import { coveredGround } from './Vegetation'
import { Stand } from './Stand'
import { splitIntoTiles } from './tiles'

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const tint = ['#ffffff', '#f0f8ff', '#e4edff', '#fff6e9']
function Forest({ growth, hidden }: { growth: Growth[]; hidden: Set<number> }) {
  const stands = useMemo(() => {
    const features = landFeatures()
    const plants = growth.map((g, i) => ({ ...g, feature: features[i] }))
    return (['fir', 'larch', 'ice', 'rock'] as const).map(kind =>
      ({ kind, list: plants.filter(g => g.kind === kind), geometry: growthModel(kind) }))
  }, [growth])
  const removed = useGame(s => s.rito.removed)
  const cleared = useGame(s => s.action.mode === 'build' && s.action.preview && !s.action.problem
    ? buildingClearing(s.rito, [s.action.preview]).join() : '')
  const gone = useMemo(() => new Set([...removed, ...cleared ? cleared.split(',').map(Number) : []]), [removed, cleared])
  const selected = useGame(s => typeof s.selection?.id === 'number' ? s.selection.id : undefined)
  useEffect(() => {
    hidden.clear()
    for (const id of gone) hidden.add(id)
  }, [hidden, gone])
  return stands.map(s => <Stand key={s.kind} {...s} landHeight={landHeight} tint={tint} gone={gone} selected={selected} />)
}

function Wildflowers() {
  const town = useGame(s => s.rito)
  const flowers = useMemo(meadow, [])
  useLayoutEffect(() => flowers.clear(coveredGround(town, undefined, [])), [town, flowers])
  useEffect(() => () => flowers.geometry.dispose(), [flowers])
  return <mesh geometry={flowers.geometry} receiveShadow raycast={() => null}>
    <surfaceMaterial kind="ground" vertexColors side={DoubleSide} />
  </mesh>
}

function Snow() {
  const flakes = useRef<Points>(null!)
  const seeds = useMemo(() => Float32Array.from({ length: 7200 }, random(633)), [])
  const positions = useMemo(() => new Float32Array(seeds.length), [seeds])
  const wind = useRef(0)
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, storm = blizzard(t), g = flakes.current.geometry
    const n = calm.matches ? 0 : Math.round(440 + 1960 * storm)
    wind.current += Math.min(dt, 0.1) * (3 + 12 * storm + Math.sin(t))
    // Wrap around the focus in world space so the snow stays put when panning.
    const wrap = (v: number, centre: number) => v - 115 * Math.round((v - centre) / 115)
    for (let i = 0; i < 3 * n; i += 3) {
      positions[i] = wrap(115 * seeds[i] + wind.current + 1.4 * Math.sin(t + i), target.x)
      positions[i + 1] = 38 - ((38 * seeds[i + 1] + t * (1.7 + seeds[i])) % 38)
      positions[i + 2] = wrap(115 * seeds[i + 2] + 0.7 * Math.cos(t + i), target.z)
    }
    g.setDrawRange(0, n)
    g.attributes.position.needsUpdate = true
  })
  return <points ref={flakes} frustumCulled={false} raycast={() => null}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
    <pointsMaterial color="#ffffff" transparent opacity={0.78} size={0.14} depthWrite={false} />
  </points>
}

export function RitoLand({ model }: { model: ReturnType<typeof ritoLandModel> }) {
  const { ground, ice, horizon, peaks, crags, landmarks, sails, growth, surface } = model
  const rotor = useRef<Mesh>(null!)
  const tiles = useMemo(() => splitIntoTiles(ground, 64), [ground])
  useEffect(() => () => {
    for (const g of [ground, ice, horizon, peaks, crags, landmarks, sails, ...tiles]) g.dispose()
  }, [model, tiles])
  useFrame(({ clock }, dt) => {
    if (!calm.matches) rotor.current.rotation.z -= Math.min(dt, 0.1) * (0.32 + 0.65 * blizzard(clock.elapsedTime))
  })
  return <>
    {tiles.map((tile, i) => <mesh key={i} name="terrain" geometry={tile} receiveShadow>
      <surfaceMaterial kind="soil" vertexColors />
    </mesh>)}
    <mesh geometry={ice} receiveShadow><surfaceMaterial kind="water" vertexColors /></mesh>
    {[horizon, peaks].map((geometry, i) => <mesh key={i} geometry={geometry}>
      <surfaceMaterial kind="rock" vertexColors flatShading side={DoubleSide} onBeforeCompile={farHaze} />
    </mesh>)}
    <mesh geometry={crags} castShadow receiveShadow raycast={() => null}>
      <surfaceMaterial kind="rock" vertexColors flatShading side={DoubleSide} />
    </mesh>
    <mesh geometry={landmarks} castShadow receiveShadow><surfaceMaterial vertexColors side={DoubleSide} /></mesh>
    <mesh ref={rotor} position={hub} geometry={sails} rotation-z={0.5} receiveShadow>
      <surfaceMaterial vertexColors side={DoubleSide} />
    </mesh>
    <Forest growth={growth} hidden={surface.hidden} />
    <Wildflowers />
    <Snow />
  </>
}
