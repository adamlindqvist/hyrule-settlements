import { SurfaceMaterial } from '../render/SurfaceMaterial'
import { Caravan } from './Caravan'
import { caravanRoute } from './caravanRoute'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  type BufferGeometry,
  type Mesh,
  CircleGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
} from 'three'
import { loggerTrip } from './forestry'
import { forestTime, tickForestry, useGame } from '../store'
import { doorGeometry, gateLeafGeometry } from '../build/models'
import { distance, footing, transform, type Structure } from '../build/planning'
import { smooth } from '../world/field'
import { advanceGate } from './gates'
import { figure, distantFigure, type Part } from './figures'
import { ActorLod, drawLod, instanceFade } from './actorLod'
import { battlePose, type Raids } from './raids'
import { population, sample, Shelter, type Routine } from './routines'

const parts: Part[] = [
  'link',
  'zelda',
  'rhomam',
  'royalSleeve',
  'linkArm',
  'zeldaArm',
  'linkBoot',
  'sword',
  'magicSword',
  'skirt',
  'can',
  'drop',
  'archer',
  'bow',
  'knight',
  'royalGuard',
  'local',
  'baker',
  'merchant',
  'farmer',
  'logger',
  'axe',
  'log',
  'carrier',
  'smith',
  'arm',
  'boot',
  'hammer',
  'hoe',
  'bucket',
  'produce',
  'catch',
  'dog',
  'hen',
  'sheep',
  'paw',
  'tail',
  'hoof',
  'claw',
  'muzzle',
]
const sides = [-1, 1]

// One batch per distinct part, shared across every settlement. Poses are
// composed in local space so a tool follows its hand through the entire swing.
function createCast(capacity: number) {
  const paint = new SurfaceMaterial({ kind: 'cloth', vertexColors: true, side: DoubleSide })
  const figurePaint = new SurfaceMaterial({ kind: 'cloth', vertexColors: true, side: DoubleSide, onBeforeCompile: instanceFade })
  const shade = new MeshBasicMaterial({
    transparent: true,
    opacity: 0.29,
    depthWrite: false,
    color: '#362216',
  })
  const meshes = new Map<Part | 'shadow' | 'door', InstancedMesh>()
  const lod = new ActorLod()
  const distant = new Map<Part, InstancedMesh>()
  let fade = 0
  const door = new InstancedMesh(doorGeometry(), paint, capacity)
  meshes.set('door', door)
  const open = new Map<string, number>()
  for (const name of parts) {
    const count =
      name === 'hoof' || name === 'paw'
        ? 4
        : name === 'boot' || name === 'arm' || name === 'claw' ||
          name === 'linkArm' || name === 'zeldaArm' || name === 'linkBoot' || name === 'royalSleeve'
          ? 2
          : 1
    const simple = distantFigure(name)
    meshes.set(name, new InstancedMesh(figure(name), simple ? figurePaint : paint, capacity * count))
    if (simple) distant.set(name, new InstancedMesh(simple, figurePaint, capacity * count))
  }
  meshes.set(
    'shadow',
    new InstancedMesh(new CircleGeometry(1, 10).rotateX(-Math.PI / 2), shade, capacity),
  )
  const all = [...meshes.values(), ...distant.values()]
  for (const mesh of all) {
    mesh.frustumCulled = false
    mesh.receiveShadow = mesh.material !== shade
    mesh.count = 0
  }
  const pose = new Object3D(),
    root = new Matrix4(),
    upper = new Matrix4(),
    hand = new Matrix4(),
    can = new Matrix4()
  function part(
    key: Part,
    parent: Matrix4,
    x: number,
    y: number,
    z: number,
    pitch = 0,
    yaw = 0,
    roll = 0,
  ) {
    pose.position.set(x, y, z)
    pose.rotation.set(pitch, yaw, roll, 'YXZ')
    pose.scale.setScalar(1)
    pose.updateMatrix()
    pose.matrix.premultiply(parent)
    const mesh = meshes.get(key)!
    const far = distant.get(key)
    if (far) drawLod(mesh, far, fade, pose.matrix)
    else mesh.setMatrixAt(mesh.count++, pose.matrix)
    return pose.matrix
  }
  function draw(
    person: Routine,
    p: ReturnType<typeof sample>,
    time: number,
    camera: { x: number; y: number; z: number },
    swingTime: number,
    magicWeapons = false,
    rebuilding = false,
  ) {
    if (person.door) {
      const swing =
        p.activity === 'inside'
          ? 1 - smooth(0, 0.42, Math.min(p.elapsed, p.remaining))
          : 1 - smooth(0.94, 1.64, distance(p, person.steps[0].from))
      open.set(person.owner, Math.max(open.get(person.owner) ?? 0, swing))
    }
    if (p.activity === 'inside' || (p.x - camera.x) ** 2 + (p.z - camera.z) ** 2 > 125 ** 2) return
    const { role, scale } = person
    const hammer = rebuilding || role === 'smith'
    const animal = role === 'dog' || role === 'hen' || role === 'sheep'
    const height = scale * (role === 'hen' ? .72 : animal ? 1.06 : 1.65)
    fade = lod.detail(person, p.x, p.y + height / 2, p.z, height)
    const t = time + person.phase
    const walking = p.activity === 'walk'
    const moving = walking ? 1 : 0
    const wave = Math.sin(p.stride * (animal ? 9 : 6.4)) * moving
    const work = p.activity === 'work' ? smooth(0, 0.24, Math.min(p.elapsed, p.remaining)) : 0
    const bob = Math.abs(wave) * 0.039 + 0.008 * Math.sin(t * 3)
    const scanning = (role === 'archer' || role === 'link') && p.activity === 'watch'
    const look = walking ? 0 : scanning ? 0.32 * Math.sin(t * 1.8) : 0.12 * Math.sin(t * 2.7)
    pose.position.set(p.x, p.y, p.z)
    pose.rotation.set(0, p.heading, 0)
    pose.scale.setScalar(scale)
    pose.updateMatrix()
    root.copy(pose.matrix)
    const width = role === 'hen' ? 0.23 : role === 'dog' ? 0.29 : role === 'sheep' ? 0.4 : 0.31
    pose.position.set(0, 0.024, 0)
    pose.rotation.set(0, 0, 0)
    pose.scale.set(width, 1, role === 'sheep' ? 0.6 : role === 'dog' ? 0.5 : width * 0.78)
    pose.updateMatrix()
    const shadow = meshes.get('shadow')!
    shadow.setMatrixAt(shadow.count++, pose.matrix.premultiply(root))

    if (role === 'hen') {
      const peck = work * Math.max(0, Math.sin(t * 8)) ** 3
      part('hen', root, 0, 0.303 + bob - 0.09 * peck, 0, peck * 1.14 + wave * 0.1, look)
      for (const s of sides) part('claw', root, 0.087 * s, 0.166, 0, s * wave * 0.66)
    } else if (role === 'dog' || role === 'sheep') {
      const dog = role === 'dog',
        h = dog ? 0.382 : 0.57
      part(role, root, 0, h + bob, 0, 0.046 * wave, look * 0.4)
      if (dog) part('tail', root, 0, h + 0.07 + bob, -0.296, 0, Math.sin(t * 10) * 0.86)
      else {
        const graze = work * (0.78 + 0.2 * Math.sin(t * 5))
        part('muzzle', root, 0, h + 0.08 + bob - graze * 0.34, 0.545, graze * 1.1, look)
      }
      for (const s of sides)
        for (const end of sides)
          part(
            dog ? 'paw' : 'hoof',
            root,
            s * (dog ? 0.13 : 0.205),
            dog ? 0.27 : 0.354,
            end * (dog ? 0.219 : 0.34),
            wave * s * end * 0.59,
          )
    } else {
      const chopping = role === 'logger' && p.activity === 'work'
      const planting = role === 'logger' && p.activity === 'rest' && p.previousActivity === 'watch'
        ? Math.sin(Math.PI * p.elapsed / (p.elapsed + p.remaining)) : 0
      const beat = chopping ? (0.5 - 0.5 * Math.cos(p.elapsed * 2 * Math.PI / 0.9)) ** 2
        : 0.5 - 0.5 * Math.cos(t * (hammer ? 7.7 : 4.2))
      const lean =
        role === 'farmer' ? 0.21 + beat * 0.34 : hammer ? 0.18 * beat : 0.26 * beat
      upper.copy(
        part(person.guardSide ? 'royalGuard' : role, root, 0, 0.483 + bob - 0.15 * planting, 0, planting * 0.92 + work * lean + moving * 0.064, look * 0.7, wave * 0.04),
      )
      if (role === 'zelda')
        part('skirt', root, 0, 0.585 + bob, 0, wave * 0.093, wave * 0.15, wave * 0.045)
      if (p.cargo === 'log') part('log', upper, 0.393, 0.64, -0.035, -0.09, -0.07)
      else if (p.cargo) part(p.cargo, upper, 0, 0.26, 0.42, -work * lean)
      for (const s of sides) {
        const king = role === 'rhomam'
        // Keep Zelda's toes inside the swaying skirt at full stride.
        const step = wave * s * (role === 'zelda' ? 0.22 : 0.55)
        part(role === 'link' || king ? 'linkBoot' : 'boot', root, s * (king ? 0.133 : 0.102), 0.483, 0, step)
        if (king) {
          const greet = s === -1 && p.activity === 'watch' ? smooth(0, 0.5, Math.min(p.elapsed, p.remaining)) : 0
          part('royalSleeve', upper, s * 0.366, 0.402, 0, -0.15 - wave * s * 0.35 - greet * 2.15, 0,
            s * (0.15 + greet * (0.56 + 0.16 * Math.sin(p.elapsed * 8))))
          continue
        }
        const carryingBow = role === 'archer' && s === -1
        const strike = Math.sin((Math.PI * swingTime) / 0.32)
        const arm = carryingBow
          ? -0.88 + wave * 0.12 - strike * 0.48
          : -0.17 - wave * s * 0.46 - (s === 1 ? strike * 1.3 : 0)
        const reach =
          chopping ? -2.94 + beat * 1.5 : hammer
            ? -2.66 + beat * 0.82
            : role === 'farmer'
              ? -1.73 + beat * 0.57
              : role === 'zelda'
                ? -1.84 - beat * 0.12
                : -1.54 + beat * 0.7
        const swing = p.cargo === 'log' ? (s === 1 ? -2.08 : arm) : p.cargo ? -1.18 : arm + work * (reach - arm) * (s === 1 ? 1 : 0.68)
        const sleeve = role === 'link' ? 'linkArm' : role === 'zelda' ? 'zeldaArm' : 'arm'
        const roll = s * (role === 'link' ? 0.21 : 0.105)
        hand.copy(part(sleeve, upper, 0.25 * s, 0.406, 0, swing, 0, roll))
        if (carryingBow) part('bow', hand, 0, -0.36, 0.02, -swing, -0.35, 0.13)
        if (s !== 1) continue
        if (magicWeapons && (role === 'link' || role === 'knight'))
          part('magicSword', hand, 0, -0.35, 0.022, -swing - 0.65 + strike * 0.86, 0.23)
        else if (role === 'link') part('sword', hand, 0, -0.35, 0.022, -0.38, 0.23)
        if (role === 'zelda' && work > 0) {
          const tilt = work * (0.77 + beat * 0.16)
          can.copy(part('can', hand, 0, -0.36, 0, tilt - swing - work * lean))
          // Pivot around the handle, keeping the stream vertical as the can tilts.
          if (work > 0.86) {
            for (let i = 0; i < 6; i++) {
              const age = (t * 2.4 + i / 6) % 1
              const fall = age * age * 0.46
              part(
                'drop', can, 0.045 * Math.sin(i * 4), -0.03 - fall * Math.cos(tilt),
                0.43 + fall * Math.sin(tilt) + age * 0.07, -tilt,
              )
            }
          }
        }
        if (role === 'logger' && !p.cargo && !planting)
          part('axe', hand, 0, -0.36, 0.02, chopping ? 1.32 : 0.36, -0.25)
        if (hammer) part('hammer', hand, 0, -0.366, 0.02, 1.4)
        if (role === 'farmer') part('hoe', hand, 0, -0.366, 0.02, 0.53)
        if (role === 'carrier' && !person.delivery)
          part('bucket', hand, 0.074, -0.363, 0.036, -swing - work * lean)
      }
    }
  }
  return {
    meshes: all,
    lod,
    draw,
    drawDoors(people: Routine[], raids: Raids, moving?: string | null) {
      for (const r of people) {
        const swing = open.get(r.owner)
        if (!r.door || swing === undefined || r.owner === moving) continue
        open.delete(r.owner)
        if (raids.buildingScale(r.owner) < 1) continue
        const { x, y, z, heading } = r.door
        pose.position.set(x, y, z)
        pose.rotation.set(0, heading - 1.54 * swing, 0)
        pose.scale.setScalar(1)
        pose.updateMatrix()
        door.setMatrixAt(door.count++, pose.matrix)
      }
    },
    dispose() {
      for (const mesh of all) {
        mesh.geometry.dispose()
        mesh.dispose()
      }
      figurePaint.dispose()
      paint.dispose()
      shade.dispose()
    },
  }
}

type Visitors = Parameters<typeof advanceGate>[3]

function GateDoors({
  raids,
  item,
  visitors,
  geometry,
}: {
  raids: Raids
  item: Structure
  visitors: Visitors
  geometry: BufferGeometry
}) {
  const selected = useGame((s) => s.selection?.id === item.id)
  const left = useRef<Mesh>(null!),
    right = useRef<Mesh>(null!)
  const motion = useRef({ progress: 0, hold: 0 })
  const floor = useMemo(() => Math.max(0, footing(item).top) - 0.1, [item])
  useFrame((_, dt) => {
    left.current.scale.y = right.current.scale.y = raids.buildingScale(item.id)
    const swing = advanceGate(motion.current, item, floor, visitors, dt)
    left.current.rotation.y = item.rotation - swing
    right.current.rotation.y = item.rotation + swing
  })
  // Keep the leaves pickable as part of the gate, including while moving.
  return (
    <>
      {sides.map((side) => {
        const hinge = transform(item, item.rotation, side * 1.17, -0.56)
        return (
          <mesh
            key={side}
            ref={side < 0 ? left : right}
            geometry={geometry}
            scale-x={-side}
            position={[hinge.x, floor, hinge.z]}
            userData={{ item }}
            receiveShadow
          >
            <surfaceMaterial
              kind="cloth"
              vertexColors
              side={DoubleSide}
              emissive={selected ? '#744700' : 'black'}
            />
          </mesh>
        )
      })}
    </>
  )
}

export function VillageLife({ raids }: { raids: Raids }) {
  const world = useGame((s) => s.world)
  const moving = useGame((s) => (s.action.mode === 'build' ? s.action.moving : null))
  // Deliveries change the stock without changing roads or the resident cast.
  const village = useMemo(() => world, [world.buildings, world.roads, world.removed, world.seed])
  const caravan = useMemo(() => caravanRoute(world),
    [world.zoraBridge, world.zoraBridgeBroken, world.buildings, world.roads])
  const people = useMemo(() => population(world), [village])
  const jobs = world.forestry?.jobs ?? []
  const gates = useMemo(
    () => world.buildings.filter((b) => b.kind === 'gate' && b.id !== moving),
    [world.buildings, moving],
  )
  const leaf = useMemo(gateLeafGeometry, [])
  useEffect(() => () => leaf.dispose(), [leaf])
  const castle = world.buildings.find(b => b.kind === 'castle')
  const shelter = useMemo(() => new Shelter(), [castle])
  const royalShelters = useMemo(() => [new Shelter(), new Shelter(), new Shelter()], [castle])
  const visitors = useMemo<Visitors>(() => [], [])
  const capacity = 2 ** Math.ceil(Math.log2(Math.max(8, people.length + jobs.length)))
  const cast = useMemo(() => createCast(capacity), [capacity])
  useEffect(() => () => cast.dispose(), [cast])
  useFrame(({ clock, camera, size }, dt) => {
    cast.lod.setView(camera.projectionMatrix, camera.matrixWorldInverse, size.height, dt)
    tickForestry(Math.min(dt, 0.25))
    const { raidWins: wins, raidRoll, volcanoRest } = useGame.getState()
    raids.eruption.rest = volcanoRest
    raids.sizeRoll = raidRoll
    raids.wins = wins
    if (!useGame.getState().choosingRaid) raids.tick(world, people, clock.elapsedTime, Math.min(dt, 0.15))
    if (raids.bridgeFell || world.zoraBridgeBroken) useGame.getState().syncBridge(raids)
    const magicWeapons = raids.magicWeapons
    if (raids.wins !== wins) useGame.setState({ raidWins: raids.wins })
    if (raids.eruption.rest !== volcanoRest) useGame.setState({ volcanoRest: raids.eruption.rest })
    for (const mesh of cast.meshes) mesh.count = 0
    visitors.length = 0
    if (gates.length) {
      for (const f of raids.zora.warriors)
        if (f.hp && f.state !== 'patrol') visitors.push({ ...f, activity: f.walking ? 'walk' : 'rest' })
    }
    for (const person of people) {
      if (person.owner === moving) continue
      if (person.role === 'archer' && raids.buildingScale(person.owner) < 1) continue
      if (raids.banner && person.door && raids.damage.has(person.owner)) {
        if (raids.phase === 'repair') {
          const step = person.steps[0].to
          const front = transform(step, person.door.heading, person.role === 'baker' ? .57 : -.57, .25)
          cast.draw(person, {
            ...sample(person, clock.elapsedTime), ...front, y: step.y, heading: person.door.heading + Math.PI,
            activity: 'work', elapsed: raids.recoveryDuration - raids.remaining, remaining: raids.remaining,
            cargo: undefined,
          }, clock.elapsedTime, camera.position, 0, false, true)
        }
        continue
      }
      const fighter = raids.poses.get(person)
      if (fighter && !fighter.hp) continue
      const refuge = person.role === 'zelda' ? shelter
        : person.role === 'rhomam' || person.guardSide ? royalShelters[1 + (person.guardSide ?? 0)] : null
      const normal = refuge
        ? refuge.pose(person, clock.elapsedTime, raids.phase === 'warning' || raids.phase === 'battle' ||
            raids.buildingScale(person.owner) < 1)
        : sample(person, clock.elapsedTime)
      const pose = fighter ? battlePose(normal, fighter) : normal
      if (gates.length && pose.activity !== 'inside') visitors.push(pose)
      cast.draw(person, pose, clock.elapsedTime, camera.position, fighter?.swing ?? 0, magicWeapons)
    }
    for (const job of jobs) {
      if (job.mill === moving || forestTime < job.start || raids.buildingScale(job.mill) < 1) continue
      const { person } = loggerTrip(job, world.seed)
      const pose = sample(person, Math.min(forestTime - job.start, person.duration - 0.001))
      if (gates.length) visitors.push(pose)
      cast.draw(person, pose, clock.elapsedTime, camera.position, 0)
    }
    cast.drawDoors(people, raids, moving)
    for (const mesh of cast.meshes) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    }
  }, -1) // Sample once before the gate animations read this frame's positions.
  return (
    <>
      {caravan && <Caravan route={caravan} visitors={visitors} />}
      {gates.map((item) => (
        <GateDoors raids={raids} key={item.id} item={item} visitors={visitors} geometry={leaf} />
      ))}
      <group>
        {cast.meshes.map((mesh) => (
          <primitive key={mesh.uuid} object={mesh} />
        ))}
      </group>
    </>
  )
}
