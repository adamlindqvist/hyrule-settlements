import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, Object3D, type BufferGeometry, type InstancedMesh } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { smooth } from '../world/field'
import { desertPeople, hip, looks, sunSpear } from './desertFigures'
import { FallenMonsters } from './FallenMonsters'
import { FrozenMonsters } from './FrozenMonsters'
import { hammerPose } from './goronCombat'
import { goronFigures } from './goronFigures'
import { battlePose, cheerDuration, type Raider, type Raids } from './raids'
import { RaidTriumph } from './RaidTriumph'
import { routine, sample, type Routine } from './routines'
import { createCast } from './VillageLife'
import { maxRaidSize, raiderTypes } from './waves'
import { residents, spear } from './zoraFigures'

// The soldiers who defend the other maps march against Ganondorf's town. They look just as
// they do at home: two arms, two legs, a body and a weapon.
type Kit = { body: BufferGeometry; arm: BufferGeometry; leg: BufferGeometry; weapon: BufferGeometry }
function keep<T extends Record<string, BufferGeometry>>(all: T, ...used: (keyof T)[]) {
  for (const key of Object.keys(all)) if (!used.includes(key)) all[key].dispose()
  return all
}
const figures = {
  gerudo: { hip, hips: [0.11, 0], shoulders: [0.28, 0.42], stretch: looks.guard.tall / raiderTypes.gerudo.scale,
    make: (): Kit => { const { body, arm, leg } = keep(desertPeople('guard'), 'body', 'arm', 'leg'); return { body, arm, leg, weapon: sunSpear() } } },
  zora: { hip: 0.63, hips: [0.118, 0], shoulders: [0.32, 0.4], stretch: 1,
    make: (): Kit => { const { body, arm, leg } = keep(residents(true), 'body', 'arm', 'leg'); return { body, arm, leg, weapon: spear() } } },
  goron: { hip: 0.96, hips: [0.31, -0.43], shoulders: [0.65, 0.34], stretch: 1,
    make: (): Kit => {
      const all = keep(goronFigures(), 'body', 'guard', 'arm', 'leg', 'hammer'), body = mergeGeometries([all.body, all.guard])
      all.body.dispose()
      all.guard.dispose()
      return { body, arm: all.arm, leg: all.leg, weapon: all.hammer }
    } },
}

// Hop for joy once the town has fallen.
const hop = (raids: Raids, i: number) => {
  const cheer = raids.cheerAge
  return cheer ? 0.4 * smooth(0, 0.35, Math.min(cheer, cheerDuration - cheer)) * Math.abs(Math.sin(cheer * 5 + i)) : 0
}

function Troop({ raids, kind }: { raids: Raids; kind: keyof typeof figures }) {
  const { hip, hips, shoulders, stretch, make } = figures[kind], hammer = kind === 'goron'
  const model = useMemo(make, [make])
  useEffect(() => () => { for (const g of Object.values(model)) g.dispose() }, [model])
  const body = useRef<InstancedMesh>(null!), arms = useRef<InstancedMesh>(null!), legs = useRef<InstancedMesh>(null!), weapons = useRef<InstancedMesh>(null!)
  const root = useMemo(() => new Object3D(), []), part = useMemo(() => new Object3D(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, meshes = [body.current, arms.current, legs.current, weapons.current]
    let n = 0
    for (const [i, f] of raids.trolls.entries()) {
      if (f.kind !== kind || !f.hp || n >= maxRaidSize) continue
      const scale = raiderTypes[kind].scale * stretch, beat = f.walking ? Math.sin(f.stride * (hammer ? 3.6 : 3) + i) : 0
      const jab = Math.sin(Math.PI * f.swing / 0.32), breath = 0.015 * Math.sin(t * 2.4 + i * 1.7)
      const blow = hammer ? hammerPose(0, t * 2 + i, { swing: f.swing, contactIn: f.cooldown > 0 ? f.cooldown : undefined }) : undefined
      root.position.set(f.x, f.y + scale * (hip + 0.045 * Math.abs(beat) + breath) + hop(raids, i), f.z)
      root.rotation.set(0.05 + (blow ? 0 : 0.16 * jab), f.heading, hammer ? 0.07 * beat : 0, 'YXZ')
      root.scale.setScalar(scale)
      root.updateMatrix()
      for (let j = 0; j < 2; j++) {
        const s = j * 2 - 1
        part.position.set(s * hips[0], hips[1], 0)
        part.rotation.set(s * 0.5 * beat, 0, 0)
        part.updateMatrix()
        legs.current.setMatrixAt(n * 2 + j, part.matrix.premultiply(root.matrix))
      }
      // The feet stay where they are while the shoulders turn into the blow.
      if (blow) {
        root.position.y -= scale * blow.dip
        root.rotation.x += blow.lean
        root.rotation.y += blow.twist
        root.updateMatrix()
      }
      body.current.setMatrixAt(n, root.matrix)
      for (let j = 0; j < 2; j++) {
        const s = j * 2 - 1, grip = blow ? j === 0 : j === 1
        const swing = blow ? (grip ? blow.arm : blow.offhand - 0.4 * beat) : grip ? -1.02 - jab * 0.65 : 0.45 * beat - 0.2
        part.position.set(s * shoulders[0], shoulders[1], 0)
        part.rotation.set(swing, 0, s * 0.15, blow ? 'ZXY' : 'XYZ')
        part.updateMatrix()
        part.matrix.premultiply(root.matrix)
        arms.current.setMatrixAt(n * 2 + j, part.matrix)
        if (!grip) continue
        const fist = blow && part.matrix.clone()
        part.position.set(...(fist ? [0, -0.67, 0.05] : [shoulders[0] + 0.07, 0.14, 0.42]) as [number, number, number])
        part.rotation.set(blow ? blow.handle - swing : 1.09 + jab * 0.36, 0, blow ? blow.outward : -0.035, 'XYZ')
        part.updateMatrix()
        weapons.current.setMatrixAt(n, part.matrix.premultiply(fist || root.matrix))
      }
      n++
    }
    for (const [k, mesh] of meshes.entries()) {
      mesh.count = n * (k === 1 || k === 2 ? 2 : 1)
      mesh.visible = n > 0
      if (n) mesh.instanceMatrix.needsUpdate = true
    }
  })
  return <>
    {([[body, model.body, 1], [arms, model.arm, 2], [legs, model.leg, 2], [weapons, model.weapon, 1]] as const).map(([ref, geometry, each], i) =>
      <instancedMesh key={i} ref={ref} args={[geometry, undefined, maxRaidSize * each]} visible={false} frustumCulled={false} receiveShadow>
        <surfaceMaterial kind="cloth" vertexColors side={DoubleSide} />
      </instancedMesh>)}
  </>
}

// The knights of Hyrule come straight from the castle, and the captain is one of its guards. Link may come along.
function Knights({ raids }: { raids: Raids }) {
  const cast = useMemo(() => createCast(maxRaidSize), [])
  useEffect(() => () => cast.dispose(), [cast])
  const people = useMemo(() => new WeakMap<Raider, Routine>(), [])
  useFrame(({ clock, camera, size }, dt) => {
    cast.lod.setView(camera.projectionMatrix, camera.matrixWorldInverse, size.height, dt)
    for (const mesh of cast.meshes) mesh.count = 0
    for (const [i, f] of raids.trolls.entries()) {
      if (!f.hp || (f.kind !== 'knight' && f.kind !== 'captain' && f.kind !== 'link')) continue
      let person = people.get(f)
      if (!person) {
        const stand = routine('hyrule', f.kind === 'link' ? 'link' : 'knight', [f], 1, i * 0.37, raiderTypes[f.kind].scale)
        stand.wait(1, 'rest', 0)
        people.set(f, person = { ...stand.finish(), ...(f.kind === 'captain' && { guardSide: 1 }) })
      }
      const pose = battlePose(sample(person, 0), f)
      pose.y += hop(raids, i)
      cast.draw(person, pose, clock.elapsedTime, camera.position, f.swing)
    }
    for (const mesh of cast.meshes) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    }
  })
  return <>{cast.meshes.map(mesh => <primitive key={mesh.uuid} object={mesh} />)}</>
}

export function Invaders({ raids }: { raids: Raids }) {
  return <>
    <FrozenMonsters raids={raids} />
    <FallenMonsters raids={raids} />
    <RaidTriumph raids={raids} />
    <Knights raids={raids} />
    {(['gerudo', 'zora', 'goron'] as const).map(kind => <Troop key={kind} raids={raids} kind={kind} />)}
  </>
}
