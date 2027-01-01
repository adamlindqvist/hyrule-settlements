import '../render/SurfaceMaterial'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { DoubleSide } from 'three'
import { glow } from '../render/glow'
import { wallFog } from './fortressFog'
import { melts, molten } from './VolcanicLand'
import type { westPassModel } from './westPassModel'

// Ganondorf's land, as far as it can be seen from Hyrule.
export function WestPass({ model }: { model: ReturnType<typeof westPassModel> }) {
  const time = useMemo(() => ({ value: 0 }), [])
  useFrame((_, dt) => { time.value += Math.min(dt, 0.1) })
  useEffect(() => () => { for (const g of Object.values(model)) g.dispose() }, [model])
  return <>
    <mesh geometry={model.stone} castShadow receiveShadow raycast={() => null}>
      <surfaceMaterial kind="natural" vertexColors flatShading side={DoubleSide} />
    </mesh>
    <mesh geometry={model.glow} raycast={() => null}>
      <meshBasicMaterial vertexColors color={glow.crystal} side={DoubleSide} />
    </mesh>
    <mesh geometry={model.peaks} raycast={() => null}>
      <surfaceMaterial kind="rock" vertexColors flatShading side={DoubleSide} onBeforeCompile={wallFog} />
    </mesh>
    <mesh geometry={model.malice} raycast={() => null}>
      <meshBasicMaterial side={DoubleSide} onBeforeCompile={shader => molten(shader, time, melts.malice)} customProgramCacheKey={() => 'malice'} />
    </mesh>
  </>
}
