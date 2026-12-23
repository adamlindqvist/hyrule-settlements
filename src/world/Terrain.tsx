import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, Group, MeshLambertMaterial, ShaderMaterial, Vector3 } from 'three'
import { bank, riverBank, random, smooth, LIMIT, SEA } from './field'
import { useGame } from '../store'
import type { Raids } from '../life/raids'
import { bloodMoonIntensity } from './bloodMoon'
import { Batch } from './geometry'
import { foothillFog } from './volcanoFog'

// Draw directly on both surfaces so the dashes follow the banks without
// floating, flickering or intercepting a tap. Keep them legible at low zoom.
function FieldMaterial() {
  const building = useGame((s) => s.paletteOpen || s.action.mode !== 'explore')
  const boundary = useRef({ value: 0 })
  const density = useRef({ value: 1 })
  useFrame(({ gl }, dt) => {
    density.current.value = gl.getPixelRatio()
    const opacity = boundary.current
    const target = building ? 1 : 0
    opacity.value += (target - opacity.value) * Math.min(1, dt * 12)
    if (Math.abs(target - opacity.value) < 0.001) opacity.value = target
  })
  return (
    <meshLambertMaterial vertexColors onBeforeCompile={(shader) => {
      foothillFog(shader)
      shader.uniforms.boundary = boundary.current
      shader.uniforms.density = density.current
      shader.vertexShader = 'varying vec2 field;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfield = position.xz;',
      )
      shader.fragmentShader = 'varying vec2 field;\nuniform float boundary, density;\n' + shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `
        #include <fog_fragment>
        if (boundary > 0.) {
          vec2 p = abs(field);
          float edge = max(p.x, p.y) - ${LIMIT.toFixed(1)};
          float along = min(p.x, p.y);
          // Keep the outline legible in screen pixels, including on Retina displays.
          float pixel = max(length(vec2(dFdx(edge), dFdy(edge))), .001);
          float unit = pixel * density;
          float width = max(.085, 2. * unit);
          float dist = abs(edge) - width;
          float rim = 1. - smoothstep(unit, 2. * unit, dist);
          float ink = 1. - smoothstep(-pixel, pixel, dist);
          float dash = abs(mod(along + 2., 4.) - 2.);
          float aa = clamp(fwidth(along), .01, .7);
          float stripe = 1. - smoothstep(1.3 - aa, 1.3 + aa, dash);
          float outside = smoothstep(0., unit, edge);
          vec3 surface = mix(gl_FragColor.rgb, vec3(.38, .14, .12), .32 * outside);
          surface = mix(surface, vec3(.19, .09, .04), .94 * rim);
          vec3 paint = mix(vec3(1., .48, .12), vec3(1., .96, .65), stripe);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(surface, paint, ink), boundary);
        }`,
      )
    }} />
  )
}

export function Terrain({ geometry }: { geometry: BufferGeometry }) {
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh name="terrain" geometry={geometry} receiveShadow>
      <FieldMaterial />
    </mesh>
  )
}

export function Water({ lake }: { lake?: (x: number, z: number) => number }) {
  const water = useGame((s) => s.world.water)
  const shore = useMemo(() => lake ? (x: number, z: number) => Math.min(riverBank(x, z), lake(x, z)) : bank, [lake])
  const half = (LIMIT + 4) * 2
  const riverBed = useMemo(() => {
    const width = 2 * half + 1
    const depths = new Float32Array(761 * width)
    for (let j = 0; j <= 760; j++)
      for (let i = 0; i < width; i++)
        depths[j * width + i] = -riverBank((i - half) * 0.5, j * 0.5 - 190)
    return depths
  }, [half])
  const river = useMemo(() => {
    const vertices: number[] = [],
      colors: number[] = [],
      indices: number[] = []
    const shallow = new Color('#80ebce'),
      deep = new Color('#189bd1'),
      foam = new Color('#e3fff6')
    const paint = new Color()
    const rand = random(177)
    // Share vertices across the river and painted channels. Keep a dry margin
    // under the banks so the terrain, not the mesh cutoff, defines the shore.
    const row = new Int32Array(2 * half + 1).fill(-1)
    for (let j = 0; j <= 760; j++) {
      const z = j * 0.5 - 190
      let left = -1, aboveLeft = -1
      for (let i = 0; i < row.length; i++) {
        const x = (i - half) * 0.5
        const base = riverBed[j * row.length + i]
        const depth = lake ? Math.max(base, -lake(x, z)) : water?.length ? -bank(x, z) : base
        const above = row[i]
        const tint = 0.92 + rand() * 0.14
        if (depth < -2) {
          left = row[i] = -1
          aboveLeft = above
          continue
        }
        paint
          .copy(shallow)
          .lerp(deep, smooth(0.14, 4.8, depth) * 0.94)
          .lerp(foam, 1 - smooth(-0.04, 0.4, depth))
          .multiplyScalar(tint)
        const a = vertices.length / 3
        vertices.push(x, 0, z)
        colors.push(paint.r, paint.g, paint.b)
        if (aboveLeft >= 0 && left >= 0 && above >= 0)
          indices.push(aboveLeft, left, above, left, a, above)
        left = row[i] = a
        aboveLeft = above
      }
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(vertices, 3))
    geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return geo
  }, [water, lake, riverBed, half])
  const ripples = useMemo(() => {
    const b = new Batch(),
      rand = random(957),
      style = random(958)
    for (let i = 0; i < 2 * LIMIT * 106; i++) {
      const x = (rand() * 2 - 1) * LIMIT,
        z = rand() * 230 - 115
      const w = 0.08 + style() ** 2 * 0.71,
        l = 0.03 + style() * 0.084
      const color = style() < 0.5 ? '#e1ffff' : '#74e8ea'
      if (shore(x, z) > -0.15) continue
      b.quad(
        [x - w, 0, z],
        [x, 0, z + l],
        [x + w, 0, z],
        [x + 0.07, 0, z - l],
        color,
      )
    }
    return b.geometry()
  }, [water, shore])
  useEffect(
    () => () => {
      river.dispose()
      ripples.dispose()
    },
    [river, ripples],
  )
  const ref = useRef<Mesh>(null!)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    ref.current.position.set(0.13 * Math.sin(t * 0.85), 0.025, 0.36 * Math.sin(t * 0.44))
  })
  return (
    <group position-y={SEA}>
      <mesh geometry={river} receiveShadow>
        <FieldMaterial />
      </mesh>
      <mesh ref={ref} geometry={ripples}>
        <meshBasicMaterial vertexColors />
      </mesh>
    </group>
  )
}
const cloudDay = new Color('#bddaff'), cloudNight = new Color('#922c49')
const glowDay = new Color('#91bdf7'), glowNight = new Color('#56142a')

export function Sky({ raids }: { raids: Raids }) {
  const material = useRef<MeshLambertMaterial>(null!)
  const sky = useRef<ShaderMaterial>(null!)
  const initialUniforms = useMemo(() => ({
    blood: { value: 0 },
    moon: { value: new Vector3() },
  }), [])
  const bearing = useRef(0)
  const clouds = useMemo(() => {
    const b = new Batch(),
      rand = random(7612)
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2,
        r = 240 + rand() * 65,
        y = 44 + rand() * 53
      const x = Math.sin(a) * r,
        z = Math.cos(a) * r,
        w = 12 + rand() * 21
      for (let j = -2; j <= 2; j++) {
        const u = (j + rand() * 0.3) * w * 0.36
        const h = (3 - Math.abs(j)) * (0.9 + rand() * 1.7)
        b.blob(
          x + u * Math.cos(a),
          y + h * 0.36,
          z - u * Math.sin(a),
          w * 0.48,
          h,
          w * 0.41,
          7,
          '#ffffff',
          rand,
        )
      }
    }
    return b.geometry()
  }, [])
  useEffect(() => () => clouds.dispose(), [clouds])
  const ref = useRef<Group>(null!)
  useFrame(({ camera, size }, dt) => {
    const uniforms = sky.current.uniforms
    const t = bloodMoonIntensity(raids)
    // Choose a spot in view at the warning, then anchor it to the world as the camera turns.
    if (!uniforms.blood.value && t) {
      bearing.current = camera.rotation.y - Math.min(0.39, 0.26 * size.width / size.height)
    }
    uniforms.blood.value = t
    if (t) {
      const rise = raids.phase === 'warning' ? t : 1
      uniforms.moon.value.set(-Math.sin(bearing.current), -0.07 + 0.211 * rise, -Math.cos(bearing.current)).normalize()
    }
    material.current.color.lerpColors(cloudDay, cloudNight, t)
    material.current.emissive.lerpColors(glowDay, glowNight, t)
    ref.current.rotation.y += dt * 0.0017
  })
  return (
    <>
      <mesh scale={510}>
        <sphereGeometry args={[1, 40, 28]} />
        <shaderMaterial
          ref={sky}
          uniforms={initialUniforms}
          side={1}
          depthWrite={false}
          vertexShader={`varying vec3 dir;
          void main(){dir=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position*510.,1.);}`}
          fragmentShader={`varying vec3 dir;
          uniform float blood;
          uniform vec3 moon;
          void main(){
            vec3 ray=normalize(dir);
            float y=ray.y;
            vec3 c=mix(vec3(.74,.936,1.),vec3(.31,.749,1.),smoothstep(-.075,.115,y));
            c=mix(c,vec3(.15,.43,.96),smoothstep(.05,.26,y));
            if (blood > 0.) {
              vec3 sky=mix(vec3(1.,.34,.19),vec3(.69,.045,.12),smoothstep(-.04,.18,y));
              sky=mix(sky,vec3(.155,.025,.115),smoothstep(.12,.48,y));
              vec3 p=(ray-moon)/.058;
              float r=length(p);
              sky+=vec3(.32,.095,.035)*exp(-1.35*abs(r-1.));
              if (r<1.04) {
                // Soft patches and a bright rim on the lunar disc.
                float patches=sin(7.*p.x+sin(11.*p.y))*sin(8.*p.y+sin(14.*p.x));
                vec3 disc=vec3(1.,.19,.075)+vec3(0.,.08,.04)*patches;
                disc=mix(disc,vec3(1.,.78,.44),pow(min(r,1.),5.));
                sky=mix(sky,disc,1.-smoothstep(.98,1.02,r));
              }
              c=mix(c,sky,blood);
            }
            gl_FragColor=vec4(c,1.);
          }`}
        />
      </mesh>
      <group ref={ref} rotation-y={0.25}>
        <mesh geometry={clouds}>
          <meshLambertMaterial
            ref={material}
            fog={false}
            color="#bddaff"
            emissive="#91bdf7"
            transparent
            opacity={0.76}
            vertexColors
          />
        </mesh>
      </group>
    </>
  )
}
