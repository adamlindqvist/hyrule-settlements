import { hinoxHead } from '../life/hinox'
import { giantPortrait } from '../life/stoneGiant'
import { desertPeople } from '../life/desertFigures'
import { figure } from '../life/figures'
import { goronFigures } from '../life/goronFigures'
import { residents } from '../life/zoraFigures'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { trollHead } from '../life/trollModels'
import { raiderTypes, portraitKinds } from '../life/waves'
import { SurfaceMaterial } from '../render/SurfaceMaterial'
import { fortGate, fortTower, fortWall } from './goronFort'
import { goronStructure } from './goronModels'
import { snowGate, snowTower, snowWall } from './ritoModels'
import { sunGate, sunTower, sunWall } from './desertFort'
import { shadowGate, shadowTower, shadowWall } from './shadowFort'
import { pearlGate, pearlTower, pearlWall } from './zoraFort'
import { modelGeometry } from './models'
import {
  Box3,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  Mesh,
  OrthographicCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderTarget,
  type BufferGeometry,
  type WebGLRenderer,
} from 'three'
import { pearlBridge } from './zoraBridge'
import { goronModels, isGoronModel, zoraKinds, desertKinds, ritoKinds, shadowKinds, tools, type Tool } from './planning'
import { Batch } from '../world/geometry'
import { create } from 'zustand'

// Walls, towers and gates have pictures of their own on each map.
const sampleWall = { id: '', kind: 'wall' as const, x: 0, z: 0, rotation: 0, length: 4.4 }
const fortModels = {
  'rito-wall': () => snowWall(sampleWall), 'rito-tower': snowTower, 'rito-gate': snowGate,
  'goron-wall': () => fortWall(sampleWall, true), 'goron-tower': () => fortTower(true), 'goron-gate': () => fortGate(true),
  'desert-wall': () => sunWall(sampleWall, true), 'desert-tower': () => sunTower(true), 'desert-gate': () => sunGate(true),
  'shadow-wall': () => shadowWall(sampleWall, true), 'shadow-tower': () => shadowTower(true), 'shadow-gate': () => shadowGate(true),
  'zora-wall': () => pearlWall(sampleWall, true, () => 0, () => false),
  'zora-tower': () => pearlTower(false, true), 'zora-gate': () => pearlGate(false, true),
}
type Fort = keyof typeof fortModels
const forts = Object.keys(fortModels) as Fort[]
type Thumbnails = Partial<Record<typeof portraitKinds[number] | keyof typeof heroModels | Tool | 'water' | 'zora-road' | Fort, string>>
export const useThumbnails = create<{ images: Thumbnails }>(() => ({ images: {} }))

function pond() {
  const b = new Batch()
  b.column(0, 0, 0, 1.48, 1.55, 0.19, 12, '#a86939')
  b.column(0, 0.19, 0, 1.55, 1.48, 0.12, 12, '#82af35')
  b.column(0, 0.31, 0, 1.34, 1.3, 0.03, 12, '#56d5c9')
  b.column(0.06, 0.34, 0.08, 1.08, 1.05, 0.02, 11, '#148ac8')
  for (const [x, z, width] of [[-0.42, 0.18, 0.68], [0.18, 0.63, 0.42], [0.52, -0.22, 0.55]])
    b.box(x, 0.38, z, width, 0.02, 0.09, '#c6ffff', 0, -0.52)
  for (const [x, z, h] of [[-0.9, -0.79, 0.7], [-0.69, -1.02, 0.92], [-0.47, -1.1, 0.54]]) {
    b.column(x, 0.3, z, 0.045, 0.03, h, 5, '#689229')
    b.column(x, h + 0.1, z, 0.085, 0.07, 0.32, 6, '#b05822')
  }
  b.column(1.09, 0.3, 0.69, 0.31, 0.19, 0.32, 6, '#9e9886')
  b.column(0.8, 0.3, 0.99, 0.21, 0.12, 0.18, 5, '#cec6aa')
  return b.geometry()
}

// Those who attack Ganondorf's town are the soldiers of the other maps.
const heroModels = {
  knight: () => figure('knight'), captain: () => figure('royalGuard'), link: () => figure('link'),
  gerudo: () => desertPeople('guard').body, zora: () => residents(true).body,
  goron: () => { const { body, guard } = goronFigures(); return mergeGeometries([body, guard]) },
}
const heroNames = Object.keys(heroModels) as (keyof typeof heroModels)[]

// A short stretch of a bridge in Zora.
function bridge() {
  const b = new Batch()
  pearlBridge(b, Array.from({ length: 25 }, (_, i) => {
    const x = i * 0.5 - 6, z = 1.5 * Math.sin(i / 4), turn = Math.atan(0.75 * Math.cos(i / 4))
    return { x, z, nx: -Math.sin(turn), nz: Math.cos(turn), deck: 1.7, radius: 1.51 }
  }), 0, 24)
  return b.geometry()
}

// Render the catalog once through the game's renderer. No extra WebGL contexts
// or network assets are needed and the thumbnails track future model edits.
// The towns have no village models. A game that opens there draws only their own,
// and the castle that marks Hyrule Field on the map.
export function renderCatalog(gl: WebGLRenderer, models?: Record<Tool, BufferGeometry>) {
  const scene = new Scene()
  const sun = new DirectionalLight('#fff0cb', 2.52)
  sun.position.set(-5, 9, 6)
  scene.add(sun, new HemisphereLight('#fff9ec', '#f3dbe0', 1.93))
  const size = 256
  const buffer = new WebGLRenderTarget(size, size, { samples: 0 })
  buffer.texture.colorSpace = SRGBColorSpace
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 80)
  const mat = new SurfaceMaterial({ vertexColors: true, side: DoubleSide })
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const pixels = new Uint8Array(size * size * 4)
  const alpha = gl.getClearAlpha()
  const prev = gl.getRenderTarget()
  const images: Thumbnails = {}
  try {
    gl.setClearAlpha(0)

    const towns = [...zoraKinds, 'zora-road' as const, 'rail' as const, ...goronModels, ...desertKinds, ...ritoKinds, ...shadowKinds, ...forts]
    for (const kind of models ? [...tools, 'water', ...towns, ...portraitKinds, ...heroNames] as const : [...towns, 'road' as const, 'castle' as const, ...portraitKinds, ...heroNames]) {
      const troll = portraitKinds.find(t => t === kind)
      const hero = heroNames.find(h => h === kind)
      const geometry = hero ? heroModels[hero]() : troll === 'stone' ? giantPortrait() : troll === 'hinox' ? hinoxHead()
        : troll ? trollHead(raiderTypes[troll].variant!)
        : kind === 'water' ? pond() : kind === 'zora-road' ? bridge() : isGoronModel(kind) ? goronStructure(kind).shell : Object.hasOwn(fortModels, kind) ? fortModels[kind as Fort]().shell : kind === 'rail' || (kind === 'road' && !models) ? modelGeometry(kind) : models && Object.hasOwn(models, kind)
        ? models[kind as Tool].clone() : modelGeometry(kind as Tool)
      const mesh = new Mesh(geometry, mat)
      scene.add(mesh)
      if (troll) camera.position.set(troll === 'runner' || troll === 'brute' ? -23 : -4, 2, 21)
      else if (hero) camera.position.set(-6, 3, 21)
      else camera.position.set(-12, kind === 'road' || kind === 'rail' || kind === 'water' || kind === 'zora-road' ? 27 : kind === 'farm' || kind === 'fishPool' || kind === 'camelYard' || kind === 'boarPen' || kind === 'gloomGarden' ? 16 : 10, 21)
      camera.lookAt(0, 0, 0)
      camera.updateMatrixWorld()
      const box = new Box3()
      const vertex = new Vector3()
      const positions = mesh.geometry.getAttribute('position')
      for (let i = 0; i < positions.count; i++) {
        vertex.fromBufferAttribute(positions, i)
        if (!troll && !hero) vertex.y = Math.max(-0.08, vertex.y)
        positions.setY(i, vertex.y)
        box.expandByPoint(vertex.applyMatrix4(camera.matrixWorldInverse))
      }
      const center = box.getCenter(vertex)
      const width = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) * 0.531
      camera.left = center.x - width
      camera.right = center.x + width
      camera.top = center.y + width
      camera.bottom = center.y - width
      camera.updateProjectionMatrix()
      gl.setRenderTarget(buffer)
      gl.render(scene, camera)
      gl.setRenderTarget(prev)
      gl.readRenderTargetPixels(buffer, 0, 0, size, size, pixels)
      const frame = ctx.createImageData(size, size)
      for (let row = 0; row < size; row++)
        frame.data.set(
          pixels.subarray(row * size * 4, (row + 1) * size * 4),
          (size - row - 1) * size * 4,
        )
      ctx.putImageData(frame, 0, 0)
      images[kind] = canvas.toDataURL()
      scene.remove(mesh)
      mesh.geometry.dispose()
    }
    useThumbnails.setState({ images })
  } finally {
    gl.setClearAlpha(alpha)
    gl.setRenderTarget(prev)
    buffer.dispose()
    mat.dispose()
  }
}
