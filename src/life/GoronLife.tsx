import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Color, DoubleSide, Object3D, Vector3, type InstancedMesh } from 'three'
import { lerp } from '../world/field'
import { hammerTempo } from '../world/goronLayout'
import { tau } from '../world/geometry'
import type { advanceGate } from './gates'
import { hammerPose } from './goronCombat'
import { goronFigures } from './goronFigures'
import { goronResidents } from './goronRoutines'
import { useGame } from '../store'
import { cover, quake } from './eruption'
import type { Raids } from './raids'

// Where everybody is right now, for the gates.
export const crowd: Parameters<typeof advanceGate>[3] = []

export const underAttack = ({ phase }: Pick<Raids, 'phase'>) => phase === 'warning' || phase === 'battle' || phase === 'triumph' || phase === 'march'

type Part = keyof ReturnType<typeof goronFigures>
export function GoronLife({ raids }: { raids: Raids }) {
  const village = useGame(s => s.goron)
  const gorons = useMemo(() => goronResidents(village), [village])
  // The meshes are sized for the crowd, so a larger one starts afresh.
  return <Residents key={gorons.length} gorons={gorons} raids={raids} />
}

function Residents({ gorons, raids }: { gorons: ReturnType<typeof goronResidents>; raids: Raids }) {
  const { eruption } = raids
  const people = useMemo(() => gorons.flatMap(g => g.person ?? []), [gorons])
  const siege = useRef(0)
  const count = gorons.length
  const capacity = { body: count, sash: count, arm: 2 * count, leg: 2 * count,
    elder: 1, tuft: count, crest: count, bun: count, guard: count, miner: count,
    hammer: count, ore: count, shadow: count }
  const model = useMemo(goronFigures, [])
  const parts = useRef({} as Record<Part, InstancedMesh>)
  const root = useMemo(() => new Object3D(), []),
    limb = useMemo(() => new Object3D(), [])
  const up = useMemo(() => new Vector3(0, 1, 0), [])
  const strike = useMemo(() => new Vector3(), [])
  const kit = useMemo(() => new Object3D(), [])
  useLayoutEffect(() => {
    const { body, arm, leg, sash } = parts.current
    gorons.forEach(({ color, tint }, i) => {
      sash.setColorAt(i, new Color(color))
      const skin = new Color(tint)
      body.setColorAt(i, skin)
      for (const mesh of [arm, leg]) {
        mesh.setColorAt(2 * i, skin)
        mesh.setColorAt(2 * i + 1, skin)
      }
    })
    for (const mesh of [body, arm, leg, sash]) mesh.instanceColor!.needsUpdate = true
  }, [gorons])
  useEffect(() => () => {
    for (const g of Object.values(model)) g.dispose()
  }, [model])
  const paused = useRef(0)
  useFrame(({ clock }, dt) => {
    // Their day stops while they hide, and carries on from the same spot.
    const game = useGame.getState(), { goronWins: wins } = game
    raids.wins = wins
    if (!game.choosingRaid) raids.tick(game.goron, people, clock.elapsedTime, Math.min(dt, 0.15))
    if (raids.wins !== wins) useGame.setState({ goronWins: raids.wins })
    // Under attack they curl up like boulders and wait for it to pass.
    const alarm = Number(underAttack(raids))
    siege.current += (alarm - siege.current) * (1 - Math.exp(-Math.min(dt, 0.1) * 3.5))
    if (Math.abs(alarm - siege.current) < 0.002) siege.current = alarm
    const rest = Math.max(cover(eruption.age), siege.current)
    paused.current += dt * rest
    const t = clock.elapsedTime,
      meshes = parts.current
    const styles = { elder: 0, tuft: 0, crest: 0, bun: 0, guard: 0, miner: 0 }
    let cargo = 0, tools = 0
    crowd.length = 0
    for (const [i, resident] of gorons.entries()) {
      const { person, owner } = resident, soldier = person && raids.poses.get(person)
      // Defenders keep on their feet.
      const hide = person ? cover(eruption.age) : rest, shake = 0.035 * hide * quake(eruption.age)
      const pose = resident.pose(t - paused.current)
      if (soldier) Object.assign(pose, {
        x: soldier.x, y: soldier.y, z: soldier.z, heading: soldier.heading, travel: soldier.stride, pace: Number(soldier.walking), grade: 0, tuck: 0,
        action: soldier.walking ? 'walk' : 'rest', visible: Number(soldier.hp > 0),
      })
      else if (owner && raids.buildingScale(owner) < 0.6) pose.visible = 0
      const { y, z, heading, visible, grade, progress, travel } = pose
      if (visible) crowd.push({ x: pose.x, y, z, heading, activity: pose.action === 'walk' || pose.action === 'carry' ? 'walk' : 'rest' })
      const x = pose.x + shake * Math.sin(t * 47 + i * 2)
      const action = hide > 0.4 && pose.action !== 'roll' ? 'rest' : pose.action
      const tuck = Math.max(pose.tuck, hide), pace = pose.pace * (1 - hide)
      const size = resident.size * visible
      const phase = t * resident.rhythm + i * 1.83
      const warrior = person?.role === 'knight' && hide < 0.4
        ? hammerPose((t - paused.current) * resident.rhythm / 1.5 + i * 2.03, phase, soldier)
        : undefined
      const stride = pace * Math.sin((travel * 4.52) / resident.size)
      const sitting = action === 'sit' || action === 'bathe',
        working = action === 'smith',
        carrying = action === 'carry'
      const chatting = action === 'talk' || sitting
      const sway = chatting ? 0.065 * Math.sin(phase) : 0.076 * stride
      const bounce = Math.abs(stride) * 0.052 + Math.sin(phase) * 0.016
      const spin = action === 'roll' ? 4 * tau * progress : 0
      const lift = lerp(sitting ? 0.646 : 0.96 + bounce, 0.77, tuck)
      root.position.set(x, y + size * lift, z)
      root.rotation.set(spin + 0.75 * (tuck > pose.tuck ? hide : 0) + (working ? 0.1 + 0.12 * Math.cos(hammerTempo * t) : 0), heading, sway, 'YXZ')
      root.scale.set(size * resident.width, size * (1 - 0.31 * tuck), size)
      // Plant the feet before rotating the shoulders into the blow.
      root.updateMatrix()
      for (let j = 0; j < 2; j++) {
        const s = j * 2 - 1
        limb.position.set(s * (warrior ? 0.31 : 0.25), -0.43, sitting ? 0.318 : warrior ? -s * 0.12 : 0)
        limb.rotation.set(lerp(sitting ? -1.32 : s * stride * 0.49, -1.7, tuck), 0, s * 0.07)
        limb.updateMatrix()
        meshes.leg.setMatrixAt(2 * i + j, limb.matrix.premultiply(root.matrix))
      }
      if (warrior) {
        root.position.y -= size * warrior.dip
        root.rotation.x += warrior.lean
        root.rotation.y += warrior.twist
      }
      root.updateMatrix()
      meshes.body.setMatrixAt(i, root.matrix)
      meshes.sash.setMatrixAt(i, root.matrix)
      meshes[resident.style].setMatrixAt(styles[resident.style]++, root.matrix)
      if (carrying) {
        kit.position.set(0, 0.02, 0.859)
        kit.updateMatrix()
        meshes.ore.setMatrixAt(cargo++, kit.matrix.premultiply(root.matrix))
      }
      for (let j = 0; j < 2; j++) {
        const s = j * 2 - 1
        const gesture = chatting && j === i % 2 ? -0.9 - 0.61 * Math.sin(phase * 1.4) : -0.12
        const swing = warrior
          ? j === 0 ? warrior.arm + stride * 0.16 : warrior.offhand - stride * 0.5
          : working && j === 0
            ? -1.59 + 0.84 * Math.cos(t * hammerTempo)
            : carrying
              ? -1.19
              : pace
                ? -s * stride * 0.52
                : gesture
        limb.position.set(s * ((warrior ? 0.65 : 0.596) - tuck * 0.12), 0.34, 0.03)
        limb.rotation.set(lerp(swing, -1.2, tuck), 0, s * (carrying ? -0.192 : 0.15), 'ZXY')
        limb.updateMatrix()
        limb.matrix.premultiply(root.matrix)
        meshes.arm.setMatrixAt(2 * i + j, limb.matrix)
        if (working && j === 0) {
          // Anchor the handle in the fist and aim the head at the hot billet.
          const lift = (1 - Math.cos(t * hammerTempo)) / 2
          kit.position.set(0, -0.67, 0.05).applyMatrix4(limb.matrix)
          strike.set(-0.42 * lift, 1.27 + 1.6 * lift, 1.13 - 0.85 * lift).applyAxisAngle(up, heading)
          strike.x += x
          strike.y += y
          strike.z += z
          strike.sub(kit.position)
          kit.scale.y = strike.length() / 0.66
          kit.quaternion.setFromUnitVectors(up, strike.normalize())
          kit.updateMatrix()
          meshes.hammer.setMatrixAt(tools++, kit.matrix)
          kit.rotation.set(0, 0, 0)
          kit.scale.setScalar(1)
        } else if (warrior && j === 0) {
          kit.position.set(0, -0.67, 0.05)
          kit.rotation.set(warrior.handle - swing, 0, warrior.outward)
          kit.updateMatrix()
          meshes.hammer.setMatrixAt(tools++, kit.matrix.premultiply(limb.matrix))
          kit.rotation.set(0, 0, 0)
        }
      }

      limb.position.set(x, y + 0.052, z)
      limb.rotation.set(-grade, heading, 0, 'YXZ')
      limb.scale.set(size, 1, size * 0.84)
      limb.updateMatrix()
      meshes.shadow.setMatrixAt(i, limb.matrix)
      limb.scale.setScalar(1)
    }
    for (const name of Object.keys(styles) as (keyof typeof styles)[]) meshes[name].count = styles[name]
    meshes.hammer.count = tools
    meshes.ore.count = cargo
    for (const mesh of Object.values(meshes)) mesh.instanceMatrix.needsUpdate = true
  }, -1) // Before the gates and the carts read where everybody is.
  return (
    <group>
      {(Object.keys(model) as Part[]).map((name) => (
        <instancedMesh
          key={name}
          ref={(mesh) => {
            if (mesh) parts.current[name] = mesh
          }}
          args={[model[name], undefined, capacity[name]]}
          frustumCulled={false}
        >
          {name === 'shadow' ? (
            <meshBasicMaterial vertexColors transparent opacity={0.29} depthWrite={false} />
          ) : (
            <surfaceMaterial kind="cloth" vertexColors side={DoubleSide} />
          )}
        </instancedMesh>
      ))}
    </group>
  )
}
