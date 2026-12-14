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
