import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, type Group, type BufferGeometry } from 'three'
import { useGame } from '../store'
import { Batch, tau } from '../world/geometry'
import { deckHeight, deckRadius, zoraCatalog, radial, type ZoraPlot } from './zoraPlots'
import { platform, zoraBuilding } from './zoraModels'

function fishModel() {
  const b = new Batch()
  b.column(0, -0.1, 0, 0.1, 0.2, 0.15, 6, '#f76c21', 0, 0.16)
  b.column(0, 0.05, 0.16, 0.2, 0, 0.16, 6, '#ffb137', 0, -0.16)
  b.tri([0, 0.1, -0.06], [-0.19, 0.07, -0.35], [0.19, 0.07, -0.35], '#ff8840')
  b.box(0, 0.165, 0.13, 0.1, 0.06, 0.08, '#fff0cb')
  return b.geometry()
}

function Fish({ geometry }: { geometry: BufferGeometry }) {
  const shoal = useRef<Group>(null!)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    shoal.current.children.forEach((fish, i) => {
      const a = i * tau / 5 + t * (i % 2 ? 0.78 : -0.57)
      const r = i % 2 ? 1.16 : 1.82
      fish.position.set(Math.sin(a) * r, 0.81 + Math.sin(t * 3 + i) * 0.045, Math.cos(a) * r * 0.69 + 0.61)
      fish.rotation.y = a + (i % 2 ? 1 : -1) * Math.PI / 2 + Math.sin(6 * t + i) * 0.16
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

function LakeBuilding({ plot, preview, selected, blocked }: {
  plot: ZoraPlot; preview?: boolean; selected?: boolean; blocked?: boolean
}) {
  const { x, z, radius, facing } = radial(plot)
  const deck = useMemo(() => platform(radius), [radius])
  const building = useMemo(() => zoraBuilding(plot.kind), [plot.kind])
  const fish = useMemo(() => plot.kind === 'fishPool' ? fishModel() : null, [plot.kind])
  useEffect(() => () => deck.dispose(), [deck])
  useEffect(() => () => building.dispose(), [building])
  useEffect(() => () => fish?.dispose(), [fish])
  const data = preview ? {} : { zoraSite: plot.id }
  const tint = preview ? blocked ? '#9a1209' : '#085536' : '#000000'
  return (
    <group position={[x, deckHeight, z]} rotation-y={facing}>
      <mesh geometry={deck} userData={data} receiveShadow castShadow={!preview}>
        <meshLambertMaterial vertexColors side={DoubleSide} emissive={tint} />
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
          <meshLambertMaterial vertexColors side={DoubleSide} emissive={tint} />
        </mesh>
        {fish && <Fish geometry={fish} />}
      </group>
    </group>
  )
}

export function ZoraPlatforms() {
  const plots = useGame(s => s.world.zoraPlots)
  const selected = useGame(s => s.action.mode === 'explore' && s.action.zora)
  const lake = useGame(s => s.action.mode === 'zora' ? s.action : undefined)
  const short = useGame(s => s.action.mode === 'zora' && !s.action.moving && s.gameMode === 'resources' &&
    zoraCatalog[s.action.kind].wood > (s.world.forestry?.wood ?? 0))
  return (
    <>
      {plots?.map(plot => plot.id !== lake?.moving &&
        <LakeBuilding key={plot.id} plot={plot} selected={selected === plot.id} />)}
      {lake?.preview && <LakeBuilding plot={lake.preview} preview blocked={!!lake.problem || short} />}
    </>
  )
}
