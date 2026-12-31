import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, Object3D, type InstancedMesh } from 'three'
import { useGame } from '../store'
import { underAttack } from './GoronLife'
import type { advanceGate } from './gates'
import { battlePose, type Raids } from './raids'
import { birdModel, glider, hip, looks, neck, shoulder } from './ritoFigures'
import { ritoFolk } from './ritoFolk'
import { sample } from './routines'
import { maxRaidSize, raiderTypes } from './waves'

export const ritoCrowd: Parameters<typeof advanceGate>[3] = []
const armed = (bird: ReturnType<typeof ritoFolk>[number]) => bird.role === 'archer' || bird.role === 'knight'

function Flock({ birds, raids }: { birds: ReturnType<typeof ritoFolk>; raids: Raids }) {
  const look = birds[0].look
  const model = useMemo(() => birdModel(look), [look])
  useEffect(() => () => { for (const g of Object.values(model)) g.dispose() }, [model])
  const heads = useRef<InstancedMesh>(null!)
  const body = useRef<InstancedMesh>(null!), wings = useRef<InstancedMesh>(null!), legs = useRef<InstancedMesh>(null!)
  const root = useMemo(() => new Object3D(), []), limb = useMemo(() => new Object3D(), [])
  useFrame(({ clock }) => {
    const { action } = useGame.getState(), t = clock.elapsedTime
    let n = 0
    for (const [i, bird] of birds.entries()) {
      if (!armed(bird) && underAttack(raids) || action.mode === 'build' && action.moving === bird.owner) continue
      const fighter = raids.poses.get(bird)
      if (fighter ? !fighter.hp : raids.buildingScale(bird.owner) < 0.55) continue
      const day = sample(bird, t), p = fighter ? battlePose(day, fighter) : day
      const flying = bird.courier && p.activity === 'walk', step = p.activity === 'walk' ? Math.sin(p.stride * 6 + i) : 0
      if (!flying) ritoCrowd.push(p)
      root.position.set(p.x, p.y + bird.scale * 0.036 * Math.abs(step), p.z)
      root.rotation.set(flying ? 0.72 : p.activity === 'work' ? 0.09 + 0.05 * Math.sin(t * 3) : 0.02, p.heading, 0, 'YXZ')
      root.scale.setScalar(bird.scale)
      root.updateMatrix()
      body.current.setMatrixAt(n, root.matrix)
      const beat = t + bird.phase
      limb.position.set(0, neck, 0.06)
      limb.rotation.set(flying ? -0.65 : 0.06 * Math.sin(beat * 2.1), p.activity === 'walk' ? 0 : 0.38 * Math.sin(beat), 0)
      limb.scale.setScalar(1)
      limb.updateMatrix()
      heads.current.setMatrixAt(n, limb.matrix.premultiply(root.matrix))
      for (let j = 0; j < 2; j++) {
        const s = 2 * j - 1
        limb.position.set(s * 0.147, hip, 0)
        limb.rotation.set(flying ? 0.8 : step * s * 0.55, 0, 0)
        limb.scale.setScalar(1)
        limb.updateMatrix()
        legs.current.setMatrixAt(n * 2 + j, limb.matrix.premultiply(root.matrix))
        limb.position.set(s * 0.313, shoulder, 0)
        const wave = p.activity === 'work' ? 0.34 + 0.28 * Math.sin(beat * 3) : 0.04 * Math.sin(beat * 2)
        limb.rotation.set(flying ? -0.54 : 0.22 * step * s, 0,
          s * (flying ? 0.57 * Math.sin(t * 8 + bird.phase) : -1.37 + wave + (fighter?.swing ?? 0)))
        limb.scale.set(s * (flying ? 1.55 : 1), 1, 1)
        limb.updateMatrix()
        wings.current.setMatrixAt(n * 2 + j, limb.matrix.premultiply(root.matrix))
      }
      n++
    }
    body.current.count = heads.current.count = n
    legs.current.count = wings.current.count = n * 2
    for (const mesh of [body.current, heads.current, wings.current, legs.current]) mesh.instanceMatrix.needsUpdate = true
  })
  return <>{([[body, model.body, 1], [heads, model.head, 1], [legs, model.leg, 2], [wings, model.wing, 2]] as const).map(([ref, geometry, count], i) =>
    <instancedMesh key={i} ref={ref} args={[geometry, undefined, count * birds.length]} frustumCulled={false}>
      <surfaceMaterial kind="cloth" vertexColors side={DoubleSide} />
    </instancedMesh>)}</>
}

export function SnowFolk({ raids }: { raids: Raids }) {
  const town = useGame(s => s.rito)
  const { guards, groups } = useMemo(() => {
    const all = ritoFolk(town), guards = all.filter(armed)
    return { guards, groups: looks.map(look => all.filter(b => b.look === look)) }
  }, [town])
  const sails = useRef<InstancedMesh>(null!), o = useMemo(() => new Object3D(), [])
  const geometry = useMemo(glider, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ clock }, dt) => {
    const game = useGame.getState()
    raids.wins = game.ritoWins
    ritoCrowd.length = 0
    if (!game.choosingRaid) raids.tick(town, guards, clock.elapsedTime, Math.min(dt, 0.15))
    if (raids.wins !== game.ritoWins) useGame.setState({ ritoWins: raids.wins })
    let count = 0
    for (const t of raids.trolls) if (t.hp && t.gliding) {
      o.position.set(t.x, t.y, t.z)
      o.rotation.set(0, t.heading, 0.075 * Math.sin(2 * clock.elapsedTime + count), 'YXZ')
      o.scale.setScalar(raiderTypes[t.kind].scale)
      o.updateMatrix()
      sails.current.setMatrixAt(count++, o.matrix)
    }
    sails.current.count = count
    sails.current.instanceMatrix.needsUpdate = true
  }, -1)
  return <>
    {groups.map((birds, i) => birds.length > 0 && <Flock key={i + '-' + birds.length} birds={birds} raids={raids} />)}
    <instancedMesh ref={sails} args={[geometry, undefined, maxRaidSize]} frustumCulled={false}>
      <surfaceMaterial vertexColors side={DoubleSide} />
    </instancedMesh>
  </>
}
