import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { boatGeometry } from '../build/models'
import { gem } from '../build/zoraModels'
import { useGame } from '../store'
import { Batch, type Point } from '../world/geometry'
import { createFleetMeshes } from './FishingBoats'
import { fishers } from './lakeTraffic'
import { sample } from './routines'
import { residents } from './zoraFigures'

// A slim pearl hull with a scalloped prow, sized for the village's fishing rod.
function skiff() {
  const b = new Batch()
  const ribs = [[-1.35, 0.42, 0.5], [-0.8, 0.62, 0.36], [0, 0.7, 0.32], [0.8, 0.58, 0.38], [1.35, 0.3, 0.56], [1.72, 0.03, 0.82]]
  for (let i = 1; i < ribs.length; i++) for (const s of [-1, 1]) {
    const p = (k: number, inner: number): Point => [s * (ribs[k][1] - inner), ribs[k][2], ribs[k][0]]
    const keel = (k: number, y: number): Point => [s * ribs[k][1] * 0.45, y, ribs[k][0]]
    b.quad(keel(i - 1, -0.16), p(i - 1, 0), p(i, 0), keel(i, -0.16), '#2473bd')
    b.quad(p(i - 1, 0), p(i - 1, 0.09), p(i, Math.min(0.09, ribs[i][1])), p(i, 0), '#ffbf4c')
    b.quad(p(i - 1, 0.09), keel(i - 1, 0.1), keel(i, 0.1), p(i, Math.min(0.09, ribs[i][1])), '#b2e7fa')
  }
  for (let i = 1; i < ribs.length - 1; i++) {
    const [z, w] = ribs[i - 1], [v, u] = ribs[i]
    b.quad([-w * 0.45, 0.1, z], [w * 0.45, 0.1, z], [u * 0.45, 0.1, v], [-u * 0.45, 0.1, v], '#e5f6ea')
  }
  b.box(0, 0.17, -1.35, 0.84, 0.66, 0.08, '#2473bd')
  b.box(0, 0.3, -0.55, 1.12, 0.07, 0.34, '#e69e4f')
  b.box(0, 0.3, 0.55, 1.08, 0.07, 0.26, '#e69e4f')
  gem(b, 0, 0.74, 1.68, 0.09, '#47eee2')
  // Two of the day's catch lie between the thwarts.
  for (const [x, color] of [[-0.17, '#ff8f62'], [0.16, '#6fd8f0']] as const) {
    b.column(x, 0.16, -0.12, 0.05, 0.1, 0.1, 6, color, 0, 0.18)
    b.column(x, 0.16, 0.16, 0.1, 0.03, 0.1, 6, color, 0, 0.2)
  }
  return b.geometry()
}

function crew() {
  const { hull, tackle } = boatGeometry()
  hull.dispose()
  const { body, distant, arm, leg, trail } = residents()
  leg.dispose()
  trail.dispose()
  return { hull: skiff(), tackle, body, far: distant, arm }
}

// Rowed out from every boat house. World coordinates, like the warriors.
export function LakeFishers() {
  const plots = useGame(s => s.world.zoraPlots), spans = useGame(s => s.world.zoraSpans)
  const moving = useGame(s => s.action.mode === 'zora' ? s.action.moving : undefined)
  const boats = useMemo(() => fishers(plots, spans), [plots, spans])
  const capacity = 2 ** Math.ceil(Math.log2(Math.max(4, boats.length)))
  const cast = useMemo(() => createFleetMeshes(capacity, crew()), [capacity])
  useEffect(() => () => cast.dispose(), [cast])
  useFrame(({ clock, camera, size }, dt) => {
    cast.lod.setView(camera.projectionMatrix, camera.matrixWorldInverse, size.height, dt)
    const t = clock.elapsedTime
    for (const mesh of cast.meshes) mesh.count = 0
    boats.forEach((boat, i) => {
      if (boat.owner !== moving) cast.draw(sample(boat, t), t, i, boat)
    })
    for (const mesh of cast.meshes) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    }
  })
  return cast.meshes.map(mesh => <primitive key={mesh.uuid} object={mesh} />)
}
