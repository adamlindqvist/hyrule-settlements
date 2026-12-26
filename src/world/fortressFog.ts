import type { Material } from 'three'

type Shader = Parameters<Material['onBeforeCompile']>[0]

// Keep the castle readable from the village. Its dark stone would otherwise
// fade into the same haze as the ridges behind it.
const thinner = (amount: number) => (shader: Shader) => {
  shader.uniforms.castleHaze = { value: amount }
  shader.fragmentShader = 'uniform float castleHaze;\n' + shader.fragmentShader.replace(
    '#include <fog_fragment>',
    `#ifdef USE_FOG
      gl_FragColor.rgb = mix(gl_FragColor.rgb, aerialColor(), aerialDensity() * castleHaze);
    #endif`,
  )
}
export const wallFog = thinner(0.62), rockFog = thinner(0.8)
