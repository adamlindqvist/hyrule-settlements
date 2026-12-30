import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, Object3D, type InstancedMesh } from 'three'
import { useGame } from '../store'
import { ActorLod, drawLod, instanceFade } from './actorLod'
import { lakeFolk } from './lakeTraffic'
import { underAttack } from './GoronLife'
import { afloat, battlePose, type Raids } from './raids'
import { sample, type Routine } from './routines'
import { residents, spear } from './zoraFigures'

type Folk = ReturnType<typeof lakeFolk>
// Everyone on foot, for the gates to open to.
export const lakeCrowd: ReturnType<typeof sample>[] = []
function Crowd({ folk, raids, armed = false }: { folk: Folk; raids: Raids; armed?: boolean }) {
  const count = folk.length
  const model = useMemo(() => ({ ...residents(armed), spear: spear() }), [armed, count])
  useEffect(() => () => { for (const part of Object.values(model)) part.dispose() }, [model])
  const body = useRef<InstancedMesh>(null!), far = useRef<InstancedMesh>(null!), arms = useRef<InstancedMesh>(null!)
  const legs = useRef<InstancedMesh>(null!), wakes = useRef<InstancedMesh>(null!), spears = useRef<InstancedMesh>(null!)
  const farArms = useRef<InstancedMesh>(null!), farLegs = useRef<InstancedMesh>(null!)
  const lod = useMemo(() => new ActorLod(), [])
  const root = useMemo(() => new Object3D(), []), limb = useMemo(() => new Object3D(), [])
  const shelter = useRef(0)
  useFrame(({ clock, camera, size }, dt) => {
    // Everyone without a spear hides when the alarm sounds.
    const alarm = !armed && underAttack(raids) ? 1 : 0
    shelter.current += Math.max(-dt * 1.4, Math.min(dt * 1.4, alarm - shelter.current))
    lod.setView(camera.projectionMatrix, camera.matrixWorldInverse, size.height, dt)
    const t = clock.elapsedTime
    // Homes and workplaces disappear with whoever carries them.
    const { action } = useGame.getState(), moving = action.mode === 'build' ? action.moving : undefined
    for (const mesh of [body, far, arms, farArms, legs, farLegs, wakes]) mesh.current.count = 0
    if (!armed) lakeCrowd.length = 0
    let held = 0
    for (const [i, person] of folk.entries()) {
      const fighter = raids.poses.get(person as unknown as Routine), day = sample(person, t), p = fighter ? battlePose(day, fighter) : day
      if (shelter.current >= 1 || (fighter && !fighter.hp) || (!fighter && raids.buildingScale(person.owner) < 0.6)) continue
      if (p.activity === 'inside' || (moving && person.owner === moving)) continue
      if (!person.swim) lakeCrowd.push(p)
      const swim = person.swim || (!!fighter && afloat(fighter)), jab = fighter ? Math.sin(Math.PI * fighter.swing / 0.32) : 0, walking = p.activity === 'walk', working = p.activity === 'work'
      const beat = swim ? Math.sin(t * 4.4 + i) : walking ? Math.sin(p.stride * 3.6 + i) : working ? Math.sin(t * 3 + i) : 0
      const breath = 0.012 * Math.sin(t * 2.1 + i * 1.7), scale = (armed ? 1.1 : 0.94 + (i * 7 % 5) * 0.03) * (1 - shelter.current)
      root.position.set(p.x, swim ? -0.24 + 0.07 * beat : p.y + scale * (0.615 + 0.04 * (walking ? Math.abs(beat) : 0) + breath), p.z)
      root.rotation.set(swim ? (jab ? 0.35 : 0.93) + 0.06 * beat : working ? 0.14 + 0.06 * beat : 0.05, p.heading, 0, 'YXZ')
      root.scale.setScalar(scale)
      root.updateMatrix()
      const fade = lod.detail(person, p.x, root.position.y + 0.27, p.z, 1.78)
      drawLod(body.current, far.current, fade, root.matrix)
      for (let j = 0; j < 2; j++) {
        const s = j * 2 - 1, grip = armed && j === 1
        limb.position.set(s * 0.116, 0, 0)
        limb.rotation.set(working ? 0 : s * 0.44 * beat, 0, 0)
        limb.updateMatrix()
        drawLod(legs.current, farLegs.current, fade, limb.matrix.premultiply(root.matrix))
        limb.position.set(s * (armed ? 0.31 : 0.27), 0.42, 0)
        limb.rotation.set(grip ? -1.02 - jab * 0.65 : swim ? -1.52 + beat : working ? -1 + s * beat * 0.4 : -s * beat * 0.39, 0, s * (swim ? 0.94 : 0.14))
        limb.updateMatrix()
        drawLod(arms.current, farArms.current, fade, limb.matrix.premultiply(root.matrix))
      }
      if (armed) {
        limb.position.set(0.38, 0.14, 0.42)
        limb.rotation.set(fighter ? 1.09 + jab * 0.36 : 0.12 + 0.05 * beat, 0, -0.035)
        limb.updateMatrix()
        spears.current.setMatrixAt(held++, limb.matrix.premultiply(root.matrix))
      }
      if (swim) {
        root.position.y = 0.057
        root.rotation.x = 0
        root.updateMatrix()
        wakes.current.setMatrixAt(wakes.current.count++, root.matrix)
      }
    }
    spears.current.count = held
    for (const mesh of [body, far, arms, farArms, legs, farLegs, wakes, spears]) mesh.current.instanceMatrix.needsUpdate = true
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
    <instancedMesh ref={wakes} args={[model.trail, undefined, count]} frustumCulled={false}>
      <meshBasicMaterial vertexColors side={DoubleSide} />
    </instancedMesh>
  </>
}

export function LakeFolk({ raids }: { raids: Raids }) {
  const { buildings, roads } = useGame(s => s.zora), town = useGame(s => s.zora)
  const { folk, guards } = useMemo(() => {
    const all = lakeFolk(town)
    return { folk: all.filter(p => !p.armed), guards: all.filter(p => p.armed) }
  }, [buildings, roads])
  // The lookouts and the warriors at the springs defend the town.
  const defenders = guards as unknown as Routine[]
  useFrame(({ clock }, dt) => {
    const game = useGame.getState(), { zoraWins: wins } = game
    raids.wins = wins
    if (!game.choosingRaid) raids.tick(game.zora, defenders, clock.elapsedTime, Math.min(dt, 0.15))
    if (raids.wins !== wins) useGame.setState({ zoraWins: raids.wins })
  }, -1) // Before anyone is drawn, and before the gates read where everybody is.
  return <>
    {folk.length > 0 && <Crowd key={'folk' + folk.length} folk={folk} raids={raids} />}
    {guards.length > 0 && <Crowd key={'guards' + guards.length} folk={guards} raids={raids} armed />}
  </>
}
