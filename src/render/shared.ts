import { Vector3 } from 'three'
import { kinds } from './surfaceData'
import { surfaceMaps } from './surfaceMaps'

export const sunOffset = new Vector3(76, 92, 40)
export const sunDirection = sunOffset.clone().normalize()

// One set of uniforms drives the sky, the materials and the post chain.
export const shared = {
  surfaces: { value: surfaceMaps },
  seconds: { value: 0 },
  focalPixels: { value: 0 },
  detailBias: { value: 0 },
  blood: { value: 0 },
  eruption: { value: 0 },
  storm: { value: 0 },
  moon: { value: new Vector3(0, 1, 0) },
}

const vec3 = (v: Vector3) => `vec3(${v.toArray().map(n => n.toFixed(5)).join(',')})`
export const layer = (kind: (typeof kinds)[number]) => kinds.indexOf(kind).toFixed(1)
export const sunGLSL = `const vec3 SUN = ${vec3(sunDirection)};`

// Scene-referred sky radiance. The background, image-based lighting and water
// reflections all evaluate this function, so they always agree.
export const skyGLSL = `
  vec3 skyGradient(vec3 ray, float blood) {
    float y = max(ray.y, 0.);
    float toSun = max(dot(ray, SUN), 0.);
    vec3 day = mix(vec3(.40, .80, 1.18), vec3(.018, .235, 1.08), 1. - exp(-y * 6.5));
    day = mix(day, vec3(.006, .10, .74), smoothstep(.25, 1., y));
    // Forward scattering around the sun, broader and warmer near the horizon.
    day += vec3(1., .80, .52) * (.07 * pow(toSun, 5.) + .5 * pow(toSun, 48.));
    vec3 night = mix(vec3(1.15, .27, .15), vec3(.50, .055, .085), smoothstep(0., .18, y));
    night = mix(night, vec3(.10, .022, .075), smoothstep(.12, .48, y));
    return mix(day, night, blood);
  }
  // rgb: lit cloud colour, a: coverage
  vec4 skyClouds(vec3 ray, float blood, float seconds, float detail) {
    if (ray.y < .015) return vec4(0.);
    vec2 p = ray.xz / (ray.y + .16) * .105 + vec2(.0011, .0004) * seconds;
    float lod = clamp(1.4 - 6. * ray.y, 0., 2.5);
    #define CLOUD(q) (textureLod(surfaces, vec3(q, NOISE), lod).r * .62 + textureLod(surfaces, vec3((q) * 2.7 + .31, NOISE), lod).g * .27)
    float body = CLOUD(p);
    float fine = detail > 0. ? textureLod(surfaces, vec3(p * 6.3 - vec2(.0016, 0.) * seconds, NOISE), lod).b * .16 : .08;
    float density = body + fine;
    float cover = smoothstep(.525, .66, density);
    if (cover <= 0.) return vec4(0.);
    // Compare against a sample towards the sun for bright rims and dark cores.
    float ahead = CLOUD(p + SUN.xz * .021) + fine;
    float lit = clamp(.62 + (density - ahead) * 5. - (density - .56) * 1.5, 0., 1.);
    float toSun = pow(max(dot(ray, SUN), 0.), 9.);
    vec3 color = mix(vec3(.50, .66, .92), vec3(2.1, 2.0, 1.86), lit) + vec3(1., .82, .55) * toSun * (1. - cover * .6);
    color = mix(color, mix(vec3(.14, .025, .05), vec3(.80, .17, .13), lit), blood);
    return vec4(color, cover * smoothstep(.015, .13, ray.y) * .94);
  }
`

export const cloudShadowGLSL = `
  float cloudShadow(vec2 p, float seconds) {
    float d = texture(surfaces, vec3(p * .0042 + vec2(.0021, .0009) * seconds, NOISE)).r * .7
      + texture(surfaces, vec3(p * .0113 + vec2(.0026, .0009) * seconds, NOISE)).g * .3;
    return smoothstep(.505, .63, d);
  }
`
export const noiseLayer = `#define NOISE ${layer('noise')}\n`

// The wave field is shared by the lit water surface and its reflections.
export const waterGLSL = `
  vec3 waterNormal(vec2 p, float seconds, float strength) {
    vec2 a = texture(surfaces, vec3(p * .115 + vec2(.021, .034) * seconds, ${layer('water')})).rg;
    vec2 b = texture(surfaces, vec3(p.yx * .23 + vec2(-.043, .027) * seconds, ${layer('water')})).rg;
    vec2 n = (a + b.yx - 1.) * strength;
    return normalize(vec3(n.x, 1., n.y));
  }
`
