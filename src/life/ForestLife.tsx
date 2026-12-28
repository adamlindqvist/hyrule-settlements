import { SurfaceMaterial } from '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  type BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Frustum,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  Sphere,
  Vector3,
} from 'three'
import { useGame } from '../store'
import { height, lookout, smooth } from '../world/field'
import { Campsite } from './Campsite'
import { battlePose, type Raider, type Raids } from './raids'
import { FrozenMonsters } from './FrozenMonsters'
import { raiderTypes, maxRaidSize } from './waves'
import { sleeperPost } from './castleGuard'
import { guardDuration, guardMood, taps } from './castleFun'
import { sample, routine } from './routines'
import { forestLife, type Troll } from './trolls'
import { hinoxHead, hinoxParts, shoulder } from './hinox'
import { giantPose, giantParts, hipHeight, shoulderWidth } from './stoneGiant'
import { trollBody, trollEyes, trollHead, trollLimb, trollWeapon } from './trollModels'
import { ActorLod } from './actorLod'

function seated(activity: string) {
  return activity === 'nap' || activity === 'eat' || activity === 'warm'
}

const variants = [0, 1, 2, 3, 4, 5]
const raiders = variants.map((variant): Troll => {
  const idle = routine('raid', 'troll', [{ x: 0, y: 0, z: 0 }], 1, 0)
  idle.wait(1, 'rest', 0)
  return { ...idle.finish(), variant }
})

const guards = [-1, 1].map((s): Troll => {
  const post = { ...lookout, x: lookout.x - 0.58, z: lookout.z + s * 3.9 }
  const patrol = routine('fortress', 'troll', [post], 1, s > 0 ? 0.4 : 0, 1.28)
  patrol.wait(6, 'watch', Math.PI / 2 - s * 0.21)
  patrol.wait(4, 'rest', Math.PI / 2)
  return { ...patrol.finish(), variant: 2 }
})
// A third guard sleeps against the gate tower until somebody pokes him.
const dozer = ((): Troll => {
  const nap = routine('fortress', 'troll', [sleeperPost], 1, 0, 1.34)
  nap.wait(60, 'nap', Math.PI / 2 + 0.28)
  return { ...nap.finish(), variant: 1 }
})()

function createTrolls(capacity: number) {
  const paint = new SurfaceMaterial({ kind: 'cloth', vertexColors: true, side: DoubleSide })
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
    material: SurfaceMaterial | MeshBasicMaterial = paint,
  ) {
    const mesh = new InstancedMesh(geometry, material, count)
    mesh.frustumCulled = false
    mesh.receiveShadow = material !== shade
    mesh.count = 0
    meshes.push(mesh)
    return mesh
  }
  const granite = new SurfaceMaterial({ kind: 'rock', vertexColors: true, side: DoubleSide })
  const lod = new ActorLod()
  function models(near: boolean) {
    const stone = giantParts(near), hinox = hinoxParts(near)
    return {
      slab: batch(stone.trunk, 1, granite), fists: batch(stone.arm, 2, granite),
      feet: batch(stone.leg, 2, granite),
      torso: batch(hinox.body, 1), cyclops: batch(hinoxHead(near), 1),
      hands: batch(hinox.arm, 2), boots: batch(hinox.leg, 2),
      trolls: variants.map(v => ({
        head: batch(trollHead(v, near)), body: batch(trollBody(v, near)),
        arms: batch(trollLimb('arm', v, near), capacity * 2),
        legs: batch(trollLimb('leg', v, near), capacity * 2),
        weapon: v >= 2 ? batch(trollWeapon(v, near), capacity * (v === 4 ? 2 : 1)) : null,
      })),
    }
  }
  const near = models(true), far = models(false)
  const hinoxShadow = new Vector3(1.7, 1, 1.4)
  const eyes = batch(trollEyes())
  const snack = batch(trollLimb('snack'))
  const shadowScale = new Vector3(2.6, 1, 1.75)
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
  function draw(person: Troll, time: number, i: number, fighter?: Raider, mood?: ReturnType<typeof guardMood>) {
    const normal = sample(person, time)
    const p = fighter ? battlePose(normal, fighter) : normal
    const y = fighter || person.owner === 'fortress' ? p.y : height(p.x, p.z) + 0.035
    const scale = fighter ? raiderTypes[fighter.kind].scale : person.scale
    bounds.radius = 1.85 * scale
    bounds.center.set(p.x, y + 0.8 * scale, p.z)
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
    // The poked guard blends between sitting asleep and standing to attention.
    const nap = mood ? 1 - mood.awake : p.activity === 'nap' ? ease : 0
    const eat = p.activity === 'eat' ? ease : 0
    const warm = p.activity === 'warm' ? ease : 0
    // Keep seated through a change of activity at the same spot.
    const sit = mood ? 1 - mood.awake : seated(p.activity)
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
    pose.position.set(p.x, y + 0.85 * (mood?.hop ?? 0), p.z)
    pose.rotation.set(0, p.heading, 0)
    pose.scale.setScalar(scale)
    pose.updateMatrix()
    root.copy(pose.matrix)
    shadow.setMatrixAt(shadow.count++, root)
    const hip = 0.455 + bob - 0.302 * sit
    upper.copy(local(root, 0, hip, 0, 0.25 + 0.13 * nap + 0.035 * breath, look * 0.25, 0.07 * wave))
    const set = lod.detailed(fighter ?? person, p.x, y + .8*scale, p.z, 1.65*scale) ? near : far
    const { arms, legs, body, head, weapon } = set.trolls[person.variant]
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
      const strike = fighter ? Math.sin((Math.PI * fighter.swing) / 0.32) : 0
      const salute = s === 1 ? mood?.salute ?? 0 : 0
      const lift = s === 1 ? eat * 0.45 + bite * 0.66 + strike + 1.75 * salute : 0
      const arm = local(
        upper,
        s * (person.variant === 2 ? .38 : person.variant === 4 ? .259 : .303),
        0.405,
        0,
        -reach - lift,
        -s * (0.11 * warm + 0.27 * eat + 0.5 * salute),
        s * 0.16,
      )
      arms.setMatrixAt(arms.count++, arm)
      if (fighter && weapon && (s === 1 || person.variant === 4))
        weapon.setMatrixAt(weapon.count++, arm)
      if (s === 1 && eat > 0.2) {
        hand.copy(arm)
        snack.setMatrixAt(snack.count++, local(hand, -0.12, -0.54, 0.061))
      }
    }
  }
  return {
    meshes,
    drawHinox(f: Raider, time: number) {
      const { torso, cyclops, hands, boots } = lod.detailed(f, f.x, f.y + 2, f.z, 1.85 * raiderTypes.hinox.scale) ? near : far
      pose.position.set(f.x, f.y, f.z)
      pose.rotation.set(0, f.heading, 0)
      pose.scale.setScalar(raiderTypes.hinox.scale)
      pose.updateMatrix()
      root.copy(pose.matrix)
      const step = f.walking ? Math.sin(f.stride * 2.9) : 0
      const strike = Math.sin(Math.PI * f.swing / .32)
      const breath = Math.sin(time * 2.2)
      shadow.setMatrixAt(shadow.count++, local(root, 0, .01, 0).scale(hinoxShadow))
      upper.copy(local(root, 0, .464 + .039 * Math.abs(step) + .009 * breath, 0,
        .07 + .12 * strike, .105 * step - .29 * strike, .055 * step))
      torso.setMatrixAt(torso.count++, upper)
      cyclops.setMatrixAt(cyclops.count++, local(upper, 0, .966, .41, -.32 + .035 * breath, -.12 * step))
      for (const side of [-1, 1]) {
        const swing = side * step
        boots.setMatrixAt(boots.count++, local(root, side * .257, .468 + .093 * Math.max(0, swing),
          .219 * swing, 0, side * .17))
        hands.setMatrixAt(hands.count++, local(upper, side * shoulder, .884, 0,
          -.084 - swing * .31 - (side === 1 ? 1.44 : -.32) * strike, 0, side * (.248 + .021 * breath)))
      }
    },
    drawGiant(f: Raider) {
      const scale = raiderTypes.stone.scale
      const { slab, feet, fists } = lod.detailed(f, f.x, f.y + scale, f.z, 1.82 * scale) ? near : far
      pose.position.set(f.x, f.y, f.z)
      pose.rotation.set(0, f.heading, 0)
      pose.scale.setScalar(scale)
      pose.updateMatrix()
      root.copy(pose.matrix)
      const step = f.walking ? Math.sin(f.stride * 2.45) : 0
      const body = giantPose(step, f.strike)
      shadow.setMatrixAt(shadow.count++, local(root, 0, .01, 0).scale(shadowScale))
      upper.copy(local(root, 0, body.y, 0, 0, body.yaw, body.roll))
      slab.setMatrixAt(slab.count++, upper)
      for (const side of [-1, 1]) {
        const swing = side * step
        feet.setMatrixAt(feet.count++, local(root, side * .32, hipHeight + .1 * Math.max(0, swing), .21 * swing))
        const arm = body.arm(side)
        fists.setMatrixAt(fists.count++, local(upper, side * shoulderWidth, -.08, 0, arm.pitch, 0, arm.roll))
      }
    },
    setView(projection: Matrix4, inverse: Matrix4, height: number) {
      lod.setView(projection, inverse, height)
      view.setFromProjectionMatrix(root.multiplyMatrices(projection, inverse))
    },
    draw,
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose()
        mesh.dispose()
      }
      granite.dispose()
      paint.dispose()
      shade.dispose()
    },
  }
}

export function ForestLife({ raids }: { raids: Raids }) {
  const world = useGame((s) => s.world)
  const { people, sites, occupied } = useMemo(() => forestLife(world), [world.buildings, world.roads, world.removed, world.seed])
  const cast = useMemo(() => createTrolls(people.length + guards.length + 1 + maxRaidSize), [people.length])
  useEffect(() => () => cast.dispose(), [cast])
  const poke = useRef({ count: taps.guard, at: -Infinity })
  useFrame(({ clock, camera, size }) => {
    cast.setView(camera.projectionMatrix, camera.matrixWorldInverse, size.height)
    for (const mesh of cast.meshes) mesh.count = 0
    people.forEach((person, i) => cast.draw(person, clock.elapsedTime, i))
    guards.forEach((guard, i) => cast.draw(guard, clock.elapsedTime, i))
    const time = clock.elapsedTime
    if (poke.current.count !== taps.guard) {
      // Let him finish his salute before he can be startled again.
      const count = taps.guard
      poke.current = { count, at: time - poke.current.at > guardDuration ? time : poke.current.at }
    }
    cast.draw(dozer, time, 2, undefined, guardMood(time - poke.current.at))
    raids.trolls.forEach((f, i) => {
      const variant = raiderTypes[f.kind].variant
      if (!f.hp || f.gateDelay) return
      if (f.kind === 'stone') cast.drawGiant(f)
      else if (f.kind === 'hinox') cast.drawHinox(f, clock.elapsedTime)
      else if (variant !== null) cast.draw(raiders[variant], clock.elapsedTime, i, f)
    })
    for (const mesh of cast.meshes) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <group>
      <FrozenMonsters raids={raids} />
      {sites.map((site) => (
        <Campsite key={site.id} site={site} lit={occupied.includes(site)} />
      ))}
      {cast.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </group>
  )
}
