import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Color, DoubleSide, Object3D, type BufferGeometry, type InstancedMesh } from 'three'
import { buildingClearing } from '../build/planning'
import { glow } from '../render/glow'
import { useGame } from '../store'
import { farHaze } from './farHaze'
import { random, type Feature } from './field'
import { tau } from './geometry'
import { splitIntoTiles } from './tiles'
import { Turf } from './Turf'
import { coveredGround } from './Vegetation'
import { landFeatures, landHeight, poolGap, sandfall, sandGap, type Growth } from './desertLand'
import { amberModel, boulderModel, cactusModel, glassModel, palmModel, shrubModel, spireModel, type desertLandModel } from './desertLandModel'

type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, { value: unknown }> }

// Grains drift along the bed. Two copies of the pattern take turns, so that it can follow
// every bend without being stretched out of shape.
function drifting(shader: Shader, time: { value: number }) {
  shader.uniforms.flowTime = time
  shader.vertexShader = 'attribute float depth; attribute vec2 place, flow; varying float vDepth; varying vec2 vBed, vFlow;\n' + shader.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDepth = depth; vBed = place; vFlow = flow;')
  shader.fragmentShader = `
    varying float vDepth; varying vec2 vBed, vFlow; uniform float flowTime;
    float grain(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float soft(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f *= f * (3. - 2. * f);
      return mix(mix(grain(i), grain(i + vec2(1., 0.)), f.x), mix(grain(i + vec2(0., 1.)), grain(i + 1.), f.x), f.y);
    }
    // Smearing the noise along the current turns it into streaks.
    float streaks(vec2 p, vec2 dir) {
      float sum = 0.;
      for (int k = -2; k <= 2; k++) sum += soft((p + dir * float(k) * .62) * 1.7);
      return sum / 5.;
    }
  ` + shader.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    vec2 dir = normalize(vFlow + vec2(1e-5));
    float speed = length(vFlow), mid = smoothstep(0., 3., vDepth), pattern = 0., broad = 0.;
    for (int i = 0; i < 2; i++) {
      float phase = fract(flowTime * .3 + float(i) * .5);
      vec2 p = vBed - vFlow * (phase - .5) * 5.4 + float(i) * 17.3;
      float weight = 1. - abs(2. * phase - 1.);
      pattern += weight * streaks(p, dir);
      broad += weight * soft(p * .31);
    }
    float line = smoothstep(.36, .64, pattern);
    vec3 c = mix(vec3(.62, .33, .13), vec3(1., .74, .36), line * .75 + broad * .25);
    c = mix(c, vec3(1.12, .92, .6), smoothstep(.56, .76, pattern) * (.3 + .5 * mid));
    // Flakes of amber glint in the current, and the banks cast a shade.
    float flake = step(.985, grain(floor((vBed - vFlow * flowTime * 1.6) * 3.)));
    c += flake * vec3(.9, .5, .1) * mid;
    c *= .56 + .44 * smoothstep(-.2, 1.1, vDepth);
    diffuseColor.rgb = c;`)
}

type Plant = Growth & { feature: Feature }
function Stand({ list, geometry, light, tint, gone, selected }: {
  list: Plant[]; geometry: BufferGeometry; light?: BufferGeometry; tint: string[]; gone: Set<number>; selected?: number
}) {
  const mesh = useRef<InstancedMesh>(null!), shine = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const o = new Object3D(), paint = new Color()
    for (const [i, g] of list.entries()) {
      const stone = g.kind === 'boulder'
      o.position.set(g.x, landHeight(g.x, g.z) - 0.1 * g.size, g.z)
      o.rotation.set(stone ? (g.tint - 0.5) * 0.6 : 0, g.turn, stone ? (0.5 - g.tint) * 0.5 : g.kind === 'glass' ? (g.tint - 0.5) * 0.3 : 0)
      if (gone.has(g.feature.id)) o.scale.setScalar(0)
      else o.scale.set(g.size, g.size * (stone ? 1 : 0.84 + 0.32 * g.tint), g.size)
      o.updateMatrix()
      mesh.current.setMatrixAt(i, o.matrix)
      mesh.current.setColorAt(i, paint.set(g.feature.id === selected ? '#ffb43c' : tint[Math.floor(g.tint * tint.length)]))
      shine.current?.setMatrixAt(i, o.matrix)
    }
    for (const m of [mesh.current, shine.current]) if (m) {
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
    }
    mesh.current.instanceColor!.needsUpdate = true
  }, [list, tint, gone, selected])
  const features = useMemo(() => list.map(g => g.feature), [list])
  useEffect(() => () => { geometry.dispose(); light?.dispose() }, [geometry, light])
  return <>
    <instancedMesh ref={mesh} args={[geometry, undefined, list.length]} userData={{ features }} castShadow receiveShadow>
      <surfaceMaterial kind="natural" vertexColors flatShading side={DoubleSide} />
    </instancedMesh>
    {light && <instancedMesh ref={shine} args={[light, undefined, list.length]} userData={{ features }}>
      <meshBasicMaterial vertexColors color={glow.crystal} side={DoubleSide} />
    </instancedMesh>}
  </>
}

const tints = ['#ffffff', '#f6e8d6', '#ffeedd', '#ecdcc8']
function Growths({ growth: all, hidden }: { growth: Growth[]; hidden: Set<number> }) {
  const growth = useMemo(() => {
    const list = landFeatures()
    return all.map((g, i): Plant => ({ ...g, feature: list[i] }))
  }, [all])
  const removed = useGame(s => s.desert.removed)
  // Palms make way for a building already while it is being placed.
  const cleared = useGame(s => s.action.mode === 'build' && s.action.preview && !s.action.problem
    ? buildingClearing(s.desert, [s.action.preview]).join() : '')
  const gone = useMemo(() => new Set([...removed, ...cleared ? cleared.split(',').map(Number) : []]), [removed, cleared])
  const selected = useGame(s => typeof s.selection?.id === 'number' ? s.selection.id : undefined)
  // The camera follows the ground again where a palm has been taken away.
  useEffect(() => {
    hidden.clear()
    for (const id of gone) hidden.add(id)
  }, [hidden, gone])
  const stands = useMemo(() => {
    const several = (kind: Growth['kind'], n: number, model: (v: number) => BufferGeometry) => Array.from({ length: n }, (_, v) =>
      ({ list: growth.filter(g => g.kind === kind).filter((_, i) => i % n === v), geometry: model(v), light: undefined as BufferGeometry | undefined }))
    const shining = (kind: Growth['kind'], { stone, glow }: ReturnType<typeof amberModel>) => ({ list: growth.filter(g => g.kind === kind), geometry: stone, light: glow })
    return [...several('palm', 3, palmModel), ...several('cactus', 3, cactusModel), ...several('spire', 3, spireModel), ...several('boulder', 2, boulderModel),
      ...several('shrub', 1, shrubModel), shining('amber', amberModel()), shining('glass', glassModel())]
  }, [growth])
  return stands.map((s, i) => <Stand key={i} {...s} tint={tints} gone={gone} selected={selected} />)
}

// Dust rises where the sand comes down, streams off the dunes and dances in small whirls.
function Dust() {
  const mesh = useRef<InstancedMesh>(null!)
  const { puffs, whirls } = useMemo(() => {
    const rand = random(2718)
    return {
      puffs: [
        ...Array.from({ length: 34 }, () => ({ x: sandfall.x + (rand() - 0.5) * 17, y: 0, z: sandfall.foot + 1 + rand() * 5, drift: 2.4, phase: rand(), rate: 0.09 + 0.06 * rand(), size: 1.4 + rand() * 1.5, high: 4 + 3 * rand() })),
        ...Array.from({ length: 44 }, () => {
          const x = 14 + rand() * 82, z = 88 + rand() * 58
          return { x, y: landHeight(x, z) + 0.4, z, drift: 9, phase: rand(), rate: 0.05 + 0.04 * rand(), size: 0.7 + rand() * 0.9, high: 0.9 }
        }),
      ],
      whirls: [[-14, 74, 9], [64, 98, 13], [-76, 22, 8], [36, -38, 9]].map(([x, z, r], i) => ({ x, z, r, i })),
    }
  }, [])
  const beads = 16, o = useMemo(() => new Object3D(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    let n = 0
    for (const p of puffs) {
      const f = (t * p.rate + p.phase) % 1
      o.position.set(p.x + p.drift * f, p.y + 0.2 + f * p.high, p.z + 0.25 * p.drift * f)
      o.scale.setScalar(p.size * Math.sin(Math.PI * f) * (0.7 + 0.7 * f))
      o.updateMatrix()
      mesh.current.setMatrixAt(n++, o.matrix)
    }
    for (const w of whirls) {
      const a = t * 0.11 + w.i * 2, x = w.x + w.r * Math.sin(a), z = w.z + w.r * Math.cos(a * 1.3), y = Math.max(0, landHeight(x, z))
      // Each whirl comes and goes.
      const life = Math.max(0, Math.sin(t * 0.16 + w.i * 1.9))
      for (let k = 0; k < beads; k++) {
        const f = k / beads, turn = t * 5 + f * 11, r = 0.15 + 0.95 * f
        o.position.set(x + r * Math.sin(turn) + 0.5 * f * Math.sin(t), y + 0.2 + 4.6 * f, z + r * Math.cos(turn))
        o.scale.setScalar(life * (0.26 + 0.5 * f))
        o.updateMatrix()
        mesh.current.setMatrixAt(n++, o.matrix)
      }
    }
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[undefined, undefined, puffs.length + whirls.length * beads]} frustumCulled={false} raycast={() => null}>
    <icosahedronGeometry args={[1, 2]} />
    <meshBasicMaterial color="#ffe9c2" opacity={0.13} transparent depthWrite={false} />
  </instancedMesh>
}

// Motes of light hang over the amber.
function Motes({ growth }: { growth: Growth[] }) {
  const mesh = useRef<InstancedMesh>(null!)
  const motes = useMemo(() => {
    const rand = random(77)
    return growth.filter(g => g.kind === 'amber' && g.size > 0.7).flatMap(g => Array.from({ length: 3 }, () => {
      const a = rand() * tau, r = 0.6 + rand() * 1.3
      return { x: g.x + r * Math.sin(a), y: landHeight(g.x, g.z), z: g.z + r * Math.cos(a), phase: rand(), rate: 0.07 + 0.06 * rand(), size: 0.04 + 0.05 * rand() }
    }))
  }, [growth])
  const o = useMemo(() => new Object3D(), [])
  useFrame(({ clock }) => {
    for (const [i, p] of motes.entries()) {
      const f = (clock.elapsedTime * p.rate + p.phase) % 1
      o.position.set(p.x + 0.3 * Math.sin(clock.elapsedTime + i), p.y + 0.4 + 3 * f, p.z)
      o.scale.setScalar(p.size * Math.sin(Math.PI * f))
      o.updateMatrix()
      mesh.current.setMatrixAt(i, o.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[undefined, undefined, motes.length]} frustumCulled={false} raycast={() => null}>
    <octahedronGeometry />
    <meshBasicMaterial color={[3.6, 2, 0.5]} />
  </instancedMesh>
}

export function AmberLand({ model }: { model: ReturnType<typeof desertLandModel> }) {
  const { ground, water, river, sandfall: fall, ring, horizon, landmarks, reeds, growth } = model
  const time = useMemo(() => ({ value: 0 }), [])
  useFrame((_, dt) => { time.value += Math.min(dt, 0.1) })
  const tiles = useMemo(() => splitIntoTiles(ground, 64), [ground])
  useEffect(() => () => {
    for (const g of [ground, water, river, fall, horizon, reeds, ...tiles, ...Object.values(ring), ...Object.values(landmarks)]) g.dispose()
  }, [ground, water, river, fall, horizon, reeds, tiles, ring, landmarks])
  // Grass grows only around the oases, and never under what has been built.
  const town = useGame(s => s.desert)
  const built = useMemo(() => coveredGround(town, undefined, []), [town])
  const bare = useMemo(() => (x: number, z: number) => poolGap(x, z) > 5.2 + 2 * Math.sin(x * 0.9 + z * 0.7) || sandGap(x, z) < 4 || built(x, z), [built])
  return <>
    {tiles.map((tile, i) => <mesh key={i} name="terrain" geometry={tile} receiveShadow>
      <surfaceMaterial kind="soil" vertexColors />
    </mesh>)}
    {[river, fall].map((geometry, i) => <mesh key={i} geometry={geometry} receiveShadow={!i} raycast={() => null}>
      <surfaceMaterial args={[{ textured: false }]} side={DoubleSide} onBeforeCompile={shader => drifting(shader, time)} />
    </mesh>)}
    <mesh geometry={water} receiveShadow><surfaceMaterial kind="water" vertexColors /></mesh>
    <mesh geometry={ring.stone}><surfaceMaterial kind="natural" vertexColors flatShading side={DoubleSide} onBeforeCompile={farHaze} /></mesh>
    <mesh geometry={ring.glow}><meshBasicMaterial vertexColors color={glow.crystal} side={DoubleSide} onBeforeCompile={farHaze} /></mesh>
    <mesh geometry={horizon}><surfaceMaterial kind="rock" vertexColors flatShading side={DoubleSide} onBeforeCompile={farHaze} /></mesh>
    <mesh geometry={landmarks.stone} castShadow receiveShadow><surfaceMaterial kind="natural" vertexColors flatShading side={DoubleSide} /></mesh>
    <mesh geometry={landmarks.glow}><meshBasicMaterial vertexColors color={glow.window} side={DoubleSide} /></mesh>
    <mesh geometry={reeds} receiveShadow><surfaceMaterial kind="foliage" vertexColors side={DoubleSide} /></mesh>
    <Turf occupied={bare} water={growth} />
    <Growths growth={growth} hidden={model.surface.hidden} />
    <Dust />
    <Motes growth={growth} />
  </>
}
