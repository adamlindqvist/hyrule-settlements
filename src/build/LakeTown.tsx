import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { memo, useEffect, useMemo, useRef } from 'react'
import { DoubleSide, type BufferGeometry, type Group } from 'three'
import type { Raids } from '../life/raids'
import { useGame } from '../store'
import { Batch, tau } from '../world/geometry'
import { distance, entrance, isFort, isZoraKind, overWater, plotHeight, roadProfile, type Structure } from './planning'
import { Grille, Model, useModel, Walls } from './VillageBuildings'
import { lakeCrowd } from '../life/LakeFolk'
import { pearlGate, pearlGrille, pearlTower, pearlWall } from './zoraFort'
import { BuildingPreview, Plot, RoadPreview, RoadStrip, RoadSurface, rubbleGeometry, WallPreview } from './Settlement'
import { zoraStructure } from './zoraModels'
import type { ZoraKind } from './zoraPlots'

function fishModel() {
  const b = new Batch()
  b.column(0, -0.1, 0, 0.1, 0.2, 0.15, 6, '#f76c21', 0, 0.16)
  b.column(0, 0.05, 0.16, 0.2, 0, 0.16, 6, '#ffb137', 0, -0.16)
  b.tri([0, 0.1, -0.06], [-0.19, 0.07, -0.35], [0.19, 0.07, -0.35], '#ff8840')
  b.box(0, 0.165, 0.13, 0.1, 0.06, 0.08, '#fff0cb')
  return b.geometry()
}

function Fish({ geometry, reduced }: { geometry: BufferGeometry; reduced: boolean }) {
  const shoal = useRef<Group>(null!)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    shoal.current.children.forEach((fish, i) => {
      const a = i * tau / 5 + t * (i % 2 ? 0.78 : -0.57)
      const r = i % 2 ? 1.16 : 1.82
      // Leap over the open end of the pool, away from the awning.
      const leap = !reduced && i === 1 ? Math.max(0, (Math.cos(a) - 0.94) / 0.06) : 0
      fish.position.set(Math.sin(a) * r, 0.81 + Math.sin(t * 3 + i) * 0.045 + leap * 0.96, Math.cos(a) * r * 0.69 + 0.61)
      const heading = a + (i % 2 ? 1 : -1) * Math.PI / 2 + Math.sin(6 * t + i) * 0.16
      fish.rotation.set(leap ? Math.sin(a) * 3.2 : 0, heading, 0, 'YXZ')
    })
  })
  return (
    <group ref={shoal}>
      {[0, 1, 2, 3, 4].map(i => (
        <mesh key={i} geometry={geometry}>
          <meshBasicMaterial vertexColors side={DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}

function CrystalGlint({ phase, y }: { phase: number; y: number }) {
  const glint = useRef<Group>(null!)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase
    glint.current.scale.setScalar(Math.max(0, Math.sin(t * 1.4)) ** 8)
    glint.current.rotation.y = t
  })
  return (
    <group ref={glint} position-y={y}>
      {[[0.14, 0.8, 0.14], [0.62, 0.1, 0.1], [0.1, 0.1, 0.62]].map(([x, y, z], i) => (
        <mesh key={i} scale={[x, y, z]}>
          <octahedronGeometry />
          <meshBasicMaterial color="#fffacd" />
        </mesh>
      ))}
    </group>
  )
}

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const Building = memo(function Building({ item, selected }: { item: Structure; selected: boolean }) {
  const kind = item.kind as ZoraKind, water = useMemo(() => overWater(item), [item])
  const shell = useMemo(() => zoraStructure(kind, water), [kind, water])
  const fish = useMemo(() => kind === 'fishPool' ? fishModel() : null, [kind])
  useEffect(() => () => shell.dispose(), [shell])
  useEffect(() => () => fish?.dispose(), [fish])
  const y = useMemo(() => plotHeight(item), [item]), reduced = calm.matches
  return <group position={[item.x, y, item.z]} rotation-y={item.rotation}>
    <mesh geometry={shell} userData={{ item }} castShadow receiveShadow>
      <surfaceMaterial polish={0.4} vertexColors side={DoubleSide} emissive={selected ? '#6b4a00' : 'black'} />
    </mesh>
    {fish && <Fish geometry={fish} reduced={reduced} />}
    {(kind === 'crystalSpire' || kind === 'lakeTower') && !reduced && <CrystalGlint phase={item.x} y={kind === 'lakeTower' ? 9.3 : 7.38} />}
  </group>
})

const fort = (kind: Structure['kind'], water: boolean, single = false) => (kind === 'tower' ? pearlTower : pearlGate)(water, single)
const Fort = memo(function Fort({ item, selected }: { item: Structure; selected: boolean }) {
  const water = useMemo(() => overWater(item), [item])
  const model = useModel(() => fort(item.kind, water), [item.kind, water])
  const y = useMemo(() => plotHeight(item), [item])
  return <group position={[item.x, y, item.z]} rotation-y={item.rotation}>
    <Model item={item} {...model} selected={selected} look="auto" />
    {item.kind === 'gate' && <Grille gate={item} make={pearlGrille} visitors={lakeCrowd} />}
  </group>
})

function Preview({ kind }: { kind: Structure['kind'] }) {
  // Show the piles while the house is held over the water.
  const water = useGame(s => s.action.mode === 'build' && !!s.action.preview && overWater(s.action.preview))
  const shell = useMemo(() => isZoraKind(kind) ? zoraStructure(kind, water) : fort(kind, water, true).shell, [kind, water])
  useEffect(() => () => shell.dispose(), [shell])
  return <BuildingPreview geometry={shell} />
}

export function LakeTown({ raids }: { raids: Raids }) {
  const rubble = useMemo(() => rubbleGeometry(['#dfe9e4', '#8fb3c4', '#245898', '#0895ab']), [])
  useEffect(() => () => rubble.dispose(), [rubble])
  const { buildings, roads } = useGame(s => s.zora)
  const selected = useGame(s => s.selection?.id)
  const resize = useGame(s => s.action.mode === 'resize' ? s.action : null)
  const kind = useGame(s => s.action.mode === 'build' ? s.action.kind : null)
  const moving = useGame(s => s.action.mode === 'build' ? s.action.moving : null)
  // The kerb of a bridge opens where another road meets it, and in front of every door.
  const openings = useMemo(() => {
    const lines = roads.map(r => roadProfile(r.points, r.width).filter((_, i, all) => i % 2 === 0 || i === all.length - 1))
    return new Map(roads.map((road, i) => [road.id, (x: number, z: number) =>
      lines.some((line, j) => j !== i && line.some(p => distance(p, { x, z }) < p.radius - 0.12)) ||
      buildings.some(b => b.kind === 'gate' ? distance(b, { x, z }) < 1.5 : !isFort(b.kind) && distance(entrance(b), { x, z }) < 1.9)]))
  }, [roads, buildings])
  return <>
    <RoadSurface roads={roads} exclude={resize ? selected : undefined} />
    {roads.map(road => {
      const preview = selected === road.id ? resize : null
      return <RoadStrip key={road.id} points={road.points} width={preview?.width ?? road.width} item={preview ? undefined : road}
        selected={selected === road.id} problem={preview?.problem} open={openings.get(road.id)} />
    })}
    <Walls walls={buildings.filter(b => b.kind === 'wall')} moving={moving} raids={raids} rubble={rubble} make={pearlWall} look="auto" />
    <WallPreview />
    {buildings.map(b => b.kind !== 'wall' && b.id !== moving && <Plot key={b.id} item={b} raids={raids} rubble={rubble}>
      {isFort(b.kind) ? <Fort item={b} selected={selected === b.id} /> : <Building item={b} selected={selected === b.id} />}
    </Plot>)}
    {kind && kind !== 'wall' && <Preview key={kind} kind={kind} />}
    <RoadPreview />
  </>
}
