import './atmosphere'
import { extend, type ThreeElement } from '@react-three/fiber'
import { MeshStandardMaterial, type MeshStandardMaterialParameters, type WebGLProgramParametersWithUniforms } from 'three'
import { cloudShadowGLSL, layer, noiseLayer, shared, sunGLSL, waterGLSL } from './shared'
import { kinds, type SurfaceKind } from './surfaceData'

type Patch = (shader: WebGLProgramParametersWithUniforms) => void
type Parameters = MeshStandardMaterialParameters & { kind?: SurfaceKind | Guess; polish?: number; onBeforeCompile?: Patch }

// Models with mixed materials are classified by paint. The guess decides what
// saturated colours become: painted buildings, natural rock or fabric.
const guesses = ['auto', 'natural', 'craft'] as const
type Guess = (typeof guesses)[number]

// Texture repeats per world unit, in the order of `kinds`.
const scales = [0.31, 0.42, 0.5, 0.36, 0.52, 0.7, 0.46, 1.4, 0.105, 0.2, 0.1, 0.3, 0.22]
const relief = [0.75, 0.9, 0.85, 0.8, 1, 0.5, 1.05, 0.6, 1.1, 0, 0, 0.8, 0.5]
const list = (values: number[]) => `float[${values.length}](${values.map(n => n.toFixed(3)).join(',')})`

const vertexHeader = `
  ${sunGLSL}
  uniform float surfaceKind, polish;
  attribute float grain;
  flat varying float vKind;
  varying vec2 vSurface;
  varying vec3 vAlong;
  varying vec3 vPlace;
  varying float vSoil;
  // Models carry flat vertex colours. Read the intended material from the paint.
  float kindOf(vec3 paint, float pitch) {
    bool natural = surfaceKind < -1.5 && surfaceKind > -2.5, craft = surfaceKind < -2.5;
    vec3 c = sqrt(paint);
    float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
    float chroma = hi - lo, s = chroma / max(hi, .001);
    if (s < .2) return natural ? ${layer('rock')} : craft ? ${layer('cloth')} : ${layer('stone')};
    float h = hi == c.r ? mod((c.g - c.b) / chroma, 6.) : hi == c.g ? 2. + (c.b - c.r) / chroma : 4. + (c.r - c.g) / chroma;
    h *= 60.;
    if (h > 60. && h < 165.) return ${layer('foliage')};
    if (natural) return ${layer('rock')};
    if (h > 14. && h <= 60.) {
      if (s < .5 && hi > .74) return ${layer('plaster')};
      if (s > .77 && hi > .86 && h > 38. && !craft) return ${layer('metal')};
      if (hi < .79 && s < .73) return ${layer('wood')};
    }
    // Pitched faces are tiled. Upright ones are banners, shutters and trim.
    return craft || abs(pitch) < .13 ? ${layer('cloth')} : ${layer('roof')};
  }
`
const vertexBody = `
  #include <begin_vertex>
  vKind = surfaceKind;
  #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
    if (surfaceKind < 0.) vKind = kindOf(color.rgb, normalize(normal).y);
  #else
    if (surfaceKind < 0.) vKind = ${layer('plaster')};
  #endif
  if (polish > 0. && (vKind == ${layer('stone')} || vKind == ${layer('plaster')})) vKind = ${layer('marble')};
  // Sandy paint on the landscape turns turf into packed earth.
  vSoil = 0.;
  #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
    if (vKind < .5) vSoil = smoothstep(.72, 1.02, color.r / max(color.g, .001));
  #endif
  // Unwrap each face along its own plane so courses follow walls and roof pitches.
  // The ground is smooth and stays projected from above.
  vec3 faceNormal = vKind < .5 || vKind == ${layer('water')} || vKind == ${layer('soil')} ? vec3(0., 1., 0.) : normalize(normal);
  vec3 along = abs(faceNormal.y) > .985 ? vec3(1., 0., 0.) : normalize(vec3(faceNormal.z, 0., -faceNormal.x));
  vec3 up = cross(faceNormal, along);
  if (grain > .5 && vKind == ${layer('wood')}) {
    // Run the grain along horizontal beams and boards.
    along = up;
    up = cross(faceNormal, along);
  }
  #ifdef USE_INSTANCING
    // Offset instances so neighbouring trees and boulders differ.
    vec2 shift = fract(instanceMatrix[3].xz * .37) * step(abs(vKind - 6.5), 2.);
  #else
    vec2 shift = vec2(0.);
  #endif
  float repeats = ${list(scales)}[int(vKind + .5)];
  vSurface = vec2(dot(position, along), dot(position, up)) * repeats + shift;
  #ifdef USE_INSTANCING
    along = mat3(instanceMatrix) * along;
  #endif
  vAlong = normalMatrix * along;
`

const fragmentHeader = `
  ${noiseLayer}
  uniform sampler2DArray surfaces;
  uniform float seconds, blood, polish, detailBias;
  flat varying float vKind;
  varying vec2 vSurface;
  varying vec3 vAlong;
  varying vec3 vPlace;
  varying float vSoil;
  ${sunGLSL}
  ${cloudShadowGLSL}
  ${waterGLSL}
`

// Physically based shading for the vertex-painted world: tiling normal,
// roughness and albedo detail, foliage translucency and drifting cloud shade.
export class SurfaceMaterial extends MeshStandardMaterial {
  private readonly surface = { surfaceKind: { value: -1 }, polish: { value: 0 } }
  private extra?: Patch

  constructor(parameters: Parameters = {}) {
    super({ roughness: 1, metalness: 0 })
    // Keep callers' shader patches working alongside this one.
    Object.defineProperty(this, 'onBeforeCompile', {
      get: () => this.compile,
      set: (patch: Patch) => { this.extra = patch },
    })
    this.setValues(parameters)
  }
  private compile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, this.surface, {
      surfaces: shared.surfaces, seconds: shared.seconds, blood: shared.blood, detailBias: shared.detailBias,
    })
    this.extra?.(shader)
    shader.vertexShader = vertexHeader + shader.vertexShader
      .replace('#include <begin_vertex>', vertexBody)
      .replace('#include <shadowmap_vertex>', `
        #ifdef DOUBLE_SIDED
          // Some floors are wound downwards. Always bias shadow lookups towards the sun.
          if (dot(transformedNormal, mat3(viewMatrix) * SUN) < 0.) transformedNormal = -transformedNormal;
        #endif
        #include <shadowmap_vertex>`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 place = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          place = instanceMatrix * place;
        #endif
        vPlace = (modelMatrix * place).xyz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + fragmentHeader)
      .replace('#include <color_fragment>', `#include <color_fragment>
        int surfaceIndex = int(vKind + .5);
        bool isWater = surfaceIndex == ${kinds.indexOf('water')};
        vec4 detail = texture(surfaces, vec3(vSurface, vKind), detailBias);
        if (vSoil > 0.) detail = mix(detail, texture(surfaces, vec3(vSurface, ${layer('soil')}), detailBias), vSoil);
        #ifdef PAINTED
          float tone = detail.a * 2.;
          // A second, larger scale hides the repeat.
          vec4 broad = texture(surfaces, vec3(vPlace.xz * .021 + vPlace.y * .013, NOISE));
          if (surfaceIndex == 0) {
            float near = texture(surfaces, vec3(vSurface.yx * .37 + .4, 0.)).a;
            tone = mix(tone, near * 2., .35 * (1. - vSoil));
            vec3 lawn = mix(vec3(.80, .92, .82), vec3(1.14, 1.06, .94), smoothstep(.3, .7, broad.g));
            diffuseColor.rgb *= mix(lawn, vec3(1.), vSoil);
          }
          if (!isWater) diffuseColor.rgb *= mix(1., tone, surfaceIndex == ${kinds.indexOf('rock')} ? .34 : .46) * (.94 + .12 * broad.r);
        #endif
      `)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness * detail.b;
        if (isWater) roughnessFactor = 1.;`)
      .replace('#include <metalnessmap_fragment>', `
        float metalnessFactor = surfaceIndex == ${kinds.indexOf('metal')} ? .72 : metalness;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 faceNormal = normal;
        float reliefScale = ${list(relief)}[surfaceIndex];
        // Keep relief gentle so the painted, storybook shapes stay in charge.
        vec2 bump = (detail.rg * 2. - 1.) * reliefScale * .6;
        vec3 tangent = normalize(vAlong - normal * dot(vAlong, normal));
        vec3 bitangent = cross(normal, tangent) * faceDirection;
        normal = normalize(normal + tangent * bump.x + bitangent * bump.y);
        if (isWater) normal = normalize((viewMatrix * vec4(waterNormal(vPlace.xz, seconds, .5), 0.)).xyz);
      `)
      .replace('#include <lights_fragment_begin>', `
        float sunlight = 1. - .52 * cloudShadow(vPlace.xz, seconds) * (1. - blood);
        #include <lights_fragment_begin>
        reflectedLight.directDiffuse *= sunlight;
        reflectedLight.directSpecular *= isWater ? 0. : sunlight;
        #ifdef PAINTED
          if (surfaceIndex == ${kinds.indexOf('foliage')}) {
            // Leaves glow when the sun is behind them.
            vec3 sunView = (viewMatrix * vec4(SUN, 0.)).xyz;
            float through = pow(saturate(dot(-normalize(vViewPosition), sunView) * .5 + .5), 3.);
            float wrap = saturate(.45 - .55 * dot(faceNormal, sunView));
            reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.05, 1.1, .36) * wrap * (.24 + .7 * through) * sunlight * (1. - .8 * blood);
          }
        #endif
      `)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        // Alpha tells the composite pass how reflective an opaque surface is.
        #ifdef OPAQUE
          if (isWater) gl_FragColor.a = 0.;
          else if (polish > 0.) {
            vec3 worldFace = (vec4(faceNormal, 0.) * viewMatrix).xyz;
            gl_FragColor.a = 1. - polish * smoothstep(.96, .995, worldFace.y);
          }
        #endif`)
    if (this.vertexColors) shader.fragmentShader = '#define PAINTED\n' + shader.fragmentShader
  }
  customProgramCacheKey() {
    return 'surface' + (this.extra?.toString() ?? '')
  }
  set kind(kind: SurfaceKind | Guess) {
    const guess = guesses.indexOf(kind as Guess)
    this.surface.surfaceKind.value = guess < 0 ? kinds.indexOf(kind as SurfaceKind) : -1 - guess
  }
  get kind() {
    const { value } = this.surface.surfaceKind
    return value < 0 ? guesses[-1 - value] : kinds[value]
  }
  // How strongly level faces mirror the scene, from 0 to 1.
  set polish(value: number) {
    this.surface.polish.value = value
  }
  get polish() {
    return this.surface.polish.value
  }
}

extend({ SurfaceMaterial })
declare module '@react-three/fiber' {
  interface ThreeElements {
    surfaceMaterial: ThreeElement<typeof SurfaceMaterial>
  }
}
