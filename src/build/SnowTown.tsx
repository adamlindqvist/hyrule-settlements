import { useFrame } from '@react-three/fiber'
import { memo, useMemo, useRef, useEffect } from 'react'
import { DoubleSide, type Mesh } from 'three'
import { ritoCrowd } from '../life/SnowFolk'
import type { Raids } from '../life/raids'
import { blizzard } from '../world/ritoLand'
import { millAxis, ritoStructure, smallRotor, snowGate, snowGrille, snowTower, snowWall } from './ritoModels'
import { plotHeight, type RitoKind, type Structure } from './planning'
import { BuildingPreview } from './Settlement'
import { Grille, Model, useModel } from './VillageBuildings'
import { RegionalTown } from './RegionalTown'

const calm = matchMedia('(prefers-reduced-motion: reduce)')
function Rotor({ item }: { item: Structure }) {
  const rotor = useRef<Mesh>(null!), geometry = useMemo(smallRotor, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ clock }, dt) => {
    if (!calm.matches) rotor.current.rotation.z -= Math.min(dt, 0.1) * (0.53 + blizzard(clock.elapsedTime))
  })
  return <mesh ref={rotor} geometry={geometry} position={millAxis} userData={{ item }} receiveShadow>
    <surfaceMaterial vertexColors side={DoubleSide} />
  </mesh>
}

const structure = (kind: Structure['kind'], variant?: number) => kind === 'tower' ? snowTower()
  : kind === 'gate' ? snowGate() : ritoStructure(kind as RitoKind, variant, variant === undefined)

const Building = memo(function Building({ item, variant, selected }: { item: Structure; variant: number; selected: boolean }) {
  const model = useModel(() => structure(item.kind, variant), [item.kind, variant])
  const y = useMemo(() => plotHeight(item), [item])
  return <group position={[item.x, y, item.z]} rotation-y={item.rotation}>
    <Model item={item} {...model} selected={selected} look="auto" />
    {item.kind === 'gate' && <Grille gate={item} make={snowGrille} visitors={ritoCrowd} />}
    {item.kind === 'grainMill' && <Rotor item={item} />}
  </group>
})
function Preview({ kind }: { kind: Structure['kind'] }) {
  const { shell } = useModel(() => structure(kind), [kind])
  return <BuildingPreview geometry={shell} />
}
const palette: [string, string, string, string] = ['#763b2a', '#b86f44', '#e3edff', '#256056']
export function SnowTown({ raids }: { raids: Raids }) {
  return <RegionalTown raids={raids} palette={palette} make={snowWall} Building={Building} Preview={Preview} />
}
