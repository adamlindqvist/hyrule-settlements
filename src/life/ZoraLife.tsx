import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { DoubleSide, Object3D, type InstancedMesh } from 'three'
import { tickZora, useGame } from '../store'
import { showRewards } from '../zoraRewards'
import { commute, product } from './zoraWork'
import { zoraTrip } from './zoraTrip'
import { sample } from './routines'
import { Batch, tau } from '../world/geometry'
import { ringHeight, ringRadius } from '../world/zoraModel'

const walkers = 12, swimmers = 5
const blue = '#147bc4', sky = '#44d6f1', pearl = '#effffc', gold = '#ffbf40'

function residents() {
  const body = new Batch(), arm = new Batch(), leg = new Batch(), trail = new Batch()
  body.column(0, -0.07, 0, 0.21, 0.24, 0.54, 8, sky)
  body.column(0, -0.1, 0, 0.29, 0.2, 0.23, 8, blue)
  body.column(0, 0.08, 0, 0.24, 0.24, 0.075, 8, gold)
  body.column(0, 0.39, 0, 0.27, 0.31, 0.1, 8, gold)
  body.column(0, 0.48, 0.04, 0.18, 0.31, 0.25, 9, pearl)
  body.column(0, 0.73, 0.04, 0.31, 0.28, 0.18, 9, pearl)
  body.column(0, 0.82, -0.03, 0.36, 0.29, 0.19, 9, blue, 0, -0.08)
  body.column(0, 1.01, -0.11, 0.29, 0, 0.16, 9, sky, 0, -0.48)
  body.column(0, 0.93, -0.26, 0.19, 0.07, -0.62, 7, blue, 0, -0.41)
  body.box(0, 0.89, 0.325, 0.11, 0.11, 0.048, gold, Math.PI / 4)
  for (const s of [-1, 1]) {
    body.box(s * 0.119, 0.715, 0.31, 0.062, 0.105, 0.048, '#112558')
    body.tri([s * 0.24, 0.64, 0], [s * 0.28, 0.86, 0], [s * 0.56, 1.02, -0.26], sky)
    body.tri([s * 0.24, 0.64, 0], [s * 0.56, 1.02, -0.26], [s * 0.44, 0.69, -0.22], blue)
    body.tri([0, 0.43, -0.59], [s * 0.22, 0.24, -0.76], [0, 0.31, -0.69], sky)
    trail.quad([s * 0.21, 0, 0], [s * 0.29, 0, 0.05],
      [s * 0.73, 0, -1.35], [s * 0.56, 0, -1.08], '#c6ffff')
  }
  arm.column(0, -0.5, 0.05, 0.064, 0.088, 0.53, 6, blue, 0, -0.05)
  arm.column(0, -0.42, 0.04, 0.087, 0.087, 0.06, 6, gold)
  leg.column(0, -0.57, 0, 0.072, 0.11, 0.58, 6, blue)
  leg.box(0, -0.56, 0.07, 0.16, 0.11, 0.28, sky)
  return { body: body.geometry(), arm: arm.geometry(), leg: leg.geometry(), trail: trail.geometry() }
}

export function ZoraLife({ connected }: { connected: boolean }) {
  const plots = useGame(s => s.world.zoraPlots)
  const routes = useMemo(() => {
    const destinations = plots?.filter(product) ?? []
    return (plots ?? []).filter(b => b.kind === 'shellHouse').map((home, i) => {
      const work = destinations[i]
      return work && { out: commute(home, work), back: commute(work, home) }
    })
  }, [plots])
  const homes = routes.length
  const count = walkers + swimmers + homes, capacity = count + 2
  const roads = useGame(s => s.world.roads)
  const buildings = useGame(s => s.world.buildings)
  const trip = useMemo(() => connected ? zoraTrip({ roads, buildings }) : undefined, [connected, roads, buildings])
  const travel = useRef(0)
  const model = useMemo(residents, [])
  const body = useRef<InstancedMesh>(null!), arms = useRef<InstancedMesh>(null!)
  const legs = useRef<InstancedMesh>(null!), wakes = useRef<InstancedMesh>(null!)
  const root = useMemo(() => new Object3D(), []), limb = useMemo(() => new Object3D(), [])
  useEffect(() => () => {
    for (const part of Object.values(model)) part.dispose()
  }, [model])
  useFrame(({ clock, camera }, dt) => {
    const t = clock.elapsedTime
    const rewards = connected && tickZora(Math.min(dt, 0.25))
    if (rewards && useGame.getState().inZora) showRewards(rewards, camera)
    travel.current = trip ? travel.current + dt : 0
    const total = trip ? count + (travel.current > 2.1 ? 2 : 1) : count
    body.current.count = total
    arms.current.count = legs.current.count = total * 2
    for (let i = 0; i < total; i++) {
      const visitor = trip && i >= count ? sample(trip, travel.current - (i - count) * 2.1) : undefined
      const index = i - walkers - swimmers
      const route = routes[index]
      const shift = route ? (t + index * 3) % (route.out.duration + route.back.duration + 14) : 0
      const returning = route && shift >= route.out.duration + 14
      const worker = route && (returning
        ? route.back.pose(shift - route.out.duration - 14 - route.back.duration)
        : route.out.pose(shift - route.out.duration))
      const working = route && !returning && shift >= route.out.duration
      const swimming = i >= walkers && i < walkers + swimmers, dir = i % 2 ? 1 : -1
      const r = swimming ? 20.32 + dir * 0.49 : ringRadius + dir * 0.43
      // Keep existing walkers and swimmers in place when a house is added.
      const offset = i < walkers + swimmers ? i : (i - walkers - swimmers) * 1.618 + 0.5
      const a = offset * tau / (swimming ? swimmers : walkers) + dir * t * (swimming ? 0.132 : 0.061)
      const beat = worker ? Math.sin(t * (working ? 3 : 8) + index)
        : visitor ? (visitor.activity === 'walk' ? Math.sin(visitor.stride * 3.6) : 0)
        : Math.sin(i * 3.2 + t * (swimming ? 4.4 : 6.4))
      const y = swimming ? -0.24 + 0.074 * beat : ringHeight + 0.615 + 0.04 * Math.abs(beat)
      const pose = worker ?? visitor
      if (pose) root.position.set(pose.x, pose.y + 0.615 + 0.04 * Math.abs(beat), pose.z)
      else root.position.set(Math.sin(a) * r, y, Math.cos(a) * r)
      const lean = working ? 0.2 + 0.1 * beat : swimming ? 0.93 + 0.06 * beat : 0.05
      root.rotation.set(lean, pose?.heading ?? a + dir * Math.PI / 2, 0, 'YXZ')
      root.updateMatrix()
      body.current.setMatrixAt(i, root.matrix)
      for (let j = 0; j < 2; j++) {
        const s = j * 2 - 1
        limb.position.set(s * 0.116, 0, 0)
        limb.rotation.set(working ? 0 : s * 0.44 * beat, 0, 0)
        limb.updateMatrix()
        legs.current.setMatrixAt(2 * i + j, limb.matrix.premultiply(root.matrix))
        limb.position.set(s * 0.27, 0.42, 0)
        limb.rotation.set(working ? -1.1 + s * beat * 0.45 : swimming ? -1.52 + beat : -s * beat * 0.39, 0, s * (swimming ? 0.94 : 0.14))
        limb.updateMatrix()
        arms.current.setMatrixAt(2 * i + j, limb.matrix.premultiply(root.matrix))
      }
      if (swimming) {
        root.position.y = 0.057
        root.rotation.x = 0
        root.updateMatrix()
        wakes.current.setMatrixAt(i - walkers, root.matrix)
      }
    }
    for (const mesh of [body.current, arms.current, legs.current, wakes.current]) mesh.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <instancedMesh ref={body} args={[model.body, undefined, capacity]} frustumCulled={!trip}>
        <meshLambertMaterial vertexColors side={DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={arms} args={[model.arm, undefined, capacity * 2]} frustumCulled={!trip}>
        <meshLambertMaterial vertexColors />
      </instancedMesh>
      <instancedMesh ref={legs} args={[model.leg, undefined, capacity * 2]} frustumCulled={!trip}>
        <meshLambertMaterial vertexColors />
      </instancedMesh>
      <instancedMesh ref={wakes} args={[model.trail, undefined, swimmers]}>
        <meshBasicMaterial vertexColors side={DoubleSide} />
      </instancedMesh>
    </>
  )
}
