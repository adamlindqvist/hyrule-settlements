import '../render/SurfaceMaterial'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { DoubleSide, Object3D, type InstancedMesh } from 'three'
import { useGame } from '../store'
import { zoraTrip } from './zoraTrip'
import { sample } from './routines'
import { residents } from './zoraFigures'
import { ActorLod, drawLod, instanceFade } from './actorLod'
import { landingZ } from '../world/zoraModel'
import { smooth, zora } from '../world/field'

// Two visitors from Zora walk to the village in Hyrule Field and back, if a road leads there.
const capacity = 2
export function ZoraLife() {
  const roads = useGame(s => s.world.roads)
  const buildings = useGame(s => s.world.buildings)
  const trip = useMemo(() => zoraTrip({ roads, buildings }), [roads, buildings])
  const travel = useRef(0)
  const model = useMemo(residents, [])
  const body = useRef<InstancedMesh>(null!), arms = useRef<InstancedMesh>(null!)
  const far = useRef<InstancedMesh>(null!), legs = useRef<InstancedMesh>(null!)
  const lod = useMemo(() => new ActorLod(), [])
  const actors = useMemo(() => Array.from({ length: capacity }, () => ({})), [])
  const root = useMemo(() => new Object3D(), []), limb = useMemo(() => new Object3D(), [])
  useEffect(() => () => {
    for (const part of Object.values(model)) part.dispose()
  }, [model])
  useFrame(({ camera, size }, dt) => {
    lod.setView(camera.projectionMatrix, camera.matrixWorldInverse, size.height, dt)
    travel.current = trip ? travel.current + dt : 0
    const total = trip ? travel.current > 2.1 ? 2 : 1 : 0
    body.current.count = far.current.count = 0
    arms.current.count = legs.current.count = total * 2
    for (let i = 0; i < total; i++) {
      const pose = sample(trip!, travel.current - i * 2.1)
      const beat = pose.activity === 'walk' ? Math.sin(pose.stride * 3.6) : 0
      // Leave the middle of the bridge clear for wagons and their pushers.
      const lane = 1.12 * (1 - smooth(landingZ - 3, landingZ, pose.z))
      root.position.set(pose.x + lane, pose.y + 0.615 + 0.04 * Math.abs(beat), pose.z)
      root.rotation.set(0.05, pose.heading, 0, 'YXZ')
      root.updateMatrix()
      // The crossing is turned a quarter turn relative to the village.
      const pos = root.position
      const fade = lod.detail(actors[i], zora.x - pos.z, pos.y + .27, zora.z + pos.x, 1.78)
      drawLod(body.current, far.current, fade, root.matrix)
      for (let j = 0; j < 2; j++) {
        const s = j * 2 - 1
        limb.position.set(s * 0.116, 0, 0)
        limb.rotation.set(s * 0.44 * beat, 0, 0)
        limb.updateMatrix()
        legs.current.setMatrixAt(2 * i + j, limb.matrix.premultiply(root.matrix))
        limb.position.set(s * 0.27, 0.42, 0)
        limb.rotation.set(-s * beat * 0.39, 0, s * 0.14)
        limb.updateMatrix()
        arms.current.setMatrixAt(2 * i + j, limb.matrix.premultiply(root.matrix))
      }
    }
    for (const mesh of [body.current, far.current, arms.current, legs.current]) mesh.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <instancedMesh ref={far} args={[model.distant, undefined, capacity]} frustumCulled={false}>
        <surfaceMaterial onBeforeCompile={instanceFade} kind="cloth" vertexColors side={DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={body} args={[model.body, undefined, capacity]} frustumCulled={false}>
        <surfaceMaterial onBeforeCompile={instanceFade} kind="cloth" vertexColors side={DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={arms} args={[model.arm, undefined, capacity * 2]} frustumCulled={false}>
        <surfaceMaterial kind="cloth" vertexColors />
      </instancedMesh>
      <instancedMesh ref={legs} args={[model.leg, undefined, capacity * 2]} frustumCulled={false}>
        <surfaceMaterial kind="cloth" vertexColors />
      </instancedMesh>
    </>
  )
}
