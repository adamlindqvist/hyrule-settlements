import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { DoubleSide } from 'three'
import { eruptionDuration, heat, type Eruption } from '../life/eruption'
import { smooth } from './field'
import { magmaGLSL } from './lava'
import { EruptionEffects } from './EruptionEffects'
import type { landscapeArt } from './landscapeGeometry'
import { glow } from '../render/glow'
import { VolcanoSmoke } from './VolcanoSmoke'
import { foothillFog, lavaFog, volcanoFog } from './volcanoFog'

type Props = ReturnType<typeof landscapeArt> & { eruption: Eruption }
export function Landmarks({ stone, glow: light, volcano, flood, eruption }: Props) {
  const lava = useRef({ heat: { value: 0 }, front: { value: -1 }, crust: { value: 0 }, flowTime: { value: 0 } })
  useFrame(({ clock }) => {
    const { age, active } = eruption, { current } = lava
    current.heat.value = heat(age) * (1 + 0.22 * Math.sin(clock.elapsedTime * 3.4))
    current.flowTime.value = clock.elapsedTime
    // The front races down the slope, then the lava crusts over and sinks.
    current.front.value = active ? 62 * smooth(9.8, 23, age) - 1 : -1
    current.crust.value = smooth(28, eruptionDuration - 1, age)
  })
  useEffect(
    () => () => {
      stone.dispose()
      light.dispose()
      volcano.dispose()
      flood.dispose()
    },
    [stone, light, volcano, flood],
  )
  return (
    <>
      <mesh geometry={stone}>
        <surfaceMaterial
          kind="rock"
          vertexColors
          flatShading
          side={DoubleSide}
          onBeforeCompile={(shader) => {
            foothillFog(shader, 268)
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <fog_fragment>',
              'gl_FragColor.rgb = mix(gl_FragColor.rgb, aerialColor(), smoothstep(0., 268., vFogDepth) * .94);',
            )
          }}
        />
      </mesh>
      <mesh geometry={volcano}>
        <surfaceMaterial
          kind="rock"
          vertexColors
          flatShading
          side={DoubleSide}
          onBeforeCompile={volcanoFog}
        />
      </mesh>
      <VolcanoSmoke eruption={eruption} />
      <EruptionEffects eruption={eruption} />
      <mesh geometry={light}>
        <meshBasicMaterial
          vertexColors
          color={glow.lava}
          side={DoubleSide}
          onBeforeCompile={(shader) => {
            lavaFog(shader)
            shader.uniforms.heat = lava.current.heat
            // The beacon to the west shares this mesh, and stays as it is.
            shader.fragmentShader = 'uniform float heat;\n' + shader.fragmentShader.replace(
              '#include <color_fragment>',
              '#include <color_fragment>\ndiffuseColor.rgb *= 1. + 1.1 * heat * step(0., mountainXY.x);',
            )
          }}
        />
      </mesh>
      <mesh geometry={flood} raycast={() => null}>
        <meshBasicMaterial
          side={DoubleSide}
          onBeforeCompile={(shader) => {
            lavaFog(shader)
            Object.assign(shader.uniforms, lava.current)
            shader.vertexShader = 'attribute vec2 stream; varying vec2 vStream; uniform float front, crust;\n' +
              shader.vertexShader.replace('#include <begin_vertex>', `
                #include <begin_vertex>
                vStream = stream;
                transformed.y -= 1.1 * smoothstep(.82, 1., crust);
                // Fold the whole mesh away while the volcano rests.
                if (front < 0.) transformed = vec3(88., 0., -173.);
              `)
            shader.fragmentShader = 'varying vec2 vStream; uniform float front, crust, flowTime;\n' + magmaGLSL +
              shader.fragmentShader.replace('#include <color_fragment>', `
                float u = vStream.x, run = vStream.y;
                if (run > front - 2.6 * u * u) discard;
                vec3 molten = magma(vStream, flowTime) * (1. + .7 * smoothstep(3., 0., front - run));
                // Cool from the banks inwards, leaving a glowing seam.
                float shell = abs(u) + .16 * sin(run * 1.9) + .11 * sin(run * 4.3 + u * 6.);
                float cold = smoothstep(1.25 - 1.5 * crust, 1.45 - 1.5 * crust, shell);
                diffuseColor.rgb = mix(molten * (1. - .5 * crust), vec3(.045, .022, .028), cold);
              `)
          }}
        />
      </mesh>
    </>
  )
}
