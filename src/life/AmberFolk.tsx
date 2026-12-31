import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, Object3D, type InstancedMesh } from 'three'
import { useGame } from '../store'
import { ActorLod, drawLod, instanceFade } from './actorLod'
import { basket, camelLegs, camelModel, cane, desertPeople, hip, lookNames, looks, sunSpear, type Look } from './desertFigures'
import { camelsInTrain, camelTrains, desertFolk, type Folk } from './desertFolk'
import { underAttack } from './GoronLife'
import { battlePose, type Raids } from './raids'
import { sample, type Routine } from './routines'

// Everyone on foot, for the gates to open to.
export const desertCrowd: Pick<ReturnType<typeof sample>, 'x' | 'y' | 'z' | 'heading' | 'activity'>[] = []

function Crowd({ folk, look, raids }: { folk: Folk[]; look: Look; raids: Raids }) {
  const count = folk.length, holds = look === 'guard' || look === 'elder', { tall, wide } = looks[look]
  const model = useMemo(() => ({ ...desertPeople(look), spear: look === 'elder' ? cane() : sunSpear(), basket: basket() }), [look])
  useEffect(() => () => { for (const part of Object.values(model)) part.dispose() }, [model])
  const body = useRef<InstancedMesh>(null!), far = useRef<InstancedMesh>(null!), arms = useRef<InstancedMesh>(null!)
  const legs = useRef<InstancedMesh>(null!), spears = useRef<InstancedMesh>(null!), baskets = useRef<InstancedMesh>(null!)
  const farArms = useRef<InstancedMesh>(null!), farLegs = useRef<InstancedMesh>(null!)
  const lod = useMemo(() => new ActorLod(), [])
  const root = useMemo(() => new Object3D(), []), limb = useMemo(() => new Object3D(), [])
  const shelter = useRef(0)
  useFrame(({ clock, camera, size }, dt) => {
    // Everyone who doesn't fight hides when the alarm sounds.
    const alarm = underAttack(raids) ? 1 : 0
    shelter.current += Math.max(-dt * 1.4, Math.min(dt * 1.4, alarm - shelter.current))
    lod.setView(camera.projectionMatrix, camera.matrixWorldInverse, size.height, dt)
    const t = clock.elapsedTime
    // Homes and workplaces disappear with whoever carries them.
    const { action } = useGame.getState(), moving = action.mode === 'build' ? action.moving : undefined
    for (const mesh of [body, far, arms, farArms, legs, farLegs]) mesh.current.count = 0
    let n = 0, carried = 0
    for (const [i, person] of folk.entries()) {
      const fighter = raids.poses.get(person as unknown as Routine), day = sample(person, t), p = fighter ? battlePose(day, fighter) : day
      const hiding = person.armed ? 0 : shelter.current
      if (hiding >= 1 || (fighter && !fighter.hp) || (!fighter && raids.buildingScale(person.owner) < 0.6)) continue
      if (moving && person.owner === moving) continue
      desertCrowd.push(p)
      const jab = fighter ? Math.sin(Math.PI * fighter.swing / 0.32) : 0, walking = p.activity === 'walk', working = p.activity === 'work'
      const beat = walking ? Math.sin(p.stride * 3.6 / tall + i) : working ? Math.sin(t * 3 + i) : 0
      const breath = 0.012 * Math.sin(t * 2.1 + i * 1.7), build = (0.95 + (i * 7 % 5) * 0.025) * (1 - hiding), scale = build * tall
      root.position.set(p.x, p.y + scale * (hip + 0.035 * Math.abs(walking ? beat : 0) + breath), p.z)
      root.rotation.set(working ? 0.12 + 0.05 * beat : 0.04, p.heading, 0, 'YXZ')
      root.scale.set(build * wide, scale, build * wide)
      root.updateMatrix()
      const fade = lod.detail(person, p.x, root.position.y + 0.27, p.z, 1.78)
      drawLod(body.current, far.current, fade, root.matrix)
      for (let j = 0; j < 2; j++) {
        const s = j * 2 - 1, grip = holds && j === 1, laden = person.basket && j === 0
        limb.position.set(s * 0.11, 0, 0)
        limb.rotation.set(working ? 0 : s * 0.4 * beat, 0, 0)
        limb.updateMatrix()
        drawLod(legs.current, farLegs.current, fade, limb.matrix.premultiply(root.matrix))
        limb.position.set(s * 0.28, 0.42, 0)
        limb.rotation.set(grip ? -1.02 - jab * 0.65 : laden ? -0.75 + 0.04 * beat : working ? -1 + s * beat * 0.4 : -s * beat * 0.39, 0, s * 0.16)
        limb.updateMatrix()
        drawLod(arms.current, farArms.current, fade, limb.matrix.premultiply(root.matrix))
      }
      if (holds) {
        limb.position.set(0.36, 0.14, 0.42)
        limb.rotation.set(fighter ? 1.09 + jab * 0.36 : 0.08 + 0.05 * beat, 0, -0.035)
        limb.updateMatrix()
        spears.current.setMatrixAt(n, limb.matrix.premultiply(root.matrix))
      }
      if (person.basket) {
        // It hangs from the left hand and swings a little with every step.
        limb.position.set(-0.37, 0.02, 0.39)
        limb.rotation.set(walking ? 0.12 * beat : 0, 0.5, 0)
        limb.updateMatrix()
        baskets.current.setMatrixAt(carried++, limb.matrix.premultiply(root.matrix))
      }
      n++
    }
    baskets.current.count = carried
    spears.current.count = holds ? n : 0
    for (const mesh of [body, far, arms, farArms, legs, farLegs, spears, baskets]) mesh.current.instanceMatrix.needsUpdate = true
  })
  return <>
    {([[far, model.distant], [body, model.body]] as const).map(([ref, geometry], i) =>
      <instancedMesh key={i} ref={ref} args={[geometry, undefined, count]} frustumCulled={false}>
        <surfaceMaterial onBeforeCompile={instanceFade} kind="cloth" vertexColors side={DoubleSide} />
      </instancedMesh>)}
    {([[arms, model.arm], [farArms, model.distantArm], [legs, model.leg], [farLegs, model.distantLeg]] as const).map(([ref, geometry], i) =>
      <instancedMesh key={i} ref={ref} args={[geometry, undefined, count * 2]} frustumCulled={false}>
        <surfaceMaterial onBeforeCompile={instanceFade} kind="cloth" vertexColors />
      </instancedMesh>)}
    <instancedMesh ref={spears} args={[model.spear, undefined, count]} frustumCulled={false}>
      <surfaceMaterial kind="cloth" vertexColors side={DoubleSide} />
    </instancedMesh>
    <instancedMesh ref={baskets} args={[model.basket, undefined, count]} frustumCulled={false}>
      <surfaceMaterial kind="cloth" vertexColors side={DoubleSide} />
    </instancedMesh>
  </>
}

// Camels carry goods between the yards and the bazaar, and wait at home during an attack.
function Camels({ raids }: { raids: Raids }) {
  const { buildings, roads } = useGame(s => s.desert)
  const trains = useMemo(() => camelTrains(useGame.getState().desert), [buildings, roads])
  const model = useMemo(camelModel, []), count = trains.length * camelsInTrain
  useEffect(() => () => { for (const g of Object.values(model)) g.dispose() }, [model])
  const body = useRef<InstancedMesh>(null), legs = useRef<InstancedMesh>(null), shadows = useRef<InstancedMesh>(null)
  const root = useMemo(() => new Object3D(), []), limb = useMemo(() => new Object3D(), []), time = useRef(0)
  useFrame((_, dt) => {
    if (!body.current || !legs.current || !shadows.current) return
    const halt = underAttack(raids)
    if (!halt) time.current += Math.min(dt, 0.1)
    for (const [k, train] of trains.entries()) for (let i = 0; i < camelsInTrain; i++) {
      const p = train.pose(time.current + k * 7.3, i), n = k * camelsInTrain + i, stride = p.stride * 2.1 + i * 1.7, lively = p.moving && !halt ? 1 : 0
      root.position.set(p.x, p.y + 0.02 + 0.05 * lively * Math.abs(Math.sin(stride)), p.z)
      root.rotation.set(0.025 * lively * Math.sin(stride * 2), p.heading, 0.03 * lively * Math.sin(stride), 'YXZ')
      root.scale.setScalar(0.78 + 0.05 * ((n * 3) % 3))
      root.updateMatrix()
      body.current.setMatrixAt(n, root.matrix)
      for (const [j, { x, z, phase }] of camelLegs.entries()) {
        limb.position.set(x, 1.46, z)
        limb.rotation.set(0.42 * lively * Math.sin(stride + phase), 0, 0)
        limb.updateMatrix()
        legs.current.setMatrixAt(4 * n + j, limb.matrix.premultiply(root.matrix))
      }
      limb.position.set(p.x, p.y + 0.05, p.z)
      limb.rotation.set(0, p.heading, 0)
      limb.scale.set(0.62, 1, 1.1)
      limb.updateMatrix()
      shadows.current.setMatrixAt(n, limb.matrix)
      limb.scale.setScalar(1)
      if (lively) desertCrowd.push({ x: p.x, y: p.y, z: p.z, heading: p.heading, activity: 'walk' })
    }
    for (const mesh of [body.current, legs.current, shadows.current]) mesh.instanceMatrix.needsUpdate = true
  })
  if (!count) return null
  return <group key={count}>
    <instancedMesh ref={body} args={[model.body, undefined, count]} frustumCulled={false} castShadow={false}><surfaceMaterial kind="cloth" vertexColors side={DoubleSide} /></instancedMesh>
    <instancedMesh ref={legs} args={[model.leg, undefined, 4 * count]} frustumCulled={false}><surfaceMaterial kind="cloth" vertexColors /></instancedMesh>
    <instancedMesh ref={shadows} args={[model.shadow, undefined, count]} frustumCulled={false}><meshBasicMaterial vertexColors transparent opacity={0.3} depthWrite={false} /></instancedMesh>
  </group>
}

export function AmberFolk({ raids }: { raids: Raids }) {
  const { buildings, roads } = useGame(s => s.desert)
  const { groups, defenders } = useMemo(() => {
    const all = desertFolk(useGame.getState().desert)
    return { groups: lookNames.map(look => ({ look, folk: all.filter(p => p.look === look) })), defenders: all.filter(p => p.armed) as unknown as Routine[] }
  }, [buildings, roads])
  useFrame(({ clock }, dt) => {
    const game = useGame.getState(), { desertWins: wins } = game
    raids.wins = wins
    desertCrowd.length = 0
    if (!game.choosingRaid) raids.tick(game.desert, defenders, clock.elapsedTime, Math.min(dt, 0.15))
    if (raids.wins !== wins) useGame.setState({ desertWins: raids.wins })
  }, -1) // Before anyone is drawn, and before the gates read where everybody is.
  return <>
    {groups.map(({ look, folk }) => folk.length > 0 && <Crowd key={look + folk.length} folk={folk} look={look} raids={raids} />)}
    <Camels raids={raids} />
  </>
}
