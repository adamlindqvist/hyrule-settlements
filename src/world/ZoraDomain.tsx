import { glow } from '../render/glow'
import '../render/SurfaceMaterial'
import { ZoraPlatforms } from '../build/ZoraPlatforms'
import { target } from '../save'
import { ZoraLife } from '../life/ZoraLife'
import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { DoubleSide, type Group, type Mesh } from 'three'
import { useGame } from '../store'
import { basinDistance, smooth, zora, zoraBasin } from './field'
import { crossingHeight, gapEnd, stones, stoneLength, type zoraModel } from './zoraModel'
import type { zoraLake } from './zoraLake'

export type Domain = ReturnType<typeof zoraModel> & ReturnType<typeof zoraLake>

export function ZoraDomain({ model }: { model: Domain }) {
  const unlocked = useGame(s => !!s.world.zoraBridge)
  const broken = useGame(s => !!s.world.zoraBridgeBroken)
  const hits = useGame(s => s.raidStatus?.bridgeHits ?? 0)
  const restored = unlocked && !broken
  const elapsed = useRef(restored ? 6 : 0)
  const wave = useRef({ value: restored ? 90 : -1 })
  const blocks = useRef<Group>(null!)
  const [ready, setReady] = useState(restored)
  const ripples = useRef<Mesh>(null!)
  const time = useRef({ value: 0 })
  useEffect(() => () => {
    for (const part of Object.values(model)) part.dispose()
  }, [model])
  useFrame(({ clock }, dt) => {
    if (!restored) {
      elapsed.current = 0
      wave.current.value = -1
      if (ready) setReady(false)
    } else if (elapsed.current < 6) {
      elapsed.current += Math.min(dt, 0.1)
      wave.current.value = elapsed.current * 16
      blocks.current.children.forEach((stone, i) => {
        const rise = smooth(0, 0.84, elapsed.current - i * 0.37)
        stone.position.y = (crossingHeight(stone.position.z) + 1) * rise - 1
        stone.rotation.z = (i % 2 ? 0.17 : -0.17) * (1 - rise)
      })
      if (!ready && elapsed.current > 2.8) setReady(true)
    }
    const game = useGame.getState()
    const nearby = unlocked && basinDistance(target.x, target.z) < zoraBasin.radius
    if (nearby !== game.inZora) {
      if (!nearby && (game.action.mode === 'zora' || (game.action.mode === 'explore' && game.action.zora))) game.cancel()
      useGame.setState({ inZora: nearby, ...(nearby && { paletteOpen: false }) })
    }
    const t = time.current.value = clock.elapsedTime
    ripples.current.position.set(0.24 * Math.sin(t * 0.8), 0, 0.25 * Math.sin(t * 0.53))
  })
  return (
    <group position={[zora.x, 0, zora.z]} rotation-y={-Math.PI / 2}>
      <ZoraLife connected={restored && ready} />
      {unlocked && <ZoraPlatforms />}
      {restored ? (
        <group ref={blocks}>
          {Array.from({ length: stones }, (_, i) => {
            const z = gapEnd - (i + 0.5) * stoneLength
            return (
              <mesh key={i} position={[0, crossingHeight(z), z]} geometry={model.block} receiveShadow>
                <surfaceMaterial polish={0.55} vertexColors side={DoubleSide}
                  emissive={Math.abs(z - 31) < hits * stoneLength ? '#ae2915' : 'black'} />
              </mesh>
            )
          })}
        </group>
      ) : (
        <>
          <mesh geometry={model.ruins} receiveShadow>
            <surfaceMaterial polish={0.55} vertexColors side={DoubleSide} />
          </mesh>
          <mesh name="zora-bridge" position={[0, 2.7, 34]}>
            <boxGeometry args={[4.7, 5.6, 19.9]} />
            <meshBasicMaterial visible={false} />
          </mesh>
        </>
      )}
      <mesh geometry={model.cliffs} castShadow receiveShadow>
        <surfaceMaterial kind="natural" vertexColors side={DoubleSide} />
      </mesh>
      <mesh geometry={model.water} receiveShadow>
        <surfaceMaterial kind="water" vertexColors />
      </mesh>
      <mesh ref={ripples} geometry={model.ripples}>
        <meshBasicMaterial vertexColors transparent opacity={0.4} depthWrite={false} />
      </mesh>
      <mesh geometry={model.falls}>
        <meshBasicMaterial vertexColors color={glow.cascade} side={DoubleSide} onBeforeCompile={shader => {
          shader.uniforms.seconds = time.current
          shader.vertexShader = 'varying vec3 cascade;\n' + shader.vertexShader.replace(
            '#include <begin_vertex>', '#include <begin_vertex>\ncascade = position;',
          )
          shader.fragmentShader = 'varying vec3 cascade; uniform float seconds;\n' + shader.fragmentShader.replace(
            '#include <color_fragment>', `
            #include <color_fragment>
            float lane = floor(atan(cascade.x, cascade.z) * 112.);
            float seed = fract(sin(lane * 34.21) * 128.7);
            float phase = cascade.y * .76 + seconds * (5. + 2. * seed) + seed * 31.;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), smoothstep(.58, 1., sin(phase)) * .64);
            `,
          )
        }} />
      </mesh>
      <mesh geometry={model.city} castShadow receiveShadow>
        <surfaceMaterial polish={0.55} vertexColors side={DoubleSide} />
      </mesh>
      <mesh geometry={model.lights}>
        <meshBasicMaterial vertexColors color={glow.crystal} side={DoubleSide} onBeforeCompile={shader => {
          shader.uniforms.wave = wave.current
          shader.vertexShader = 'varying float fromGate;\n' + shader.vertexShader.replace(
            '#include <begin_vertex>', '#include <begin_vertex>\nfromGate = distance(position.xz, vec2(0., 44.));',
          )
          shader.fragmentShader = 'varying float fromGate; uniform float wave;\n' + shader.fragmentShader.replace(
            '#include <color_fragment>', `
            #include <color_fragment>
            float front = wave - fromGate;
            if (fromGate < 20. && front < 0.) diffuseColor.rgb *= .18;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .94, .6), 1. - smoothstep(0., 6., abs(front)));
            `,
          )
        }} />
      </mesh>
    </group>
  )
}
