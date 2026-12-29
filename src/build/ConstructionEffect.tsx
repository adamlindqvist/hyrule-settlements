import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, InstancedMesh, MeshBasicMaterial, Object3D, Vector3 } from 'three'
import { onConstruction, onDemolition, useGame, type DemolitionItem } from '../store'
import { goron, height, random, smooth } from '../world/field'
import { Batch, tau, type Point } from '../world/geometry'
import { facing, type GoronPlot, isMine, terraceAt } from './goronPlots'
import { deckHeight, deckRadius, isZoraKind, type ZoraPlot } from './zoraPlots'
import { ringHeight, spanLine, toWorld, type ZoraSpan } from '../world/zoraWalks'
import { footprint, roadProfile, transform, type Road, type Structure } from './planning'

const puffs = 36
const glints = 12
const maxDust = 256
const palette = (colors: string[]) => colors.map(c => new Color(c))
const earth = palette(['#ffe2ac', '#fff2d6', '#eac18a', '#fff7df'])
// Building on the lake throws up foam instead of dust.
const foam = palette(['#e9ffff', '#8fefff', '#ffffff', '#5fdcf0'])

type Site = Structure | GoronPlot | ZoraPlot
function onLake(item: DemolitionItem): item is ZoraPlot {
  return isZoraKind(item.kind)
}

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

function foundation(building: Site, demolishing: boolean) {
  const lake = onLake(building)
  const mountain = !('id' in building)
  const bath = building.kind === 'hotSpring'
  const rotation = mountain ? facing(building) : building.rotation
  const level = mountain ? terraceAt(building) : lake ? deckHeight : undefined
  const { width, depth } = mountain
    ? { width: bath ? 4.8 : 6.4, depth: bath ? 4.8 : isMine(building) ? 3.2 : 4 }
    : lake ? { width: deckRadius * 1.5, depth: deckRadius * 1.5 }
    : footprint(building)
  const origin = mountain ? { x: goron.x + building.x, z: goron.z + building.z } : building
  const rand = random(Math.floor(building.x * 431 + building.z * 317))
  const size = Math.min(1.15, Math.sqrt(width * depth) / 4)
  // Distribute pairs of large and small clouds along the rotated foundation.
  const particles = Array.from({ length: demolishing ? puffs : puffs + glints }, (_, i) => {
    const spark = i >= puffs
    const a = tau * ((spark ? (i - puffs) / glints : i / puffs) + (rand() - 0.5) * 0.025)
    const u = Math.cos(a),
      v = Math.sin(a)
    const edge = (demolishing ? 0.5 * Math.sqrt(rand()) : 0.5) / Math.max(Math.abs(u), Math.abs(v))
    const { x, z } = transform(origin, rotation, u * width * edge, v * depth * edge)
    const travel = (0.65 + rand() * 0.84) * size
    return {
      x,
      z,
      y: level ?? height(x, z),
      dx: Math.cos(a - rotation) * travel,
      dz: Math.sin(a - rotation) * travel,
      rise: spark ? 1.8 + rand() * 2.8 : 0.48 + rand() * 0.94,
      radius: spark ? 0.12 + rand() * 0.15 : (i % 2 ? 0.37 : 0.61) + rand() * 0.17,
      delay: spark ? 0.1 + (i % 6) * 0.06 : rand() * 0.08,
      duration: spark ? 0.75 : 0.68 + rand() * 0.32,
      twist: rand() * tau,
    }
  })
  return { particles, size, center: new Vector3(origin.x, level ?? height(origin.x, origin.z), origin.z) }
}

function roadDust(road: Road) {
  const line = roadProfile(road.points, road.width)
  const rand = random(line.length)
  const count = Math.min(maxDust, Math.max(6, Math.ceil(line.length * 0.75)))
  return Array.from({ length: count }, (_, i) => {
    const section = line[Math.round(i * (line.length - 1) / (count - 1))]
    const side = (rand() - 0.5) * 1.6
    const x = section.x + section.nx * side * section.radius
    const z = section.z + section.nz * side * section.radius
    return {
      x,
      z,
      y: section.deck ?? height(x, z),
      dx: section.nx * side,
      dz: section.nz * side,
      rise: 0.3 + rand() * 0.65,
      radius: (0.32 + rand() * 0.26) * Math.sqrt(road.width ?? 1),
      delay: rand() * 0.08,
      duration: 0.68 + rand() * 0.32,
      twist: rand() * tau,
    }
  })
}

function spanFoam({ points }: ZoraSpan) {
  const line = spanLine(points).map(toWorld), rand = random(line.length)
  return Array.from({ length: Math.min(maxDust, line.length * 2) }, () => {
    const i = 1 + Math.floor(rand() * (line.length - 1)), side = (rand() - 0.5) * 2.6
    const a = line[i - 1], b = line[i], length = Math.hypot(b.x - a.x, b.z - a.z) || 1
    const nx = (b.z - a.z) / length, nz = (a.x - b.x) / length
    return {
      x: b.x + nx * side, z: b.z + nz * side, y: ringHeight - 0.4,
      dx: nx * side * 0.6, dz: nz * side * 0.6, rise: 0.4 + rand() * 0.9, radius: 0.5 + rand() * 0.4,
      delay: rand() * 0.12, duration: 0.68 + rand() * 0.32, twist: rand() * tau,
    }
  })
}

function construction(building: Site) {
  return {
    colors: onLake(building) ? foam : earth,
    building,
    ...foundation(building, false),
    age: 0,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }
}

function demolition(items: DemolitionItem[]) {
  const particles = items.flatMap((item) => {
    if (item.kind === 'road') return roadDust(item)
    if (item.kind === 'span') return spanFoam(item)
    const { particles, size } = foundation(item, true)
    for (const p of particles) p.radius *= size
    return particles
  })
  // Sample the entire stroke even when a long wall exceeds the instance budget.
  const stride = Math.max(1, particles.length / maxDust)
  return {
    building: null,
    colors: items.some(item => onLake(item) || item.kind === 'span') ? foam : earth,
    world: useGame.getState().world,
    mountain: items.some(item => !('id' in item)),
    particles: stride === 1
      ? particles
      : Array.from({ length: maxDust }, (_, i) => particles[Math.floor(i * stride)]),
    size: 1,
    age: 0,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }
}

export function ConstructionEffect() {
  const dust = useRef<InstancedMesh>(null!)
  const stars = useRef<InstancedMesh>(null!)
  const active = useRef<ReturnType<typeof construction | typeof demolition> | null>(null)
  const pose = useMemo(() => new Object3D(), [])
  const star = useMemo(gleam, [])
  useLayoutEffect(() => {
    function start(effect: NonNullable<typeof active.current>) {
      const { colors } = effect
      for (let i = 0; i < maxDust; i++) dust.current.setColorAt(i, colors[i % colors.length])
      dust.current.instanceColor!.needsUpdate = true
      active.current = effect
    }
    // Create the colour buffer before the first render.
    for (let i = 0; i < maxDust; i++) dust.current.setColorAt(i, earth[i % earth.length])
    const stop = onConstruction((b) => start(construction(b)))
    const stopDemolition = onDemolition((items) => start(demolition(items)))
    return () => {
      stop()
      stopDemolition()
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
    const removed = !building
      ? effect.mountain ? world.goronPlots !== effect.world.goronPlots : world !== effect.world
      : onLake(building)
        ? !world.zoraPlots?.includes(building) || (action.mode === 'zora' && action.moving === building.id)
      : 'id' in building
        ? !world.buildings.includes(building) || (action.mode === 'build' && action.moving === building.id)
        : !world.goronPlots?.includes(building) ||
          (action.mode === 'goron' && action.moving !== undefined && world.goronPlots[action.moving] === building)
    if (finished || removed) {
      dust.current.visible = stars.current.visible = false
      active.current = null
      return
    }
    const clouds = dust.current,
      lights = stars.current
    clouds.visible = !reduced || !building
    lights.visible = !!building
    clouds.count = lights.count = 0
    const zoom = building
      ? Math.min(1.9, Math.max(1, camera.position.distanceTo(effect.center) / 38))
      : 1
    for (const [i, p] of effect.particles.entries()) {
      const spark = !!building && i >= puffs
      if (reduced && building && !spark) continue
      const life = reduced ? (building ? 0.5 : 0.16) : (t - p.delay) / p.duration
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
    ;(clouds.material as MeshBasicMaterial).opacity = reduced
      ? 0.5 * (1 - smooth(0.05, 0.25, t))
      : 0.82 * (1 - smooth(0.2, 0.94, t))
    ;(lights.material as MeshBasicMaterial).opacity = reduced ? 1 - smooth(0.05, 0.25, t) : 1
    clouds.instanceMatrix.needsUpdate = lights.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <instancedMesh
        ref={dust}
        args={[undefined, undefined, maxDust]}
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
