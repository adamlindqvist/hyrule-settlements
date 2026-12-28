import { SurfaceMaterial } from '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ActorLod } from './actorLod'
import { AdditiveBlending, CylinderGeometry, DoubleSide, ShaderMaterial, type Group, type Mesh } from 'three'
import { shared } from '../render/shared'
import { bossMove, moveDuration, taps } from './castleFun'
import { lookout, smooth } from '../world/field'
import { crater, gesture } from './eruption'
import { warningDuration, type Raids } from './raids'
import { raiderTypes } from './waves'
import { capeLength, elbowY, ganondorfModel, stance } from './ganondorfModel'

const towardsCrater = Math.atan2(crater.x - lookout.x, crater.z - lookout.z)

// Cloth that lags behind his steps. The shoulders stay fixed.
function capeMaterial(flow: { value: number }) {
  return new SurfaceMaterial({
    kind: 'cloth', vertexColors: true, side: DoubleSide,
    onBeforeCompile: (shader) => {
      shader.uniforms.flow = flow
      shader.uniforms.seconds = shared.seconds
      shader.vertexShader = 'uniform float flow, seconds;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        float hang = clamp(-transformed.y / ${capeLength.toFixed(2)}, 0., 1.);
        float wave = sin(seconds * 2.1 - hang * 4. + transformed.x * 3.) + .5 * sin(seconds * 3.7 - hang * 6.);
        transformed.z -= hang * (.05 + .62 * flow + (.035 + .06 * flow) * wave);
        transformed.y += hang * hang * .34 * flow;
        #include <project_vertex>`)
    },
  })
}

// Violet wisps rise around him. They are drawn behind and in front alike.
function auraMaterial() {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    uniforms: { seconds: shared.seconds, lift: { value: 0 } },
    vertexShader: `
      varying vec2 at;
      varying float facing;
      uniform float lift;
      void main() {
        at = uv;
        vec3 plume = position;
        float tail = lift * (1. - uv.y) * (1. - uv.y);
        plume.y -= .55 * tail;
        plume.z -= 1.25 * tail;
        vec4 p = modelViewMatrix * vec4(plume, 1.);
        facing = abs(dot(normalize(p.xyz), normalize(normalMatrix * normal)));
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 at;
      varying float facing;
      uniform float seconds, lift;
      void main() {
        float a = at.x * 6.28319;
        float tongue = .5 + .5 * sin(a * 5. + seconds * 1.3 + 2. * sin(at.y * 5. - seconds * 2.6));
        tongue *= .6 + .4 * sin(a * 3. - seconds * .9);
        float power = tongue * pow(1. - at.y, 1.6) * smoothstep(0., .08, at.y) * smoothstep(0., .6, facing);
        gl_FragColor = vec4(vec3(.7, .14, 1.5), power * (.3 + .58 * lift));
      }`,
  })
}

export function Ganondorf({ raids }: { raids: Raids }) {
  const lod = useMemo(() => new ActorLod(), [])
  const models = useMemo(() => [ganondorfModel(false), ganondorfModel(true)], [])
  const [near, setNear] = useState(false)
  const model = models[Number(near)]
  const { flow, cloak, aura, wisps } = useMemo(() => {
    const flow = { value: 0 }
    return { flow, cloak: capeMaterial(flow), aura: auraMaterial(), wisps: new CylinderGeometry(0.5, 0.72, 1.7, 24, 1, true) }
  }, [])
  const wave = useRef<Mesh>(null!)
  const poke = useRef({ count: taps.boss, move: 0, at: -Infinity })
  const paint = useMemo(() => new SurfaceMaterial({ kind: 'cloth', roughness: .75, vertexColors: true, side: DoubleSide }), [])
  const root = useRef<Group>(null!)
  const airborne = useRef<Group>(null!)
  const walk = useRef(0)
  const legs = useRef<Group>(null!)
  const chest = useRef<Group>(null!)
  const head = useRef<Mesh>(null!)
  const left = useRef<Mesh>(null!)
  const right = useRef<Mesh>(null!)
  const elbow = useRef<Mesh>(null!)
  const raised = useRef(1)
  useEffect(
    () => () => {
      for (const level of models) for (const part of Object.values(level)) part.dispose()
      for (const part of [paint, cloak, aura, wisps]) part.dispose()
    },
    [models, paint, cloak, aura, wisps],
  )
  useFrame(({ clock, camera, size }, dt) => {
    const t = clock.elapsedTime
    const boss = raids.boss
    const runner = raids.returningBoss
    const actor = runner ?? boss
    const p = actor ?? lookout
    lod.setView(camera.projectionMatrix, camera.matrixWorldInverse, size.height)
    const scale = raiderTypes.ganondorf.scale
    const detailed = lod.detailed(root.current, p.x, p.y + scale, p.z, 1.83 * scale)
    if (near !== detailed) setNear(detailed)
    const figure = root.current
    figure.position.set(p.x, p.y, p.z)
    // He turns to the volcano and raises both arms to wake it.
    const spell = actor ? 0 : gesture(raids.eruption.age)
    // At home he answers a tap, one move at a time.
    const idle = !actor && !spell && raids.phase === 'quiet'
    if (poke.current.count !== taps.boss) {
      poke.current.count = taps.boss
      if (idle && t - poke.current.at > moveDuration) {
        poke.current.move++
        poke.current.at = t
      }
    }
    const age = t - poke.current.at
    const move = bossMove(idle ? poke.current.move : 0, age)
    // Two heavy steps, each sending a ring across the floor.
    const steps = move.stamp ? age * 1.25 : 0
    const step = steps % 1, foot = Math.floor(steps) % 2
    const lift = move.stamp * Math.sin(Math.PI * Math.min(1, step * 1.5))
    const laugh = move.laugh * Math.abs(Math.sin(t * 9))
    // Keep feet and cloak in a steady flying pose on the long approach.
    // Only the figure leaves the ground. Its shadow stays on the terrain.
    const glide = raids.flightLift
    aura.uniforms.lift.value = glide
    airborne.current.position.y = glide * (0.68 + 0.035 * Math.sin(t * 2.7))
    const turn = (actor?.heading ?? Math.PI / 2 + (towardsCrater - Math.PI / 2) * spell) + move.turn
    const delta = turn - figure.rotation.y
    if (actor || (idle && !move.turn)) {
      figure.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-9 * dt))
    } else figure.rotation.y = turn
    const ring = move.stamp && step > 0.66 ? (step - 0.66) / 0.34 : 0
    const landing = boss && raids.phase === 'warning' ? smooth(0, 0.45, 0.45 - raids.remaining) : 0
    wave.current.scale.setScalar(0.4 + 1.5 * ring + 1.8 * landing)
    ;(wave.current.material as unknown as { opacity: number }).opacity = 0.8 * move.stamp * Math.sin(Math.PI * ring) + 0.6 * Math.sin(Math.PI * landing)
    const breath = Math.sin(t * 2.4)
    const walking = boss?.walking && raids.phase === 'battle'
    walk.current += ((walking ? 1 : 0) - walk.current) * (1 - Math.exp(-12 * dt))
    const stride = boss ? walk.current * Math.sin(boss.stride * 2.1) : 0
    const cast = boss ? Math.sin((Math.PI * boss.swing) / 0.32) : 0
    const signal =
      !boss && raids.phase === 'warning' ? smooth(0, 0.6, Math.min(warningDuration - raids.remaining, raids.remaining)) : 0
    const speed = Math.max(glide, walk.current * 0.42)
    const billow = Math.max(speed, 0.75 * move.swirl, 0.4 * spell, 0.35 * cast)
    flow.value += (billow - flow.value) * (1 - Math.exp(-5 * Math.min(dt, 0.1)))
    chest.current.position.y = 0.79 + 0.009 * breath + 0.032 * Math.abs(stride) + 0.035 * laugh
    chest.current.rotation.x = 0.056 + 0.16 * glide + 0.015 * breath + 0.095 * cast - 0.16 * move.laugh
    head.current.rotation.y = actor ? 0 : Math.sin(t * 0.77) * 0.28 * (1 - spell)
    head.current.rotation.x = -0.14 * glide - 0.3 * spell - 0.34 * move.laugh + 0.06 * laugh
    left.current.rotation.x = -0.15 + 0.04 * breath + stride * 0.4 - cast - spell * 2.7 - 0.5 * move.swirl
    // At the gate he beckons with his free hand. Unfold it for the other gestures.
    const beckon = actor ? 0 : 1 - Math.max(signal, spell, move.swirl, move.laugh, move.stamp)
    raised.current += (beckon - raised.current) * (1 - Math.exp(-10 * dt))
    right.current.rotation.x = -0.15 + 0.04 * breath - stride * 0.4 - cast * 1.68 - signal * 2
      - spell * 2.7 - 1.1 * move.swirl - 1.84 * raised.current
    elbow.current.rotation.x = (-1.38 + 0.05 * breath) * raised.current
    elbow.current.rotation.y = 0.61 * raised.current
    left.current.rotation.z = -0.16 - 0.35 * glide - 0.75 * move.swirl - 0.42 * move.laugh
    right.current.rotation.z = 0.16 + 0.28 * glide + 0.75 * move.swirl + 0.3 * move.laugh + 0.68 * raised.current
    legs.current.children[0].rotation.x = 0.42 * glide - stride * 0.41 - (foot ? 0 : 0.95 * lift)
    legs.current.children[1].rotation.x = 0.12 * glide + stride * 0.41 - (foot ? 0.95 * lift : 0)
  })
  return (
    <group ref={root} rotation-y={Math.PI / 2} scale={raiderTypes.ganondorf.scale}>
      <group ref={airborne}>
        <group ref={chest} position-y={0.79}>
          <mesh geometry={model.torso} material={paint} receiveShadow />
          <mesh geometry={model.cape} material={cloak} position={[0, 0.56, -0.135]} receiveShadow />
          <mesh ref={head} geometry={model.head} material={paint} position={[0, 0.795, 0.066]} receiveShadow />
          {[-1, 1].map((s) => (
            <mesh
              key={s}
              ref={s < 0 ? left : right}
              geometry={model.sleeve}
              material={paint}
              position={[s * 0.424, 0.476, 0]}
              rotation-z={s * 0.16}
              receiveShadow
            >
              {s > 0 ? (
                <mesh ref={elbow} geometry={model.hand} position-y={elbowY} material={paint} receiveShadow />
              ) : (
                <mesh geometry={model.fist} position-y={elbowY} material={paint} receiveShadow>
                  <group position={[0, -0.35, 0.04]} rotation-x={0.42}>
                    <mesh geometry={model.hilt} material={paint} />
                    <mesh geometry={model.blade}>
                      <meshBasicMaterial color={[2, 1.5, 2.6]} vertexColors side={DoubleSide} fog={false} />
                    </mesh>
                  </group>
                </mesh>
              )}
            </mesh>
          ))}
        </group>
        <group ref={legs}>
          {[-1, 1].map((s) => (
            <mesh
              key={s}
              geometry={model.leg}
              material={paint}
              position={[s * 0.157, 0.79, 0]}
              scale-x={s}
              rotation={[0, s * 0.17, s * stance]}
              receiveShadow
            />
          ))}
        </group>
        <mesh geometry={wisps} material={aura} position-y={0.86} raycast={() => null} />
      </group>
      <mesh ref={wave} position-y={0.03} rotation-x={-Math.PI / 2} raycast={() => null}>
        <ringGeometry args={[0.82, 1, 40]} />
        <meshBasicMaterial color={[1.3, 0.4, 2.4]} transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh position-y={0.014} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.47, 16]} />
        <meshBasicMaterial color="#24151c" transparent opacity={0.33} depthWrite={false} />
      </mesh>
    </group>
  )
}
