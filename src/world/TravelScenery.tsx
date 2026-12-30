import { useEffect } from 'react'
import { DoubleSide } from 'three'
import { travelHaze } from './farHaze'
import type { Miniature } from './miniatureModels'

// At this distance the white water and lava read as ribbons of colour.
// Leave the animated surface detail and bloom to the playable maps.
export function TravelScenery({ parts }: { parts: Miniature[] }) {
  useEffect(() => () => {
    for (const { geometry } of parts) geometry.dispose()
  }, [parts])
  return <>{parts.map(({ material, geometry }, i) => (
    <mesh key={i} geometry={geometry} raycast={() => null}>
      {material === 'meadow' ?
        <meshLambertMaterial vertexColors side={DoubleSide} /> :
      material === 'land' ?
        <meshLambertMaterial vertexColors side={DoubleSide} onBeforeCompile={travelHaze} /> :
        <meshBasicMaterial
          vertexColors={material !== 'falls'}
          color={material === 'falls' ? '#a4ebf9' : '#ffffff'}
          side={DoubleSide} onBeforeCompile={travelHaze}
        />}
    </mesh>
  ))}</>
}
