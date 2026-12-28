import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3 } from 'three'
import { SurfaceMaterial } from '../render/SurfaceMaterial'
import { shared } from '../render/shared'
import { bank, desert, height, LIMIT, random } from './field'

const span = 20
const edge = LIMIT - 1
const density = 3.4
const reach = 62
type Mask = (x: number, z: number) => boolean

// One tuft: curved blades fanning out from a shared root.
function tuft() {
  const rand = random(6143)
  const position: number[] = [], color: number[] = [], normal: number[] = []
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rand(), r = 0.05 + rand() * 0.15
    const x = Math.sin(a) * r, z = Math.cos(a) * r, h = 0.62 + rand() * 0.38
    const w = 0.024 + rand() * 0.012, lean = 0.12 + rand() * 0.2
    const dx = Math.cos(a) * w, dz = -Math.sin(a) * w
    const mx = x + Math.sin(a) * lean * 0.35, mz = z + Math.cos(a) * lean * 0.35
    const tx = x + Math.sin(a) * lean, tz = z + Math.cos(a) * lean
    position.push(x - dx, 0, z - dz, x + dx, 0, z + dz, mx + dx * 0.8, h * 0.58, mz + dz * 0.8)
    position.push(x - dx, 0, z - dz, mx + dx * 0.8, h * 0.58, mz + dz * 0.8, mx - dx * 0.8, h * 0.58, mz - dz * 0.8)
    position.push(mx - dx * 0.8, h * 0.58, mz - dz * 0.8, mx + dx * 0.8, h * 0.58, mz + dz * 0.8, tx, h, tz)
    // Shade blades like the lawn below. Real face normals sparkle at this size.
    for (let j = 0; j < 9; j++) normal.push(0, 1, 0)
    // Dark at the root, bright at the tip.
    for (const t of [0, 0, 0.58, 0, 0.58, 0.58, 0.58, 0.58, 1]) color.push(0.5 + 0.75 * t, 0.55 + 0.75 * t, 0.6 + 0.3 * t)
  }
  return {
    position: new Float32BufferAttribute(position, 3),
    color: new Float32BufferAttribute(color, 3),
    normal: new Float32BufferAttribute(normal, 3),
  }
}

type Patch = { mesh: Mesh<InstancedBufferGeometry>; seeds: Float32Array }

export function Turf({ occupied, water }: { occupied: Mask; water: unknown }) {
  const material = useMemo(() => {
    const material = new SurfaceMaterial({ kind: 'ground', vertexColors: true, side: DoubleSide })
    material.onBeforeCompile = (shader) => {
      shader.uniforms.seconds = shared.seconds
      shader.uniforms.focalPixels = shared.focalPixels
      shader.vertexShader = 'attribute vec4 root;\nattribute vec4 tone;\nuniform float seconds, focalPixels;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float turn = tone.a, c = cos(turn), s = sin(turn);
          // Use one width for the whole tuft so jitter never changes its LOD.
          float depth = max(.01, -(modelViewMatrix * vec4(root.xyz, 1.)).z);
          float pixels = .06 * (.8 + root.w) * focalPixels / depth;
          float detail = smoothstep(.65, 2.1, pixels) *
            (1. - smoothstep(40., ${reach}.0, distance(root.xyz, cameraPosition)));
          vColor.rgb = tone.rgb * mix(vec3(1.), vColor.rgb, detail);
          transformed.xz = mat2(c, s, -s, c) * transformed.xz * (.8 + root.w);
          transformed.y *= root.w;
          float gust = sin(seconds * 1.6 + root.x * .21 + root.z * .13) * .6 + sin(seconds * 3.7 + root.x * .9) * .25;
          transformed.xz += vec2(.13, .05) * gust * position.y * position.y * root.w * 1.6 * detail;
          // Collapse horizontally too, leaving no moving slivers on slopes.
          transformed *= detail;
          transformed += root.xyz;`)
      // Both sides of a blade take the lawn's light.
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
    }
    return material
  }, [])
  const patches = useMemo<Patch[]>(() => {
    const blade = tuft(), rand = random(90817)
    const result: Patch[] = []
    for (let x = -LIMIT; x < LIMIT; x += span)
      for (let z = -LIMIT; z < LIMIT; z += span) {
        const seeds: number[] = []
        for (let i = 0; i < span * span * density; i++) {
          const u = x + rand() * span, v = z + rand() * span, size = rand(), turn = rand() * 6.283, tint = rand()
          if (Math.max(Math.abs(u), Math.abs(v)) > edge) continue
          if (bank(u, v) < 1.3 || desert(u, v) > 0.1) continue
          seeds.push(u, height(u, v) - 0.03, v, 0.17 + 0.2 * size * size, turn, tint)
        }
        const count = seeds.length / 6
        if (!count) continue
        const geometry = new InstancedBufferGeometry()
        for (const [name, attribute] of Object.entries(blade)) geometry.setAttribute(name, attribute)
        geometry.setAttribute('root', new InstancedBufferAttribute(new Float32Array(count * 4), 4))
        geometry.setAttribute('tone', new InstancedBufferAttribute(new Float32Array(count * 4), 4))
        geometry.boundingSphere = new Sphere(new Vector3(x + span / 2, 3, z + span / 2), span * 0.8)
        const mesh = new Mesh(geometry, material)
        mesh.receiveShadow = true
        mesh.raycast = () => {}
        result.push({ mesh, seeds: new Float32Array(seeds) })
      }
    return result
    // The height field changes with painted water.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [water, material])
  useLayoutEffect(() => {
    for (const { mesh, seeds } of patches) {
      const root = mesh.geometry.getAttribute('root'), tone = mesh.geometry.getAttribute('tone')
      let n = 0
      for (let i = 0; i < seeds.length; i += 6) {
        const x = seeds[i], z = seeds[i + 2]
        if (occupied(x, z)) continue
        const tint = seeds[i + 5]
        root.setXYZW(n, x, seeds[i + 1], z, seeds[i + 3])
        // Follow the lawn's own broad colour variation.
        const light = 0.5 + 0.24 * Math.cos(x * 0.18 + z * 0.135) + 0.17 * Math.sin(z * 0.39 - x * 0.21)
        tone.setXYZW(n++, 0.27 + 0.14 * light + 0.1 * tint, 0.5 + 0.1 * light + 0.08 * tint, 0.06 + 0.03 * tint, seeds[i + 4])
      }
      mesh.geometry.instanceCount = n
      root.needsUpdate = tone.needsUpdate = true
    }
  }, [patches, occupied])
  useEffect(() => () => {
    for (const { mesh } of patches) mesh.geometry.dispose()
  }, [patches])
  useEffect(() => () => material.dispose(), [material])
  useFrame(({ camera }) => {
    for (const { mesh } of patches) {
      const bounds = mesh.geometry.boundingSphere!
      mesh.visible = mesh.geometry.instanceCount > 0 && bounds.distanceToPoint(camera.position) < reach
    }
  })
  return (
    <group>
      {patches.map(({ mesh }) => <primitive key={mesh.uuid} object={mesh} />)}
    </group>
  )
}
