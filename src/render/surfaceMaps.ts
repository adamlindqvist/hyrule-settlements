import {
  DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType,
} from 'three'
import { buildSurfaceData, kinds, size } from './surfaceData'

export const surfaceMaps = new DataArrayTexture(null, size, size, kinds.length)
surfaceMaps.format = RGBAFormat
surfaceMaps.type = UnsignedByteType
surfaceMaps.wrapS = surfaceMaps.wrapT = RepeatWrapping
surfaceMaps.magFilter = LinearFilter
surfaceMaps.minFilter = LinearMipmapLinearFilter
surfaceMaps.generateMipmaps = true
surfaceMaps.anisotropy = 4

// Fill the texture from a worker while the main thread builds the landscape.
export async function loadSurfaceMaps() {
  const data = await new Promise<Uint8Array>((resolve) => {
    // Without a worker the game still starts, only slower.
    const fallback = () => resolve(buildSurfaceData())
    try {
      const worker = new Worker(new URL('./surfaceWorker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }) => {
        worker.terminate()
        resolve(data)
      }
      worker.onerror = fallback
    } catch {
      fallback()
    }
  })
  surfaceMaps.image.data = data
  surfaceMaps.needsUpdate = true
}
