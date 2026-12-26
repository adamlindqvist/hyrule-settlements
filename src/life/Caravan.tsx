import { SurfaceMaterial } from '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, type Group, type Mesh } from 'three'
import { caravanModels } from './caravanModels'
import type { caravanRoute } from './caravanRoute'
import type { advanceGate } from './gates'

type Route = NonNullable<ReturnType<typeof caravanRoute>>
type Visitors = Parameters<typeof advanceGate>[3]

export function Caravan({ route, visitors }: { route: Route; visitors: Visitors }) {
  const model = useMemo(caravanModels, [])
  const paint = useMemo(() => new SurfaceMaterial({ kind: 'craft', vertexColors: true, side: DoubleSide }), [])
  useEffect(() => () => {
    for (const geo of Object.values(model)) geo.dispose()
    paint.dispose()
  }, [model, paint])
  const carts = useRef<Group>(null!)
  const wheels = useRef<Mesh[]>([]), legs = useRef<Mesh[]>([]), cargo = useRef<Mesh[]>([])
  const merchants = useRef<Group[]>([]), arms = useRef<Mesh[]>([])
  const elapsed = useRef(4.85)
  // VillageLife clears the visitor list at -1. Add the carts before doors animate at 0.
  useFrame((_, dt) => {
    elapsed.current += dt
    carts.current.children.forEach((cart, i) => {
      const p = route.pose(elapsed.current, i)
      cart.position.set(p.x, p.y, p.z)
      cart.rotation.set(p.pitch, p.heading, 0, 'YXZ')
      const activity = p.moving ? 'walk' : 'rest'
      visitors.push({ x: p.x, y: p.y, z: p.z, heading: p.heading + (p.homeward ? Math.PI : 0), activity })
      const m = p.merchant
      merchants.current[i].position.set(m.x, 0.035 * Math.abs(m.beat), m.z)
      merchants.current[i].rotation.y = m.heading
      for (let j = 0; j < 2; j++) {
        const k = 2 * i + j
        wheels.current[k].rotation.x = p.stride / 0.43
        const step = (j ? 1 : -1) * 0.56 * m.beat
        legs.current[k].rotation.x = step
        arms.current[k].rotation.x = -1.08 * m.grip - step * (1 - m.grip)
        cargo.current[k].visible = p.wood === (j === 1)
        cargo.current[k].scale.setScalar(p.load)
      }
    })
  }, -0.5)
  return (
    <group ref={carts}>
      {(['fish', 'crystals'] as const).map((load, i) => (
        <group key={load}>
          <mesh geometry={model.wagon} material={paint} castShadow />
          <group ref={g => { if (g) merchants.current[i] = g }}>
            <mesh geometry={model.body} material={paint} position={[0, 0.62, 0]} rotation-x={0.12} castShadow />
            {[-1, 1].map((s, j) => (
              <group key={s}>
                <mesh geometry={model.leg} material={paint} position={[s * 0.116, 0.62, 0]}
                  ref={m => { if (m) legs.current[2 * i + j] = m }} />
                <mesh geometry={model.arm} material={paint} position={[s * 0.27, 1.03, 0.05]}
                  ref={m => { if (m) arms.current[2 * i + j] = m }} />
              </group>
            ))}
          </group>
          {[-1, 1].map((s, j) => (
            <group key={s}>
              <mesh geometry={model.wheel} material={paint} position={[s * 0.73, 0.43, 0]}
                ref={m => { if (m) wheels.current[2 * i + j] = m }} />
              <mesh geometry={j ? model.timber : model[load]} material={paint}
                position={[0, 0.61, 0]} ref={m => { if (m) cargo.current[2 * i + j] = m }} />
            </group>
          ))}
        </group>
      ))}
    </group>
  )
}
