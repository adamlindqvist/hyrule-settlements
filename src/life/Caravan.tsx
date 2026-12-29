import { SurfaceMaterial } from '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, MeshBasicMaterial, type Group, type Mesh } from 'three'
import { caravanModels } from './caravanModels'
import { ActorLod, uniformFade } from './actorLod'
import type { caravanRoute } from './caravanRoute'
import type { advanceGate } from './gates'

type Route = NonNullable<ReturnType<typeof caravanRoute>>
type Visitors = Parameters<typeof advanceGate>[3]

export function Caravan({ route, visitors }: { route: Route; visitors: Visitors }) {
  const model = useMemo(caravanModels, [])
  const paint = useMemo(() => new SurfaceMaterial({ kind: 'craft', vertexColors: true, side: DoubleSide }), [])
  const traders = useMemo(() => [0, 1].map(() => [model.distant, model.body].map(geometry => {
    const weight = { value: 0 }
    const material = new SurfaceMaterial({ kind: 'craft', vertexColors: true, side: DoubleSide, onBeforeCompile: uniformFade(weight) })
    return { geometry, material, weight }
  })), [model])
  // The sun's cached shadow map would leave silhouettes behind on the bridge.
  const shade = useMemo(() => new MeshBasicMaterial({
    color: '#20243c', vertexColors: true, transparent: true, opacity: 0.48, depthWrite: false,
  }), [])
  useEffect(() => () => {
    for (const geo of Object.values(model)) geo.dispose()
    for (const levels of traders) for (const level of levels) level.material.dispose()
    paint.dispose()
    shade.dispose()
  }, [model, paint, shade, traders])
  const carts = useRef<Group>(null!)
  const wheels = useRef<Mesh[]>([]), legs = useRef<Mesh[]>([]), cargo = useRef<Mesh[]>([])
  const merchants = useRef<Group[]>([]), arms = useRef<Mesh[]>([])
  const bodies = useRef<Group[]>([])
  const lod = useMemo(() => new ActorLod(), [])
  const merchantShadows = useRef<Mesh[]>([])
  const elapsed = useRef(4.85)
  // VillageLife clears the visitor list at -1. Add the carts before doors animate at 0.
  useFrame(({ camera, size }, dt) => {
    lod.setView(camera.projectionMatrix, camera.matrixWorldInverse, size.height, dt)
    elapsed.current += dt
    carts.current.children.forEach((cart, i) => {
      const p = route.pose(elapsed.current, i)
      cart.position.set(p.x, p.y, p.z)
      cart.rotation.set(p.pitch, p.heading, 0, 'YXZ')
      const activity = p.moving ? 'walk' : 'rest'
      visitors.push({ x: p.x, y: p.y, z: p.z, heading: p.heading + (p.homeward ? Math.PI : 0), activity })
      const m = p.merchant
      // Follow the merchant around the wagon without bobbing with each step.
      merchantShadows.current[i].position.set(m.x, 0.016, m.z)
      merchants.current[i].position.set(m.x, 0.035 * Math.abs(m.beat), m.z)
      merchants.current[i].rotation.y = m.heading
      cart.updateMatrixWorld()
      const world = bodies.current[i].matrixWorld.elements
      const fade = lod.detail(cart, world[12], world[13]+.27, world[14], 1.78)
      const [far, near] = traders[i]
      near.weight.value = fade
      far.weight.value = fade - 1
      near.material.visible = fade > 0
      far.material.visible = fade < 1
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
          <mesh geometry={model.shadow} material={shade} position-y={0.016} scale={[1.07, 1, 1.24]} />
          <mesh geometry={model.shadow} material={shade} scale={[0.5, 1, 0.52]}
            ref={m => { if (m) merchantShadows.current[i] = m }} />
          <mesh geometry={model.wagon} material={paint} />
          <group ref={g => { if (g) merchants.current[i] = g }}>
            <group ref={m => { if (m) bodies.current[i] = m }} position={[0, 0.62, 0]} rotation-x={0.12}>
              {traders[i].map(({ geometry, material }) => (
                <mesh key={geometry.uuid} geometry={geometry} material={material} />
              ))}
            </group>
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
