import '../render/SurfaceMaterial'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { DoubleSide, Object3D, type InstancedMesh } from 'three'
import { useGame } from '../store'
import { commute, zoraTrip } from './zoraTrip'
import { sample } from './routines'
import { residents } from './zoraFigures'
import { ActorLod, drawLod, instanceFade } from './actorLod'
import { tau } from '../world/geometry'
import { landingZ, ringHeight, ringRadius } from '../world/zoraModel'
import { smooth, zora } from '../world/field'
import { crescentRadius, lakeZ, promenade, promenadeLength } from '../world/zoraWalks'

const walkers = 12, swimmers = 5
// More residents stroll and swim along the outer crescent.
const strollers = 16, divers = 7, outside = strollers + divers
const locals = walkers + swimmers + outside

export function ZoraLife({ visitorsOnly }: { visitorsOnly: boolean }) {
  const plots = useGame(s => visitorsOnly ? undefined : s.world.zoraPlots)
  const routes = useMemo(() => {
    const destinations = plots?.filter(b => b.kind === 'fishPool' || b.kind === 'crystalSpire') ?? []
    return (plots ?? []).filter(b => b.kind === 'shellHouse').map((home, i) => {
      const work = destinations[i]
      return work && { out: commute(home, work), back: commute(work, home) }
    })
  }, [plots])
  const homes = routes.length
  const count = visitorsOnly ? 0 : locals + homes, capacity = count + 2
  const roads = useGame(s => s.world.roads)
  const buildings = useGame(s => s.world.buildings)
  const trip = useMemo(() => visitorsOnly ? zoraTrip({ roads, buildings }) : undefined, [visitorsOnly, roads, buildings])
  const travel = useRef(0)
  const model = useMemo(residents, [capacity])
  const body = useRef<InstancedMesh>(null!), arms = useRef<InstancedMesh>(null!)
  const far = useRef<InstancedMesh>(null!)
  const lod = useMemo(() => new ActorLod(), [])
  const actors = useMemo(() => Array.from({ length: capacity }, () => ({})), [capacity])
  const legs = useRef<InstancedMesh>(null!), wakes = useRef<InstancedMesh>(null!)
  const root = useMemo(() => new Object3D(), []), limb = useMemo(() => new Object3D(), [])
  useEffect(() => () => {
    for (const part of Object.values(model)) part.dispose()
  }, [model])
  useFrame(({ clock, camera, size }, dt) => {
    lod.setView(camera.projectionMatrix, camera.matrixWorldInverse, size.height, dt)
    const t = clock.elapsedTime
    travel.current = trip ? travel.current + dt : 0
    const total = trip ? count + (travel.current > 2.1 ? 2 : 1) : count
    wakes.current.visible = !visitorsOnly
    body.current.count = far.current.count = 0
    arms.current.count = legs.current.count = total * 2
    for (let i = 0; i < total; i++) {
      const visitor = trip && i >= count ? sample(trip, travel.current - (i - count) * 2.1) : undefined
      const index = i - locals
      const route = routes[index]
      const shift = route ? (t + index * 3) % (route.out.duration + route.back.duration + 14) : 0
      const returning = route && shift >= route.out.duration + 14
      const worker = route && (returning
        ? route.back.pose(shift - route.out.duration - 14 - route.back.duration)
        : route.out.pose(shift - route.out.duration))
      const working = route && !returning && shift >= route.out.duration
      const outer = i - walkers - swimmers
      const diving = outer >= strollers && outer < outside
      const swimming = (i >= walkers && i < walkers + swimmers) || diving, dir = i % 2 ? 1 : -1
      const r = swimming ? 20.32 + dir * 0.49 : ringRadius + dir * 0.43
      // Keep existing walkers and swimmers in place when a house is added.
      const offset = i < walkers + swimmers ? i : (i - locals) * 1.618 + 0.5
      const a = offset * tau / (swimming ? swimmers : walkers) + dir * t * (swimming ? 0.132 : 0.061)
      const beat = worker ? Math.sin(t * (working ? 3 : 8) + index)
        : visitor ? (visitor.activity === 'walk' ? Math.sin(visitor.stride * 3.6) : 0)
        : Math.sin(i * 3.2 + t * (swimming ? 4.4 : 6.4))
      const y = swimming ? -0.24 + 0.074 * beat : ringHeight + 0.615 + 0.04 * Math.abs(beat)
      let local
      if (diving) {
        // Turn around before reaching the ring at either end of the crescent.
        const phase = t * 0.036 + (outer - strollers) * tau / divers
        const angle = Math.PI + 2.1 * Math.sin(phase), lane = crescentRadius - 2.7
        local = { x: lane * Math.sin(angle), z: lakeZ + lane * Math.cos(angle),
          heading: angle + Math.PI / 2 + Math.PI * (1 - smooth(-0.06, 0.06, Math.cos(phase))) }
      } else if (outer >= 0 && outer < strollers) {
        const p = promenade(outer * promenadeLength / strollers + dir * t * 1.4)
        local = { x: p.x + 0.43 * dir * Math.cos(p.heading), z: p.z - 0.43 * dir * Math.sin(p.heading),
          heading: p.heading + (dir < 0 ? Math.PI : 0) }
      }
      const pose = worker ?? visitor
      // Leave the middle of the bridge clear for wagons and their pushers.
      const lane = visitor ? 1.12 * (1 - smooth(landingZ - 3, landingZ, visitor.z)) : 0
      if (pose) root.position.set(pose.x + lane, pose.y + 0.615 + 0.04 * Math.abs(beat), pose.z)
      else if (local) root.position.set(local.x, y, local.z)
      else root.position.set(Math.sin(a) * r, y, Math.cos(a) * r)
      const lean = working ? 0.2 + 0.1 * beat : swimming ? 0.93 + 0.06 * beat : 0.05
      root.rotation.set(lean, pose?.heading ?? local?.heading ?? a + dir * Math.PI / 2, 0, 'YXZ')
      root.updateMatrix()
      // The domain is turned a quarter turn relative to the town.
      const pos = root.position
      const fade = lod.detail(actors[i], zora.x - pos.z, pos.y + .27, zora.z + pos.x, 1.78)
      drawLod(body.current, far.current, fade, root.matrix)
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
        wakes.current.setMatrixAt(diving ? swimmers + outer - strollers : i - walkers, root.matrix)
      }
    }
    for (const mesh of [body.current, far.current, arms.current, legs.current, wakes.current]) mesh.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <instancedMesh ref={far} args={[model.distant, undefined, capacity]} frustumCulled={false}>
        <surfaceMaterial onBeforeCompile={instanceFade} kind="cloth" vertexColors side={DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={body} args={[model.body, undefined, capacity]} frustumCulled={false}>
        <surfaceMaterial onBeforeCompile={instanceFade} kind="cloth" vertexColors side={DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={arms} args={[model.arm, undefined, capacity * 2]} frustumCulled={!trip}>
        <surfaceMaterial kind="cloth" vertexColors />
      </instancedMesh>
      <instancedMesh ref={legs} args={[model.leg, undefined, capacity * 2]} frustumCulled={!trip}>
        <surfaceMaterial kind="cloth" vertexColors />
      </instancedMesh>
      <instancedMesh ref={wakes} args={[model.trail, undefined, swimmers + divers]}>
        <meshBasicMaterial vertexColors side={DoubleSide} />
      </instancedMesh>
    </>
  )
}
