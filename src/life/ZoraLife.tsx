import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { DoubleSide, Object3D, type InstancedMesh } from 'three'
import { useGame } from '../store'
import { commute, zoraTrip } from './zoraTrip'
import { sample } from './routines'
import { residents } from './zoraFigures'
import { tau } from '../world/geometry'
import { landingZ, ringHeight, ringRadius } from '../world/zoraModel'
import { smooth } from '../world/field'

const walkers = 12, swimmers = 5

export function ZoraLife({ connected }: { connected: boolean }) {
  const plots = useGame(s => s.world.zoraPlots)
  const routes = useMemo(() => {
    const destinations = plots?.filter(b => b.kind === 'fishPool' || b.kind === 'crystalSpire') ?? []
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
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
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
      // Leave the middle of the bridge clear for wagons and their pushers.
      const lane = visitor ? 1.12 * (1 - smooth(landingZ - 3, landingZ, visitor.z)) : 0
      if (pose) root.position.set(pose.x + lane, pose.y + 0.615 + 0.04 * Math.abs(beat), pose.z)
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
