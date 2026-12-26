import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { BackSide, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, type WebGLRenderTarget } from 'three'
import { noiseLayer, shared, skyGLSL, sunGLSL } from './shared'

const vertexShader = `
  varying vec3 dir;
  void main() {
    dir = position;
    gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 510., 1.);
  }`
const header = `
  precision highp sampler2DArray;
  varying vec3 dir;
  uniform sampler2DArray surfaces;
  uniform float blood, seconds, eruption, storm;
  uniform vec3 moon;
  ${noiseLayer}
  ${sunGLSL}
  ${skyGLSL}
`

const skyFragment = `
  void main() {
    vec3 ray = normalize(dir);
    vec3 c = skyGradient(ray, blood);
    float disc = dot(ray, SUN);
    c += vec3(1., .9, .7) * (30. * smoothstep(.99955, .9998, disc)) * (1. - blood);
    if (blood > 0.) {
      vec3 p = (ray - moon) / .058;
      float r = length(p);
      c += vec3(.42, .055, .012) * exp(-1.35 * abs(r - 1.)) * blood;
      if (r < 1.04) {
        // Soft patches and a bright rim on the lunar disc.
        float patches = sin(7. * p.x + sin(11. * p.y)) * sin(8. * p.y + sin(14. * p.x));
        vec3 face = vec3(2.1, .12, .03) + vec3(.2, .06, .015) * patches;
        face = mix(face, vec3(3., 1.5, .5), pow(min(r, 1.), 5.));
        c = mix(c, face, (1. - smoothstep(.98, 1.02, r)) * blood);
      }
    }
    vec4 cloud = skyClouds(ray, blood, seconds, 1.);
    c = mix(c, cloud.rgb, cloud.a);
    if (storm > 0.) {
      // A violet dusk around Ganondorf's castle.
      float light = dot(c, vec3(.2126, .7152, .0722));
      vec3 dusk = min(light, .9) * vec3(.17, .10, .27) + mix(vec3(.30, .10, .27), vec3(.018, .008, .05), smoothstep(0., .42, ray.y));
      c = mix(c, dusk, .93 * storm);
    }
    if (eruption > 0.) {
      // Ash dims the whole sky. The crater lights it from below.
      float near = max(dot(ray, normalize(vec3(88., 50., -173.) - cameraPosition)), 0.);
      float light = dot(c, vec3(.2126, .7152, .0722));
      c = mix(c, light * vec3(.44, .23, .20) + vec3(.07, .02, .02), .9 * eruption);
      c += eruption * (vec3(.62, .11, .005) * pow(near, 6.) + vec3(.8, .22, .02) * pow(near, 50.));
    }
    gl_FragColor = vec4(c, 1.);
  }`

// The high dynamic range environment that lights every material. The sun disc
// is left out because the directional light already carries its energy.
function createEnvironment() {
  const scene = new Scene()
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: shared,
    vertexShader: 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: header + `
      void main() {
        vec3 ray = normalize(dir);
        vec3 c = skyGradient(ray, blood);
        vec4 cloud = skyClouds(ray, blood, seconds, 0.);
        c = mix(c, cloud.rgb, cloud.a * .8);
        // White-balance the daylight so shaded paint keeps its own hue.
        c = mix(c, dot(c, vec3(.2126, .7152, .0722)) * vec3(1.12, 1.03, .98), .62 * (1. - blood));
        // Sunlit meadow bounce from below.
        vec3 ground = mix(vec3(.30, .36, .13), vec3(.26, .10, .09), blood);
        c = mix(ground, c, smoothstep(-.08, .05, ray.y));
        gl_FragColor = vec4(c, 1.);
      }`,
  })
  const dome = new Mesh(new SphereGeometry(10, 24, 16), material)
  scene.add(dome)
  return { scene, dispose: () => { dome.geometry.dispose(); material.dispose() } }
}

export function Sky() {
  const gl = useThree(s => s.gl), scene = useThree(s => s.scene)
  const baked = useRef<{ target: WebGLRenderTarget; blood: number } | null>(null)
  const environment = useMemo(createEnvironment, [])
  const generator = useMemo(() => new PMREMGenerator(gl), [gl])
  useEffect(() => () => {
    scene.environment = null
    baked.current?.target.dispose()
    baked.current = null
    generator.dispose()
    environment.dispose()
  }, [generator, environment, scene])
  useFrame(() => {
    // Rebake in a few steps while the blood moon rises or sets.
    const { value } = shared.blood
    const last = baked.current
    if (last && (last.blood === value || (Math.abs(last.blood - value) < 0.1 && value % 1 !== 0))) return
    const target = generator.fromScene(environment.scene, 0, 0.1, 30, { size: 128 })
    scene.environment = target.texture
    last?.target.dispose()
    baked.current = { target, blood: value }
  })
  // Built here rather than in JSX, which would copy the shared uniforms.
  const dome = useMemo(() => new ShaderMaterial({
    uniforms: shared, side: BackSide, depthWrite: false, vertexShader, fragmentShader: header + skyFragment,
  }), [])
  useEffect(() => () => dome.dispose(), [dome])
  return (
    <mesh frustumCulled={false} renderOrder={-1} raycast={() => null} material={dome}>
      <sphereGeometry args={[1, 40, 28]} />
    </mesh>
  )
}
