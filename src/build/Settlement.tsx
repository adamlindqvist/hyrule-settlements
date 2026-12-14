import { useFrame, useThree } from '@react-three/fiber'
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BufferGeometry, EdgesGeometry, DoubleSide, Group, InstancedMesh, Object3D } from 'three'
import { useGame } from '../store'
import { height } from '../world/field'
import { roadMesh } from './roads'
import { modelGeometry } from './models'
import {
  catalog,
  footing,
  hasBridge,
  roadProfile,
  transform,
  tools,
  type Point,
  type Structure,
  type Tool,
  type Road,
} from './planning'
import { renderCatalog } from './thumbnails'
import { ConstructionEffect } from './ConstructionEffect'

function plotHeight(b: Structure) {
  return Math.max(0, footing(b).top) - 0.1
}
const Building = memo(function Building({
  item,
  geometry,
  selected,
}: {
  item: Structure
  geometry: BufferGeometry
  selected: boolean
}) {
  const y = useMemo(() => plotHeight(item), [item])
  return (
    <mesh
      position={[item.x, y, item.z]}
      rotation-y={item.rotation}
      userData={{ item }}
      geometry={geometry}
      castShadow
      receiveShadow
    >
      <meshLambertMaterial vertexColors side={DoubleSide} emissive={selected ? '#744700' : 'black'} />
    </mesh>
  )
})

function BuildingPreview({ geometry }: { geometry: BufferGeometry }) {
  const group = useRef<Group>(null!)
  const edges = useMemo(() => new EdgesGeometry(geometry, 44), [geometry])
  useEffect(() => () => edges.dispose(), [edges])
  const last = useRef<Structure | null>(null)
  const action = useGame((s) => (s.action.mode === 'build' ? s.action.kind : null))
  const problem = useGame((s) => s.action.mode === 'build' && !!s.action.problem)
  const color = problem ? '#ff4137' : '#86ff53'
  useFrame(() => {
    const { action: a } = useGame.getState()
    const b = a.mode === 'build' ? a.preview : null
    group.current.visible = !!b
    if (!b || last.current === b) return
    last.current = b
    group.current.position.set(b.x, plotHeight(b), b.z)
    group.current.rotation.y = b.rotation
  })
  if (!action) return null
  const { width: w, depth: d } = catalog[action]
  return (
    <group ref={group} visible={false}>
      <mesh name="placement" geometry={geometry} renderOrder={2}>
        <meshLambertMaterial
          transparent
          opacity={0.54}
          side={DoubleSide}
          color={color}
          emissive={color}
          emissiveIntensity={0.21}
        />
      </mesh>
      <lineSegments geometry={edges} renderOrder={3}>
        <lineBasicMaterial
          transparent
          opacity={0.55}
          color={problem ? '#ffb4a1' : '#edffb1'}
          depthWrite={false}
        />
      </lineSegments>
      <mesh position={[0, 0.18, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[w, d]} />
        <meshBasicMaterial transparent opacity={0.34} color={color} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[0, 0.2, (s * d) / 2]}>
            <boxGeometry args={[w, 0.052, 0.066]} />
            <meshBasicMaterial color={color} />
          </mesh>
          <mesh position={[(s * w) / 2, 0.2, 0]}>
            <boxGeometry args={[0.066, 0.052, d]} />
            <meshBasicMaterial color={color} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.24, d / 2 + 0.39]} rotation-x={Math.PI / 2}>
        <coneGeometry args={[0.34, 0.5, 4]} />
        <meshBasicMaterial color="#fff4b1" />
      </mesh>
    </group>
  )
}

const RoadStrip = memo(function RoadStrip({
  points,
  item,
  selected,
  problem,
}: {
  points: Point[]
  item?: Road
  selected?: boolean
  problem?: string
}) {
  const geometry = useMemo(() => roadMesh(points), [points])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry} receiveShadow castShadow={!!item && hasBridge(points)} userData={{ item }}>
      {item ? (
        <meshLambertMaterial vertexColors side={DoubleSide} emissive={selected ? '#94702b' : 'black'} />
      ) : (
        <meshLambertMaterial
          color={problem ? '#ff5140' : '#a7f060'}
          transparent
          opacity={0.84}
          side={DoubleSide}
        />
      )}
    </mesh>
  )
})
function RoadPreview() {
  const road = useGame((s) => (s.action.mode === 'road' ? s.action : null))
  if (!road) return null
  const sections = roadProfile(road.points)
  const markerY = (x: number, z: number) => {
    let y = Math.max(0, height(x, z)) + 0.14
    for (const p of sections)
      if (p.deck !== null && (p.x - x) ** 2 + (p.z - z) ** 2 < 0.24 ** 2) y = Math.max(y, p.deck + 0.12)
    return y
  }
  return (
    <>
      {road.points.length > 1 && <RoadStrip points={road.points} problem={road.problem} />}
      {road.points.map(({ x, z }, i) => (
        <mesh key={i} position={[x, markerY(x, z), z]}>
          <cylinderGeometry args={[0.28, 0.32, 0.13, 12]} />
          <meshBasicMaterial color={road.problem ? '#ff4c34' : '#fff4c4'} />
        </mesh>
      ))}
    </>
  )
}

function Chimneys({ buildings, moving }: { buildings: Structure[]; moving?: string | null }) {
  const plumes = useRef<InstancedMesh>(null!)
  const puff = useMemo(() => new Object3D(), [])
  const stacks = useMemo(
    () =>
      buildings.flatMap((b) => {
        if (b.id === moving || b.kind === 'well' || b.kind === 'farm') return []
        const [x, y, z] =
          b.kind === 'forge'
            ? [0.93, 4.51, -0.76]
            : b.kind === 'cottage'
              ? [-0.9724, 4.7, -0.54]
              : [-1.2844, 6.19, -0.54]
        return [{ ...transform(b, b.rotation, x, z), y: plotHeight(b) + y }]
      }),
    [buildings, moving],
  )
  useFrame(({ clock }) => {
    if (!plumes.current) return
    const t = clock.elapsedTime
    stacks.forEach(({ x, y, z }, i) => {
      for (let j = 0; j < 4; j++) {
        const life = (t * 0.3 + j * 0.25 + i * 0.61) % 1
        const drift = life * (0.77 + 0.34 * Math.sin(t * 1.6 + i + life * 3))
        const size = 0.33 * Math.sin(life * Math.PI) ** 0.56
        puff.position.set(x + drift, y + life * 2.35, z + life * 0.19)
        puff.scale.set(size * 1.2, size * 1.43, size)
        puff.rotation.y = life * 2 + i
        puff.updateMatrix()
        plumes.current.setMatrixAt(i * 4 + j, puff.matrix)
      }
    })
    plumes.current.instanceMatrix.needsUpdate = true
  })
  if (!stacks.length) return null
  return (
    <instancedMesh ref={plumes} args={[undefined, undefined, stacks.length * 4]} frustumCulled={false}>
      <dodecahedronGeometry args={[1, 0]} />
      <meshBasicMaterial transparent opacity={0.54} color="#fff4e6" depthWrite={false} />
    </instancedMesh>
  )
}
export function Settlement() {
  const gl = useThree((s) => s.gl)
  const world = useGame((s) => s.world)
  const selected = useGame((s) => s.selection?.id)
  const kind = useGame((s) => (s.action.mode === 'build' ? s.action.kind : null))
  const moving = useGame((s) => (s.action.mode === 'build' ? s.action.moving : null))
  const models = useMemo(
    () => Object.fromEntries(tools.map((k) => [k, modelGeometry(k)])) as Record<Tool, BufferGeometry>,
    [],
  )
  const houses = useMemo(
    () => ({
      cottage: modelGeometry('cottage', false),
      manor: modelGeometry('manor', false),
    }),
    [],
  )
  useLayoutEffect(() => {
    renderCatalog(gl, models)
    return () => [...Object.values(models), ...Object.values(houses)].forEach((model) => model.dispose())
  }, [gl, models, houses])
  return (
    <>
      {world.roads.map((road) => (
        <RoadStrip key={road.id} points={road.points} item={road} selected={selected === road.id} />
      ))}
      {world.buildings.map(
        (b) =>
          b.id !== moving && (
            <Building
              key={b.id}
              geometry={b.kind === 'cottage' || b.kind === 'manor' ? houses[b.kind] : models[b.kind]}
              item={b}
              selected={selected === b.id}
            />
          ),
      )}
      {kind && <BuildingPreview key={kind} geometry={models[kind]} />}
      <Chimneys buildings={world.buildings} moving={moving} />
      <ConstructionEffect />
      <RoadPreview />
    </>
  )
}
