import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { memo, useEffect, useMemo, useRef } from 'react'
import { DoubleSide, Quaternion, Vector3, type Group, type Mesh } from 'three'
import { desertCrowd } from '../life/AmberFolk'
import type { Raids } from '../life/raids'
import { beam } from '../life/sunMirrors'
import { glow } from '../render/glow'
import { useGame } from '../store'
import { sunGate, sunGrille, sunTower, sunWall } from './desertFort'
import { desertStructure, mirrorModel } from './desertModels'
import { isDesertKind, plotHeight, type DesertKind, type Structure } from './planning'
import { BuildingPreview, Plot, RoadPreview, RoadStrip, RoadSurface, rubbleGeometry, WallPreview } from './Settlement'
import { Grille, Model, useModel, Walls } from './VillageBuildings'

// The mirror follows its target, and the light it gathers is a beam as wide as the dish.
const up = new Vector3(0, 1, 0), along = new Vector3(), turn = new Quaternion()
function Mirror({ item, floor, raids }: { item: Structure; floor: number; raids: Raids }) {
  const { shell, glow: shine } = useModel(mirrorModel, []), dish = useRef<Group>(null!), ray = useRef<Mesh>(null!), spot = useRef<Mesh>(null!)
  useFrame(({ clock }) => {
    const tower = raids.mirrors.towers.get(item.id)
    dish.current.rotation.y = (tower?.yaw ?? item.rotation) - item.rotation
    const line = tower?.lit ? beam(tower) : undefined
    ray.current.visible = spot.current.visible = !!line
    if (!line) return
    // Undo the turn of the building, which the beam hangs in.
    const { from, to } = line, c = Math.cos(item.rotation), s = Math.sin(item.rotation), flicker = 1 + 0.12 * Math.sin(clock.elapsedTime * 31)
    const local = (p: typeof from) => new Vector3((p.x - item.x) * c - (p.z - item.z) * s, p.y - floor, (p.x - item.x) * s + (p.z - item.z) * c)
    const a = local(from), b = local(to)
    along.copy(b).sub(a)
    const length = along.length()
    ray.current.position.copy(a).addScaledVector(along, 0.5)
    ray.current.quaternion.copy(turn.setFromUnitVectors(up, along.normalize()))
    ray.current.scale.set(flicker, length, flicker)
    spot.current.position.copy(b)
    spot.current.scale.setScalar(0.42 * flicker)
  })
  return <>
    <group ref={dish}>
      <mesh geometry={shell} userData={{ item }} castShadow><surfaceMaterial kind="metal" vertexColors side={DoubleSide} /></mesh>
      <mesh geometry={shine!} userData={{ item }}><meshBasicMaterial vertexColors color={glow.window} side={DoubleSide} /></mesh>
    </group>
    <mesh ref={ray} visible={false} raycast={() => null}>
      <cylinderGeometry args={[0.1, 0.42, 1, 10, 1, true]} />
      <meshBasicMaterial color={[3.2, 2.1, 0.7]} transparent opacity={0.5} depthWrite={false} side={DoubleSide} />
    </mesh>
    <mesh ref={spot} visible={false} raycast={() => null}>
      <icosahedronGeometry args={[1, 1]} />
      <meshBasicMaterial color={[4, 2.8, 1]} transparent opacity={0.8} depthWrite={false} />
    </mesh>
  </>
}

const structure = (kind: Structure['kind'], variant?: number) => kind === 'tower' ? sunTower(variant === undefined)
  : kind === 'gate' ? sunGate(variant === undefined) : desertStructure(kind as DesertKind, variant, variant === undefined)
const Building = memo(function Building({ item, variant, selected, raids }: { item: Structure; variant: number; selected: boolean; raids: Raids }) {
  const model = useModel(() => structure(item.kind, variant), [item.kind, variant])
  const y = useMemo(() => plotHeight(item), [item])
  return <group position={[item.x, y, item.z]} rotation-y={item.rotation}>
    <Model item={item} {...model} selected={selected} look="auto" />
    {item.kind === 'gate' && <Grille gate={item} make={sunGrille} visitors={desertCrowd as Parameters<typeof Grille>[0]['visitors']} />}
    {item.kind === 'mirrorTower' && <Mirror item={item} floor={y} raids={raids} />}
  </group>
})
function Preview({ kind }: { kind: Structure['kind'] }) {
  const { shell } = useModel(() => structure(kind), [kind])
  return <BuildingPreview geometry={shell} />
}

// Keep the colours of a home when others are moved or torn down.
const variantOf = (id: string) => [...id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 7) % 30

export function AmberTown({ raids }: { raids: Raids }) {
  const rubble = useMemo(() => rubbleGeometry(['#dca970', '#c08048', '#f0c995', '#2f8f93']), [])
  useEffect(() => () => rubble.dispose(), [rubble])
  const { buildings, roads } = useGame(s => s.desert)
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
    <Walls walls={buildings.filter(b => b.kind === 'wall')} moving={moving} raids={raids} rubble={rubble} make={sunWall} look="auto" />
    <WallPreview />
    {buildings.map(b => b.kind !== 'wall' && b.id !== moving && <Plot key={b.id} item={b} raids={raids} rubble={rubble}>
      <Building item={b} variant={variantOf(b.id)} selected={selected === b.id} raids={raids} />
    </Plot>)}
    {kind && kind !== 'wall' && (isDesertKind(kind) || kind === 'tower' || kind === 'gate') && <Preview key={kind} kind={kind} />}
    <RoadPreview />
  </>
}
