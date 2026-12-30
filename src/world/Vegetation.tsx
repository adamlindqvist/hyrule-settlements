import type { Raids } from '../life/raids'
import { CanopySightlines } from './canopy'
import { SurfaceMaterial } from '../render/SurfaceMaterial'
import { shared } from '../render/shared'
import { fallTime, growthTime, loggerTrip } from '../life/forestry'
import { forestTime, useGame } from '../store'
import { camps, campRadius } from './camps'
import { buildingClearing, features, roadProfile, contains, wallRuns, type World } from '../build/planning'
import { useShallow } from 'zustand/react/shallow'
import { Suspense, useEffect, useMemo, useLayoutEffect, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import axeUrl from '../build/axe.svg'
import { treeMarker } from '../view'
import { foothillFog } from './volcanoFog'
import {
  BufferGeometry,
  EqualDepth,
  InstancedBufferAttribute,
  Color,
  DoubleSide,
  FrontSide,
  Matrix4,
  InstancedMesh,
  Object3D,
  type Sprite,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from 'three'
import { height, bank, riverBank, desert, LIMIT, SOUTH, fieldEdge, random, smooth, type Feature } from './field'
import { Batch, tau } from './geometry'
import { splitIntoTiles } from './tiles'
import { Turf } from './Turf'
import type { LandscapeSurface } from './surface'

// Loose leaves growing out of the crown's own faces break up its outline.
function fringe(b: Batch, from: number, count: number, rand: () => number, size: number) {
  const p = b.positions, faces = (p.length - from) / 9
  const a = new Vector3(), u = new Vector3(), v = new Vector3(), out = new Vector3(), side = new Vector3()
  const color = new Color()
  for (let i = 0; i < count; i++) {
    const at = from + Math.floor(rand() * faces) * 9
    a.fromArray(p, at)
    u.fromArray(p, at + 3).sub(a)
    v.fromArray(p, at + 6).sub(a)
    out.crossVectors(u, v).normalize()
    let s = rand(), t = rand()
    if (s + t > 1) [s, t] = [1 - s, 1 - t]
    a.addScaledVector(u, s).addScaledVector(v, t)
    side.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(out).normalize()
    // Lean each leaf over so it rests against the canopy.
    const length = size * (0.7 + rand() * 0.6)
    const tip = u.crossVectors(side, out).multiplyScalar(rand() < 0.5 ? 1 : -1).addScaledVector(out, 0.35 + rand() * 0.75).normalize()
    tip.multiplyScalar(length).add(a)
    side.multiplyScalar(length * 0.27)
    a.addScaledVector(out, -0.02)
    color.fromArray(b.colors, at).multiplyScalar(0.82 + rand() * 0.42)
    b.tri([a.x - side.x, a.y - side.y, a.z - side.z], [a.x + side.x, a.y + side.y, a.z + side.z], [tip.x, tip.y, tip.z], color)
  }
}

export function treeModel(kind: Feature['kind'], variant: number, distant: boolean) {
  const b = new Batch(),
    rand = random(149 + variant * 71)
  let firstLeaf = 0
  if (kind === 'Oak') {
    const bark = '#805331'
    b.column(0, -0.35, 0, 0.4, 0.19, 2.77, 6, bark, 0.09, 0.04)
    if (!distant)
      for (let j = 0; j < 4; j++) {
        const a = j * 1.77
        b.column(0.06, 1.05 + rand() * 0.65, 0, 0.17, 0.092, 1.27, 5, bark, Math.sin(a), Math.cos(a))
      }
    const colors = [
      ['#559c32', '#82bd28', '#abd530'],
      ['#429745', '#6fba33', '#96ce2c'],
      ['#6ea82a', '#9acc28', '#ccde36'],
      ['#318446', '#5fa538', '#85be37'],
    ][variant]
    firstLeaf = b.positions.length
    if (distant) b.blob(0, 3.35, 0, 2.2, 2.04, 2.1, 6, colors[1], rand)
    else {
      for (let j = 0; j < 5; j++) {
        const a = (j * tau) / 5
        b.blob(
          Math.sin(a) * 1.02,
          2.95 + rand() * 0.45,
          Math.cos(a) * 1.03,
          1.38,
          1.1 + rand() * 0.43,
          1.34,
          6,
          colors[j % 2],
          rand,
        )
      }
      b.blob(0.08, 4.07, 0, 1.73, 1.42, 1.71, 7, colors[1], rand)
      b.blob(-0.58, 4.52, 0.16, 1.09, 1.05, 1.19, 6, colors[2], rand)
      fringe(b, firstLeaf, 260, random(311 + variant), 0.4)
    }
  } else if (kind === 'Pine') {
    b.column(0, -0.36, 0, 0.27, 0.12, 2.35, 6, '#724630')
    firstLeaf = b.positions.length
    for (let i = 0; i < 3; i++)
      b.column(
        0,
        1 + i * 1.15,
        0,
        1.63 - i * 0.32,
        0,
        3 - i * 0.19,
        8,
        ['#226946', '#30834a', '#4c9a48'][i],
      )
    if (!distant) fringe(b, firstLeaf, 170, random(521 + variant), 0.34)
  } else {
    b.blob(0, 0.1, 0, 1.24, 0.84 + rand() * 0.4, 0.92, 6, '#aba998', rand)
  }
  const geometry = b.geometry()
  geometry.userData.firstLeaf = firstLeaf / 3
  return geometry
}

const wind = { value: 0 }
function breeze(shader: Parameters<SurfaceMaterial['onBeforeCompile']>[0]) {
  foothillFog(shader)
  shader.uniforms.wind = wind
  shader.vertexShader =
    'uniform float wind;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    #ifdef USE_INSTANCING
      float sway = sin(wind*1.45 + instanceMatrix[3].x*.62 + instanceMatrix[3].z*.14);
      transformed.x += .014*sway*max(0.,position.y-1.6);
    #else
      // Meadow triangles taper to less than half their base width.
      float depth = max(.01, -(modelViewMatrix * vec4(position, 1.)).z);
      float pixels = .08 * focalPixels / depth;
      vMeadowDetail = smoothstep(.55, 2., pixels);
      vColor.rgb = mix(vec3(.35, .58, .07), vColor.rgb, vMeadowDetail);
      float tip = gl_VertexID % 3 == 2 || color.r > .9 ? 1. : 0.;
      transformed.x += .051*sin(wind*2.15+position.x*1.1+position.z*.48)*tip*vMeadowDetail;
    #endif
  `,
    )
}
// The depth pass selects just the frontmost leaf across all obscuring
// crowns. Otherwise every leaf blends again, making a dense crown opaque.
function treeMaterial(far: boolean, firstLeaf: number, pass: 'solid' | 'depth' | 'blend') {
  const material = new SurfaceMaterial({
    textured: false, side: far ? FrontSide : DoubleSide, vertexColors: true, flatShading: true,
    transparent: pass !== 'solid', colorWrite: pass !== 'depth', depthWrite: pass !== 'blend',
    opacity: pass === 'blend' ? .5 : 1,
  })
  if (pass === 'blend') material.depthFunc = EqualDepth
  material.forceSinglePass = true
  material.defines = { ...material.defines, CROWN_PASS: pass === 'solid' ? 0 : 1 }
  material.onBeforeCompile = shader => {
    breeze(shader)
    shader.uniforms.firstLeaf = { value: firstLeaf }
    shader.vertexShader = 'attribute float obscures; uniform int firstLeaf;\n' +
      shader.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        bool fadedLeaf = obscures > .5 && gl_VertexID >= firstLeaf;
        if (fadedLeaf != (CROWN_PASS == 1)) gl_Position = vec4(2., 2., 2., 1.);
      `)
  }
  return material
}

function grove(features: Feature[], surface: LandscapeSurface, flooded: Set<number>) {
  const groups = new Map<string, Feature[]>()
  const roots = new Map<number, number>()
  for (const f of features) {
    // Keep saved IDs stable when scenery covers a distant tree.
    const y = flooded.has(f.id) ? height(f.x, f.z, Infinity) : surface.treeBase(f.x, f.z)
    if (y === undefined) continue
    roots.set(f.id, y)
    const far = fieldEdge(f.x, f.z) > 2
    const key = f.kind + (far ? 'far' : 'near') + (f.id % (f.kind === 'Oak' ? 4 : 2))
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(f)
  }
  const standIn = new Object3D()
  return Array.from(groups).flatMap(([key, list]) => {
    const kind = list[0].kind,
      far = key.includes('far')
    const geometry = treeModel(kind, Number(key.slice(-1)), far)
    const first = geometry.userData.firstLeaf
    const material = first ? treeMaterial(far, first, 'solid') : new SurfaceMaterial({
      kind: 'rock', textured: true, side: FrontSide, vertexColors: true, flatShading: true,
    })
    if (!first) material.onBeforeCompile = shader => foothillFog(shader)
    const layers = first ? [treeMaterial(far, first, 'depth'), treeMaterial(far, first, 'blend')] : []
    const rand = random(663)
    // Batch by area so whole stands behind the camera are skipped.
    const span = far ? 300 : 68
    const stands = new Map<string, { feature: Feature; matrix: Matrix4; tint: number }[]>()
    for (const feature of list) {
      const { id, x, z, scale } = feature
      standIn.position.set(x, roots.get(id)! - 0.06, z)
      standIn.scale.set(scale, scale * (0.86 + 0.25 * rand()), scale)
      standIn.rotation.y = rand() * tau
      standIn.updateMatrix()
      const area = Math.floor((x + (far ? 0 : LIMIT + 2)) / span) + ',' + Math.floor((z + (far ? 0 : LIMIT + 2)) / span)
      if (!stands.has(area)) stands.set(area, [])
      stands.get(area)!.push({ feature, matrix: standIn.matrix.clone(), tint: 0.85 + rand() * 0.23 })
    }
    return Array.from(stands.values(), (stand) => {
      // Only the visibility flag varies per stand. Share all model buffers.
      const model = first ? new BufferGeometry() : geometry
      if (first) {
        for (const [name, attr] of Object.entries(geometry.attributes)) model.setAttribute(name, attr)
        model.setAttribute('obscures', new InstancedBufferAttribute(new Float32Array(stand.length), 1))
      }
      const mesh = new InstancedMesh(model, material, stand.length)
      mesh.castShadow = mesh.receiveShadow = true
      stand.forEach(({ matrix, tint }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, new Color().setScalar(tint))
      })
      // Measure while every tree stands. Hidden ones are parked far below.
      mesh.computeBoundingSphere()
      for (const [order, layer] of layers.entries()) {
        const overlay = new InstancedMesh(model, layer, 0)
        overlay.count = mesh.count
        overlay.instanceMatrix = mesh.instanceMatrix
        overlay.instanceColor = mesh.instanceColor
        overlay.boundingSphere = mesh.boundingSphere
        overlay.visible = false
        overlay.receiveShadow = true
        overlay.renderOrder = order - 2
        overlay.raycast = () => {}
        mesh.add(overlay)
      }
      mesh.userData.base = mesh.instanceMatrix.array.slice()
      mesh.userData.features = stand.map(({ feature }) => feature)
      return mesh
    })
  })
}

function meadow() {
  const b = new Batch(),
    rand = random(74653)
  const span = 2 * (LIMIT + 10)
  const depth = span + SOUTH - LIMIT
  for (let i = 0; i < span * depth * 0.35; i++) {
    const x = (rand() - 0.5) * span,
      z = rand() * depth - span / 2
    // Keep the seeded distribution stable when individual blades are flooded.
    const shore = riverBank(x, z)
    if (shore < 0.68 || desert(x, z) > 0.12) continue
    const flowers = rand() < 0.115,
      nearWater = shore < 2.5
    const color = rand() < 0.42 ? '#ffd337' : rand() < 0.38 ? '#ff9137' : '#fffce8'
    const size = 0.12 + rand() * 0.21 + (nearWater ? 0.24 : 0)
    for (let j = 0; j < (flowers ? 7 : 4); j++) {
      const u = x + (rand() - 0.5) * (flowers ? 2 : 0.42),
        v = z + (rand() - 0.5) * (flowers ? 1.25 : 0.42)
      const y = height(u, v) - 0.045,
        h = size * (0.65 + rand() * 0.6)
      const a = rand() * tau,
        dx = Math.sin(a) * 0.091,
        dz = Math.cos(a) * 0.091
      const end = u + Math.cos(a) * h * 0.59
      const blade = nearWater ? '#649831' : rand() < 0.5 ? '#c5de40' : '#80b935'
      const w = flowers ? 0.063 + rand() * 0.062 : 0
      if (bank(u, v) < 0.4) continue
      b.tri(
        [u - dx, y, v - dz],
        [u + dx, y, v + dz],
        [end, y + h, v],
        blade,
      )
      if (flowers) {
        b.tri([end - w, y + h, v], [end + w, y + h, v], [end, y + h + w * 1.12, v - w], color)
        b.tri([end - w, y + h, v], [end + w, y + h, v], [end, y + h - w * 0.59, v + w * 0.54], color)
      }
    }
  }
  return b.geometry()
}

// Mask decorative grass under confirmed plots and paths without regenerating
// the seeded meadow or changing its terrain.
export function coveredGround(world: World, lake?: (x: number, z: number) => number, clearings: readonly { x: number; z: number }[] = camps(world)) {
  const occupied = new Set<number>()
  const key = (x: number, z: number) => Math.round(x * 6) * 2048 + Math.round(z * 6)
  for (const c of clearings) {
    const r = Math.ceil(campRadius * 6)
    for (let dx = -r; dx <= r; dx++)
      for (let dz = -r; dz <= r; dz++)
        if (dx * dx + dz * dz <= r * r) occupied.add(key(c.x + dx / 6, c.z + dz / 6))
  }
  for (const road of world.roads)
    for (const p of roadProfile(road.points, road.width)) {
      const k = key(p.x, p.z)
      const r = (p.radius + 0.14) * 6
      const n = Math.floor(r)
      for (let dx = -n; dx <= n; dx++)
        for (let dz = -n; dz <= n; dz++)
          if (dx * dx + dz * dz <= r * r) occupied.add(k + dx * 2048 + dz)
    }
  for (const b of world.buildings) {
    for (let i = -28; i <= 28; i++)
      for (let j = -28; j <= 28; j++) {
        const p = { x: b.x + i / 6, z: b.z + j / 6 }
        if (contains(b, p, 0.11)) occupied.add(key(p.x, p.z))
      }
  }
  return (x: number, z: number) => (!!lake && lake(x, z) < 1.5) || occupied.has(key(x, z))
}
export function grassMask(tile: BufferGeometry, all: ArrayLike<number>, covered: ReturnType<typeof coveredGround>) {
  const pos = tile.getAttribute('position'), index = tile.index!
  let count = 0
  for (let i = 0; i < all.length; i += 3) {
    if (covered(pos.getX(all[i]), pos.getZ(all[i]))) continue
    for (let j = 0; j < 3; j++) index.setX(count++, all[i + j])
  }
  index.needsUpdate = true
  tile.setDrawRange(0, count)
}

function TreeMarker({ tree }: { tree: Feature }) {
  const sprite = useRef<Sprite>(null!)
  const axe = useLoader(TextureLoader, axeUrl)
  axe.colorSpace = SRGBColorSpace
  useFrame(({ camera, size }) => {
    // Keep the axe readable as the camera zooms and tilts.
    sprite.current.scale.setScalar(2 * treeMarker.pixels / (size.height * camera.projectionMatrix.elements[5]))
  })
  return (
    <sprite ref={sprite} center={[0.5, 0]} renderOrder={4} userData={{ item: tree, treeMarker: true }}
      position={[tree.x, height(tree.x, tree.z) + treeMarker.height * tree.scale, tree.z]}>
      <spriteMaterial map={axe} sizeAttenuation={false} depthTest={false} depthWrite={false} fog={false} />
    </sprite>
  )
}

export function Vegetation({ surface, lake, raids }: { raids: Raids; surface: LandscapeSurface; lake?: (x: number, z: number) => number }) {
  const world = useGame((s) => s.world)
  // Keep the ghost visible and grabbable through trees. Only confirmation
  // changes the saved landscape, so moving away or cancelling restores them.
  const clearing = useGame(useShallow(({ world, action }) => {
    if (action.mode === 'build' && action.preview && !action.problem)
      return buildingClearing(world, [action.preview])
    if (action.mode === 'wall')
      return buildingClearing(world, action.parts.flatMap(part => part.valid ? wallRuns(part.points) : []))
    return []
  }))
  const flooded = useMemo(() => new Set(world.floodedTrees), [world.floodedTrees])
  const sightlines = useMemo(() => new CanopySightlines(), [])
  const trees = useMemo(() => grove(features(world.seed), surface, flooded), [world.seed, surface, flooded])
  const grass = useMemo(() => splitIntoTiles(meadow(), 55).map(tile => ({ tile, all: tile.index!.array.slice() })), [world.water])
  useLayoutEffect(() => {
    const removed = new Set([...world.removed, ...clearing])
    if (lake) for (const id of flooded) removed.delete(id)
    const hidden = new Matrix4().makeTranslation(0, -500, 0)
    for (const tree of trees) {
      tree.instanceMatrix.array.set(tree.userData.base)
      tree.userData.features.forEach((f: Feature, i: number) => {
        if (removed.has(f.id) || (lake && lake(f.x, f.z) < 1.5)) tree.setMatrixAt(i, hidden)
      })
      tree.instanceMatrix.needsUpdate = true
    }
  }, [trees, world.removed, clearing, world.forestry, lake, flooded])
  const blades = useMemo(() => {
    const material = new SurfaceMaterial({ kind: 'foliage', side: DoubleSide, vertexColors: true })
    material.onBeforeCompile = shader => {
      breeze(shader)
      // Let distant blades take the same light on both sides as the lawn.
      shader.uniforms.focalPixels = shared.focalPixels
      shader.vertexShader = 'uniform float focalPixels; varying float vMeadowDetail;\n' + shader.vertexShader
      shader.fragmentShader = 'varying float vMeadowDetail;\n' + shader.fragmentShader.replace(
        '#include <normal_fragment_begin>', `#include <normal_fragment_begin>
          normal = normalize(mix(viewMatrix[1].xyz, normal, vMeadowDetail));`)
    }
    return material
  }, [])
  useEffect(() => () => blades.dispose(), [blades])
  const covered = useMemo(() => coveredGround(world, lake), [world.buildings, world.roads, world.clearedCamps, world.seed, lake])
  useLayoutEffect(() => {
    for (const { tile, all } of grass) grassMask(tile, all, covered)
  }, [grass, covered])
  const instances = useMemo(() => {
    const index = new Map<number, { mesh: InstancedMesh; i: number; f: Feature }>()
    for (const mesh of trees)
      mesh.userData.features.forEach((f: Feature, i: number) => index.set(f.id, { mesh, i, f }))
    return index
  }, [trees])
  const animated = useMemo(() => {
    const forest = world.forestry
    if (!forest) return []
    const motion = forest.jobs.filter(job => !job.felled).map(job => {
      const { facing, fall } = loggerTrip(job, world.seed)
      return { id: job.tree, at: job.start + fall, axis: new Vector3(Math.cos(facing), 0, -Math.sin(facing)) }
    })
    return [
      ...motion,
      ...forest.planted.map(p => ({ id: p.tree, at: p.at, axis: null })),
    ].filter(p => !clearing.includes(p.id))
  }, [world.forestry, world.seed, clearing])
  const pivot = useMemo(() => new Matrix4(), [])
  const local = useMemo(() => new Matrix4(), [])
  const position = useMemo(() => new Vector3(), [])
  const marked = new Set(world.forestry?.priority)
  useEffect(
    () => () => {
      for (const { tile } of grass) tile.dispose()
      for (const tree of trees) {
        for (const child of tree.children) if (child instanceof InstancedMesh) {
          child.material.dispose()
          child.dispose()
        }
        tree.geometry.dispose()
        tree.material.dispose()
        tree.dispose()
      }
    },
    [trees, grass],
  )
  useFrame(({ clock, camera }) => {
    wind.value = clock.elapsedTime
    for (const { id, axis, at } of animated) {
      const age = forestTime - at
      if (axis && age < 0) continue
      const instance = instances.get(id)
      if (!instance || (lake && lake(instance.f.x, instance.f.z) < 1.5)) continue
      const { mesh, i } = instance
      local.fromArray(mesh.userData.base, i * 16)
      position.setFromMatrixPosition(local)
      local.setPosition(0, 0, 0)
      if (axis) {
        const t = Math.min(1, age / fallTime)
        pivot.makeRotationAxis(axis, Math.PI * 0.47 * t ** 2)
      } else {
        const scale = 0.16 + 0.84 * smooth(0, growthTime, age)
        pivot.makeScale(scale, scale, scale)
      }
      local.premultiply(pivot).setPosition(position)
      mesh.setMatrixAt(i, local)
      mesh.instanceMatrix.needsUpdate = true
    }
    sightlines.update(camera, raids)
    for (const tree of trees) {
      const flags = tree.geometry.getAttribute('obscures')
      if (!flags || (!sightlines.active && !tree.children[0].visible)) continue
      const pine = tree.userData.features[0].kind === 'Pine'
      let visible = false, changed = false
      for (let i = 0; i < tree.count; i++) {
        const before = flags.getX(i) === 1
        const after = sightlines.blocks(tree.instanceMatrix.array, i, pine, before)
        if (after) visible = true
        if (before === after) continue
        flags.setX(i, Number(after))
        changed = true
      }
      if (changed) flags.needsUpdate = true
      for (const child of tree.children) child.visible = visible
    }
  })
  return (
    <>
      <Suspense fallback={null}>
        {[...marked].map(id => {
          const instance = instances.get(id)
          return instance && <TreeMarker key={id} tree={instance.f} />
        })}
      </Suspense>
      {trees.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <Turf occupied={covered} water={world.water} />
      {grass.map(({ tile }, i) => (
        <mesh key={i} geometry={tile} material={blades} receiveShadow />
      ))}
    </>
  )
}
