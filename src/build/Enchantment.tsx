import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, type Mesh } from 'three'
import type { Raids } from '../life/raids'
import { Batch, tau } from '../world/geometry'
import type { Structure } from './planning'
import { gem } from './zoraModels'

const gold = '#ffcb52', aqua = '#54ffff', violet = '#a482ff', blue = '#324b9b'

function ornaments(item: Structure) {
  const b = new Batch()
  if (item.kind === 'tower') {
    for (const x of [-1.52, 1.52]) for (const z of [-1.52, 1.52]) {
      b.column(x, 4.4, z, 0.22, 0.36, 0.64, 6, blue)
      b.column(x, 5, z, 0.37, 0.34, 0.13, 6, gold)
      gem(b, x, 5.08, z, 0.29, aqua)
    }
    b.box(0, 4.39, 0, 3.51, 0.15, 3.51, aqua)
    gem(b, 0, 9.18, 0, 0.38, violet)
  } else if (item.kind === 'well') {
    b.column(0, 0.86, 0, 0.76, 0.76, 0.05, 16, '#41ffba')
    for (const x of [-0.88, 0.88]) gem(b, x, 0.93, 0.48, 0.23, '#39ffaf')
    for (const [size, depth, color] of [[1.38, 0.25, gold], [1.22, 0.29, '#38ff9c']] as const) {
      b.box(0, 3.77, 0, size, size / 3, depth, color)
      b.box(0, 3.77, 0, size / 3, size, depth, color)
    }
  } else if (item.kind === 'forge') {
    for (const side of [-1, 1]) {
      const a = side * 0.72
      const part = (d: number, w: number, h: number, color: string) =>
        b.box(-Math.sin(a) * d, 4.32 + Math.cos(a) * d, side * 0.14, w, h, 0.2, color, a)
      part(-1.01, 0.24, 0.85, blue)
      part(-0.65, 1.08, 0.21, gold)
      part(0.39, 0.36, 1.91, aqua)
      part(1.34, 0.25, 0.25, '#f4ffff')
      gem(b, side * 1.96, 1.97, 1.62, 0.32, violet)
    }
    gem(b, 0, 3.81, 0.34, 0.3, violet)
  } else if (item.kind === 'castle') {
    for (let i = 0; i < 12; i++) {
      const a = tau * (i + 0.5) / 12
      const x = 8.15 * Math.sin(a), z = 6.7 * Math.cos(a)
      b.column(x, -0.5, z, 0.43, 0.29, 1.01, 6, blue)
      b.column(x, 0.5, z, 0.32, 0.47, 0.21, 6, gold)
      gem(b, x, 0.7, z, 0.43, aqua)
    }
  }
  return b.geometry()
}

function Barrier({ raids, id }: { raids: Raids; id: string }) {
  const dome = useRef<Mesh>(null!)
  useFrame(() => { dome.current.visible = raids.shield(id) > 0 })
  return (
    <mesh ref={dome} scale={[10.4, 17.6, 9.5]} raycast={() => null}>
      <sphereGeometry args={[1, 48, 24, 0, tau, 0, Math.PI / 2]} />
      <shaderMaterial transparent depthWrite={false}
        vertexShader={`
          varying float rim;
          void main() {
            vec4 p = modelViewMatrix * vec4(position, 1.);
            rim = 1. - max(0., dot(normalize(normalMatrix * normal), normalize(-p.xyz)));
            gl_Position = projectionMatrix * p;
          }`}
        fragmentShader={`
          varying float rim;
          void main() {
            gl_FragColor = vec4(0.12, 0.84, 1., 0.09 + 0.82 * pow(rim, 2.5));
            #include <colorspace_fragment>
          }`} />
    </mesh>
  )
}

export function Enchantment({ item, floor, raids }: { item: Structure; floor: number; raids: Raids }) {
  const geometry = useMemo(() => ornaments(item), [item])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <group position={[item.x, floor, item.z]} rotation-y={item.rotation}>
      <mesh userData={{ item }} geometry={geometry}>
        <surfaceMaterial vertexColors side={DoubleSide} emissive="#25203d" />
      </mesh>
      {item.kind === 'castle' && <Barrier raids={raids} id={item.id} />}
    </group>
  )
}
