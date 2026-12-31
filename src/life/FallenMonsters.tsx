import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending, Color, DoubleSide, ExtrudeGeometry, IcosahedronGeometry, Object3D, RingGeometry, Shape, Vector3,
  type InstancedMesh,
} from 'three'
import { height, random, smooth } from '../world/field'
import { Batch, tau } from '../world/geometry'
import { bursts, type Burst, type Fallen } from './defeat'
import type { Raids } from './raids'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const puffCount = 640, starCount = 360, flareCount = 48
const smokeTime = 1.15, starTime = 1.2, ringTime = 0.6, flashTime = 0.26

const hot = new Color('#ff5fd8').multiplyScalar(2.4)
const smoke = ['#6a2a9c', '#48217a', '#8a3cb4', '#33204f'].map(c => new Color(c))
const earth = ['#c9ab80', '#a88a68', '#dcc59c'].map(c => new Color(c))
const ringColor = new Color(1.9, 0.7, 3), dustRing = new Color(1.1, 0.85, 0.5)
const up = new Vector3(0, 1, 0)
const flashColor = new Color(5, 3.6, 5.5)

// Shared throws. Each burst starts at its own place in the list.
const throws = (() => {
  const rand = random(7741)
  return Array.from({ length: 97 }, () => ({ angle: tau * rand(), rise: rand(), reach: 0.55 + 0.45 * rand(), size: 0.7 + 0.6 * rand(), spin: 4 + 7 * rand() }))
})()

function starGeometry() {
  const shape = new Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.44 : 1, a = i * Math.PI / 5
    shape[i ? 'lineTo' : 'moveTo'](r * Math.sin(a), r * Math.cos(a))
  }
  return new ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: false }).translate(0, 0, -0.12)
}

// The burst that swallows a beaten monster: a flash, a ring along the ground,
// billowing violet smoke and a shower of gold stars. ForestLife draws the body.
export function FallenMonsters({ raids }: { raids: Raids }) {
  const puffs = useRef<InstancedMesh>(null!)
  const stars = useRef<InstancedMesh>(null!)
  const rings = useRef<InstancedMesh>(null!)
  const flashes = useRef<InstancedMesh>(null!)
  const { pose, tint, eye, normal, models } = useMemo(() => {
    const b = new Batch()
    b.blob(0, 0, 0, 1, 0.92, 1, 7, '#ffffff', random(318))
    return {
      pose: new Object3D(), tint: new Color(), eye: new Vector3(), normal: new Vector3(),
      models: {
        puff: b.geometry(), star: starGeometry(),
        ring: new RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2), flash: new IcosahedronGeometry(1, 2),
      },
    }
  }, [])
  useEffect(() => () => {
    for (const geometry of Object.values(models)) geometry.dispose()
  }, [models])

  useFrame(({ camera, size: view }) => {
    const meshes = [puffs.current, stars.current, rings.current, flashes.current]
    for (const mesh of meshes) mesh.count = 0
    const still = reduced.matches

    function add(mesh: InstancedMesh, capacity: number, color?: Color) {
      if (mesh.count >= capacity) return
      pose.updateMatrix()
      if (color) mesh.setColorAt(mesh.count, color)
      mesh.setMatrixAt(mesh.count++, pose.matrix)
    }

    function draw({ to, push }: Fallen, { size, along, dust }: Burst, age: number, seed: number) {
      const x = to.x + along * Math.sin(push), z = to.z + along * Math.cos(push)
      const y = to.y + (dust ? 0.1 : 0.32 * size)
      // Keep the burst readable when the camera is far away.
      const depth = Math.max(1, -eye.set(x, y, z).applyMatrix4(camera.matrixWorldInverse).z)
      const pixels = size * view.height * camera.projectionMatrix.elements[5] / (2 * depth)
      const r = size * Math.min(2.2, Math.max(1, 44 / pixels))

      const flash = age / flashTime
      if (!dust && !still && flash < 1) {
        pose.position.set(x, y, z)
        pose.rotation.set(0, 0, 0)
        pose.scale.setScalar(r * 0.62 * Math.sqrt(flash))
        add(flashes.current, flareCount, tint.copy(flashColor).multiplyScalar((1 - flash) ** 2))
      }
      const wave = age / ringTime
      if (wave < 1) {
        pose.position.set(x, to.y + 0.22, z)
        pose.rotation.set(0, 0, 0)
        // Lay the ring along a hillside. Bridges and water are level.
        const slope = (dx: number, dz: number) => (height(x + dx, z + dz) - height(x - dx, z - dz)) / (2 * r)
        if (Math.abs(height(x, z) - to.y) < 0.5) {
          normal.set(-slope(r, 0), 1, -slope(0, r)).normalize()
          pose.quaternion.setFromUnitVectors(up, normal)
        }
        const spread = r * (0.3 + 1.5 * (1 - (1 - wave) ** 3))
        pose.scale.set(spread, 1, spread)
        add(rings.current, flareCount, tint.copy(dust ? dustRing : ringColor).multiplyScalar((1 - wave) ** 1.5))
      }
      const t = age / smokeTime
      if (t < 1) {
        const count = dust ? 14 : size > 3 ? 36 : 20
        const paints = dust ? earth : smoke
        const out = 1 - (1 - t) ** 4
        for (let i = 0; i < count; i++) {
          const p = throws[(seed + i) % throws.length]
          const angle = tau * i / count + 0.5 * p.angle
          const reach = r * p.reach * (dust ? 1.25 : 0.82) * (0.15 + 0.85 * out)
          pose.position.set(x + Math.sin(angle) * reach, y + r * (dust ? 0.18 * p.rise * out : (0.75 * p.rise - 0.12) * out + 0.55 * t * t), z + Math.cos(angle) * reach)
          pose.rotation.set(p.angle, p.angle * 2 + age * 1.3, 0)
          pose.scale.setScalar(r * p.size * (dust ? 0.2 : 0.3) * smooth(0, 0.12, t) * (1 - smooth(0.35, 1, t)))
          tint.copy(paints[i % paints.length])
          if (!dust) tint.lerp(hot, (0.45 + 0.4 * p.rise) * (1 - smooth(0, 0.22, t)))
          add(puffs.current, puffCount, tint)
        }
      }
      const s = age / starTime
      if (dust || still || s >= 1) return
      const count = size > 3 ? 18 : size > 1.8 ? 9 : 5
      for (let i = 0; i < count; i++) {
        const p = throws[(seed + 41 + i) % throws.length]
        const angle = tau * i / count + 0.4 * p.angle
        const reach = r * (0.25 + 1.35 * p.reach * (1 - (1 - s) ** 2))
        pose.position.set(x + Math.sin(angle) * reach, y + r * ((1.9 + 1.7 * p.rise) * s - 2.5 * s * s), z + Math.cos(angle) * reach)
        // Turn towards the camera, then roll, so the points always show.
        pose.quaternion.copy(camera.quaternion)
        pose.rotateZ(p.angle + p.spin * s)
        pose.rotateY(0.6 * Math.sin(p.spin * s))
        pose.scale.setScalar(Math.min(0.75, 0.17 * r) * p.size * smooth(0, 0.08, s) * (1 - smooth(0.6, 1, s)))
        add(stars.current, starCount)
      }
    }

    for (const fallen of raids.fallen) {
      const { kind } = fallen.raider
      const seed = Math.abs(Math.round(fallen.from.x * 37 + fallen.from.z * 53))
      bursts(kind).forEach((burst, i) => {
        const age = fallen.age - burst.at
        if (age >= 0) draw(fallen, burst, age, seed + 11 * i)
      })
    }
    for (const mesh of meshes) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  })

  return <group>
    <instancedMesh ref={puffs} args={[models.puff, undefined, puffCount]} visible={false} frustumCulled={false} raycast={() => null}>
      <surfaceMaterial kind="plaster" vertexColors flatShading />
    </instancedMesh>
    <instancedMesh ref={stars} args={[models.star, undefined, starCount]} visible={false} frustumCulled={false} raycast={() => null}>
      <meshBasicMaterial color={[2.6, 1.75, 0.45]} fog={false} />
    </instancedMesh>
    <instancedMesh ref={rings} args={[models.ring, undefined, flareCount]} visible={false} frustumCulled={false} raycast={() => null}>
      <meshBasicMaterial transparent blending={AdditiveBlending} depthWrite={false} side={DoubleSide} fog={false} />
    </instancedMesh>
    <instancedMesh ref={flashes} args={[models.flash, undefined, flareCount]} visible={false} frustumCulled={false} raycast={() => null}>
      <meshBasicMaterial transparent blending={AdditiveBlending} depthWrite={false} fog={false} />
    </instancedMesh>
  </group>
}
