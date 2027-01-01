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
import { cheerDuration, battlePose, type Raider, type Raids } from './raids'
import { FrozenMonsters } from './FrozenMonsters'
import { RaidTriumph } from './RaidTriumph'
import { raiderTypes, maxRaidSize } from './waves'
import { sleeperPost } from './castleGuard'
import { guardDuration, guardMood, taps } from './castleFun'
import { sample, routine } from './routines'
import { forestLife, type Troll } from './trolls'
import { hinoxHead, hinoxParts, shoulder } from './hinox'
import { giantPose, giantParts, hipHeight, shoulderWidth } from './stoneGiant'
import { trollBody, trollEyes, trollHead, trollLimb, trollWeapon } from './trollModels'
import { armyHead, armLength } from './armyModels'
import { armyMotion } from './armyMotion'
import { ActorLod, drawLod, instanceFade } from './actorLod'
import { fallPose, type Fallen } from './defeat'
import { FallenMonsters } from './FallenMonsters'

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

function seated(activity: string) {
  return activity === 'nap' || activity === 'eat' || activity === 'warm'
}

const variants = [0, 1, 2, 3, 4, 5, 6]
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

export function createTrolls(capacity: number, giants = 1) {
  const paint = new SurfaceMaterial({ kind: 'cloth', vertexColors: true, side: DoubleSide })
  const figurePaint = new SurfaceMaterial({ kind: 'cloth', vertexColors: true, side: DoubleSide, onBeforeCompile: instanceFade })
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
    material: SurfaceMaterial | MeshBasicMaterial = figurePaint,
  ) {
    const mesh = new InstancedMesh(geometry, material, count)
    mesh.frustumCulled = false
    mesh.receiveShadow = material !== shade
    mesh.count = 0
    meshes.push(mesh)
    return mesh
  }
  const granite = new SurfaceMaterial({ kind: 'rock', onBeforeCompile: instanceFade, vertexColors: true, side: DoubleSide })
  const lod = new ActorLod()
  function models(near: boolean) {
    const stone = giantParts(near), hinox = hinoxParts(near)
    return {
      slab: batch(stone.trunk, giants, granite), fists: batch(stone.arm, 2 * giants, granite),
      feet: batch(stone.leg, 2 * giants, granite),
      torso: batch(hinox.body, giants), cyclops: batch(hinoxHead(near), giants),
      hands: batch(hinox.arm, 2 * giants), boots: batch(hinox.leg, 2 * giants),
      sleepingBokoblin: batch(armyHead(raiderTypes.regular.variant, near, true)),
      trolls: variants.map(v => ({
        head: batch(trollHead(v, near)), body: batch(trollBody(v, near)),
        arms: batch(trollLimb('arm', v, near), capacity * 2),
        legs: batch(trollLimb('leg', v, near), capacity * 2),
        weapon: v >= 3 ? batch(trollWeapon(v, near), capacity) : null,
      })),
    }
  }
  const near = models(true), far = models(false)
  const hinoxShadow = new Vector3(1.7, 1, 1.4)
  const eyes = batch(trollEyes(), capacity, paint)
  const snack = batch(trollLimb('snack'), capacity, paint)
  const shadowScale = new Vector3(2.6, 1, 1.75)
  const shadow = batch(new CircleGeometry(0.39, 12).rotateX(-Math.PI / 2), capacity, shade)
  const pose = new Object3D(),
    view = new Frustum(),
    bounds = new Sphere(undefined, 1.65),
    root = new Matrix4(),
    upper = new Matrix4(),
    hand = new Matrix4()
  // Set while a beaten monster is drawn. It carries the standing figure through its fall.
  let doom = 0
  let falling = false
  const tumble = new Matrix4(), turn = new Matrix4(), axis = new Vector3()
  const drawPart = (high: InstancedMesh, low: InstancedMesh, fade: number, matrix: Matrix4) =>
    drawLod(high, low, fade, matrix, doom)
  function local(parent: Matrix4, x: number, y: number, z: number, pitch = 0, yaw = 0, roll = 0) {
    pose.position.set(x, y, z)
    pose.rotation.set(pitch, yaw, roll, 'YXZ')
    pose.scale.setScalar(1)
    pose.updateMatrix()
    return pose.matrix.premultiply(parent)
  }
  function draw(person: Troll, time: number, i: number, fighter?: Raider, mood?: ReturnType<typeof guardMood>, cheer = 0) {
    const normal = sample(person, time)
    const p = fighter ? battlePose(normal, fighter) : normal
    const y = fighter || person.owner === 'fortress' || person.troop ? p.y : height(p.x, p.z) + 0.035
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
    const v = person.variant
    const motion = fighter ? armyMotion(v, p.stride, i * .83, walking ? gait : 0, fighter.swing) : null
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
    const bob = (motion?.bob ?? Math.abs(wave) * 0.047) + 0.012 * breath
    // Follow the ground even on long, sloping legs of a patrol.
    pose.position.set(p.x, y + 0.85 * (mood?.hop ?? 0), p.z)
    pose.rotation.set(0, p.heading, 0)
    pose.scale.setScalar(scale)
    pose.updateMatrix()
    root.copy(pose.matrix)
    if (!fighter?.gliding) shadow.setMatrixAt(shadow.count++, root)
    if (falling) root.premultiply(tumble)
    // Push off in short, staggered hops. Keep the shadow on the ground.
    const beat = (cheer * 1.65 + i * .31) % 1
    const joy = smooth(0, .35, Math.min(cheer, cheerDuration - cheer))
    const jump = Math.max(0, 1 - ((beat - .38) / .38) ** 2) * joy
    const hip = .46 * jump + 0.455 + bob - 0.302 * sit
    const lean = v === 4 ? .49 : v === 5 ? .13 : .25
    upper.copy(local(root, 0, hip, 0, lean + 0.13 * nap + 0.035 * breath + (motion?.pitch ?? 0),
      look * 0.25 + (motion?.twist ?? 0), motion?.roll ?? 0.07 * wave))
    const fade = lod.detail(fighter ?? person, p.x, y + .8*scale, p.z, 1.65*scale)
    const high = near.trolls[v], low = far.trolls[v]
    drawPart(high.body, low.body, fade, upper)
    const face = local(upper, 0, v === 6 ? .73 : .663, v === 6 || v === 5 ? .275 : .097, -lean + nap * 0.68 + bite * 0.17 + (motion?.nod ?? 0), look - (motion?.twist ?? 0) * .55, 0.2 * nap)
    if (v === raiderTypes.regular.variant && nap >= .55)
      drawPart(near.sleepingBokoblin, far.sleepingBokoblin, fade, face)
    else drawPart(high.head, low.head, fade, face)
    if (v < 3 && nap < 0.55) eyes.setMatrixAt(eyes.count++, face)
    for (const s of [-1, 1]) {
      drawPart(high.legs, low.legs, fade,
        local(root, s * (v === 5 ? .263 : .148), hip, 0, s * (motion?.leg ?? wave * 0.57) - sit * 1.41, s * sit * 0.34, s * 0.13),
      )
      const reach = 0.46 + s * (motion?.pump ?? wave * 0.51) + sit * 0.57 + warm * (0.55 + 0.1 * breath)
      const salute = s === 1 ? mood?.salute ?? 0 : 0
      const lift = s === 1 ? eat * 0.45 + bite * 0.66 + (motion?.lift ?? 0) + 1.75 * salute : motion?.guard ?? 0
      const arm = local(
        upper,
        s * (v === 5 ? .51 : v === 6 || v === 2 ? .38 : v === 4 ? .213 : .303),
        v === 6 ? .547 : .405,
        0,
        -reach - lift - 1.88 * joy - .45 * jump,
        s === 1 && motion ? motion.yaw : -s * (0.11 * warm + 0.27 * eat + 0.5 * salute),
        s * (fighter ? .32 : .16),
      )
      drawPart(high.arms, low.arms, fade, arm)
      if (motion && high.weapon && low.weapon && s === 1) {
        hand.copy(arm)
        drawPart(high.weapon, low.weapon, fade, local(hand, 0, -armLength(v), .045, motion.wrist))
      }
      if (s === 1 && eat > 0.2) {
        hand.copy(arm)
        snack.setMatrixAt(snack.count++, local(hand, -0.12, -armLength(v), 0.061))
      }
    }
  }
  // Turn the body about its waist, away from the blow.
  function drawFallen(fallen: Fallen, paint: (joy: number) => void) {
    const { raider: t, push, age } = fallen
    const p = fallPose(fallen, reducedMotion.matches)
    if (!p.visible) return
    axis.set(Math.cos(push), 0, -Math.sin(push))
    tumble.makeTranslation(t.x, t.y + p.middle, t.z)
      .multiply(turn.makeRotationAxis(axis, p.turn))
      .multiply(turn.makeRotationY(p.sway * 2))
      .multiply(turn.makeRotationZ(p.sway))
      .multiply(turn.makeScale(p.swell, p.swell, p.swell))
      .multiply(turn.makeTranslation(-t.x, -t.y - .8 * raiderTypes[t.kind].scale, -t.z))
    doom = p.doom
    falling = true
    // Giants throw up their arms as they go over.
    paint(.8 * smooth(0, .4, age))
    falling = false
    doom = 0
  }
  return {
    meshes,
    drawFallen,
    drawHinox(f: Raider, time: number, joy: number) {
      const fade = lod.detail(f, f.x, f.y + 2, f.z, 1.85 * raiderTypes.hinox.scale)
      pose.position.set(f.x, f.y, f.z)
      pose.rotation.set(0, f.heading, 0)
      pose.scale.setScalar(raiderTypes.hinox.scale)
      pose.updateMatrix()
      root.copy(pose.matrix)
      const step = f.walking ? Math.sin(f.stride * 2.9) : 0
      const strike = Math.sin(Math.PI * f.swing / .32)
      const breath = Math.sin(time * 2.2)
      shadow.setMatrixAt(shadow.count++, local(root, 0, .01, 0).scale(hinoxShadow))
      if (falling) root.premultiply(tumble)
      upper.copy(local(root, 0, .464 + .039 * Math.abs(step) + .009 * breath, 0,
        .07 + .12 * strike, .105 * step - .29 * strike, .055 * step))
      drawPart(near.torso, far.torso, fade, upper)
      drawPart(near.cyclops, far.cyclops, fade, local(upper, 0, .966, .41, -.32 + .035 * breath, -.12 * step))
      for (const side of [-1, 1]) {
        const swing = side * step
        drawPart(near.boots, far.boots, fade, local(root, side * .257, .468 + .093 * Math.max(0, swing),
          .219 * swing, 0, side * .17))
        drawPart(near.hands, far.hands, fade, local(upper, side * shoulder, .884, 0,
          -.084 - 2.25 * joy - swing * .31 - (side === 1 ? 1.44 : -.32) * strike, 0, side * (.248 + .021 * breath)))
      }
    },
    drawGiant(f: Raider, joy: number) {
      const scale = raiderTypes.stone.scale
      const fade = lod.detail(f, f.x, f.y + scale, f.z, 1.82 * scale)
      pose.position.set(f.x, f.y, f.z)
      pose.rotation.set(0, f.heading, 0)
      pose.scale.setScalar(scale)
      pose.updateMatrix()
      root.copy(pose.matrix)
      const step = f.walking ? Math.sin(f.stride * 2.45) : 0
      const body = giantPose(step, f.strike)
      shadow.setMatrixAt(shadow.count++, local(root, 0, .01, 0).scale(shadowScale))
      if (falling) root.premultiply(tumble)
      upper.copy(local(root, 0, body.y, 0, 0, body.yaw, body.roll))
      drawPart(near.slab, far.slab, fade, upper)
      for (const side of [-1, 1]) {
        const swing = side * step
        drawPart(near.feet, far.feet, fade, local(root, side * .32, hipHeight + .1 * Math.max(0, swing), .21 * swing))
        const arm = body.arm(side)
        drawPart(near.fists, far.fists, fade, local(upper, side * shoulderWidth, -.08, 0, arm.pitch - 2.1 * joy, 0, arm.roll))
      }
    },
    setView(projection: Matrix4, inverse: Matrix4, height: number, dt: number) {
      lod.setView(projection, inverse, height, dt)
      view.setFromProjectionMatrix(root.multiplyMatrices(projection, inverse))
    },
    draw,
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose()
        mesh.dispose()
      }
      granite.dispose()
      figurePaint.dispose()
      paint.dispose()
      shade.dispose()
    },
  }
}

export function drawRaiders(cast: ReturnType<typeof createTrolls>, raids: Raids, time: number) {
  const cheer = raids.cheerAge
  const joy = smooth(0, .65, Math.min(cheer, cheerDuration - cheer)) * (.9 - .1 * Math.cos(cheer * 7))
  raids.trolls.forEach((f, i) => {
    const variant = raiderTypes[f.kind].variant
    if (!f.hp || f.gateDelay) return
    if (f.kind === 'stone') cast.drawGiant(f, joy)
    else if (f.kind === 'hinox') cast.drawHinox(f, time, joy)
    else if (variant !== null) cast.draw(raiders[variant], time, i, f, undefined, cheer)
  })
  for (const fallen of raids.fallen) {
    const { raider } = fallen
    const variant = raiderTypes[raider.kind].variant
    cast.drawFallen(fallen, arms => {
      if (raider.kind === 'stone') cast.drawGiant(raider, arms)
      else if (raider.kind === 'hinox') cast.drawHinox(raider, time, arms)
      else if (variant !== null) cast.draw(raiders[variant], time, 0, raider)
    })
  }
}

export function ForestLife({ raids }: { raids: Raids }) {
  const world = useGame((s) => s.world)
  const { people, sites, occupied } = useMemo(() => forestLife(world), [world.buildings, world.roads, world.removed, world.seed])
  const cast = useMemo(() => createTrolls(people.length + guards.length + 1 + maxRaidSize), [people.length])
  useEffect(() => () => cast.dispose(), [cast])
  const poke = useRef({ count: taps.guard, at: -Infinity })
  useFrame(({ clock, camera, size }, dt) => {
    cast.setView(camera.projectionMatrix, camera.matrixWorldInverse, size.height, dt)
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
    drawRaiders(cast, raids, clock.elapsedTime)
    for (const mesh of cast.meshes) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <group>
      <FrozenMonsters raids={raids} />
      <FallenMonsters raids={raids} />
      <RaidTriumph raids={raids} />
      {sites.map((site) => (
        <Campsite key={site.id} site={site} lit={occupied.includes(site)} />
      ))}
      {cast.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </group>
  )
}
