import '../render/SurfaceMaterial'
import { useEffect } from 'react'
import { DoubleSide } from 'three'
import type { landscapeArt } from './landscapeGeometry'
import { glow } from '../render/glow'
import { VolcanoSmoke } from './VolcanoSmoke'
import { foothillFog, lavaFog, volcanoFog } from './volcanoFog'

export function Landmarks({ stone, glow: light, volcano }: ReturnType<typeof landscapeArt>) {
  useEffect(
    () => () => {
      stone.dispose()
      light.dispose()
      volcano.dispose()
    },
    [stone, light, volcano],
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
      <VolcanoSmoke />
      <mesh geometry={light}>
        <meshBasicMaterial vertexColors color={glow.lava} side={DoubleSide} onBeforeCompile={lavaFog} />
      </mesh>
    </>
  )
}
