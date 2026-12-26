import { SurfaceMaterial } from '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, type Group, type Mesh, } from 'three'
import { lookout, smooth } from '../world/field'
import { crater, gesture } from './eruption'
import { warningDuration, type Raids } from './raids'
import { raiderTypes } from './waves'
import { ganondorfModel } from './ganondorfModel'

const towardsCrater = Math.atan2(crater.x - lookout.x, crater.z - lookout.z)

export function Ganondorf({ raids }: { raids: Raids }) {
  const model = useMemo(ganondorfModel, [])
  const paint = useMemo(() => new SurfaceMaterial({ kind: 'cloth', vertexColors: true, side: DoubleSide }), [])
  const root = useRef<Group>(null!)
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
    const runner = raids.returningBoss
    const actor = runner ?? boss
    const p = actor ?? lookout
    const figure = root.current
    figure.position.set(p.x, p.y, p.z)
    // He turns to the volcano and raises both arms to wake it.
    const spell = actor ? 0 : gesture(raids.eruption.age)
    figure.rotation.y = actor?.heading ?? Math.PI / 2 + (towardsCrater - Math.PI / 2) * spell
    const breath = Math.sin(t * 2.4)
    const stride = runner ? 1.55 * Math.sin(runner.stride * 2.1) : boss?.walking ? Math.sin(boss.stride * 4.1) : 0
    const cast = boss ? Math.sin((Math.PI * boss.swing) / 0.32) : 0
    const signal =
      !boss && raids.phase === 'warning' ? smooth(0, 0.6, Math.min(warningDuration - raids.remaining, raids.remaining)) : 0
    chest.current.position.y = 0.69 + 0.009 * breath + 0.032 * Math.abs(stride)
    chest.current.rotation.x = (runner ? 0.27 : 0.056) + 0.015 * breath + 0.095 * cast
    head.current.rotation.y = actor ? 0 : Math.sin(t * 0.77) * 0.28 * (1 - spell)
    head.current.rotation.x = -0.3 * spell
    left.current.rotation.x = -0.15 + 0.04 * breath + stride * 0.4 - cast - spell * 2.7
    right.current.rotation.x = -0.15 + 0.04 * breath - stride * 0.4 - cast * 1.68 - signal * 2 - spell * 2.7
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
      <mesh position-y={0.014} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.47, 16]} />
        <meshBasicMaterial color="#24151c" transparent opacity={0.33} depthWrite={false} />
      </mesh>
    </group>
  )
}
