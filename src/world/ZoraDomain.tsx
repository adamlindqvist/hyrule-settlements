import { glow } from '../render/glow'
import '../render/SurfaceMaterial'
import { ZoraLife } from '../life/ZoraLife'
import { useEffect } from 'react'
import { DoubleSide } from 'three'
import { zora } from './field'
import type { zoraModel } from './zoraModel'

// The palace on the horizon, with the stone crossing that leads there from Hyrule Field.
export function ZoraDomain({ model }: { model: ReturnType<typeof zoraModel> }) {
  useEffect(() => () => {
    for (const part of Object.values(model)) part.dispose()
  }, [model])
  return (
    <group position={[zora.x, 0, zora.z]} rotation-y={-Math.PI / 2}>
      <ZoraLife />
      <mesh position={[0, 0, -22]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[62, 64]} />
        <surfaceMaterial kind="water" color="#24aec9" />
      </mesh>
      <mesh geometry={model.city} castShadow receiveShadow>
        <surfaceMaterial polish={0.55} vertexColors side={DoubleSide} />
      </mesh>
      <mesh geometry={model.lights}>
        <meshBasicMaterial vertexColors color={glow.crystal} side={DoubleSide} />
      </mesh>
    </group>
  )
}
