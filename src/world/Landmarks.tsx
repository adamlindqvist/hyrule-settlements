import { useEffect } from 'react'
import { DoubleSide } from 'three'
import type { landscapeArt } from './landscapeGeometry'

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
          onBeforeCompile={(shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <fog_fragment>',
              'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, .68*smoothstep(0., 228., vFogDepth));',
            )
          }}
        />
      </mesh>
      <mesh geometry={glow}>
        <meshBasicMaterial vertexColors fog={false} side={DoubleSide} />
      </mesh>
    </>
  )
}
