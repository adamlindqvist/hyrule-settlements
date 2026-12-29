import { SurfaceMaterial } from '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  CircleGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
} from 'three'
import { useGame } from '../store'
import { boatGeometry } from '../build/models'
import { smooth } from '../world/field'
import { figure, distantFigure } from './figures'
import { ActorLod, drawLod, instanceFade } from './actorLod'
import { fleet, WATERLINE } from './fleet'
import { sample } from './routines'

// A fisher sits on the stern thwart, facing the bow. Same proportions as the
// villagers ashore: the waist is the pivot, the arms hang from the shoulders.
const SEAT = { y: 0.33, z: -0.55 }

const village = () => ({
  ...boatGeometry(), body: figure('fisher'), far: distantFigure('fisher')!, arm: figure('arm'),
})
// The lake fishers bring their own boat and figures to the same animation.
export function createFleetMeshes(capacity: number, parts: ReturnType<typeof village> = village()) {
  const paint = new SurfaceMaterial({ kind: 'craft', vertexColors: true, side: DoubleSide })
  const figurePaint = new SurfaceMaterial({ kind: 'craft', vertexColors: true, side: DoubleSide, onBeforeCompile: instanceFade })
  const hull = new InstancedMesh(parts.hull, paint, capacity)
  const tackle = new InstancedMesh(parts.tackle, paint, capacity)
  const body = new InstancedMesh(parts.body, figurePaint, capacity)
  const far = new InstancedMesh(parts.far, figurePaint, capacity)
  const lod = new ActorLod()
  const arms = new InstancedMesh(parts.arm, paint, capacity * 2)
  // The sun's shadow map is cached between edits. Keep moving hulls out of it.
  const shadow = new InstancedMesh(
    new CircleGeometry(1, 16).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: '#12394b', transparent: true, opacity: 0.32, depthWrite: false }),
    capacity,
  )
  const meshes = [hull, tackle, body, far, arms, shadow]
  for (const mesh of meshes) {
    mesh.frustumCulled = false
    mesh.receiveShadow = mesh !== shadow
    mesh.count = 0
  }
  const pose = new Object3D(),
    root = new Matrix4(),
    upper = new Matrix4()
  function local(parent: Matrix4, x: number, y: number, z: number, pitch = 0, roll = 0) {
    pose.position.set(x, y, z)
    pose.rotation.set(pitch, 0, roll, 'YXZ')
    pose.scale.setScalar(1)
    pose.updateMatrix()
    return pose.matrix.premultiply(parent)
  }
  return {
    meshes,
    lod,
    draw(p: ReturnType<typeof sample>, t: number, i: number, boatId: object) {
      // Follow the heading but stay flat on the water as the hull rocks.
      pose.position.set(p.x - 0.38, WATERLINE, p.z - 0.2)
      pose.rotation.set(0, p.heading, 0)
      pose.scale.set(0.72, 1, 1.53)
      pose.updateMatrix()
      shadow.setMatrixAt(shadow.count++, pose.matrix)

      const sway = p.activity === 'walk' ? 0.6 : 1
      pose.position.set(p.x, WATERLINE + 0.02 + 0.03 * Math.sin(t * 1.9 + i * 1.7) * sway, p.z)
      pose.rotation.set(
        0.035 * Math.sin(t * 1.3 + i) * sway,
        p.heading,
        0.06 * Math.sin(t * 1.1 + i * 2.3) * sway,
        'YXZ',
      )
      pose.scale.setScalar(1)
      pose.updateMatrix()
      root.copy(pose.matrix)
      hull.setMatrixAt(hull.count++, root)
      // Ease the rod out once the boat has settled at its fishing spot.
      const fishing =
        p.activity === 'work' ? smooth(0, 0.8, Math.min(p.elapsed, p.remaining)) : 0
      const look = 0.15 * Math.sin(t * 0.7 + i)
      upper.copy(local(root, 0, SEAT.y, SEAT.z, 0.05 * Math.sin(t * 1.6 + i), look * 0.3))
      const fade = lod.detail(boatId, upper.elements[12], upper.elements[13]+.5, upper.elements[14], 1.3)
      drawLod(body, far, fade, upper)
      if (fishing > 0.5) tackle.setMatrixAt(tackle.count++, root)
      const tug = fishing * 0.12 * Math.max(0, Math.sin(t * 2.3 + i)) ** 4
      for (const s of [-1, 1]) {
        // Hands rest on the knees while sailing and grip the rod while fishing.
        const rest = -0.55,
          reach = -1.15 - tug
        const pitch = rest + (reach - rest) * fishing
        const roll = s * (0.105 + (s > 0 ? 0 : 0.25) * fishing)
        arms.setMatrixAt(arms.count++, local(upper, 0.25 * s, 0.406, 0, pitch, roll))
      }
    },
    dispose() {
      for (const part of Object.values(parts)) part.dispose()
      shadow.geometry.dispose()
      shadow.material.dispose()
      for (const mesh of meshes) mesh.dispose()
      figurePaint.dispose()
      paint.dispose()
    },
  }
}

// Fishing boats ride the current with a gentle bob and roll. They are
// ambient, like the villagers: never picked, never in the way of building.
export function Boats() {
  const world = useGame((s) => s.world)
  const moving = useGame((s) => (s.action.mode === 'build' ? s.action.moving : null))
  const boats = useMemo(() => fleet(world), [world.buildings, world.roads, world.removed, world.seed, world.water])
  const capacity = 2 ** Math.ceil(Math.log2(Math.max(4, boats.length)))
  const cast = useMemo(() => createFleetMeshes(capacity), [capacity])
  useEffect(() => () => cast.dispose(), [cast])
  useFrame(({ clock, camera, size }, dt) => {
    cast.lod.setView(camera.projectionMatrix, camera.matrixWorldInverse, size.height, dt)
    const t = clock.elapsedTime
    for (const mesh of cast.meshes) mesh.count = 0
    boats.forEach((boat, i) => {
      if (boat.owner !== moving) cast.draw(sample(boat, t), t, i, boat)
    })
    for (const mesh of cast.meshes) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <group>
      {cast.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </group>
  )
}
