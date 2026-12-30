type Shader = { fragmentShader: string }

// Let distant landmarks and mountains stay visible through the haze.
export function farHaze(shader: Shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>',
    '#ifdef USE_FOG\ngl_FragColor.rgb = mix(gl_FragColor.rgb, aerialColor(), .74 * smoothstep(30., 520., vFogDepth));\n#endif')
}

// Neighbouring maps are much farther away than the scaled scenery suggests.
// Pool mist at the foot of the hills and let the skyline retain more contrast.
export function travelHaze(shader: Shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', `
    #ifdef USE_FOG
      float altitude = cameraPosition.y + vFogRay.y;
      float lowMist = 1. - smoothstep(2., 26., altitude);
      float distanceFade = smoothstep(65., 350., length(vFogRay));
      float haze = .43 + .32 * distanceFade + .19 * lowMist;
      vec3 paint = min(gl_FragColor.rgb, vec3(1.));
      float grey = dot(paint, vec3(.2126, .7152, .0722));
      gl_FragColor.rgb = mix(mix(paint, vec3(grey), .22), aerialColor(), haze);
    #endif`)
}
