import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { memo, useMemo, useRef } from 'react'
import { DoubleSide, type Group } from 'three'
import { shadowCrowd } from '../life/DuskFolk'
import type { Raids } from '../life/raids'
import { glow } from '../render/glow'
import { Beam } from './Beam'
import { RegionalTown } from './RegionalTown'
import { shadowGate, shadowGrille, shadowTower, shadowWall } from './shadowFort'
import { eyeHeight, eyeModel, shadowStructure } from './shadowModels'
import { plotHeight, type ShadowKind, type Structure } from './planning'
import { BuildingPreview } from './Settlement'
import { Grille, Model, useModel } from './VillageBuildings'

const calm = matchMedia('(prefers-reduced-motion: reduce)')
// The eye glances from side to side, and rests in between. In battle it stares at its target.
function Eye({ item, raids }: { item: Structure; raids: Raids }) {
  const { shell, glow: shine } = useModel(() => {
    const { b, light } = eyeModel()
    return { shell: b.geometry(), glow: light.geometry() }
  }, []), ball = useRef<Group>(null!), view = useRef({ yaw: 0, tilt: 0.1 })
  useFrame(({ clock }, dt) => {
    const watch = raids.mirrors.towers.get(item.id)
    if (watch?.target) {
      view.current = { yaw: watch.yaw - item.rotation, tilt: 0.3 }
      ball.current.rotation.set(0.3, view.current.yaw, 0, 'YXZ')
      return
    }
    if (calm.matches) return
    const t = clock.elapsedTime * 0.4 + item.x, beat = Math.floor(t), v = view.current, ease = 1 - Math.exp(-5 * Math.min(dt, 0.1))
    v.yaw += (1.5 * Math.sin(beat * 2.4 + item.z) - v.yaw) * ease
    v.tilt += (0.12 + 0.16 * Math.sin(beat * 1.7) - v.tilt) * ease
    ball.current.rotation.set(v.tilt, v.yaw, 0, 'YXZ')
    ball.current.position.y = eyeHeight + 0.07 * Math.sin(clock.elapsedTime * 1.3)
  })
  return <group ref={ball} position-y={eyeHeight}>
    <mesh geometry={shell} userData={{ item }} castShadow><surfaceMaterial vertexColors side={DoubleSide} /></mesh>
    <mesh geometry={shine!} userData={{ item }}><meshBasicMaterial vertexColors color={glow.crystal} side={DoubleSide} /></mesh>
  </group>
}

const structure = (kind: Structure['kind'], variant?: number) => kind === 'tower' ? shadowTower(variant === undefined)
  : kind === 'gate' ? shadowGate(variant === undefined) : shadowStructure(kind as ShadowKind, variant, variant === undefined)
const Building = memo(function Building({ item, variant, selected, raids }: { item: Structure; variant: number; selected: boolean; raids: Raids }) {
  const model = useModel(() => structure(item.kind, variant), [item.kind, variant])
  const y = useMemo(() => plotHeight(item), [item])
  return <group position={[item.x, y, item.z]} rotation-y={item.rotation}>
    <Model item={item} {...model} selected={selected} look="auto" />
    {item.kind === 'gate' && <Grille gate={item} make={shadowGrille} visitors={shadowCrowd} />}
    {item.kind === 'eyeTower' && <>
      <Eye item={item} raids={raids} />
      <Beam item={item} floor={y} raids={raids} ray={[2.2, 0.5, 3.4]} spot={[3, 1, 4]} />
    </>}
  </group>
})
function Preview({ kind }: { kind: Structure['kind'] }) {
  const { shell } = useModel(() => structure(kind), [kind])
  return <BuildingPreview geometry={shell} />
}

const palette: [string, string, string, string] = ['#5d5072', '#6f4b4a', '#eadbc0', '#a81c3a']
export function ShadowTown({ raids }: { raids: Raids }) {
  return <RegionalTown raids={raids} palette={palette} make={shadowWall} Building={Building} Preview={Preview} />
}
