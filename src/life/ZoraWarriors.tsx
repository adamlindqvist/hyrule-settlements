import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { DoubleSide, Object3D, type InstancedMesh } from 'three'
import { useGame } from '../store'
import { bridgePose, guardsPerSpring } from './zoraGuard'
import { residents, spear } from './zoraFigures'
import { ActorLod, drawLod, instanceFade } from './actorLod'
import type { Raids } from './raids'

export function ZoraWarriors({ raids }: { raids: Raids }) {
  const buildings = useGame(s => s.zora.buildings)
  const springs = useMemo(() => buildings.filter(b => b.kind === 'spring').map(b => b.id), [buildings])
  useLayoutEffect(() => { raids.zora.springs = springs }, [raids, springs])
  return springs.length ? <Squad raids={raids} capacity={springs.length * guardsPerSpring} /> : null
}

function Squad({ raids, capacity }: { raids: Raids; capacity: number }) {
  const model = useMemo(() => ({ ...residents(true), spear: spear() }), [capacity])
  useEffect(() => () => {
    for (const geometry of Object.values(model)) geometry.dispose()
  }, [model])
  const bodies = useRef<InstancedMesh>(null!), arms = useRef<InstancedMesh>(null!)
  const far = useRef<InstancedMesh>(null!)
  const lod = useMemo(() => new ActorLod(), [])
  const legs = useRef<InstancedMesh>(null!), spears = useRef<InstancedMesh>(null!)
  const root = useMemo(() => new Object3D(), []), part = useMemo(() => new Object3D(), [])
  const headings = useMemo(() => new WeakMap<object, number>(), [])
  useFrame(({ clock, camera, size }, dt) => {
    lod.setView(camera.projectionMatrix, camera.matrixWorldInverse, size.height, dt)
    bodies.current.count = far.current.count = 0
    let count = 0
    for (const f of raids.zora.warriors) {
      if (!f.hp || count >= capacity) continue
      const p = bridgePose(f)
      if (!p) continue
      const beat = f.walking ? Math.sin(f.stride * 2.4) : 0
      const jab = Math.sin(Math.PI * f.swing / 0.32)
      const ready = f.state === 'defend'
      const bob = f.walking ? 0.055 * Math.abs(beat) : 0.018 * Math.sin(clock.elapsedTime * 3 + count)
      root.position.set(p.x, p.y + 0.73 + bob, p.z)
      // Round off sharp road corners without changing the combat direction.
      const previous = headings.get(f) ?? p.heading
      const delta = p.heading - previous
      const heading = previous + Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-14 * dt))
      headings.set(f, heading)
      root.rotation.set(0.045 + 0.16 * jab, heading, 0, 'YXZ')
      root.scale.setScalar(1.17)
      root.updateMatrix()
      const fade = lod.detail(f, p.x, p.y + 1, p.z, 2)
      drawLod(bodies.current, far.current, fade, root.matrix)
      const grip = -1.02 - jab * 0.65
      for (let j = 0; j < 2; j++) {
        const side = j ? 1 : -1
        part.position.set(side * 0.118, 0, 0)
        part.rotation.set(side * beat * 0.62, 0, 0)
        part.updateMatrix()
        legs.current.setMatrixAt(count * 2 + j, part.matrix.premultiply(root.matrix))
        part.position.set(side * 0.32, 0.4, 0)
        part.rotation.set(j ? grip : 0.49 * beat - 0.25, 0, side * 0.14)
        part.updateMatrix()
        arms.current.setMatrixAt(count * 2 + j, part.matrix.premultiply(root.matrix))
      }
      part.position.set(0.38, 0.4 - 0.49 * Math.cos(grip), -0.49 * Math.sin(grip))
      part.rotation.set(ready ? 1.09 + jab * 0.36 : 0.18 + 0.08 * beat, 0, -0.035)
      part.updateMatrix()
      spears.current.setMatrixAt(count, part.matrix.premultiply(root.matrix))
      count++
    }
    spears.current.count = count
    arms.current.count = legs.current.count = count * 2
    for (const mesh of [bodies.current, far.current, arms.current, legs.current, spears.current])
      mesh.instanceMatrix.needsUpdate = true
  })
  return <>
    <instancedMesh ref={far} args={[model.distant, undefined, capacity]} frustumCulled={false}>
      <surfaceMaterial onBeforeCompile={instanceFade} kind="cloth" vertexColors side={DoubleSide} />
    </instancedMesh>
    <instancedMesh ref={bodies} args={[model.body, undefined, capacity]} frustumCulled={false}>
      <surfaceMaterial onBeforeCompile={instanceFade} kind="cloth" vertexColors side={DoubleSide} />
    </instancedMesh>
    <instancedMesh ref={legs} args={[model.leg, undefined, capacity * 2]} frustumCulled={false}>
      <surfaceMaterial kind="cloth" vertexColors />
    </instancedMesh>
    <instancedMesh ref={arms} args={[model.arm, undefined, capacity * 2]} frustumCulled={false}>
      <surfaceMaterial kind="cloth" vertexColors />
    </instancedMesh>
    <instancedMesh ref={spears} args={[model.spear, undefined, capacity]} frustumCulled={false}>
      <surfaceMaterial kind="cloth" vertexColors side={DoubleSide} />
    </instancedMesh>
  </>
}
