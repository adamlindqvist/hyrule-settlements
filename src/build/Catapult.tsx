import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, Group, Mesh, type BufferGeometry } from 'three'
import { SurfaceMaterial } from '../render/SurfaceMaterial'
import { armAngle, cup, loadScale, pivot, stonePosition } from '../life/catapults'
import type { Raids } from '../life/raids'
import { plotHeight, type Structure } from './planning'
import type { catapultParts } from './catapultModel'

type Props = {
  parts: ReturnType<typeof catapultParts>
  item: Structure
  selected: boolean
  raids: Raids
}

export function Catapult({ parts, item, selected, raids }: Props) {
  const floor = useMemo(() => plotHeight(item), [item])
  const frame = useRef<Group>(null!)
  const arm = useRef<Group>(null!)
  const stone = useRef<Mesh>(null!)
  const material = useMemo(() => new SurfaceMaterial({ vertexColors: true, side: DoubleSide,
    emissive: selected ? '#744700' : 'black' }), [selected])
  useEffect(() => () => material.dispose(), [material])
  useFrame(() => {
    const engine = raids.catapults.engines.get(item.id)
    const cycle = engine?.cycle ?? -1
    frame.current.rotation.y = engine?.yaw ?? item.rotation
    arm.current.rotation.x = armAngle(cycle)
    const load = loadScale(cycle)
    stone.current.visible = load > 0
    stone.current.scale.setScalar(load)
    stone.current.position.y = cup.y - .48 * (1 - load)
  })
  const common = { material, userData: { item }, castShadow: true, receiveShadow: true }
  return <group position={[item.x, floor, item.z]}>
    <mesh geometry={parts.base} {...common} />
    <group ref={frame} rotation-y={item.rotation}>
      <mesh geometry={parts.frame} {...common} />
      <group ref={arm} position-y={pivot}>
        <mesh geometry={parts.arm} {...common} />
        <mesh ref={stone} position-z={cup.z} geometry={parts.stone} {...common} />
      </group>
    </group>
  </group>
}

// Reuse the peak number of simultaneous projectiles, independently of their launchers.
export function FlyingStones({ raids, geometry }: { raids: Raids; geometry: BufferGeometry }) {
  const pool = useRef<Group>(null!)
  const rock = useMemo(() => new SurfaceMaterial({ vertexColors: true, kind: 'rock', side: DoubleSide }), [])
  useEffect(() => () => rock.dispose(), [rock])
  useFrame(() => {
    const group = pool.current
    const shots = raids.catapults.shots
    while (group.children.length < shots.length) {
      const mesh = new Mesh(geometry, rock)
      mesh.raycast = () => {}
      group.add(mesh)
    }
    group.children.forEach((stone, i) => {
      const shot = shots[i]
      stone.visible = !!shot
      if (!shot) return
      const { x, y, z } = stonePosition(shot)
      stone.position.set(x, y, z)
      stone.rotation.set(shot.age * 6, shot.age * 2, i + shot.age)
    })
  })
  return <group ref={pool} />
}
