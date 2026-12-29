import { glow } from '../render/glow'
import '../render/SurfaceMaterial'
import { ZoraPlatforms } from '../build/ZoraPlatforms'
import { ZoraLife } from '../life/ZoraLife'
import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { DoubleSide, type Mesh } from 'three'
import { zora } from './field'
import type { zoraModel } from './zoraModel'
import type { zoraLake } from './zoraLake'

export type Domain = ReturnType<typeof zoraModel> & ReturnType<typeof zoraLake>

export function ZoraDomain({ model }: { model: Domain | ReturnType<typeof zoraModel> }) {
  const city = 'cliffs' in model
  const ripples = useRef<Mesh>(null!)
  const time = useRef({ value: 0 })
  useEffect(() => () => {
    for (const part of Object.values(model)) part.dispose()
  }, [model])
  useFrame(({ clock }) => {
    const t = time.current.value = clock.elapsedTime
    if (ripples.current) ripples.current.position.set(0.24 * Math.sin(t * 0.8), 0, 0.25 * Math.sin(t * 0.53))
  })
  return (
    <group position={[zora.x, 0, zora.z]} rotation-y={-Math.PI / 2}>
      <ZoraLife visitorsOnly={!city} />
      {city && <ZoraPlatforms />}
      {city ? <>
        <mesh geometry={model.cliffs} castShadow receiveShadow>
          <surfaceMaterial kind="natural" vertexColors side={DoubleSide} />
        </mesh>
        <mesh geometry={model.water} receiveShadow>
          <surfaceMaterial kind="water" vertexColors />
        </mesh>
        <mesh geometry={model.crystals}>
          <meshBasicMaterial vertexColors color={glow.crystal} side={DoubleSide} />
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
      </> : (
        <mesh position={[0, 0, -22]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[62, 64]} />
          <surfaceMaterial kind="water" color="#24aec9" />
        </mesh>
      )}
      <mesh geometry={model.city} castShadow receiveShadow>
        <surfaceMaterial polish={0.55} vertexColors side={DoubleSide} />
      </mesh>
      <mesh geometry={model.lights}>
        <meshBasicMaterial vertexColors color={glow.crystal} side={DoubleSide} />
      </mesh>
    </group>
  )
}
