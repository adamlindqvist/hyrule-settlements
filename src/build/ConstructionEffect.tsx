import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, InstancedMesh, MeshBasicMaterial, Object3D, Vector3 } from 'three'
import { onConstruction, useGame } from '../store'
import { height, random, smooth } from '../world/field'
import { Batch, tau, type Point } from '../world/geometry'
import { catalog, transform, type Structure } from './planning'

const puffs = 36
const glints = 12

// A four-pointed gleam, with a bright centre and amber tips.
function gleam() {
  const shape = new Batch()
  const corners: Point[] = [
    [1, 0, 0],
    [0.2, 0.2, 0],
    [0, 1.4, 0],
    [-0.2, 0.2, 0],
    [-1, 0, 0],
    [-0.2, -0.2, 0],
    [0, -1.4, 0],
    [0.2, -0.2, 0],
  ]
  for (let i = 0; i < corners.length; i++) {
    shape.tri([0, 0, 0], corners[i], corners[(i + 1) % corners.length], '#fffde3')
    const tip = (i * 3 + (i % 2 ? 2 : 1)) * 3
    shape.colors.splice(tip, 3, 1, 0.57, 0.04)
  }
  return shape.geometry()
}

function burst(building: Structure) {
  const { width, depth } = catalog[building.kind]
  const rand = random(Math.floor(building.x * 431 + building.z * 317))
  const size = Math.min(1.15, Math.sqrt(width * depth) / 4)
  // Distribute pairs of large and small clouds along the rotated foundation.
  const particles = Array.from({ length: puffs + glints }, (_, i) => {
    const spark = i >= puffs
    const a = tau * ((spark ? (i - puffs) / glints : i / puffs) + (rand() - 0.5) * 0.025)
    const u = Math.cos(a),
      v = Math.sin(a)
    const edge = 0.5 / Math.max(Math.abs(u), Math.abs(v))
    const { x, z } = transform(building, building.rotation, u * width * edge, v * depth * edge)
    const travel = (0.65 + rand() * 0.84) * size
    return {
      x,
      z,
      y: height(x, z),
      dx: Math.cos(a - building.rotation) * travel,
      dz: Math.sin(a - building.rotation) * travel,
      rise: spark ? 1.8 + rand() * 2.8 : 0.48 + rand() * 0.94,
      radius: spark ? 0.12 + rand() * 0.15 : (i % 2 ? 0.37 : 0.61) + rand() * 0.17,
      delay: spark ? 0.1 + (i % 6) * 0.06 : rand() * 0.08,
      duration: spark ? 0.75 : 0.68 + rand() * 0.32,
      twist: rand() * tau,
    }
  })
  const center = new Vector3(building.x, height(building.x, building.z), building.z)
  return {
    building,
    center,
    particles,
    size,
    age: 0,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }
}

export function ConstructionEffect() {
  const dust = useRef<InstancedMesh>(null!)
  const stars = useRef<InstancedMesh>(null!)
  const active = useRef<ReturnType<typeof burst> | null>(null)
  const pose = useMemo(() => new Object3D(), [])
  const star = useMemo(gleam, [])
  useLayoutEffect(() => {
    const colors = ['#ffe2ac', '#fff2d6', '#eac18a', '#fff7df'].map((c) => new Color(c))
    for (let i = 0; i < puffs; i++) dust.current.setColorAt(i, colors[i % colors.length])
    const stop = onConstruction((b) => {
      active.current = burst(b)
    })
    return () => {
      stop()
      star.dispose()
    }
  }, [star])

  useFrame(({ camera }, delta) => {
    const effect = active.current
    if (!effect) return
    const { world, action } = useGame.getState()
    const { building, size, reduced } = effect
    effect.age += Math.min(delta, 0.1)
    const t = effect.age
    const finished = t >= (reduced ? 0.25 : 1.15)
    if (
      finished ||
      !world.buildings.includes(building) ||
      (action.mode === 'build' && action.moving === building.id)
    ) {
      dust.current.visible = stars.current.visible = false
      active.current = null
      return
    }
    const clouds = dust.current,
      lights = stars.current
    clouds.visible = !reduced
    lights.visible = true
    clouds.count = lights.count = 0
    const zoom = Math.min(1.9, Math.max(1, camera.position.distanceTo(effect.center) / 38))
    for (const [i, p] of effect.particles.entries()) {
      const spark = i >= puffs
      if (reduced && !spark) continue
      const life = reduced ? 0.5 : (t - p.delay) / p.duration
      if (life < 0 || life >= 1) continue
      const spread = 1 - (1 - life) ** 3
      const mesh = spark ? lights : clouds
      pose.position.set(
        p.x + p.dx * spread,
        p.y + 0.12 + p.rise * (spark ? spread : life),
        p.z + p.dz * spread,
      )
      if (spark) {
        pose.quaternion.copy(camera.quaternion)
        pose.rotateZ((life - 0.5) * 0.8)
        pose.scale.setScalar(p.radius * zoom * Math.sin(Math.PI * life))
      } else {
        const r = p.radius * size * (0.4 + 0.6 * smooth(0, 0.3, life)) * (1 - smooth(0.42, 1, life))
        pose.rotation.set(p.twist, p.twist + life, life * 0.6)
        pose.scale.set(r * 1.24, r, r)
      }
      pose.updateMatrix()
      mesh.setMatrixAt(mesh.count++, pose.matrix)
    }
    ;(clouds.material as MeshBasicMaterial).opacity = 0.82 * (1 - smooth(0.2, 0.94, t))
    ;(lights.material as MeshBasicMaterial).opacity = reduced ? 1 - smooth(0.05, 0.25, t) : 1
    clouds.instanceMatrix.needsUpdate = lights.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <instancedMesh
        ref={dust}
        args={[undefined, undefined, puffs]}
        visible={false}
        frustumCulled={false}
      >
        <dodecahedronGeometry args={[1, 0]} />
        <meshBasicMaterial transparent depthWrite={false} />
      </instancedMesh>
      <instancedMesh
        ref={stars}
        args={[star, undefined, glints]}
        visible={false}
        frustumCulled={false}
        renderOrder={1}
      >
        <meshBasicMaterial vertexColors transparent depthWrite={false} />
      </instancedMesh>
    </>
  )
}
