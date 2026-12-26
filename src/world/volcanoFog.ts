import type { Material } from 'three'
import { goron } from './field.ts'

type Shader = Parameters<Material['onBeforeCompile']>[0]

// Preserve the normal blue haze across the world. Near the mountain, let
// the last few percent of the foothill silhouettes show through the fog.
export function foothillFog(shader: Shader, far = 236) {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <fog_vertex>',
    `#include <fog_vertex>
    #ifdef USE_FOG
      vec4 point = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        point = instanceMatrix * point;
      #endif
      vec2 offsetFromTown = (modelMatrix * point).xz - vec2(${goron.x.toFixed(1)}, ${goron.z.toFixed(1)});
      float valley = smoothstep(38., 110., length(offsetFromTown));
      vFogDepth = min(vFogDepth, ${far.toFixed(1)} * mix(.81, 1., valley));
    #endif`,
  )
}

// The city fills a recess in the cone. Both surfaces need the same haze
// at every distance, fading into the surrounding terrain at the foot.
export function volcanoFog(shader: Shader) {
  shader.vertexShader = 'varying vec2 mountainXY;\n' + shader.vertexShader.replace(
    '#include <fog_vertex>',
    `#include <fog_vertex>
    vec4 mountainPoint = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
      mountainPoint = instanceMatrix * mountainPoint;
    #endif
    mountainXY = (modelMatrix * mountainPoint).xy;`,
  )
  shader.fragmentShader = 'varying vec2 mountainXY;\n' + shader.fragmentShader.replace(
    '#include <fog_fragment>',
    `#ifdef USE_FOG
      float valleyFog = min(.90, smoothstep(fogNear, fogFar, vFogDepth));
      float summitFog = smoothstep(0., 228., vFogDepth);
      float slope = smoothstep(2., 28., mountainXY.y);
      float distant = smoothstep(155., 325., vFogDepth);
      #ifdef LAVA_GLOW
        // The crater shares its mesh with the unfogged beacon to the west.
        float haze = step(0., mountainXY.x) * mix(valleyFog, mix(.36, .72, distant) * summitFog, slope);
      #else
        float haze = mix(valleyFog, mix(.68, .84, distant) * summitFog, slope);
      #endif
      gl_FragColor.rgb = mix(gl_FragColor.rgb, aerialColor(), haze);
    #endif`,
  )
}

export function lavaFog(shader: Shader) {
  volcanoFog(shader)
  shader.fragmentShader = '#define LAVA_GLOW\n' + shader.fragmentShader
}
