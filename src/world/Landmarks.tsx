import { useEffect } from 'react'
import { DoubleSide } from 'three'
import type { landscapeArt } from './landscapeGeometry'
import { VolcanoSmoke } from './VolcanoSmoke'
import { foothillFog, lavaFog, volcanoFog } from './volcanoFog'

export function Landmarks({ stone, glow, volcano }: ReturnType<typeof landscapeArt>) {
  useEffect(
    () => () => {
      stone.dispose()
      glow.dispose()
      volcano.dispose()
    },
    [stone, glow, volcano],
  )
  return (
    <>
      <mesh geometry={stone}>
        <meshLambertMaterial
          vertexColors
          flatShading
          side={DoubleSide}
          onBeforeCompile={(shader) => {
            foothillFog(shader, 268)
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <fog_fragment>',
              'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(0., 268., vFogDepth));',
            )
          }}
        />
      </mesh>
      <mesh geometry={volcano}>
        <meshLambertMaterial
          vertexColors
          flatShading
          side={DoubleSide}
          onBeforeCompile={volcanoFog}
        />
      </mesh>
      <VolcanoSmoke />
      <mesh geometry={glow}>
        <meshBasicMaterial vertexColors side={DoubleSide} onBeforeCompile={lavaFog} />
      </mesh>
    </>
  )
}
