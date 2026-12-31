import { connectStorage } from './store'
import { createRoot } from 'react-dom/client'
import { GameCanvas } from './GameCanvas'
import { loadSurfaceMaps } from './render/surfaceMaps'
import { showProgress } from './splash'
import { watchForUpdates } from './update'
import './style.css'

// Downloading fills the first tenth of the bar, building and mounting
// the world half, and preparing the graphics the rest. PostProcessing takes over from here.
async function start() {
  const disconnect = connectStorage()
  import.meta.hot?.dispose(disconnect)
  showProgress(0.24, 450)
  await loadSurfaceMaps()
  createRoot(document.getElementById('root')!).render(<GameCanvas />)
}
start()

if (import.meta.env.PROD) watchForUpdates()
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .catch(error => console.warn('Offline support unavailable', error))
}
