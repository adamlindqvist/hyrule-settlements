import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { memo, useMemo, useRef } from 'react'
import { DoubleSide, type Group } from 'three'
import { desertCrowd } from '../life/AmberFolk'
import type { Raids } from '../life/raids'
import { glow } from '../render/glow'
import { Beam } from './Beam'
import { RegionalTown } from './RegionalTown'
import { sunGate, sunGrille, sunTower, sunWall } from './desertFort'
import { desertStructure, mirrorModel } from './desertModels'
import { plotHeight, type DesertKind, type Structure } from './planning'
import { BuildingPreview } from './Settlement'
import { Grille, Model, useModel } from './VillageBuildings'

// The mirror follows its target, and the light it gathers is a beam as wide as the dish.
function Mirror({ item, floor, raids }: { item: Structure; floor: number; raids: Raids }) {
  const { shell, glow: shine } = useModel(mirrorModel, []), dish = useRef<Group>(null!)
  useFrame(() => {
    dish.current.rotation.y = (raids.mirrors.towers.get(item.id)?.yaw ?? item.rotation) - item.rotation
  })
  return <>
    <group ref={dish}>
      <mesh geometry={shell} userData={{ item }} castShadow><surfaceMaterial kind="metal" vertexColors side={DoubleSide} /></mesh>
      <mesh geometry={shine!} userData={{ item }}><meshBasicMaterial vertexColors color={glow.window} side={DoubleSide} /></mesh>
    </group>
    <Beam item={item} floor={floor} raids={raids} ray={[3.2, 2.1, 0.7]} spot={[4, 2.8, 1]} />
  </>
}

const structure = (kind: Structure['kind'], variant?: number) => kind === 'tower' ? sunTower(variant === undefined)
  : kind === 'gate' ? sunGate(variant === undefined) : desertStructure(kind as DesertKind, variant, variant === undefined)
const Building = memo(function Building({ item, variant, selected, raids }: { item: Structure; variant: number; selected: boolean; raids: Raids }) {
  const model = useModel(() => structure(item.kind, variant), [item.kind, variant])
  const y = useMemo(() => plotHeight(item), [item])
  return <group position={[item.x, y, item.z]} rotation-y={item.rotation}>
    <Model item={item} {...model} selected={selected} look="auto" />
    {item.kind === 'gate' && <Grille gate={item} make={sunGrille} visitors={desertCrowd} />}
    {item.kind === 'mirrorTower' && <Mirror item={item} floor={y} raids={raids} />}
  </group>
})
function Preview({ kind }: { kind: Structure['kind'] }) {
  const { shell } = useModel(() => structure(kind), [kind])
  return <BuildingPreview geometry={shell} />
}

const palette: [string, string, string, string] = ['#dca970', '#c08048', '#f0c995', '#2f8f93']
export function AmberTown({ raids }: { raids: Raids }) {
  return <RegionalTown raids={raids} palette={palette} make={sunWall} Building={Building} Preview={Preview} />
}
