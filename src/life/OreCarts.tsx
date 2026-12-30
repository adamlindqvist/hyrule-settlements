import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, type Group } from 'three'
import { useGame } from '../store'
import { cover } from './eruption'
import { cartModel } from './cartModel'
import { cartRoutes } from './cartRoutes'
import { crowd, underAttack } from './GoronLife'
import type { Raids } from './raids'

export function OreCarts({ raids }: { raids: Raids }) {
  const { buildings, roads } = useGame(s => s.goron)
  const routes = useMemo(() => cartRoutes(useGame.getState().goron), [buildings, roads])
  const model = useMemo(cartModel, [])
  useEffect(() => () => { for (const g of Object.values(model)) g.dispose() }, [model])
  const group = useRef<Group>(null!), time = useRef(0)
  useFrame((_, dt) => {
    // The carts wait while everybody hides from an eruption or an attack.
    if (!underAttack(raids)) time.current += Math.min(dt, 0.1) * (1 - cover(raids.eruption.age))
    for (const [i, route] of routes.entries()) {
      const cart = group.current.children[i]
      if (!cart) continue
      const p = route.pose(time.current + i * 5.3)
      cart.position.set(p.x, p.y, p.z)
      cart.rotation.set(p.pitch, p.heading, 0, 'YXZ')
      const [, wheels, front, heap] = cart.children
      wheels.rotation.x = front.rotation.x = p.at / 0.2
      heap.visible = p.cargo > 0.02
      heap.scale.set(1, Math.max(0.01, p.cargo), 1)
      // Gates open for carts as well.
      if (p.moving && !underAttack(raids)) crowd.push({ x: p.x, y: p.y, z: p.z, activity: 'walk', heading: p.heading + (p.home ? Math.PI : 0) })
    }
  })
  return <group ref={group}>
    {routes.map(({ key, ore }) => <group key={key}>
      <mesh geometry={model.body} castShadow receiveShadow><surfaceMaterial vertexColors side={DoubleSide} /></mesh>
      {[-0.36, 0.36].map(z => <mesh key={z} geometry={model.wheels} position={[0, 0.2, z]} castShadow><surfaceMaterial kind="metal" vertexColors side={DoubleSide} /></mesh>)}
      <mesh geometry={ore === 'iron' ? model.iron : model.stone} position-y={0.62}><surfaceMaterial kind="rock" vertexColors flatShading side={DoubleSide} /></mesh>
    </group>)}
  </group>
}
