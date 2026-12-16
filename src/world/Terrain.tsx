import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, Group, MeshLambertMaterial, ShaderMaterial, Vector3 } from 'three'
import { channel, bank, desert, height, random, smooth, SEA } from './field'
import type { Raids } from '../life/raids'
import { bloodMoonIntensity } from './bloodMoon'
import { Batch } from './geometry'

function ground() {
  const pos: number[] = [],
    colors: number[] = [],
    index: number[] = []
  const rand = random(1498),
    paint = new Color()
  const lime = new Color('#b5d752'),
    lawn = new Color('#91c440'),
    deep = new Color('#57ac52')
  const dune = new Color('#f4ba61')
  const sand = new Color('#efd387'),
    edge = new Color('#dfefae')
  const axis: number[] = []
  for (let i = -178; i <= 178; i++) {
    const u = Math.abs(i)
    axis.push(Math.sign(i) * (u <= 140 ? u * 0.68 : 95.2 + (u - 140) * 2.65))
  }
  const len = axis.length
  for (let j = 0; j < len; j++)
    for (let i = 0; i < len; i++) {
      const x = axis[i] + (rand() - 0.5) * 0.34,
        z = axis[j] + (rand() - 0.5) * 0.34
      const y = height(x, z),
        d = bank(x, z)
      const light =
        0.5 +
        0.24 * Math.cos(x * 0.18 + z * 0.135) +
        0.17 * Math.sin(z * 0.39 - x * 0.21) +
        0.09 * Math.cos(x * 0.6 - z * 0.5)
      paint
        .copy(lawn)
        .lerp(lime, light * 0.87)
        .lerp(deep, smooth(1, 8, y) * 0.76 + 0.18 * smooth(20, 65, Math.hypot(x, z)))
        .lerp(sand, 1 - smooth(0.5, 1.42, d))
        .lerp(edge, 1 - smooth(-0.32, 0.19, d))
        .lerp(dune, desert(x, z))
        .multiplyScalar(0.976 + rand() * 0.048)
      pos.push(x, y, z)
      colors.push(paint.r, paint.g, paint.b)
      const a = j * len + i
      if (i && j) index.push(a - len - 1, a - 1, a - len, a - 1, a, a - len)
    }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

export function Terrain() {
  const geometry = useMemo(ground, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh name="terrain" geometry={geometry} receiveShadow>
      <meshLambertMaterial vertexColors />
    </mesh>
  )
}

export function Water() {
  const river = useMemo(() => {
    const vertices: number[] = [],
      colors: number[] = [],
      indices: number[] = []
    const shallow = new Color('#80ebce'),
      deep = new Color('#189bd1'),
      foam = new Color('#e3fff6')
    const paint = new Color()
    const rand = random(177)
    // Colour a narrow ribbon by depth, leaving a bright lip at the shore.
    for (let j = 0; j <= 760; j++) {
      const z = j * 0.5 - 190,
        center = channel(z)
      for (let i = 0; i <= 36; i++) {
        const x = center + (i - 18) * 0.5
        const depth = -bank(x, z)
        paint
          .copy(shallow)
          .lerp(deep, smooth(0.14, 4.8, depth) * 0.94)
          .lerp(foam, 1 - smooth(-0.04, 0.4, depth))
          .multiplyScalar(0.92 + rand() * 0.14)
        vertices.push(x, 0, z)
        colors.push(paint.r, paint.g, paint.b)
        const a = j * 37 + i
        if (i && j) indices.push(a - 38, a - 1, a - 37, a - 1, a, a - 37)
      }
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(vertices, 3))
    geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return geo
  }, [])
  const ripples = useMemo(() => {
    const b = new Batch(),
      rand = random(957)
    for (let i = 0; i < 5400; i++) {
      const x = rand() * 51 - 13,
        z = rand() * 230 - 115
      if (bank(x, z) > -0.15) continue
      const w = 0.08 + rand() ** 2 * 0.71,
        l = 0.03 + rand() * 0.084
      b.quad(
        [x - w, 0, z],
        [x, 0, z + l],
        [x + w, 0, z],
        [x + 0.07, 0, z - l],
        rand() < 0.5 ? '#e1ffff' : '#74e8ea',
      )
    }
    return b.geometry()
  }, [])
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
        <meshLambertMaterial vertexColors />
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
