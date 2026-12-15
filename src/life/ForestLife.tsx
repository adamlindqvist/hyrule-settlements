import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  type BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Frustum,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  Sphere,
} from 'three'
import { useGame } from '../store'
import { height, smooth } from '../world/field'
import { Campsite } from './Campsite'
import { sample } from './routines'
import { forestLife, type Troll } from './trolls'
import { trollBody, trollEyes, trollHead, trollLimb } from './trollModels'

function seated(activity: string) {
  return activity === 'nap' || activity === 'eat' || activity === 'warm'
}

function createTrolls(capacity: number) {
  const paint = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  const shade = new MeshBasicMaterial({
    color: '#371e15',
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  })
  const meshes: InstancedMesh[] = []
  function batch(
    geometry: BufferGeometry,
    count = capacity,
    material: MeshLambertMaterial | MeshBasicMaterial = paint,
  ) {
    const mesh = new InstancedMesh(geometry, material, count)
    mesh.frustumCulled = false
    mesh.receiveShadow = material === paint
    mesh.count = 0
    meshes.push(mesh)
    return mesh
  }
  const heads = [0, 1, 2].map((v) => batch(trollHead(v)))
  const coats = [0, 1, 2].map((v) => batch(trollBody(v)))
  const eyes = batch(trollEyes())
  const arms = batch(trollLimb('arm'), capacity * 2)
  const legs = batch(trollLimb('leg'), capacity * 2)
  const snack = batch(trollLimb('snack'))
  const shadow = batch(new CircleGeometry(0.39, 12).rotateX(-Math.PI / 2), capacity, shade)
  const pose = new Object3D(),
    view = new Frustum(),
    bounds = new Sphere(undefined, 1.65),
    root = new Matrix4(),
    upper = new Matrix4(),
    hand = new Matrix4()
  function local(parent: Matrix4, x: number, y: number, z: number, pitch = 0, yaw = 0, roll = 0) {
    pose.position.set(x, y, z)
    pose.rotation.set(pitch, yaw, roll, 'YXZ')
    pose.scale.setScalar(1)
    pose.updateMatrix()
    return pose.matrix.premultiply(parent)
  }
  function draw(person: Troll, time: number, i: number) {
    const p = sample(person, time)
    const y = height(p.x, p.z) + 0.035
    bounds.center.set(p.x, y + 0.8, p.z)
    if (!view.intersectsSphere(bounds)) return
    const t = time + i * 1.37
    const walking = p.activity === 'walk'
    const gait = smooth(
      0,
      0.18,
      Math.min(
        p.previousActivity === 'walk' ? 1 : p.elapsed,
        p.nextActivity === 'walk' ? 1 : p.remaining,
      ),
    )
    const wave = walking ? gait * Math.sin(p.stride * 6.4 + i * 0.83) : 0
    const ease = smooth(0, 0.65, Math.min(p.elapsed, p.remaining))
    const nap = p.activity === 'nap' ? ease : 0
    const eat = p.activity === 'eat' ? ease : 0
    const warm = p.activity === 'warm' ? ease : 0
    // Keep seated through a change of activity at the same spot.
    const sit = seated(p.activity)
      ? smooth(
          0,
          0.65,
          Math.min(
            seated(p.previousActivity) ? 1 : p.elapsed,
            seated(p.nextActivity) ? 1 : p.remaining,
          ),
        )
      : 0
    const bite = (0.5 + 0.5 * Math.sin(t * 3.2)) * eat
    const look = (p.activity === 'watch' ? 0.73 : 0.14) * Math.sin(t * 1.65) * (1 - nap)
    const breath = Math.sin(t * 3.2)
    const bob = Math.abs(wave) * 0.047 + 0.012 * breath
    // Follow the ground even on long, sloping legs of a patrol.
    pose.position.set(p.x, y, p.z)
    pose.rotation.set(0, p.heading, 0)
    pose.scale.setScalar(person.scale)
    pose.updateMatrix()
    root.copy(pose.matrix)
    shadow.setMatrixAt(shadow.count++, root)
    const hip = 0.455 + bob - 0.302 * sit
    upper.copy(local(root, 0, hip, 0, 0.25 + 0.13 * nap + 0.035 * breath, look * 0.25, 0.07 * wave))
    const body = coats[person.variant],
      head = heads[person.variant]
    body.setMatrixAt(body.count++, upper)
    const face = local(upper, 0, 0.663, 0.097, -0.25 + nap * 0.68 + bite * 0.17, look, 0.2 * nap)
    head.setMatrixAt(head.count++, face)
    if (nap < 0.55) eyes.setMatrixAt(eyes.count++, face)
    for (const s of [-1, 1]) {
      legs.setMatrixAt(
        legs.count++,
        local(root, s * 0.148, hip, 0, s * wave * 0.57 - sit * 1.41, s * sit * 0.34, s * 0.13),
      )
      const reach = 0.46 + s * wave * 0.51 + sit * 0.57 + warm * (0.55 + 0.1 * breath)
      const lift = s === 1 ? eat * 0.45 + bite * 0.66 : 0
      const arm = local(
        upper,
        s * 0.303,
        0.405,
        0,
        -reach - lift,
        -s * (0.11 * warm + 0.27 * eat),
        s * 0.16,
      )
      arms.setMatrixAt(arms.count++, arm)
      if (s === 1 && eat > 0.2) {
        hand.copy(arm)
        snack.setMatrixAt(snack.count++, local(hand, -0.12, -0.54, 0.061))
      }
    }
  }
  return {
    meshes,
    setView(projection: Matrix4, inverse: Matrix4) {
      view.setFromProjectionMatrix(root.multiplyMatrices(projection, inverse))
    },
    draw,
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose()
        mesh.dispose()
      }
      paint.dispose()
      shade.dispose()
    },
  }
}

export function ForestLife() {
  const world = useGame((s) => s.world)
  const { people, sites, occupied } = useMemo(() => forestLife(world), [world])
  const cast = useMemo(() => createTrolls(Math.max(1, people.length)), [people.length])
  useEffect(() => () => cast.dispose(), [cast])
  useFrame(({ clock, camera }) => {
    cast.setView(camera.projectionMatrix, camera.matrixWorldInverse)
    for (const mesh of cast.meshes) mesh.count = 0
    people.forEach((person, i) => cast.draw(person, clock.elapsedTime, i))
    for (const mesh of cast.meshes) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <group>
      {sites.map((site) => (
        <Campsite key={site.id} site={site} lit={occupied.includes(site)} />
      ))}
      {cast.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </group>
  )
}
