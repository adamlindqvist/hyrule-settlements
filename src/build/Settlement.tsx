import { useFrame, useThree } from '@react-three/fiber'
import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BufferGeometry, EdgesGeometry, DoubleSide, Group, InstancedMesh, Mesh, Object3D } from 'three'
import { useGame } from '../store'
import { height } from '../world/field'
import { roadMesh } from './roads'
import { harborGeometry, modelGeometry, wallGeometry } from './models'
import {
  catalog,
  DECK,
  wallRuns,
  splitWall,
  footing,
  hasBridge,
  roadProfile,
  transform,
  tools,
  PIER,
  type Point,
  type Structure,
  type Tool,
  type Road,
} from './planning'
import { renderCatalog } from './thumbnails'
import { ConstructionEffect } from './ConstructionEffect'
import { Boats } from '../life/FishingBoats'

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

type HarborParts = ReturnType<typeof harborGeometry>
// The jetty stays level just above the river, wherever the quay stands. A
// flight of steps, stretched to fit, climbs from the deck to the quay.
function stairPose(b: Structure) {
  const drop = Math.max(0.05, plotHeight(b) - DECK)
  return { drop, reach: Math.max(1, drop * 0.8), base: transform(b, b.rotation, 0, -1.7) }
}
const Jetty = memo(function Jetty({
  item,
  parts,
  selected,
}: {
  item: Structure
  parts: HarborParts
  selected: boolean
}) {
  const { drop, reach, base } = useMemo(() => stairPose(item), [item])
  const emissive = selected ? '#744700' : 'black'
  const deck = transform(item, item.rotation, 0, -1.7 - reach)
  return (
    <>
      <mesh
        geometry={parts.jetty}
        position={[deck.x, DECK, deck.z]}
        rotation-y={item.rotation}
        scale-z={(PIER - reach) / PIER}
        userData={{ item }}
        castShadow
        receiveShadow
      >
        <meshLambertMaterial vertexColors side={DoubleSide} emissive={emissive} />
      </mesh>
      <mesh
        geometry={parts.stair}
        position={[base.x, DECK, base.z]}
        rotation-y={item.rotation}
        scale={[1, drop, reach]}
        userData={{ item }}
        castShadow
        receiveShadow
      >
        <meshLambertMaterial vertexColors side={DoubleSide} emissive={emissive} />
      </mesh>
    </>
  )
})

function BuildingPreview({ geometry, jetty }: { geometry: BufferGeometry; jetty?: BufferGeometry }) {
  const group = useRef<Group>(null!)
  const pier = useRef<Mesh>(null)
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
    pier.current?.position.setY(DECK - plotHeight(b))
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
      {jetty && (
        <mesh ref={pier} geometry={jetty} position-z={-1.7} renderOrder={2}>
          <meshLambertMaterial
            transparent
            opacity={0.54}
            side={DoubleSide}
            color={color}
            emissive={color}
            emissiveIntensity={0.21}
          />
        </mesh>
      )}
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

function Wall({
  item,
  selected,
  preview,
  invalid,
}: {
  item: Structure
  selected?: boolean
  preview?: boolean
  invalid?: boolean
}) {
  // Earlier spans keep the same coordinates while the last endpoint moves.
  const { x, z, rotation, length } = item
  const geo = useMemo(
    () => wallGeometry({ x, z, rotation, length, id: '', kind: 'wall' }),
    [x, z, rotation, length],
  )
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh
      name={preview ? 'placement' : undefined}
      geometry={geo}
      position={[item.x, 0, item.z]}
      rotation-y={item.rotation}
      userData={preview ? {} : { item }}
      castShadow={!preview}
      receiveShadow
    >
      {preview ? (
        <meshLambertMaterial
          transparent
          opacity={0.75}
          side={DoubleSide}
          color={invalid ? '#ff5140' : '#a7f060'}
        />
      ) : (
        <meshLambertMaterial vertexColors side={DoubleSide} emissive={selected ? '#744700' : 'black'} />
      )}
    </mesh>
  )
}

function Walls({
  walls,
  selected,
  moving,
}: {
  walls: Structure[]
  selected?: string | number
  moving?: string | null
}) {
  const insert = useGame((s) =>
    s.action.mode === 'build' &&
    !s.action.problem &&
    (s.action.kind === 'tower' || s.action.kind === 'gate')
      ? s.action.preview
      : null,
  )
  return (
    <>
      {walls.map((wall) => {
        if (wall.id === moving) return null
        const cut = insert && splitWall(wall, insert)
        if (cut) return cut.map((piece) => <Wall key={piece.id} item={piece} />)
        return <Wall key={wall.id} item={wall} selected={selected === wall.id} />
      })}
    </>
  )
}

function WallPreview() {
  const action = useGame((s) =>
    s.action.mode === 'wall' || (s.action.mode === 'build' && s.action.kind === 'wall')
      ? s.action
      : null,
  )
  if (!action) return null
  if (action.mode === 'build')
    return action.preview && <Wall item={action.preview} preview invalid={!!action.problem} />
  return (
    <>
      {wallRuns(action.points).map((run) => (
        <Wall key={run.id} item={run} preview invalid={!!action.problem} />
      ))}
      {action.points.map(({ x, z }, i) => (
        <mesh key={i} position={[x, height(x, z) + (action.points.length === 1 ? 0.25 : 3.18), z]}>
          <cylinderGeometry args={[0.26, 0.31, 0.24, 10]} />
          <meshBasicMaterial color={action.problem ? '#ff4c34' : '#fff4c4'} />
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
        if (b.id === moving || !['cottage', 'manor', 'forge', 'harbor'].includes(b.kind)) return []
        const [x, y, z] =
          b.kind === 'harbor'
            ? [-1.35, 3.38, -0.35]
            : b.kind === 'forge'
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
  const harbor = useMemo(harborGeometry, [])
  useLayoutEffect(() => {
    renderCatalog(gl, models)
    return () =>
      [...Object.values(models), ...Object.values(houses), ...Object.values(harbor)].forEach((model) =>
        model.dispose(),
      )
  }, [gl, models, houses, harbor])
  return (
    <>
      {world.roads.map((road) => (
        <RoadStrip key={road.id} points={road.points} item={road} selected={selected === road.id} />
      ))}
      <Walls
        walls={world.buildings.filter((b) => b.kind === 'wall')}
        moving={moving}
        selected={selected}
      />
      <WallPreview />
      {world.buildings.map(
        (b) =>
          b.kind !== 'wall' &&
          b.id !== moving && (
            <Fragment key={b.id}>
              <Building
                geometry={
                  b.kind === 'cottage' || b.kind === 'manor'
                    ? houses[b.kind]
                    : b.kind === 'harbor'
                      ? harbor.base
                      : models[b.kind]
                }
                item={b}
                selected={selected === b.id}
              />
              {b.kind === 'harbor' && <Jetty item={b} parts={harbor} selected={selected === b.id} />}
            </Fragment>
          ),
      )}
      {kind && kind !== 'wall' && (
        <BuildingPreview
          key={kind}
          geometry={kind === 'harbor' ? harbor.base : models[kind]}
          jetty={kind === 'harbor' ? harbor.jetty : undefined}
        />
      )}
      <Boats />
      <Chimneys buildings={world.buildings} moving={moving} />
      <ConstructionEffect />
      <RoadPreview />
    </>
  )
}
