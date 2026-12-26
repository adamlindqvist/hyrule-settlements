import { Hud } from './Hud'
import { createRoot } from 'react-dom/client'
import { GameCanvas } from './GameCanvas'
import { loadSurfaceMaps } from './render/surfaceMaps'
import { mounted, nextPaint, showProgress } from './splash'
import { prepareWorld } from './world/prepare'
import './style.css'

// Downloading fills the first tenth of the bar, building and mounting
// the world half, and preparing the graphics the rest. PostProcessing takes over from here.
async function start() {
  const surfaces = loadSurfaceMaps()
  const prepared = await prepareWorld((progress) => {
    showProgress(0.1 + 0.2 * progress, 350)
    return nextPaint()
  })
  await surfaces
  // Mounting the scene blocks for longest, so let the bar glide through it.
  showProgress(mounted, 1800)
  await nextPaint()
  createRoot(document.getElementById('root')!).render(
    <>
      <GameCanvas prepared={prepared} />
      <Hud />
    </>,
  )
}
start()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .catch(error => console.warn('Offline support unavailable', error))
}
