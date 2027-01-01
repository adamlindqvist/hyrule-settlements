import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { DoubleSide, Quaternion, Vector3, type Mesh } from 'three'
import type { Raids } from '../life/raids'
import { beam } from '../life/sunMirrors'
import type { Structure } from './planning'

const up = new Vector3(0, 1, 0), along = new Vector3(), turn = new Quaternion()
type Light = [number, number, number]
// The ray from a tower to the attacker it has in sight. It hangs inside the building's own group.
export function Beam({ item, floor, raids, ray: rayLight, spot: spotLight }: { item: Structure; floor: number; raids: Raids; ray: Light; spot: Light }) {
  const ray = useRef<Mesh>(null!), spot = useRef<Mesh>(null!)
  useFrame(({ clock }) => {
    const tower = raids.mirrors.towers.get(item.id), line = tower?.lit ? beam(tower) : undefined
    ray.current.visible = spot.current.visible = !!line
    if (!line) return
    // Undo the turn of the building.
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
    <mesh ref={ray} visible={false} raycast={() => null}>
      <cylinderGeometry args={[0.1, 0.42, 1, 10, 1, true]} />
      <meshBasicMaterial color={rayLight} transparent opacity={0.5} depthWrite={false} side={DoubleSide} />
    </mesh>
    <mesh ref={spot} visible={false} raycast={() => null}>
      <icosahedronGeometry args={[1, 1]} />
      <meshBasicMaterial color={spotLight} transparent opacity={0.8} depthWrite={false} />
    </mesh>
  </>
}
