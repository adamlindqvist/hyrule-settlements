import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { AdditiveBlending, CylinderGeometry, DoubleSide, RingGeometry, ShaderMaterial, Vector3, type Mesh } from 'three'
import { noiseLayer, shared } from '../render/shared'
import { random } from './field'
import { Batch, type Point } from './geometry'
import { flashAt } from './storm'

const radius = 84
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

// A slow whirl of violet clouds above the keep. The middle dips towards the heart.
function cloudMaterial(flash: { value: Vector3 }) {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { surfaces: shared.surfaces, seconds: shared.seconds, blood: shared.blood, flash },
    vertexShader: `
      varying vec3 place;
      varying float level;
      void main() {
        place = position;
        level = modelMatrix[3].y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      precision highp sampler2DArray;
      ${noiseLayer}
      varying vec3 place;
      varying float level;
      uniform sampler2DArray surfaces;
      uniform float seconds, blood;
      uniform vec3 flash;
      void main() {
        float r = length(place.xz);
        // A fixed twist turned as a whole, so the arms never wind up.
        float a = 3.4 * (1. - r / ${radius.toFixed(1)}) + seconds * .045 + level;
        vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * place.xz;
        float n = texture(surfaces, vec3(p * .0085 + level * .13, NOISE)).r * .62
          + texture(surfaces, vec3(p * .024 + .3, NOISE)).g * .28 + texture(surfaces, vec3(p * .06, NOISE)).b * .12;
        float rim = 1. - smoothstep(${(radius * 0.45).toFixed(1)}, ${radius.toFixed(1)}, r);
        float cover = smoothstep(.27, .47, n * (.7 + .42 * rim)) * smoothstep(0., .5, rim) * smoothstep(2., 8., r);
        vec3 dark = mix(vec3(.030, .016, .075), vec3(.07, .012, .02), blood);
        vec3 light = mix(vec3(.26, .13, .46), vec3(.44, .07, .10), blood);
        vec3 c = mix(light, dark, smoothstep(.46, .66, n));
        c += mix(vec3(.75, .16, 1.5), vec3(1.5, .12, .12), blood) * exp(-r / 8.);
        float d = distance(place.xz, flash.xy);
        c += vec3(1.15, .85, 1.9) * flash.z * exp(-d * d / 190.) * (.35 + n);
        gl_FragColor = vec4(c, cover * .93);
      }`,
  })
}

function boltGeometry() {
  const b = new Batch(), rand = random(8123)
  const strand = (from: Point, to: Point, width: number, steps: number) => {
    let last = from
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, loose = i < steps ? 2.4 : 0
      const next: Point = [
        from[0] + (to[0] - from[0]) * t + (rand() - 0.5) * loose,
        from[1] + (to[1] - from[1]) * t,
        from[2] + (to[2] - from[2]) * t + (rand() - 0.5) * loose,
      ]
      const w = width * (1 - 0.7 * t)
      for (const [dx, dz] of [[w, 0], [0, w]]) b.quad(
        [last[0] - dx, last[1], last[2] - dz], [last[0] + dx, last[1], last[2] + dz],
        [next[0] + dx, next[1], next[2] + dz], [next[0] - dx, next[1], next[2] - dz], '#d9b8ff')
      if (width > 0.2 && i === 4) strand(next, [next[0] + 6, next[1] - 9, next[2] + 2], width * 0.5, 4)
      last = next
    }
  }
  strand([0, 0, 0], [3, -27, 0], 0.3, 9)
  return b.geometry()
}

export function CastleStorm() {
  const bolt = useRef<Mesh>(null!)
  const { flash, cloud, funnel, beam, column, spark } = useMemo(() => {
    const flash = { value: new Vector3() }
    const funnel = new RingGeometry(1.5, radius, 56, 9).rotateX(-Math.PI / 2)
    const p = funnel.getAttribute('position')
    for (let i = 0; i < p.count; i++) p.setY(i, -9 * Math.exp(-Math.hypot(p.getX(i), p.getZ(i)) / 9) - 0.0016 * (p.getX(i) ** 2 + p.getZ(i) ** 2))
    // Faint light rises from the crater and holds up the island.
    const column = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
      uniforms: { seconds: shared.seconds, blood: shared.blood },
      vertexShader: `
        varying vec2 at;
        varying float facing;
        void main() {
          at = uv;
          vec4 p = modelViewMatrix * vec4(position, 1.);
          facing = abs(dot(normalize(p.xyz), normalize(normalMatrix * normal)));
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `
        varying vec2 at;
        varying float facing;
        uniform float seconds, blood;
        void main() {
          float rays = .6 + .25 * sin(at.x * 44. + seconds * .5) + .15 * sin(at.x * 107. - seconds * .8);
          float rise = .85 + .15 * sin(at.y * 16. - seconds * 2.4);
          float power = rays * rise * smoothstep(0., .5, facing) * (1. - smoothstep(.1, 1., at.y)) * smoothstep(0., .06, at.y);
          gl_FragColor = vec4(mix(vec3(.55, .16, 1.1), vec3(1.1, .1, .12), blood), power * .5);
        }`,
    })
    return {
      flash, funnel, column, cloud: cloudMaterial(flash), spark: boltGeometry(),
      beam: new CylinderGeometry(9, 5.5, 20, 28, 1, true),
    }
  }, [])
  useEffect(() => () => {
    for (const part of [cloud, funnel, beam, column, spark]) part.dispose()
  }, [cloud, funnel, beam, column, spark])
  useFrame(({ clock }) => {
    const { power, angle, reach } = flashAt(clock.elapsedTime)
    const shown = reduced.matches ? 0 : power
    // The bolts keep to the far side of the castle.
    const x = Math.sin(angle) * reach, z = -8 - Math.abs(Math.cos(angle)) * reach
    flash.value.set(x, z, shown)
    bolt.current.position.set(x, 47, z)
    bolt.current.rotation.y = angle
    ;(bolt.current.material as unknown as { opacity: number }).opacity = shown * 0.9
  })
  return <>
    <mesh geometry={funnel} material={cloud} position={[0, 52, -5]} raycast={() => null} />
    <mesh geometry={funnel} material={cloud} position={[0, 58, -5]} scale={0.8} raycast={() => null} />
    <mesh geometry={beam} material={column} position={[0, -16, 0]} raycast={() => null} />
    <mesh ref={bolt} geometry={spark} raycast={() => null}>
      <meshBasicMaterial color={[1.8, 1.4, 2.6]} vertexColors transparent opacity={0} depthWrite={false} fog={false} blending={AdditiveBlending} side={DoubleSide} />
    </mesh>
  </>
}
