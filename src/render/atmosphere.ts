import { ShaderChunk } from 'three'
import { sunGLSL } from './shared'

// Replace the fog chunks once, before any program compiles. Every built-in
// material then receives the same aerial perspective, whichever file owns it.
ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogRay;
#endif`
ShaderChunk.fog_vertex = `
#ifdef USE_FOG
  vFogDepth = -mvPosition.z;
  vFogRay = mvPosition.xyz * mat3(viewMatrix);
#endif`
ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
  varying float vFogDepth;
  varying vec3 vFogRay;
  // Haze is brighter and warmer when looking towards the sun.
  vec3 aerialColor() {
    ${sunGLSL}
    float glow = max(dot(normalize(vFogRay), SUN), 0.);
    return fogColor * (1. + vec3(1.05, .62, .22) * glow * glow * .55);
  }
  float aerialDensity() {
    // Mist pools in the valleys and thins with altitude.
    float high = clamp((cameraPosition.y + vFogRay.y) / 46., 0., 1.);
    float amount = smoothstep(fogNear, fogFar, vFogDepth);
    return amount * mix(.95, .72, high);
  }
#endif`
ShaderChunk.fog_fragment = `
#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, aerialColor(), aerialDensity());
#endif`
