import '../render/SurfaceMaterial'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Color, DoubleSide, Object3D, type BufferGeometry, type InstancedMesh } from 'three'
import { glow } from '../render/glow'
import type { Feature } from './field'

export type Plant = { x: number; z: number; kind: string; size: number; turn: number; tint: number; feature: Feature }
export function Stand({ landHeight, list, geometry, light, tint, gone, selected }: {
  landHeight: (x: number, z: number) => number; list: Plant[]; geometry: BufferGeometry; light?: BufferGeometry; tint: string[]; gone: Set<number>; selected?: number
}) {
  const mesh = useRef<InstancedMesh>(null!), shine = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const o = new Object3D(), paint = new Color()
    for (const [i, g] of list.entries()) {
      const stone = g.kind === 'boulder' || g.kind === 'rock'
      o.position.set(g.x, landHeight(g.x, g.z) - 0.1 * g.size, g.z)
      o.rotation.set(stone ? (g.tint - 0.5) * 0.6 : 0, g.turn, stone ? (0.5 - g.tint) * 0.5 : g.kind === 'glass' ? (g.tint - 0.5) * 0.3 : 0)
      if (gone.has(g.feature.id)) o.scale.setScalar(0)
      else o.scale.set(g.size, g.size * (stone ? 1 : 0.84 + 0.32 * g.tint), g.size)
      o.updateMatrix()
      mesh.current.setMatrixAt(i, o.matrix)
      mesh.current.setColorAt(i, paint.set(g.feature.id === selected ? '#ffb43c' : tint[Math.floor(g.tint * tint.length)]))
      shine.current?.setMatrixAt(i, o.matrix)
    }
    for (const m of [mesh.current, shine.current]) if (m) {
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
    }
    mesh.current.instanceColor!.needsUpdate = true
  }, [landHeight, list, tint, gone, selected])
  const features = useMemo(() => list.map(g => g.feature), [list])
  useEffect(() => () => { geometry.dispose(); light?.dispose() }, [geometry, light])
  return <>
    <instancedMesh ref={mesh} args={[geometry, undefined, list.length]} userData={{ features }} castShadow receiveShadow>
      <surfaceMaterial kind="natural" vertexColors flatShading side={DoubleSide} />
    </instancedMesh>
    {light && <instancedMesh ref={shine} args={[light, undefined, list.length]} userData={{ features }}>
      <meshBasicMaterial vertexColors color={glow.crystal} side={DoubleSide} />
    </instancedMesh>}
  </>
}
