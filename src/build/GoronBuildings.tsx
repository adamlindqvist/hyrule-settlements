import { glow as fierce } from '../render/glow'
import '../render/SurfaceMaterial'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, Vector3, type Group } from 'three'
import { target } from '../save'
import { useGame } from '../store'
import { goron, northLimit } from '../world/field'
import { volcanoFog } from '../world/volcanoFog'
import { goronBuilding } from './goronModels'
import { townScale, type Eruption } from '../life/eruption'
import { random } from '../world/field'
import { Batch } from '../world/geometry'
import { facing, goronSpots, starterPlots, terraceAt, type GoronPlot } from './goronPlots'

function Steam() {
  const trail = useRef<Group>(null!)
  useFrame(({ clock }) => {
    trail.current.children.forEach((puff, i) => {
      const t = (clock.elapsedTime * 0.31 + i / 6) % 1
      puff.position.set((i % 2 ? 1 : -1) * (1.15 + 0.21 * Math.sin(t * 6)), 0.67 + 2.45 * t, 0.52 * Math.cos(i))
      puff.scale.setScalar(0.35 * Math.sin(Math.PI * t))
    })
  })
  return <group ref={trail}>
    {Array.from({ length: 6 }, (_, i) => <mesh key={i}>
      <dodecahedronGeometry />
      <meshBasicMaterial color="#d5fffc" opacity={0.38} transparent depthWrite={false} />
    </mesh>)}
  </group>
}

function rubble() {
  const b = new Batch(), rand = random(4401)
  for (let i = 0; i < 13; i++) {
    const r = 0.45 + 0.55 * rand()
    b.blob(5 * (rand() - 0.5), r * 0.45, -1.3 + 3 * (rand() - 0.5), r, r * 0.8, r, 6,
      ['#8c4a3e', '#5a3a40', '#a95d47', '#433039'][i % 4], rand)
  }
  return b.geometry()
}

function Building({ plot, index, eruption, preview, blocked, selected }: {
  eruption: Eruption; plot: GoronPlot; index: number; preview?: boolean; blocked?: boolean; selected?: boolean
}) {
  const { kind, x, z } = plot
  const y = terraceAt(plot)
  const embedded = y < goron.upper
  const { shell, glow } = useMemo(() => goronBuilding(kind, index, embedded), [kind, index, embedded])
  useEffect(() => () => { shell.dispose(); glow?.dispose() }, [shell, glow])
  const ruin = useMemo(rubble, [])
  useEffect(() => () => ruin.dispose(), [ruin])
  const house = useRef<Group>(null!), stones = useRef<Group>(null!)
  useFrame(() => {
    const scale = preview ? 1 : townScale(eruption.bombs, plot, eruption.age)
    house.current.scale.y = Math.max(0.001, scale)
    house.current.visible = scale > 0.02
    stones.current.visible = scale < 1
    stones.current.scale.setScalar(Math.max(0.001, 1 - scale))
  })
  const data = preview ? { goronPreview: true } : { goronSite: index }
  const tint = preview ? blocked ? '#a31b0c' : '#0b6d38' : '#000000'
  return <group position={[x, y, z]} rotation-y={facing(plot)}>
    <group ref={stones} visible={false}>
      <mesh geometry={ruin} receiveShadow castShadow raycast={() => null}>
        <surfaceMaterial kind="natural" vertexColors side={DoubleSide} onBeforeCompile={volcanoFog} />
      </mesh>
    </group>
    <group ref={house}>
      <mesh geometry={shell} name={preview ? 'placement' : undefined} userData={data} receiveShadow castShadow={!preview}>
        <surfaceMaterial kind="natural" vertexColors side={DoubleSide} onBeforeCompile={volcanoFog} emissive={tint} />
      </mesh>
      {glow && <mesh geometry={glow} name={preview ? 'placement' : undefined} userData={data}>
        <meshBasicMaterial vertexColors color={fierce.window} side={DoubleSide} onBeforeCompile={volcanoFog} />
      </mesh>}
      {kind === 'hotSpring' && <Steam />}
    </group>
    {(selected || preview) && <mesh position-y={0.1} rotation-x={-Math.PI / 2} scale={[1, 0.74, 1]}>
      <ringGeometry args={[3.16, 3.38, 32]} />
      <meshBasicMaterial color={blocked ? '#ff4339' : preview ? '#56ff96' : '#ffdc54'} side={DoubleSide} />
    </mesh>}
  </group>
}

function Spot({ plot }: { plot: GoronPlot }) {
  const halo = useRef<Group>(null!)
  useFrame(({ clock }) => {
    halo.current.scale.setScalar(1 + 0.055 * Math.sin(clock.elapsedTime * 3))
  })
  return <group position={[plot.x, terraceAt(plot) + 0.12, plot.z]} rotation-y={facing(plot)}>
    <group ref={halo} rotation-x={-Math.PI / 2}>
      <mesh>
        <circleGeometry args={[1.72, 32]} />
        <meshBasicMaterial color="#ffca49" transparent opacity={0.24} depthWrite={false} />
      </mesh>
      <mesh>
        <ringGeometry args={[1.62, 1.76, 32]} />
        <meshBasicMaterial color="#ffe290" />
      </mesh>
      <mesh rotation-z={Math.PI / 4}>
        <planeGeometry args={[0.8, 0.8]} />
        <meshBasicMaterial color="#fff4af" />
      </mesh>
    </group>
  </group>
}

export function GoronBuildings({ eruption }: { eruption: Eruption }) {
  const camera = useThree(s => s.camera)
  const plots = useGame(s => s.world.goronPlots ?? starterPlots)
  const draft = useGame(s => s.action.mode === 'goron' ? s.action : undefined)
  const selected = useGame(s => s.action.mode === 'explore' ? s.action.goron : undefined)
  const kind = draft?.kind, moving = draft?.moving
  const spots = useMemo(() => kind ? goronSpots(plots, kind, moving) : [], [kind, moving, plots])
  // Bring a tap preview into view on narrow screens. Never pan during a drag.
  const focus = draft?.dragging ? undefined : draft?.preview
  useEffect(() => {
    if (!focus) return
    const { x, z } = focus
    const p = new Vector3(goron.x + x, terraceAt(focus) + 1.4, goron.z + z).project(camera)
    if (Math.abs(p.x) < 0.81 && p.y > -0.5 && p.y < 0.75 && Math.abs(p.z) < 1) return
    const inset = Math.min(6, target.distance * 0.12)
    const dx = x + inset * Math.sin(target.heading), dz = z + inset * Math.cos(target.heading)
    const scale = 28 / Math.max(28, Math.hypot(dx, dz))
    target.x = goron.x + dx * scale
    target.z = Math.max(northLimit(target.x), goron.z + dz * scale)
  }, [camera, focus])
  return <>
    {plots.map((plot, i) => draft?.moving === i ? null :
      <Building key={i} eruption={eruption} plot={plot} index={i} selected={selected === i} />)}
    {spots.map(p => p.x === draft?.preview?.x && p.z === draft.preview.z ? null :
      <Spot key={p.x} plot={p} />)}
    {draft?.preview && <Building eruption={eruption} plot={draft.preview} index={draft.moving ?? plots.length} preview blocked={!!draft.problem} />}
  </>
}
