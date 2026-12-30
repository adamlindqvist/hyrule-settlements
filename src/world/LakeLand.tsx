import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BufferAttribute, Color, DoubleSide, Object3D, type BufferGeometry, type InstancedMesh } from 'three'
import { buildingClearing, contains, distance, roadProfile } from '../build/planning'
import { useGame } from '../store'
import { glow } from '../render/glow'
import { farHaze } from './farHaze'
import { fieldEdge, random, type Feature } from './field'
import { tau } from './geometry'
import { splitIntoTiles } from './tiles'
import { Turf } from './Turf'
import { coveredGround, grassMask, treeModel } from './Vegetation'
import { basin, greatFalls, landFeatures, landHeight, lowerFall, sandy, shoreGap, terraces, wall, type Growth } from './zoraLand'
import { boulderModel, crystalModel, rainTreeModel, willowModel, type Clump, type zoraLandModel } from './zoraLandModel'

type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, { value: unknown }> }

// Threads of white water race down a clear sheet, breaking into spray at its foot.
function cascade(shader: Shader, time: { value: number }) {
  shader.uniforms.fallTime = time
  shader.vertexShader = 'attribute vec4 flow; varying vec4 vFlow;\n' + shader.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = flow;')
  shader.fragmentShader = `
    varying vec4 vFlow; uniform float fallTime;
    float dot2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float soft(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f *= f * (3. - 2. * f);
      return mix(mix(dot2(i), dot2(i + vec2(1., 0.)), f.x), mix(dot2(i + vec2(0., 1.)), dot2(i + 1.), f.x), f.y);
    }
  ` + shader.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    // Water gathers speed on the way, which draws the threads out.
    float down = vFlow.y * (1. - .28 * vFlow.w) - fallTime * 9.;
    float broad = soft(vec2(vFlow.x * .55 + 3., down * .07));
    float threads = soft(vec2(vFlow.x * 2.1, down * .16)) * .6 + soft(vec2(vFlow.x * 4.7 + 9., down * .34)) * .4;
    float white = smoothstep(.42, .78, threads * .72 + broad * .42);
    vec3 c = mix(vec3(.10, .52, .74), vec3(.34, .86, .93), broad);
    c = mix(c, vec3(.93, 1., 1.), white * .86);
    // Smooth and bright where it bends over the edge, and white spray at the bottom.
    c = mix(c, vec3(.55, .95, .96), .6 * (1. - smoothstep(.0, 5., vFlow.y)));
    c = mix(c, vec3(.96, 1., 1.), smoothstep(.72, 1., vFlow.w + .16 * threads));
    c *= .9 + .1 * (1. - vFlow.z * vFlow.z);
    diffuseColor.rgb = c;`)
}

function sway(shader: Shader, time: { value: number }) {
  shader.uniforms.wind = time
  shader.vertexShader = 'uniform float wind;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    float gust = sin(wind * 1.3 + instanceMatrix[3].x * .62 + instanceMatrix[3].z * .14) + .4 * sin(wind * 2.7 + position.x + position.z);
    transformed.xz += vec2(.018, .008) * gust * max(0., position.y - 1.6);`)
}

type Plant = Growth & { feature?: Feature }
function Stand({ list, geometry, light, tint, leaves, time, gone, selected }: {
  gone: Set<number>; selected?: number
  list: Plant[]; geometry: BufferGeometry; light?: BufferGeometry; tint: string[]; leaves: boolean; time: { value: number }
}) {
  const mesh = useRef<InstancedMesh>(null!), shine = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const o = new Object3D(), paint = new Color()
    for (const [i, g] of list.entries()) {
      const stone = g.kind === 'boulder'
      o.position.set(g.x, landHeight(g.x, g.z) - (leaves ? 0.1 : 0.14 * g.size), g.z)
      o.rotation.set(stone ? (g.tint - 0.5) * 0.6 : 0, g.turn, stone ? (0.5 - g.tint) * 0.5 : 0)
      if (g.feature && gone.has(g.feature.id)) o.scale.setScalar(0)
      else o.scale.set(g.size, g.size * (leaves ? 0.86 + 0.3 * g.tint : 1), g.size)
      o.updateMatrix()
      mesh.current.setMatrixAt(i, o.matrix)
      mesh.current.setColorAt(i, paint.set(g.feature && g.feature.id === selected ? '#ffb43c' : tint[Math.floor(g.tint * tint.length)]))
      shine.current?.setMatrixAt(i, o.matrix)
    }
    for (const m of [mesh.current, shine.current]) if (m) {
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
    }
    mesh.current.instanceColor!.needsUpdate = true
  }, [list, leaves, tint, gone, selected])
  const features = useMemo(() => list.map(g => g.feature), [list])
  useEffect(() => () => { geometry.dispose(); light?.dispose() }, [geometry, light])
  return <>
    <instancedMesh ref={mesh} args={[geometry, undefined, list.length]} userData={features[0] ? { features } : {}} castShadow receiveShadow>
      {leaves
        ? <surfaceMaterial args={[{ textured: false }]} vertexColors flatShading side={DoubleSide}
          onBeforeCompile={(shader: Shader) => sway(shader, time)} />
        : <surfaceMaterial kind="natural" vertexColors flatShading />}
    </instancedMesh>
    {light && <instancedMesh ref={shine} args={[light, undefined, list.length]}>
      <meshBasicMaterial vertexColors color={glow.crystal} />
    </instancedMesh>}
  </>
}

const greens = ['#ffffff', '#e4f3e0', '#f4ffe0', '#d3efe4'], cool = ['#c4ece6', '#d6f2e0', '#b4dfe0'], pale = ['#ffffff', '#e7f1f6', '#dfe9ec']
function Growths({ growth: all, hidden, time }: { growth: Growth[]; hidden: Set<number>; time: { value: number } }) {
  const growth = useMemo(() => {
    const list = landFeatures()
    return all.map((g, i): Plant => ({ ...g, feature: list[i] }))
  }, [all])
  const removed = useGame(s => s.zora.removed)
  // Trees make way for a building already while it is being placed.
  const cleared = useGame(s => s.action.mode === 'build' && s.action.preview && !s.action.problem
    ? buildingClearing(s.zora, [s.action.preview]).join() : '')
  const gone = useMemo(() => new Set([...removed, ...cleared ? cleared.split(',').map(Number) : []]), [removed, cleared])
  const selected = useGame(s => typeof s.selection?.id === 'number' ? s.selection.id : undefined)
  // The camera follows the ground again where a tree has been taken away.
  useEffect(() => {
    hidden.clear()
    for (const id of gone) hidden.add(id)
  }, [hidden, gone])
  const stands = useMemo(() => {
    const crystal = crystalModel()
    const of = (kind: Growth['kind'], v: number, n: number) => growth.filter(g => g.kind === kind).filter((_, i) => i % n === v)
    const trees = (kind: Growth['kind'], n: number, model: (v: number) => BufferGeometry, tint: string[]) =>
      Array.from({ length: n }, (_, v) => ({ list: of(kind, v, n), geometry: model(v), light: undefined, tint, leaves: true }))
    // Pines also cover the highlands beyond the map.
    const rand = random(3391), far: Growth[] = []
    for (let i = 0; i < 900; i++) {
      const x = (rand() - 0.5) * 330, z = -150 + rand() * 360, edge = fieldEdge(x, z), size = 0.9 + rand() * 0.8, turn = rand() * tau, tint = rand()
      if (edge < 1 || edge > 62 || shoreGap(x, z) < 3 || Math.sin(x * 0.07) + Math.cos(z * 0.09) < -0.3) continue
      if (Math.hypot(x - basin.x, z - basin.z) < basin.radius + 8 || (x < 0 && Math.abs(z - 20) < 15)) continue
      far.push({ kind: 'pine', x, z, size, turn, tint })
    }
    return [
      ...trees('rain', 3, rainTreeModel, greens), ...trees('willow', 2, willowModel, greens),
      ...trees('oak', 4, v => treeModel('Oak', v, false), greens), ...trees('pine', 2, v => treeModel('Pine', v, false), cool),
      { list: far, geometry: treeModel('Pine', 1, true), light: undefined, tint: cool, leaves: true },
      ...[0, 1].map(v => ({ list: of('boulder', v, 2), geometry: boulderModel(v), light: undefined, tint: pale, leaves: false })),
      { list: of('crystal', 0, 1), geometry: crystal.stone, light: crystal.glow, tint: pale, leaves: false },
    ]
  }, [growth])
  return stands.map((s, i) => <Stand key={i} {...s} time={time} gone={gone} selected={selected} />)
}

// Leave out the clumps that stand under a house or a road.
function useClumps(geometry: BufferGeometry, list: Clump[]) {
  const { buildings, roads } = useGame(s => s.zora)
  useLayoutEffect(() => {
    const lines = roads.flatMap(r => roadProfile(r.points, r.width).filter((_, i) => i % 3 === 0))
    const index: number[] = []
    for (const c of list) {
      if (buildings.some(b => contains(b, c, 1.2)) || lines.some(p => distance(p, c) < p.radius + 1.2)) continue
      for (let i = c.from; i < c.to; i++) index.push(i)
    }
    geometry.setIndex(new BufferAttribute(new Uint32Array(index), 1))
  }, [geometry, list, buildings, roads])
}

// Spray rises where the falls strike the water.
function Spray() {
  const mesh = useRef<InstancedMesh>(null!)
  const puffs = useMemo(() => {
    const rand = random(1907)
    const cloud = (x: number, y: number, z: number, half: number, turn: number, count: number, size: number, high: number) => Array.from({ length: count }, () => {
      const u = (rand() - 0.5) * 2.2 * half, v = (rand() - 0.2) * 3
      return { x: x + u * Math.cos(turn) + v * Math.sin(turn), y, z: z - u * Math.sin(turn) + v * Math.cos(turn), phase: rand(), rate: 0.08 + 0.07 * rand(), size: size * (0.6 + 0.8 * rand()), high: high * (0.6 + 0.6 * rand()) }
    })
    return [
      ...cloud(lowerFall.x, 0, lowerFall.foot + 1, lowerFall.half, 0, 70, 1.9, 5),
      ...greatFalls.flatMap(f => {
        const r = wall.radius - 6
        return cloud(basin.x + r * Math.sin(f.angle), basin.level, basin.z - r * Math.cos(f.angle), f.half, -f.angle, Math.round(f.half * 1.8), 3.4, 12)
      }),
      ...terraces.flatMap(t => cloud(t.x * 0.86, t.level - 1.6, t.z + 1, 1, 0, 4, 0.5, 1.2)),
    ]
  }, [])
  const o = useMemo(() => new Object3D(), [])
  useFrame(({ clock }) => {
    for (const [i, p] of puffs.entries()) {
      const f = (clock.elapsedTime * p.rate + p.phase) % 1
      o.position.set(p.x + 0.8 * Math.sin(i + f * 3), p.y + 0.3 + f * p.high, p.z + 1.8 * f)
      o.scale.setScalar(p.size * Math.sin(Math.PI * f) * (0.6 + 0.8 * f))
      o.updateMatrix()
      mesh.current.setMatrixAt(i, o.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[undefined, undefined, puffs.length]} frustumCulled={false} raycast={() => null}>
    <icosahedronGeometry args={[1, 2]} />
    <meshBasicMaterial color="#f2ffff" opacity={0.1} transparent depthWrite={false} />
  </instancedMesh>
}

export function LakeLand({ model }: { model: ReturnType<typeof zoraLandModel> }) {
  const { ground, water, palace, cliffs, horizon, landmarks, plants, flowers, terraces: pools, growth } = model
  const time = useMemo(() => ({ value: 0 }), [])
  useFrame((_, dt) => { time.value += Math.min(dt, 0.1) })
  const tiles = useMemo(() => splitIntoTiles(ground, 64), [ground])
  const zora = useGame(s => s.zora)
  const built = useMemo(() => coveredGround(zora, undefined, []), [zora])
  // Grass grows neither on beaches nor on steep rock, nor under what has been built.
  const steep = useMemo(() => {
    const known = new Map<number, boolean>()
    return (x: number, z: number) => {
      const key = Math.round(x * 64) * 32768 + Math.round(z * 64)
      let bare = known.get(key)
      if (bare === undefined) {
        const y = landHeight(x, z)
        known.set(key, bare = shoreGap(x, z) < 2.6 + 5.6 * sandy(x, z) || Math.hypot(landHeight(x + 0.5, z) - y, landHeight(x, z + 0.5) - y) > 0.36)
      }
      return bare
    }
  }, [])
  const bare = useMemo(() => (x: number, z: number) => built(x, z) || steep(x, z), [built, steep])
  const beds = useMemo(() => splitIntoTiles(flowers, 64).map(tile => ({ tile, all: tile.index!.array.slice() })), [flowers])
  useLayoutEffect(() => { for (const { tile, all } of beds) grassMask(tile, all, built) }, [beds, built])
  useClumps(plants.reeds, plants.stands)
  useClumps(landmarks.reef, landmarks.corals)
  useEffect(() => () => {
    for (const g of [ground, water, horizon, plants.pads, plants.reeds, flowers, landmarks.stone, landmarks.glow, landmarks.reef,
      ...tiles, ...beds.map(b => b.tile), ...Object.values(palace), ...Object.values(cliffs), ...Object.values(pools)]) g.dispose()
  }, [ground, water, horizon, plants, flowers, tiles, beds, palace, cliffs, landmarks, pools])
  return <>
    {tiles.map((tile, i) => <mesh key={i} name="terrain" geometry={tile} receiveShadow>
      <surfaceMaterial kind="ground" vertexColors />
    </mesh>)}
    <mesh geometry={water} receiveShadow><surfaceMaterial kind="water" vertexColors /></mesh>
    <mesh geometry={cliffs.basin}><surfaceMaterial kind="water" vertexColors side={DoubleSide} onBeforeCompile={farHaze} /></mesh>
    <mesh geometry={pools.water} receiveShadow><surfaceMaterial kind="water" vertexColors side={DoubleSide} /></mesh>
    {[cliffs.falls, pools.falls].map((geometry, i) => <mesh key={i} geometry={geometry} raycast={() => null}>
      <meshBasicMaterial side={DoubleSide} color={glow.cascade} onBeforeCompile={shader => {
        farHaze(shader)
        cascade(shader, time)
      }} customProgramCacheKey={() => 'cascade'} />
    </mesh>)}
    <mesh geometry={cliffs.rock}><surfaceMaterial kind="natural" vertexColors flatShading side={DoubleSide} onBeforeCompile={farHaze} /></mesh>
    <mesh geometry={horizon}><surfaceMaterial kind="rock" vertexColors flatShading side={DoubleSide} onBeforeCompile={farHaze} /></mesh>
    <mesh geometry={palace.city}><surfaceMaterial polish={0.4} vertexColors side={DoubleSide} onBeforeCompile={farHaze} /></mesh>
    <mesh geometry={palace.lights}><meshBasicMaterial vertexColors color={glow.crystal} side={DoubleSide} onBeforeCompile={farHaze} /></mesh>
    <mesh geometry={landmarks.stone} castShadow receiveShadow><surfaceMaterial kind="natural" vertexColors flatShading side={DoubleSide} /></mesh>
    <mesh geometry={landmarks.glow}><meshBasicMaterial vertexColors color={glow.crystal} side={DoubleSide} /></mesh>
    <mesh geometry={pools.stones} castShadow receiveShadow><surfaceMaterial kind="rock" vertexColors flatShading side={DoubleSide} /></mesh>
    {[plants.pads, plants.reeds, ...beds.map(b => b.tile)].map((geometry, i) => <mesh key={i} geometry={geometry} receiveShadow>
      <surfaceMaterial kind="foliage" vertexColors side={DoubleSide} />
    </mesh>)}
    <mesh geometry={landmarks.reef} castShadow receiveShadow><surfaceMaterial kind="natural" vertexColors flatShading side={DoubleSide} /></mesh>
    <Turf occupied={bare} water={growth} />
    <Growths growth={growth} hidden={model.surface.hidden} time={time} />
    <Spray />
  </>
}
