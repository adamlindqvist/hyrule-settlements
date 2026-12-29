import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, type Group, type BufferGeometry } from 'three'
import { useGame } from '../store'
import { Batch, tau } from '../world/geometry'
import { deckHeight, deckRadius, hasGangway, radial, type ZoraPlot } from './zoraPlots'
import { platform, zoraBuilding } from './zoraModels'
import { spanModel } from '../world/zoraModel'
import { lakeWalks, spanLine, type Walkways, type ZoraSpan } from '../world/zoraWalks'
import { glow } from '../render/glow'

function fishModel() {
  const b = new Batch()
  b.column(0, -0.1, 0, 0.1, 0.2, 0.15, 6, '#f76c21', 0, 0.16)
  b.column(0, 0.05, 0.16, 0.2, 0, 0.16, 6, '#ffb137', 0, -0.16)
  b.tri([0, 0.1, -0.06], [-0.19, 0.07, -0.35], [0.19, 0.07, -0.35], '#ff8840')
  b.box(0, 0.165, 0.13, 0.1, 0.06, 0.08, '#fff0cb')
  return b.geometry()
}

function Fish({ geometry, reduced }: { geometry: BufferGeometry; reduced: boolean }) {
  const shoal = useRef<Group>(null!)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    shoal.current.children.forEach((fish, i) => {
      const a = i * tau / 5 + t * (i % 2 ? 0.78 : -0.57)
      const r = i % 2 ? 1.16 : 1.82
      // Leap over the open end of the pool, away from the awning.
      const leap = !reduced && i === 1 ? Math.max(0, (Math.cos(a) - 0.94) / 0.06) : 0
      fish.position.set(Math.sin(a) * r, 0.81 + Math.sin(t * 3 + i) * 0.045 + leap * 0.96, Math.cos(a) * r * 0.69 + 0.61)
      const heading = a + (i % 2 ? 1 : -1) * Math.PI / 2 + Math.sin(6 * t + i) * 0.16
      fish.rotation.set(leap ? Math.sin(a) * 3.2 : 0, heading, 0, 'YXZ')
    })
  })
  return (
    <group ref={shoal}>
      {[0, 1, 2, 3, 4].map(i => (
        <mesh key={i} geometry={geometry}>
          <meshBasicMaterial vertexColors side={DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}

function CrystalGlint({ phase, y }: { phase: number; y: number }) {
  const glint = useRef<Group>(null!)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase
    glint.current.scale.setScalar(Math.max(0, Math.sin(t * 1.4)) ** 8)
    glint.current.rotation.y = t
  })
  return (
    <group ref={glint} position-y={y}>
      {[[0.14, 0.8, 0.14], [0.62, 0.1, 0.1], [0.1, 0.1, 0.62]].map(([x, y, z], i) => (
        <mesh key={i} scale={[x, y, z]}>
          <octahedronGeometry />
          <meshBasicMaterial color="#fffacd" />
        </mesh>
      ))}
    </group>
  )
}

function SpringSignal({ reduced }: { reduced: boolean }) {
  const pulse = useRef<Group>(null!)
  useFrame(({ clock }) => {
    const t = reduced ? 0.5 : clock.elapsedTime
    pulse.current.children.forEach((ring, i) => {
      const phase = (t * 0.8 + i / 3) % 1
      ring.position.y = 0.2 + phase * 5.7
      ring.scale.setScalar((3.45 - phase * 2.8) * (1 + 0.05 * Math.sin(phase * tau)))
    })
  })
  return (
    <group ref={pulse}>
      {[0, 1, 2].map(i => (
        <mesh key={i} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.94, 1, 40]} />
          <meshBasicMaterial color="#83ffff" side={DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}

function LakeBuilding({ plot, walks, preview, selected, blocked }: {
  plot: ZoraPlot; walks: Walkways; preview?: boolean; selected?: boolean; blocked?: boolean
}) {
  const site = radial(plot, walks), { x, z, distance, facing } = site
  const gangway = hasGangway(site)
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const deck = useMemo(() => platform(distance, gangway), [distance, gangway])
  const building = useMemo(() => zoraBuilding(plot.kind), [plot.kind])
  const fish = useMemo(() => plot.kind === 'fishPool' ? fishModel() : null, [plot.kind])
  useEffect(() => () => deck.dispose(), [deck])
  useEffect(() => () => building.dispose(), [building])
  useEffect(() => () => fish?.dispose(), [fish])
  const data = preview ? {} : { zoraSite: plot.id }
  const alarm = useGame(s => s.activeMap === 'hyrule' && s.raidStatus?.phase === 'warning')
  const calling = !preview && plot.kind === 'spring' && alarm
  const tint = preview ? blocked ? '#9a1209' : '#085536' : '#000000'
  return (
    <group position={[x, deckHeight, z]} rotation-y={facing}>
      <mesh geometry={deck} userData={data} receiveShadow castShadow={!preview}>
        <surfaceMaterial polish={0.55} vertexColors side={DoubleSide} emissive={tint} />
      </mesh>
      {(selected || preview) && (
        <mesh position-y={0.17} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[deckRadius - 0.22, deckRadius + 0.12, 48]} />
          <meshBasicMaterial color={blocked ? '#ff4339' : preview ? '#56ff96' : '#ffdc54'} side={DoubleSide} />
        </mesh>
      )}
      <group rotation-y={plot.rotation}>
        <mesh name={preview ? 'placement' : undefined} geometry={building} userData={data}
          receiveShadow castShadow={!preview}>
          <surfaceMaterial polish={0.55} vertexColors side={DoubleSide} emissive={calling ? '#089fff' : tint} />
        </mesh>
        {calling && <SpringSignal reduced={reduced} />}
        {fish && <Fish geometry={fish} reduced={reduced} />}
        {(plot.kind === 'crystalSpire' || plot.kind === 'lakeTower') && !preview && !reduced &&
          <CrystalGlint phase={facing} y={plot.kind === 'lakeTower' ? 9.3 : 7.38} />}
      </group>
    </group>
  )
}

function DrawnBridge({ span, walks, preview, selected, blocked }: {
  span: Omit<ZoraSpan, 'kind'>; walks: Walkways; preview?: boolean; selected?: boolean; blocked?: boolean
}) {
  const { id, points } = span
  const model = useMemo(() => {
    const course = walks.course(id)
    return course ? spanModel(course.line, course.meets, course.gap) : spanModel(spanLine(points))
  }, [id, points, walks])
  useEffect(() => () => {
    model.city.dispose()
    model.lights.dispose()
  }, [model])
  const tint = preview ? blocked ? '#9a1209' : '#085536' : selected ? '#6b4a00' : '#000000'
  // The pale stone hides a faint glow, so dye the whole bridge.
  const dye = preview ? blocked ? '#ff6a58' : '#6fe39a' : selected ? '#ffd76a' : '#ffffff'
  return <>
    <mesh geometry={model.city} userData={preview ? {} : { zoraSite: id }} receiveShadow castShadow={!preview}>
      <surfaceMaterial polish={0.55} vertexColors color={dye} side={DoubleSide} emissive={tint} />
    </mesh>
    <mesh geometry={model.lights}>
      <meshBasicMaterial vertexColors color={glow.crystal} side={DoubleSide} />
    </mesh>
  </>
}

export function ZoraPlatforms() {
  const spans = useGame(s => s.world.zoraSpans)
  const draft = useGame(s => s.action.mode === 'span' ? s.action : undefined)
  const walks = lakeWalks(spans)
  const plots = useGame(s => s.world.zoraPlots)
  const selected = useGame(s => s.action.mode === 'explore' && s.action.zora)
  const lake = useGame(s => s.action.mode === 'zora' ? s.action : undefined)
  return (
    <>
      {plots?.map(plot => plot.id !== lake?.moving &&
        <LakeBuilding key={plot.id} plot={plot} walks={walks} selected={selected === plot.id} />)}
      {lake?.preview && <LakeBuilding plot={lake.preview} walks={walks} preview blocked={!!lake.problem} />}
      {spans?.map(span => <DrawnBridge key={span.id} span={span} walks={walks} selected={selected === span.id} />)}
      {draft?.parts.map((part, i) => part.points.length > 1 &&
        <DrawnBridge key={i} span={{ id: '', points: part.points }} walks={walks} preview blocked={!part.valid} />)}
    </>
  )
}
