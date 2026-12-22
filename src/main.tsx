import { Hud } from './Hud'
import { createRoot } from 'react-dom/client'
import { GameCanvas } from './GameCanvas'
import './style.css'

createRoot(document.getElementById('root')!).render(
  <>
    <GameCanvas />
    <Hud />
  </>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .catch(error => console.warn('Offline support unavailable', error))
}
