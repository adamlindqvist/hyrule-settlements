import {
  Box3,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  OrthographicCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderTarget,
  type BufferGeometry,
  type WebGLRenderer,
} from 'three'
import { tools, type Tool } from './planning'
import { create } from 'zustand'

export const useThumbnails = create<{ images: Partial<Record<Tool, string>> }>(() => ({ images: {} }))

// Render the catalog once through the game's renderer. No extra WebGL contexts
// or network assets are needed and the thumbnails track future model edits.
export function renderCatalog(gl: WebGLRenderer, models: Record<Tool, BufferGeometry>) {
  const scene = new Scene()
  const sun = new DirectionalLight('#fff0cb', 2.52)
  sun.position.set(-5, 9, 6)
  scene.add(sun, new HemisphereLight('#fff9ec', '#f3dbe0', 1.93))
  const size = 256
  const buffer = new WebGLRenderTarget(size, size, { samples: 0 })
  buffer.texture.colorSpace = SRGBColorSpace
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 80)
  const mat = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const pixels = new Uint8Array(size * size * 4)
  const alpha = gl.getClearAlpha()
  const prev = gl.getRenderTarget()
  const images: Partial<Record<Tool, string>> = {}
  try {
    gl.setClearAlpha(0)

    for (const kind of tools) {
      const mesh = new Mesh(models[kind].clone(), mat)
      scene.add(mesh)
      camera.position.set(-12, kind === 'road' ? 27 : kind === 'farm' ? 16 : 10, 21)
      camera.lookAt(0, 0, 0)
      camera.updateMatrixWorld()
      const box = new Box3()
      const vertex = new Vector3()
      const positions = mesh.geometry.getAttribute('position')
      for (let i = 0; i < positions.count; i++) {
        vertex.fromBufferAttribute(positions, i)
        vertex.y = Math.max(-0.08, vertex.y)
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
