import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { memo, useEffect, useMemo, useRef } from 'react'
import { DoubleSide, type BufferGeometry, type Group, type Mesh } from 'three'
import { glow as fierce } from '../render/glow'
import { useGame } from '../store'
import { cannonball, cannonModel, goronStructure } from './goronModels'
import { joined, railMesh } from './goronRails'
import { fortGate, fortGrille, fortTower, fortWall, grilleTravel } from './goronFort'
import { advanceGate } from '../life/gates'
import { crowd } from '../life/GoronLife'
import { plotHeight, sameWallStroke, splitWall, type GoronModel, type Road, type Structure } from './planning'
import { barrel, recoil } from '../life/catapults'
import type { Raids } from '../life/raids'
import { FlyingStones } from './Catapult'
import { BuildingPreview, Plot, RoadPreview, RoadStrip, RoadSurface, rubbleGeometry, WallPreview } from './Settlement'

function Steam() {
  const trail = useRef<Group>(null!)
  useFrame(({ clock }) => {
    trail.current.children.forEach((puff, i) => {
      const t = (clock.elapsedTime * 0.31 + i / 6) % 1
      puff.position.set((i % 2 ? 1 : -1) * (1 + 0.21 * Math.sin(t * 6)), 0.6 + 2.2 * t, 0.5 * Math.cos(i))
      puff.scale.setScalar(0.33 * Math.sin(Math.PI * t))
    })
  })
  return <group ref={trail}>
    {Array.from({ length: 6 }, (_, i) => <mesh key={i} raycast={() => null}>
      <icosahedronGeometry args={[1, 1]} />
      <meshBasicMaterial color="#d5fffc" opacity={0.3} transparent depthWrite={false} />
    </mesh>)}
  </group>
}

export function useModel(make: () => ReturnType<typeof goronStructure>, keys: unknown[]) {
  const model = useMemo(make, keys)
  useEffect(() => () => { model.shell.dispose(); model.glow?.dispose() }, [model])
  return model
}

type Look = 'natural' | 'auto'
export function Model({ item, shell, glow, selected, look = 'natural' }: { item: Structure; shell: BufferGeometry; glow: BufferGeometry | null; selected: boolean; look?: Look }) {
  return <>
    <mesh geometry={shell} userData={{ item }} castShadow receiveShadow>
      <surfaceMaterial kind={look} vertexColors side={DoubleSide} emissive={selected ? '#744700' : 'black'} />
    </mesh>
    {glow && <mesh geometry={glow} userData={{ item }}>
      <meshBasicMaterial vertexColors color={fierce.window} side={DoubleSide} />
    </mesh>}
  </>
}

// Iron bars close the gate, and rise in good time for anyone on their way through.
export function Grille({ gate, make = fortGrille, visitors = crowd }: { gate: Structure; make?: () => BufferGeometry; visitors?: Parameters<typeof advanceGate>[3] }) {
  const geometry = useMemo(make, []), bars = useRef<Mesh>(null!)
  useEffect(() => () => geometry.dispose(), [geometry])
  const motion = useRef({ progress: 0, hold: 0 }), floor = useMemo(() => plotHeight(gate), [gate])
  useFrame((_, dt) => {
    const lift = advanceGate(motion.current, gate, floor, visitors, Math.min(dt, 0.1)) / (Math.PI / 2)
    bars.current.position.y = grilleTravel * lift
    // The bars hang inside the slabs when they are up.
    bars.current.scale.y = 1 - 0.62 * lift
  })
  return <mesh ref={bars} geometry={geometry} userData={{ item: gate }} castShadow>
    <surfaceMaterial kind="metal" vertexColors side={DoubleSide} />
  </mesh>
}

// The gun follows its target, and jumps back with a flash when it fires.
function Cannon({ item, raids }: { item: Structure; raids: Raids }) {
  const geometry = useMemo(cannonModel, []), gun = useRef<Group>(null!), flash = useRef<Mesh>(null!)
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(() => {
    const engine = raids.catapults.engines.get(item.id), back = recoil(engine?.cycle ?? -1)
    gun.current.rotation.y = (engine?.yaw ?? item.rotation) - item.rotation
    gun.current.position.set(-0.45 * back * Math.sin(gun.current.rotation.y), 0, -0.45 * back * Math.cos(gun.current.rotation.y))
    flash.current.visible = back > 0.72
    flash.current.scale.setScalar(1.1 * back)
  })
  return <group ref={gun}>
    <mesh geometry={geometry} userData={{ item }} castShadow><surfaceMaterial kind="natural" vertexColors side={DoubleSide} /></mesh>
    <mesh ref={flash} position={[0, barrel.y + 0.1, barrel.z + 0.5]} visible={false} raycast={() => null}>
      <icosahedronGeometry args={[0.75, 0]} />
      <meshBasicMaterial color={[4, 2, 0.5]} />
    </mesh>
  </group>
}

const structure = (kind: Structure['kind'], variant?: number) => kind === 'tower' ? fortTower(variant === undefined)
  : kind === 'gate' ? fortGate(variant === undefined) : goronStructure(kind as GoronModel, variant, kind !== 'cannonTower' || variant === undefined)

const Building = memo(function Building({ item, variant, selected, raids }: { item: Structure; variant: number; selected: boolean; raids: Raids }) {
  const model = useModel(() => structure(item.kind, variant), [item.kind, variant])
  const y = useMemo(() => plotHeight(item), [item])
  return <group position={[item.x, y, item.z]} rotation-y={item.rotation}>
    <Model item={item} {...model} selected={selected} />
    {item.kind === 'hotSpring' && <Steam />}
    {item.kind === 'gate' && <Grille gate={item} />}
    {item.kind === 'cannonTower' && <Cannon item={item} raids={raids} />}
  </group>
})

type Masonry = { make?: (wall: Structure) => ReturnType<typeof fortWall>; look?: Look }
const Wall = memo(function Wall({ item, selected, make = fortWall, look }: Masonry & { item: Structure; selected: boolean }) {
  const model = useModel(() => make(item), [item.x, item.z, item.rotation, item.length])
  return <group position={[item.x, 0, item.z]} rotation-y={item.rotation}><Model item={item} {...model} selected={selected} look={look} /></group>
})

export function Walls({ walls, moving, raids, rubble, ...style }: Masonry & { walls: Structure[]; moving?: string | null; raids: Raids; rubble: BufferGeometry }) {
  const selected = useGame(s => walls.find(wall => wall.id === s.selection?.id))
  // Open the wall already while a tower or a gate is held over it.
  const insert = useGame(s => s.action.mode === 'build' && !s.action.problem && (s.action.kind === 'tower' || s.action.kind === 'gate') ? s.action.preview : null)
  return walls.map(wall => wall.id !== moving && <Plot key={wall.id} item={wall} raids={raids} rubble={rubble}>
    {(insert && splitWall(wall, insert) || [wall]).map(piece =>
      <Wall key={piece.id} item={piece} selected={!!selected && sameWallStroke(wall, selected)} {...style} />)}
  </Plot>)
}

const Rail = memo(function Rail({ rail, rails, selected }: { rail: Road; rails: Road[]; selected: boolean }) {
  const [start, end] = joined(rails, rail.points)
  const geometry = useMemo(() => railMesh(rail.points, [!start, !end]), [rail.points, start, end])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} userData={{ item: rail }} castShadow receiveShadow>
    <surfaceMaterial kind="natural" vertexColors side={DoubleSide} emissive={selected ? '#744700' : 'black'} />
  </mesh>
})

function Preview({ kind }: { kind: Structure['kind'] }) {
  const { shell } = useModel(() => structure(kind), [kind])
  return <BuildingPreview geometry={shell} />
}

// Keep the colour of a home's awning when others are moved or torn down.
const variantOf = (id: string) => [...id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 7) % 6

export function GoronVillage({ raids }: { raids: Raids }) {
  const rubble = useMemo(() => rubbleGeometry(['#8c4a3e', '#5a3a40', '#a95d47', '#433039']), []), ball = useMemo(cannonball, [])
  useEffect(() => () => { rubble.dispose(); ball.dispose() }, [rubble, ball])
  const { buildings, roads: all } = useGame(s => s.goron)
  const { roads, rails } = useMemo(() => ({ roads: all.filter(r => !r.rail), rails: all.filter(r => r.rail) }), [all])
  const selected = useGame(s => s.selection?.id)
  const resize = useGame(s => s.action.mode === 'resize' ? s.action : null)
  const kind = useGame(s => s.action.mode === 'build' ? s.action.kind : null)
  const moving = useGame(s => s.action.mode === 'build' ? s.action.moving : null)
  return <>
    <RoadSurface roads={roads} exclude={resize ? selected : undefined} />
    {roads.map(road => {
      const preview = selected === road.id ? resize : null
      return <RoadStrip key={road.id} points={road.points} width={preview?.width ?? road.width} item={preview ? undefined : road}
        selected={selected === road.id} problem={preview?.problem} />
    })}
    {rails.map(rail => <Rail key={rail.id} rail={rail} rails={rails} selected={selected === rail.id} />)}
    <Walls walls={buildings.filter(b => b.kind === 'wall')} moving={moving} raids={raids} rubble={rubble} />
    <WallPreview />
    <FlyingStones raids={raids} geometry={ball} />
    {buildings.map(b => b.kind !== 'wall' && b.id !== moving && <Plot key={b.id} item={b} raids={raids} rubble={rubble}>
      <Building item={b} variant={variantOf(b.id)} selected={selected === b.id} raids={raids} />
    </Plot>)}
    {kind && kind !== 'wall' && <Preview key={kind} kind={kind} />}
    <RoadPreview />
  </>
}
