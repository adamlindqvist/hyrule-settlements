import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, type Group, type Mesh, MeshLambertMaterial } from 'three'
import { lerp, lookout, smooth } from '../world/field'
import { flightDuration, repairDuration, warningDuration, type Raids } from './raids'
import { raiderTypes } from './waves'
import { ganondorfModel } from './ganondorfModel'

export function Ganondorf({ raids }: { raids: Raids }) {
  const model = useMemo(ganondorfModel, [])
  const paint = useMemo(() => new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), [])
  const root = useRef<Group>(null!)
  const shadow = useRef<Mesh>(null!)
  const legs = useRef<Group>(null!)
  const chest = useRef<Group>(null!)
  const head = useRef<Mesh>(null!)
  const left = useRef<Mesh>(null!)
  const right = useRef<Mesh>(null!)
  useEffect(
    () => () => {
      for (const part of Object.values(model)) part.dispose()
      paint.dispose()
    },
    [model, paint],
  )
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const boss = raids.boss
    const from = raids.flight
    const travel = smooth(0, flightDuration, repairDuration - raids.remaining)
    const flying = from && travel < 1
    const figure = root.current
    if (flying) {
      figure.position.set(
        lerp(from.x, lookout.x, travel),
        lerp(from.y, lookout.y, travel) + Math.sin(travel * Math.PI) * 19,
        lerp(from.z, lookout.z, travel),
      )
      figure.rotation.y = Math.atan2(lookout.x - from.x, lookout.z - from.z)
    } else {
      const p = boss ?? lookout
      figure.position.set(p.x, p.y, p.z)
      figure.rotation.y = boss?.heading ?? Math.PI / 2
    }
    shadow.current.visible = !flying
    const breath = Math.sin(t * 2.4)
    const stride = boss?.walking ? Math.sin(boss.stride * 4.1) : 0
    const cast = boss ? Math.sin((Math.PI * boss.swing) / 0.32) : 0
    const signal =
      !boss && raids.phase === 'warning' ? smooth(0, 0.6, Math.min(warningDuration - raids.remaining, raids.remaining)) : 0
    chest.current.position.y = 0.69 + 0.009 * breath + 0.032 * Math.abs(stride)
    chest.current.rotation.x = 0.056 + 0.015 * breath + 0.095 * cast
    head.current.rotation.y = boss || flying ? 0 : Math.sin(t * 0.77) * 0.28
    left.current.rotation.x = -0.15 + 0.04 * breath + stride * 0.4 - cast
    right.current.rotation.x = -0.15 + 0.04 * breath - stride * 0.4 - cast * 1.68 - signal * 2
    right.current.rotation.z = flying ? 1.1 : 0.16
    left.current.rotation.z = -right.current.rotation.z
    legs.current.children[0].rotation.x = -stride * 0.5
    legs.current.children[1].rotation.x = stride * 0.5
  })
  return (
    <group ref={root} scale={raiderTypes.ganondorf.scale}>
      <group ref={chest} position-y={0.69}>
        <mesh geometry={model.torso} material={paint} receiveShadow />
        <mesh ref={head} geometry={model.head} material={paint} position={[0, 0.765, 0.074]} receiveShadow />
        {[-1, 1].map((s) => (
          <mesh
            key={s}
            ref={s < 0 ? left : right}
            geometry={model.arm}
            material={paint}
            position={[s * 0.398, 0.471, 0]}
            rotation-z={s * 0.16}
            receiveShadow
          />
        ))}
      </group>
      <group ref={legs}>
        {[-1, 1].map((s) => (
          <mesh
            key={s}
            geometry={model.leg}
            material={paint}
            position={[s * 0.151, 0.69, 0]}
            rotation={[0, s * 0.17, s * 0.097]}
            receiveShadow
          />
        ))}
      </group>
      <mesh ref={shadow} position-y={0.014} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.47, 16]} />
        <meshBasicMaterial color="#24151c" transparent opacity={0.33} depthWrite={false} />
      </mesh>
    </group>
  )
}
