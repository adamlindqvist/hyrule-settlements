import { Enchantment } from './Enchantment'
import { Line } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { type ReactNode, memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BufferGeometry, EdgesGeometry, DoubleSide, Group, InstancedMesh, Mesh, Object3D } from 'three'
import { useGame } from '../store'
import { roadMesh } from './roads'
import { roadSurface } from './roadSurface'
import { yieldPerTree } from '../life/forestry'
import { harborGeometry, modelGeometry, sawmillGeometry, wallGeometry } from './models'
import {
  catalog,
  DECK,
  wallBetween,
  sameWallStroke,
  splitWall,
  footing,
  footprint,
  hasBridge,
  roadProfile,
  distance,
  transform,
  tools,
  PIER,
  type Point,
  type Structure,
  type Tool,
  type Road,
  type RoadWidth,
} from './planning'
import { renderCatalog } from './thumbnails'
import { ConstructionEffect } from './ConstructionEffect'
import { Boats } from '../life/FishingBoats'

import type { Raids } from '../life/raids'
import { Batch } from '../world/geometry'
import { height, random } from '../world/field'

function rubbleGeometry() {
  const batch = new Batch()
  const rand = random(217)
  const stone = ['#7a675e', '#aba091', '#574d49', '#986b50']
  for (let i = 0; i < 48; i++) {
    const x = rand() - 0.5
    const z = rand() - 0.5
    const mound = 1 - Math.hypot(x, z) * 1.4
    const h = 0.18 + rand() * mound * 0.85
    batch.box(x, h / 2, z, 0.18, h, 0.16, stone[i % 4], rand() - 0.5, rand() * 3)
  }
  batch.box(0, 0.56, 0, 0.8, 0.15, 0.06, '#553523', 0.4, 0.65)
  batch.box(0, 0.48, 0.1, 0.65, 0.17, 0.06, '#70442a', -0.5, -0.4)
  return batch.geometry()
}

type DamageProps = { raids: Raids; rubble: BufferGeometry }

function Plot({ item, raids, rubble, children }: DamageProps & { item: Structure; children: ReactNode }) {
  const structure = useRef<Group>(null!)
  const debris = useRef<Mesh>(null!)
  const floor = useMemo(() => item.kind === 'wall' ? height(item.x, item.z) : plotHeight(item), [item])
  const { width, depth } = footprint(item)
  useFrame(() => {
    const scale = raids.buildingScale(item.id)
    if (structure.current.scale.y === scale) return
    structure.current.visible = scale > 0
    structure.current.scale.y = scale
    structure.current.position.y = floor * (1 - scale)
    debris.current.visible = scale < 1
    debris.current.scale.y = 1 - scale
  })
  return (
    <>
      <group ref={structure}>
        {children}
        {item.enchanted && item.kind !== 'wall' && <Enchantment item={item} floor={floor} raids={raids} />}
      </group>
      <mesh
        ref={debris}
        visible={false}
        geometry={rubble}
        position={[item.x, floor, item.z]}
        rotation-y={item.rotation}
        scale={[width * 0.88, 1, depth * 0.88]}
        userData={{ item }}
        castShadow
        receiveShadow
      >
        <meshLambertMaterial vertexColors />
      </mesh>
    </>
  )
}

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

function Blueprint({ item, geometry, selected }: {
  item: Structure; geometry: BufferGeometry; selected: boolean
}) {
  const { width, depth } = footprint(item)
  const y = useMemo(() => plotHeight(item), [item])
  const color = selected ? '#ffdd71' : '#9feaff'
  return (
    <group position={[item.x, y, item.z]} rotation-y={item.rotation}>
      <mesh userData={{ item }} geometry={geometry}>
        <meshBasicMaterial color={color} transparent opacity={0.29} depthWrite={false} />
      </mesh>
      <mesh position-y={0.21} rotation-x={-Math.PI / 2} userData={{ item }}>
        <planeGeometry args={[width, depth]} />
        <meshBasicMaterial color={color} transparent opacity={0.38} depthWrite={false} />
      </mesh>
      {[-1, 1].map(side => (
        <group key={side}>
          <mesh position={[side * width / 2, 0.25, 0]}>
            <boxGeometry args={[0.085, 0.09, depth]} />
            <meshBasicMaterial color={color} />
          </mesh>
          <mesh position={[0, 0.25, side * depth / 2]}>
            <boxGeometry args={[width, 0.09, 0.085]} />
            <meshBasicMaterial color={color} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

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
      <Line
        points={[[-w/2, .2, -d/2], [w/2, .2, -d/2], [w/2, .2, d/2], [-w/2, .2, d/2], [-w/2, .2, -d/2]]}
        color={color} lineWidth={4} fog={false} depthWrite={false}
      />
      <mesh position={[0, 0.24, d / 2 + 0.39]} rotation-x={Math.PI / 2}>
        <coneGeometry args={[0.34, 0.5, 4]} />
        <meshBasicMaterial color="#fff4b1" />
      </mesh>
    </group>
  )
}

function RoadSurface({ roads, exclude }: { roads: Road[]; exclude?: string | number }) {
  const geometry = useMemo(
    () => roadSurface(exclude === undefined ? roads : roads.filter((r) => r.id !== exclude)),
    [roads, exclude],
  )
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry} receiveShadow>
      <meshLambertMaterial vertexColors />
    </mesh>
  )
}

// Keep the preview visible above grass and obstacles, even at minimum zoom.
function StrokeGuide({ points, width, invalid, wall }: {
  points: Point[]; width?: RoadWidth; invalid: boolean; wall?: boolean
}) {
  const line = useMemo<[number, number, number][]>(() => {
    if (!wall) return roadProfile(points, width).map(p => [p.x, (p.deck ?? height(p.x, p.z)) + 0.08, p.z])
    const [a, b] = points
    const steps = Math.max(1, Math.ceil(distance(a, b)))
    return Array.from({ length: steps + 1 }, (_, i) => {
      const x = a.x + (b.x - a.x) * i / steps
      const z = a.z + (b.z - a.z) * i / steps
      return [x, height(x, z) + 2.8, z]
    })
  }, [points, width, wall])
  return <Line points={line} renderOrder={4} lineWidth={5} color={invalid ? '#ff5140' : '#a7f060'}
    transparent opacity={0.84} depthTest={false} depthWrite={false} fog={false} />
}

const RoadStrip = memo(function RoadStrip({
  points,
  width,
  item,
  selected,
  problem,
}: {
  points: Point[]
  width?: RoadWidth
  item?: Road
  selected?: boolean
  problem?: string
}) {
  const geometry = useMemo(() => roadMesh(points, width), [points, width])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh
      key={item ? 'road' : 'preview'}
      geometry={geometry}
      receiveShadow
      castShadow={!!item && hasBridge(points, width)}
      userData={{ item }}
    >
      {!item && <StrokeGuide points={points} width={width} invalid={!!problem} />}
      {item ? (
        <>
          <meshLambertMaterial
            attach="material-0"
            visible={selected}
            vertexColors
            side={DoubleSide}
            emissive="#94702b"
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-2}
          />
          <meshLambertMaterial
            attach="material-1"
            vertexColors
            side={DoubleSide}
            emissive={selected ? '#94702b' : 'black'}
          />
        </>
      ) : (
        <meshLambertMaterial
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-2}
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
  return road && road.parts.map(({ points, valid }, i) => (
    <RoadStrip key={i} points={points} width={road.width} problem={valid ? undefined : road.problem} />
  ))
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
  const { x, z, rotation, length, enchanted } = item
  const geo = useMemo(
    () => wallGeometry({ x, z, rotation, length, enchanted, id: '', kind: 'wall' }),
    [x, z, rotation, length, enchanted],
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
  raids,
  rubble,
  selected,
  moving,
}: {
  raids: Raids
  rubble: BufferGeometry
  walls: Structure[]
  selected?: string | number
  moving?: string | null
}) {
  const selectedWall = walls.find(wall => wall.id === selected)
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
        return (
          <Plot key={wall.id} item={wall} raids={raids} rubble={rubble}>
            {cut ? cut.map((piece) => <Wall key={piece.id} item={{ ...piece, enchanted: wall.enchanted }} />) : (
              <Wall item={wall} selected={selectedWall && sameWallStroke(wall, selectedWall)} />
            )}
          </Plot>
        )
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
  return action.parts.map(({ points, valid }, i) => (
    <group key={i}>
      <Wall item={wallBetween(points[0], points[1], 'preview-' + i)} preview invalid={!valid} />
      <StrokeGuide points={points} wall invalid={!valid} />
    </group>
  ))
}

function Chimneys({ buildings, moving, raids }: { raids: Raids; buildings: Structure[]; moving?: string | null }) {
  const plumes = useRef<InstancedMesh>(null!)
  const puff = useMemo(() => new Object3D(), [])
  const stacks = useMemo(
    () =>
      buildings.flatMap((b) => {
        if (b.id === moving || !['cottage', 'manor', 'forge', 'harbor', 'linkHouse'].includes(b.kind)) return []
        const [x, y, z] =
          b.kind === 'harbor'
            ? [-1.35, 3.38, -0.35]
            : b.kind === 'forge'
            ? [0.93, 4.51, -0.76]
            : b.kind === 'linkHouse'
            ? [-1.14, 4.7, -1.47]
            : b.kind === 'cottage'
              ? [-0.9724, 4.7, -0.54]
              : [-1.2844, 6.19, -0.54]
        return [{ id: b.id, ...transform(b, b.rotation, x, z), y: plotHeight(b) + y }]
      }),
    [buildings, moving],
  )
  useFrame(({ clock }) => {
    if (!plumes.current) return
    const t = clock.elapsedTime
    plumes.current.count = 0
    stacks.forEach(({ id, x, y, z }, i) => {
      if (raids.buildingScale(id) < 1) return
      for (let j = 0; j < 4; j++) {
        const life = (t * 0.3 + j * 0.25 + i * 0.61) % 1
        const drift = life * (0.77 + 0.34 * Math.sin(t * 1.6 + i + life * 3))
        const size = 0.33 * Math.sin(life * Math.PI) ** 0.56
        puff.position.set(x + drift, y + life * 2.35, z + life * 0.19)
        puff.scale.set(size * 1.2, size * 1.43, size)
        puff.rotation.y = life * 2 + i
        puff.updateMatrix()
        plumes.current.setMatrixAt(plumes.current.count++, puff.matrix)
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
export function Settlement({ raids }: { raids: Raids }) {
  const rubble = useMemo(rubbleGeometry, [])
  useEffect(() => () => rubble.dispose(), [rubble])
  const gl = useThree((s) => s.gl)
  const world = useGame((s) => s.world)
  const selected = useGame((s) => s.selection?.id)
  const resize = useGame((s) => (s.action.mode === 'resize' ? s.action : null))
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
      zeldaHouse: modelGeometry('zeldaHouse', false),
    }),
    [],
  )
  const harbor = useMemo(harborGeometry, [])
  // The rack illustrates the shared stock. It never limits deliveries.
  const logs = Math.min(6, Math.floor((world.forestry?.wood ?? 0) / yieldPerTree))
  const sawmill = useMemo(() => sawmillGeometry(logs), [logs])
  useEffect(() => () => sawmill.dispose(), [sawmill])
  useLayoutEffect(() => {
    renderCatalog(gl, models)
    return () =>
      [...Object.values(models), ...Object.values(houses), ...Object.values(harbor)].forEach((model) =>
        model.dispose(),
      )
  }, [gl, models, houses, harbor])
  return (
    <>
      <RoadSurface roads={world.roads} exclude={resize ? selected : undefined} />
      {world.roads.map((road) => {
        const preview = selected === road.id ? resize : null
        return (
          <RoadStrip
            key={road.id}
            points={road.points}
            width={preview?.width ?? road.width}
            item={preview ? undefined : road}
            selected={selected === road.id}
            problem={preview?.problem}
          />
        )
      })}
      <Walls
        raids={raids}
        rubble={rubble}
        walls={world.buildings.filter((b) => b.kind === 'wall')}
        moving={moving}
        selected={selected}
      />
      <WallPreview />
      {world.forestry?.plans.map(({ building }) => (
        <Blueprint key={building.id} item={building} geometry={models[building.kind]} selected={selected === building.id} />
      ))}
      {world.buildings.map(
        (b) =>
          b.kind !== 'wall' &&
          b.id !== moving && (
            <Plot key={b.id} item={b} raids={raids} rubble={rubble}>
              <Building
                geometry={
                  b.kind === 'cottage' || b.kind === 'manor' || b.kind === 'zeldaHouse'
                    ? houses[b.kind]
                    : b.kind === 'sawmill'
                      ? sawmill
                      : b.kind === 'harbor'
                        ? harbor.base
                        : models[b.kind]
                }
                item={b}
                selected={selected === b.id}
              />
              {b.kind === 'harbor' && <Jetty item={b} parts={harbor} selected={selected === b.id} />}
            </Plot>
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
      <Chimneys raids={raids} buildings={world.buildings} moving={moving} />
      <ConstructionEffect />
      <RoadPreview />
    </>
  )
}
