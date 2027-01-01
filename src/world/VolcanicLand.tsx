import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Color, DoubleSide, Object3D, type BufferGeometry, type InstancedMesh, type Mesh, type PointLight } from 'three'
import type { Eruption } from '../life/eruption'
import { fireModel } from '../life/campModel'
import { glow } from '../render/glow'
import { buildingClearing } from '../build/planning'
import { useGame } from '../store'
import { farHaze } from './farHaze'
import { random, volcano as oldVolcano, type Feature } from './field'
import { tau } from './geometry'
import { crater, hearthPlace, landFeatures, landHeight, lavaGap, springLevel, springs, streams, type Rock } from './goronLand'
import { boulderModel, oreModel, pillarModel, type goronLandModel } from './goronLandModel'
import { splitIntoTiles } from './tiles'
import { VolcanoSmoke } from './VolcanoSmoke'

type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, { value: unknown }> }

// The colours run from the cool edge of the melt to its hot middle, and from dark crust to warm.
type Melt = { cool: string; hot: string; crust: string; warm: string; seam: string; bank: string }
export const melts = {
  lava: { cool: '1.5, .17, .008', hot: '3.7, 1.25, .07', crust: '.05, .017, .016', warm: '.36, .035, .012', seam: '1.3, .15, .006', bank: '.10, .02, .012' },
  malice: { cool: '.3, .012, .72', hot: '1.05, .12, 2.1', crust: '.04, .012, .07', warm: '.2, .02, .34', seam: '.5, .04, 1.05', bank: '.06, .012, .1' },
  poison: { cool: '.03, .22, .08', hot: '.3, .95, .2', crust: '.015, .09, .05', warm: '.05, .3, .1', seam: '.12, .5, .12', bank: '.02, .07, .04' },
} satisfies Record<string, Melt>

// Plates of cooling crust drift along on the melt, with bright seams between them.
export function molten(shader: Shader, time: { value: number }, melt: Melt = melts.lava) {
  shader.uniforms.flowTime = time
  shader.vertexShader = 'attribute float depth; varying float vDepth; varying vec2 vPlace;\n' + shader.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDepth = depth; vPlace = position.xz;')
  shader.fragmentShader = `
    varying float vDepth; varying vec2 vPlace; uniform float flowTime;
    vec2 cellPoint(vec2 p) {
      return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
    }
    float soft(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f *= f * (3. - 2. * f);
      return mix(mix(cellPoint(i).x, cellPoint(i + vec2(1., 0.)).x, f.x),
        mix(cellPoint(i + vec2(0., 1.)).x, cellPoint(i + 1.).x, f.x), f.y);
    }
    float cloud(vec2 p) {
      return .5 * soft(p) + .3 * soft(p * 2.1 + 7.) + .2 * soft(p * 4.3 + 3.);
    }
    // Distance to the closest seam between two plates, and an id for the plate.
    vec2 plates(vec2 p) {
      vec2 cell = floor(p), f = fract(p);
      float first = 8., second = 8., id = 0.;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j)), o = cellPoint(cell + g);
        float d = length(g + o - f);
        if (d < first) { second = first; first = d; id = cellPoint(cell + g + 3.).x; }
        else if (d < second) second = d;
      }
      return vec2(second - first, id);
    }
  ` + shader.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    vec2 flow = vPlace - vec2(0., flowTime * .6);
    // Swirls bend the seams, so that no two plates look alike.
    vec2 bent = flow + 3.4 * vec2(cloud(flow * .23) - .5, cloud(flow * .23 + 19.) - .5) + .9 * vec2(cloud(flow * .9) - .5, cloud(flow * .9 + 5.) - .5);
    float mid = smoothstep(.1, 3., vDepth), heat = cloud(flow * .16 + vec2(0., flowTime * .04));
    vec2 crust = plates(bent * vec2(.34, .24));
    // The middle runs open and hot. Crust gathers along the banks.
    float open = smoothstep(.36, .72, heat * .75 + mid * .32);
    float edge = crust.x - .07 - .34 * open;
    float covered = smoothstep(0., .13, edge);
    float streak = cloud(bent * vec2(1.3, .3));
    vec3 melt = mix(vec3(${melt.cool}), vec3(${melt.hot}), smoothstep(.34, .74, streak * .7 + open * .38));
    vec3 shell = mix(vec3(${melt.crust}), vec3(${melt.warm}), .8 * crust.y * mid) * (.7 + .6 * streak);
    // Heat shines up along the rim of every plate.
    shell += vec3(${melt.seam}) * (1. - smoothstep(0., .34, edge));
    vec3 c = mix(melt, shell, covered);
    // The banks shade the lava below them, and cool its edge.
    c = mix(vec3(${melt.bank}), c, .25 + .75 * smoothstep(-.1, .9, vDepth));
    diffuseColor.rgb = c;`)
}

type Stone = Rock & { feature: Feature }
function Stones({ rocks, geometry, colors, light, gone, selected }: {
  rocks: Stone[]; geometry: BufferGeometry; colors: string[]; light?: BufferGeometry; gone: Set<number>; selected?: number
}) {
  const mesh = useRef<InstancedMesh>(null!), shine = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const o = new Object3D(), paint = new Color()
    for (const [i, r] of rocks.entries()) {
      o.position.set(r.x, landHeight(r.x, r.z) - 0.12 * r.size, r.z)
      o.rotation.set(r.kind === 'boulder' ? (r.tint - 0.5) * 0.7 : (r.tint - 0.5) * 0.09, r.turn, r.kind === 'boulder' ? (0.5 - r.tint) * 0.5 : 0)
      if (gone.has(r.feature.id)) o.scale.setScalar(0)
      else o.scale.set(r.size, r.size * (r.kind === 'pillar' ? 0.8 + 0.5 * r.tint : 1), r.size)
      o.updateMatrix()
      mesh.current.setMatrixAt(i, o.matrix)
      mesh.current.setColorAt(i, paint.set(r.feature.id === selected ? '#ffb43c' : colors[Math.floor(r.tint * colors.length)]))
      shine.current?.setMatrixAt(i, o.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = mesh.current.instanceColor!.needsUpdate = true
    mesh.current.computeBoundingSphere()
    if (!shine.current) return
    shine.current.instanceMatrix.needsUpdate = true
    shine.current.computeBoundingSphere()
  }, [rocks, colors, gone, selected])
  const features = useMemo(() => rocks.map(r => r.feature), [rocks])
  useEffect(() => () => { geometry.dispose(); light?.dispose() }, [geometry, light])
  return <>
    <instancedMesh ref={mesh} args={[geometry, undefined, rocks.length]} userData={{ features }} castShadow receiveShadow>
      <surfaceMaterial kind="rock" vertexColors flatShading />
    </instancedMesh>
    {light && <instancedMesh ref={shine} args={[light, undefined, rocks.length]}>
      <meshBasicMaterial vertexColors color={glow.window} />
    </instancedMesh>}
  </>
}

const tints = ['#ffffff', '#f1dfe0', '#dcd0d8', '#fff0e4']
function Rocks({ rocks: all, hidden }: { rocks: Rock[]; hidden: Set<number> }) {
  const rocks = useMemo(() => {
    const list = landFeatures()
    return all.map((r, i): Stone => ({ ...r, feature: list[i] }))
  }, [all])
  const removed = useGame(s => s.goron.removed)
  // Stones make way for a building already while it is being placed.
  const cleared = useGame(s => s.action.mode === 'build' && s.action.preview && !s.action.problem
    ? buildingClearing(s.goron, [s.action.preview]).join() : '')
  const gone = useMemo(() => new Set([...removed, ...cleared ? cleared.split(',').map(Number) : []]), [removed, cleared])
  const selected = useGame(s => typeof s.selection?.id === 'number' ? s.selection.id : undefined)
  // The camera follows the ground again where a stone has been taken away.
  useEffect(() => {
    hidden.clear()
    for (const id of gone) hidden.add(id)
  }, [hidden, gone])
  const models = useMemo(() => {
    const ore = oreModel(), of = (kind: Rock['kind'], v: number, n: number) => rocks.filter(r => r.kind === kind).filter((_, i) => i % n === v)
    return [
      ...[0, 1, 2].map(v => ({ rocks: of('pillar', v, 3), geometry: pillarModel(v), light: undefined })),
      ...[0, 1].map(v => ({ rocks: of('boulder', v, 2), geometry: boulderModel(v), light: undefined })),
      { rocks: of('ore', 0, 1), geometry: ore.stone, light: ore.glow },
    ]
  }, [rocks])
  return models.map((m, i) => <Stones key={i} {...m} colors={tints} gone={gone} selected={selected} />)
}

// Embers rise from the lava, and steam from the springs.
function Air() {
  const embers = useRef<InstancedMesh>(null!), steam = useRef<InstancedMesh>(null!)
  const { sparks, puffs } = useMemo(() => {
    const rand = random(1904), bed = streams.flat().filter(p => p.z > -110 && p.z < 160)
    return {
      sparks: Array.from({ length: 170 }, () => {
        const p = bed[Math.floor(rand() * bed.length)], r = rand() * p.width, a = rand() * tau
        return { x: p.x + r * Math.sin(a), z: p.z + r * Math.cos(a), phase: rand(), rate: 0.1 + 0.12 * rand(), size: 0.07 + 0.08 * rand(), high: 5 + 8 * rand() }
      }).filter(p => lavaGap(p.x, p.z) < 0),
      puffs: springs.flatMap(s => Array.from({ length: Math.round(s.radius * 5) }, () => {
        const r = Math.sqrt(rand()) * s.radius * 0.85, a = rand() * tau
        return { x: s.x + r * Math.sin(a), z: s.z + r * Math.cos(a), phase: rand(), rate: 0.09 + 0.05 * rand(), size: 0.5 + 0.65 * rand() }
      })),
    }
  }, [])
  const o = useMemo(() => new Object3D(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (const [i, p] of sparks.entries()) {
      const f = (t * p.rate + p.phase) % 1
      o.position.set(p.x + 1.6 * f + 0.5 * Math.sin(t + i), 0.2 + f * p.high, p.z + 0.5 * Math.cos(t * 0.8 + i))
      o.scale.setScalar(p.size * Math.sin(Math.PI * f))
      o.updateMatrix()
      embers.current.setMatrixAt(i, o.matrix)
    }
    for (const [i, p] of puffs.entries()) {
      const f = (t * p.rate + p.phase) % 1
      o.position.set(p.x + 1.3 * f, springLevel + 0.2 + 4.4 * f, p.z)
      o.scale.setScalar(p.size * Math.sin(Math.PI * f) * (0.6 + f))
      o.updateMatrix()
      steam.current.setMatrixAt(i, o.matrix)
    }
    embers.current.instanceMatrix.needsUpdate = steam.current.instanceMatrix.needsUpdate = true
  })
  return <>
    <instancedMesh ref={embers} args={[undefined, undefined, sparks.length]} frustumCulled={false} raycast={() => null}>
      <octahedronGeometry />
      <meshBasicMaterial color={[4, 1.9, 0.4]} />
    </instancedMesh>
    <instancedMesh ref={steam} args={[undefined, undefined, puffs.length]} frustumCulled={false} raycast={() => null}>
      <icosahedronGeometry args={[1, 2]} />
      <meshBasicMaterial color="#e9fffb" opacity={0.09} transparent depthWrite={false} />
    </instancedMesh>
  </>
}

function Hearth() {
  const fire = useMemo(fireModel, []), flames = useRef<Mesh>(null!), light = useRef<PointLight>(null!)
  useEffect(() => () => fire.dispose(), [fire])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, flicker = 0.12 * Math.sin(t * 7) + 0.07 * Math.cos(t * 13)
    flames.current.scale.y = 3.8 * (1 + flicker)
    flames.current.rotation.y = 0.32 * Math.sin(t * 3)
    light.current.intensity = 26 * (1 + flicker)
  })
  return <group position={[hearthPlace.x, landHeight(hearthPlace.x, hearthPlace.z) + 0.15, hearthPlace.z]}>
    <mesh ref={flames} geometry={fire} scale={[2, 3.8, 2]}><meshBasicMaterial vertexColors color={glow.fire} /></mesh>
    <pointLight ref={light} position-y={2} color="#ff8529" distance={13} />
  </group>
}

export function VolcanicLand({ model, eruption }: { model: ReturnType<typeof goronLandModel>; eruption: Eruption }) {
  const { ground, lava, volcano, horizon, landmarks, springs: pools, rocks } = model
  const time = useMemo(() => ({ value: 0 }), [])
  useFrame((_, dt) => { time.value += Math.min(dt, 0.1) })
  const tiles = useMemo(() => splitIntoTiles(ground, 64), [ground])
  useEffect(() => () => {
    for (const g of [ground, lava, horizon, ...tiles, ...Object.values(volcano), ...Object.values(landmarks), ...Object.values(pools)]) g.dispose()
  }, [ground, lava, horizon, tiles, volcano, landmarks, pools])
  return <>
    {tiles.map((tile, i) => <mesh key={i} name="terrain" geometry={tile} receiveShadow>
      <surfaceMaterial kind="soil" vertexColors />
    </mesh>)}
    {[lava, volcano.fall].map((geometry, i) => <mesh key={i} geometry={geometry} raycast={() => null}>
      <meshBasicMaterial side={DoubleSide} onBeforeCompile={shader => {
        if (i) farHaze(shader)
        molten(shader, time)
      }} customProgramCacheKey={() => 'molten' + i} />
    </mesh>)}
    <mesh geometry={volcano.cone}>
      <surfaceMaterial kind="rock" vertexColors flatShading side={DoubleSide} onBeforeCompile={farHaze} />
    </mesh>
    <mesh geometry={volcano.glow}>
      <meshBasicMaterial vertexColors color={glow.lava} side={DoubleSide} onBeforeCompile={farHaze} />
    </mesh>
    <mesh geometry={horizon}>
      <surfaceMaterial kind="rock" vertexColors flatShading side={DoubleSide} onBeforeCompile={farHaze} />
    </mesh>
    <group position={[crater.x - 2.4 * oldVolcano.x, crater.y - 2.4 * 41, crater.z - 2.4 * oldVolcano.z]} scale={2.4}>
      <VolcanoSmoke eruption={eruption} haze={farHaze} />
    </group>
    <mesh geometry={landmarks.stone} castShadow receiveShadow>
      <surfaceMaterial kind="natural" vertexColors flatShading side={DoubleSide} />
    </mesh>
    <mesh geometry={landmarks.glow}>
      <meshBasicMaterial vertexColors color={glow.window} side={DoubleSide} />
    </mesh>
    <mesh geometry={pools.water} receiveShadow>
      <surfaceMaterial kind="water" vertexColors side={DoubleSide} />
    </mesh>
    <mesh geometry={pools.stones} castShadow receiveShadow>
      <surfaceMaterial kind="rock" vertexColors flatShading side={DoubleSide} />
    </mesh>
    <Rocks rocks={rocks} hidden={model.surface.hidden} />
    <Air />
    <Hearth />
  </>
}
