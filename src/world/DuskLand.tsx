import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { DoubleSide, Object3D, OctahedronGeometry, type InstancedMesh, type Mesh, type PointLight } from 'three'
import { buildingClearing } from '../build/planning'
import { fireModel } from '../life/campModel'
import { glow } from '../render/glow'
import { useGame } from '../store'
import { CastleStorm } from './CastleStorm'
import { Bats, Stones } from './CastleToys'
import { farHaze } from './farHaze'
import { random } from './field'
import { rockFog, wallFog } from './fortressFog'
import { heart } from './fortressModel'
import { tau } from './geometry'
import { castle, landFeatures, landHeight, maliceGap, poolGap, pools, pyre, streams, type Growth } from './shadowLand'
import { boulderModel, dryGrass, graveModel, shardModel, shroomModel, snagModel, spikeModel, thornModel, type shadowLandModel } from './shadowLandModel'
import { Stand } from './Stand'
import { splitIntoTiles } from './tiles'
import { coveredGround } from './Vegetation'
import { melts, molten } from './VolcanicLand'

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const tint = ['#ffffff', '#f2e6f4', '#e0d6ea', '#fff0ea']
function Wilds({ growth, hidden }: { growth: Growth[]; hidden: Set<number> }) {
  const stands = useMemo(() => {
    const features = landFeatures(), plants = growth.map((g, i) => ({ ...g, feature: features[i] }))
    const split = (kind: Growth['kind'], n: number, v: number) => plants.filter(g => g.kind === kind).filter((_, i) => i % n === v)
    const shard = shardModel()
    return [
      ...[0, 1, 2].map(v => ({ list: split('snag', 3, v), geometry: snagModel(v), light: undefined })),
      ...[0, 1].map(v => ({ list: split('thorn', 2, v), geometry: thornModel(v), light: undefined })),
      ...[0, 1].map(v => { const m = shroomModel(v); return { list: split('shroom', 2, v), geometry: m.stone, light: m.glow } }),
      ...[0, 1].map(v => ({ list: split('spike', 2, v), geometry: spikeModel(v), light: undefined })),
      ...[0, 1].map(v => ({ list: split('grave', 2, v), geometry: graveModel(v), light: undefined })),
      { list: split('shard', 1, 0), geometry: shard.stone, light: shard.glow },
      { list: split('boulder', 1, 0), geometry: boulderModel(), light: undefined },
    ]
  }, [growth])
  const removed = useGame(s => s.shadow.removed)
  const cleared = useGame(s => s.action.mode === 'build' && s.action.preview && !s.action.problem
    ? buildingClearing(s.shadow, [s.action.preview]).join() : '')
  const gone = useMemo(() => new Set([...removed, ...cleared ? cleared.split(',').map(Number) : []]), [removed, cleared])
  const selected = useGame(s => typeof s.selection?.id === 'number' ? s.selection.id : undefined)
  useEffect(() => {
    hidden.clear()
    for (const id of gone) hidden.add(id)
  }, [hidden, gone])
  return stands.map((s, i) => <Stand key={i} {...s} landHeight={landHeight} tint={tint} gone={gone} selected={selected} />)
}

function Grass() {
  const town = useGame(s => s.shadow), grass = useMemo(dryGrass, [])
  useLayoutEffect(() => grass.clear(coveredGround(town, undefined, [])), [town, grass])
  useEffect(() => () => grass.geometry.dispose(), [grass])
  return <mesh geometry={grass.geometry} receiveShadow raycast={() => null}>
    <surfaceMaterial kind="ground" vertexColors side={DoubleSide} />
  </mesh>
}

// Sparks rise from the malice, and spores from the green pools.
function Motes() {
  const sparks = useRef<InstancedMesh>(null!), spores = useRef<InstancedMesh>(null!)
  const sets = useMemo(() => {
    const rand = random(5150), bed = streams.flat().filter(p => p.z > -110 && p.z < 160 && Math.abs(p.x) < 110)
    const mote = (x: number, z: number, high: number) => ({ x, z, phase: rand(), rate: 0.05 + 0.08 * rand(), size: 0.06 + 0.07 * rand(), high: high * (0.6 + 0.8 * rand()) })
    return [
      Array.from({ length: 190 }, () => {
        const p = bed[Math.floor(rand() * bed.length)], r = rand() * p.width, a = rand() * tau
        return mote(p.x + r * Math.sin(a), p.z + r * Math.cos(a), 8)
      }).filter(p => maliceGap(p.x, p.z) < 0),
      pools.flatMap(p => Array.from({ length: Math.round(p.rx * 5) }, () => {
        const a = rand() * tau, r = 1.35 * Math.sqrt(rand())
        return mote(p.x + p.rx * r * Math.sin(a), p.z + p.rz * r * Math.cos(a), 4)
      })).filter(p => poolGap(p.x, p.z) < 4),
    ]
  }, [])
  const o = useMemo(() => new Object3D(), [])
  useFrame(({ clock }) => {
    const t = calm.matches ? 0 : clock.elapsedTime
    for (const [n, mesh] of [sparks.current, spores.current].entries()) {
      for (const [i, p] of sets[n].entries()) {
        const f = (t * p.rate + p.phase) % 1
        o.position.set(p.x + 0.9 * Math.sin(t * 0.6 + i), 0.3 + f * p.high, p.z + 0.9 * Math.cos(t * 0.5 + i * 2))
        o.scale.setScalar(p.size * Math.sin(Math.PI * f))
        o.updateMatrix()
        mesh.setMatrixAt(i, o.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    }
  })
  return <>
    {[sparks, spores].map((ref, i) => <instancedMesh key={i} ref={ref} args={[undefined, undefined, sets[i].length]} frustumCulled={false} raycast={() => null}>
      <octahedronGeometry />
      <meshBasicMaterial color={i ? [0.9, 3, 1] : [2.6, 0.9, 4]} />
    </instancedMesh>)}
  </>
}

function Pyre() {
  const fire = useMemo(() => fireModel('#8a24ff', '#d98cff'), []), flames = useRef<Mesh>(null!), light = useRef<PointLight>(null!)
  useEffect(() => () => fire.dispose(), [fire])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, flicker = calm.matches ? 0 : 0.11 * Math.sin(t * 6) + 0.06 * Math.cos(t * 11)
    flames.current.scale.y = 9 * (1 + flicker)
    flames.current.rotation.y = calm.matches ? 0 : 0.35 * Math.sin(t * 2.4)
    light.current.intensity = 70 * (1 + flicker)
  })
  return <group position={[pyre.x, landHeight(pyre.x, pyre.z) + 1.6, pyre.z]}>
    <mesh ref={flames} geometry={fire} scale={[4, 9, 4]}><meshBasicMaterial vertexColors color={[1.6, 1.2, 2]} /></mesh>
    <pointLight ref={light} position-y={2.6} color="#b65cff" distance={20} />
  </group>
}

function Castle({ model }: { model: ReturnType<typeof shadowLandModel>['castle'] }) {
  const core = useRef<Mesh>(null!), crystal = useMemo(() => new OctahedronGeometry(2.1).scale(1, 1.75, 1), [])
  useEffect(() => () => { for (const g of [crystal, ...Object.values(model)]) g.dispose() }, [crystal, model])
  useFrame(({ clock }) => {
    core.current.position.y = heart.y + 0.5 * Math.sin(clock.elapsedTime * 0.9)
    core.current.rotation.y = clock.elapsedTime * 0.5
  })
  return <group position={[castle.x, castle.y, castle.z]} scale={castle.scale}>
    <CastleStorm />
    <Bats />
    <Stones />
    <mesh geometry={model.rock}><surfaceMaterial kind="rock" vertexColors flatShading side={DoubleSide} onBeforeCompile={rockFog} /></mesh>
    <mesh geometry={model.walls}><surfaceMaterial vertexColors side={DoubleSide} onBeforeCompile={wallFog} /></mesh>
    <mesh geometry={model.lights}><meshBasicMaterial vertexColors color={glow.window} fog={false} /></mesh>
    <mesh ref={core} geometry={crystal} position={[0, heart.y, heart.z]} raycast={() => null}>
      <meshBasicMaterial color={[1.7, 0.3, 3.4]} fog={false} />
    </mesh>
  </group>
}

export function ShadowLand({ model }: { model: ReturnType<typeof shadowLandModel> }) {
  const { ground, malice, poison, horizon, landmarks, growth, surface } = model
  const time = useMemo(() => ({ value: 0 }), [])
  useFrame((_, dt) => { time.value += Math.min(dt, 0.1) })
  const tiles = useMemo(() => splitIntoTiles(ground, 64), [ground])
  useEffect(() => () => {
    for (const g of [ground, malice, poison, horizon, ...tiles, ...Object.values(landmarks)]) g.dispose()
  }, [ground, malice, poison, horizon, tiles, landmarks])
  return <>
    {tiles.map((tile, i) => <mesh key={i} name="terrain" geometry={tile} receiveShadow>
      <surfaceMaterial kind="soil" vertexColors />
    </mesh>)}
    {([['malice', malice], ['poison', poison]] as const).map(([name, geometry]) => <mesh key={name} geometry={geometry} raycast={() => null}>
      <meshBasicMaterial side={DoubleSide} onBeforeCompile={shader => molten(shader, time, melts[name])} customProgramCacheKey={() => name} />
    </mesh>)}
    <mesh geometry={horizon}>
      <surfaceMaterial kind="rock" vertexColors flatShading side={DoubleSide} onBeforeCompile={farHaze} />
    </mesh>
    <Castle model={model.castle} />
    <mesh geometry={landmarks.stone} castShadow receiveShadow>
      <surfaceMaterial kind="natural" vertexColors flatShading side={DoubleSide} />
    </mesh>
    <mesh geometry={landmarks.glow}>
      <meshBasicMaterial vertexColors color={glow.crystal} side={DoubleSide} />
    </mesh>
    <Wilds growth={growth} hidden={surface.hidden} />
    <Grass />
    <Motes />
    <Pyre />
  </>
}
