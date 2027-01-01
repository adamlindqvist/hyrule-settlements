import { Menu } from './Menu'
import { Toolbar } from './build/Toolbar'
import { itemName } from './build/planning'
import { useRef } from 'react'
import { followSpell, orbit, reset, toggleOverhead, visitVolcano, zoom } from './input'
import { mapNames, type MapId } from './maps'
import { travel, useGame } from './store'
import { Powers } from './Powers'
import { RaidPanel } from './RaidPanel'
import { GameIcon } from './GameIcon'
import { useUpdate } from './update'
import { degree } from './view'

// A tap looks straight down and back again. A drag tilts by hand, which two
// fingers cannot do while they pan during drawing.
function TiltButton() {
  const drag = useRef<{ id: number; y: number; moved: boolean } | null>(null)
  const dragged = useRef(false)
  return (
    <button
      className="tilt jewel"
      aria-label="Se uppifrån eller från sidan"
      title="Se uppifrån eller från sidan. Dra uppåt eller nedåt för att luta."
      onPointerDown={(e) => {
        dragged.current = false
        if (e.button !== 0 || !e.isPrimary) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { id: e.pointerId, y: e.clientY, moved: false }
      }}
      onPointerMove={(e) => {
        const p = drag.current
        if (!p || p.id !== e.pointerId) return
        const dy = p.y - e.clientY
        if (!p.moved && Math.abs(dy) < 6) return
        p.moved = dragged.current = true
        p.y = e.clientY
        orbit(0, dy * degree * 0.4)
      }}
      onLostPointerCapture={() => { drag.current = null }}
      onClick={() => {
        if (!dragged.current) toggleOverhead()
        dragged.current = false
      }}
    >
      <GameIcon name="bird" />
    </button>
  )
}

// The way home, with a needle on the rim that keeps pointing north.
function HomeButton() {
  return (
    <button className="home jewel" title="Hem (R)" aria-label="Tillbaka hem" onClick={reset}>
      <svg viewBox="-50 -50 100 100" aria-hidden="true">
        <g id="compass-ring">
          <path d="M0-49 9-33Q0-37-9-33Z" fill="#ff7152" stroke="#46261c" strokeWidth="2" />
        </g>
        <g stroke="#46261c" strokeWidth="3" strokeLinejoin="round">
          <path fill="#fff1be" d="M-16-2h32v23h-32z" />
          <path fill="#ee5540" d="M-25 0 0-23 25 0l-6 6L0-11-19 6Z" />
          <path fill="#92502a" d="M-5 21V7H5v14" />
        </g>
      </svg>
    </button>
  )
}

function VolcanoNotice() {
  const goron = useGame(s => s.activeMap === 'goron')
  const stage = useGame(s => s.eruption)
  const start = useGame(s => s.startEruption)
  const visiting = useGame(s => s.inFortress)
  const idle = useGame(s => s.action.mode === 'explore' && !s.selection)
  // The new landscape has its own volcano, which only smokes so far.
  if (!idle || goron) return null
  if (stage && stage !== 'fade') return (
    <button className="volcano-notice jewel" onClick={() => (stage === 'cast' ? followSpell : visitVolcano)(window.innerWidth / window.innerHeight)}>
      <span className="raid-portrait"><img src={import.meta.env.BASE_URL + 'ganondorf.png'} alt="" /></span>
      {stage === 'erupt' ? 'Vulkanen har utbrott!' : 'Ganondorf väcker vulkanen!'}
      <small>Titta</small>
    </button>
  )
  if (stage || !visiting) return null
  return (
    <button className="volcano-notice volcano-start jewel" disabled={!start} onClick={() => {
      if (start?.()) followSpell(window.innerWidth / window.innerHeight)
    }}>
      <GameIcon name="volcano" />Väck vulkanen!
    </button>
  )
}

function go(map: MapId) {
  travel(map, window.innerWidth / window.innerHeight)
}

const mapIcons = { hyrule: 'castle', goron: 'volcano', zora: 'brush', desert: 'sun', rito: 'snow', shadow: 'magic' } as const

function TravelArrows() {
  const map = useGame(s => s.activeMap)
  const idle = useGame(s => (!s.raidStatus || s.raidStatus.phase === 'quiet') && !s.help && !s.paletteOpen && !s.selection && !s.aimPower && !s.choosingRaid &&
    s.action.mode === 'explore')
  if (!idle) return null
  const destinations: MapId[] = map === 'hyrule' ? ['goron', 'zora', 'desert', 'rito', 'shadow'] : ['hyrule']
  return <div role="group" aria-label="Res mellan kartor">
    {destinations.map(id => (
      <button key={id} id={`travel-${id}`} className="travel jewel" aria-label={`Åk till ${mapNames[id]}`} onClick={() => go(id)}>
        <GameIcon name={mapIcons[id]} />
        {mapNames[id]}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7" /></svg>
      </button>
    ))}
  </div>
}

function MapButton() {
  const show = useGame(s => s.showHelp)
  const place = mapNames[useGame(s => s.activeMap)]
  const update = useUpdate(s => s.available)
  return (
    <button className="map-button jewel" aria-label={`Karta. Du är i ${place}.${update ? ' Det finns en ny version.' : ''}`} title="Karta och meny" onClick={() => show(true)}>
      <GameIcon name="map" /><span>{place}</span>{update && <i className="news" />}
    </button>
  )
}

export function Hud() {
  const help = useGame((s) => s.help)
  const selectionName = useGame(({ selection, action }) => {
    if (!selection) return ''
    if (selection.kind === 'road' && action.mode === 'resize')
      return itemName({ ...selection, width: action.width })
    return itemName(selection)
  })
  const map = useGame(s => s.activeMap)
  const magic = useGame(s => s.raidStatus?.phase === 'battle' && !s.paletteOpen && !s.selection &&
    s.activeMap === 'hyrule' && s.action.mode === 'explore')
  const editing = useGame((s) => s.action.mode !== 'explore')
  return (
    <>
      <div className="orientation">
        <TiltButton />
        <HomeButton />
      </div>
      <TravelArrows />
      {(map === 'hyrule' || map === 'goron') && <VolcanoNotice />}
      <RaidPanel />
      {magic && <Powers />}
      <Toolbar />
      {!editing && (
        <>
          <MapButton />
          <nav aria-label="Kamera">
            <div className="zoom jewel">
              <button title="Zooma ut" aria-label="Zooma ut" onClick={() => zoom(1.25)}>
                <svg viewBox="0 0 28 28">
                  <path d="M4 14h20" />
                </svg>
              </button>
              <i />
              <button title="Zooma in" aria-label="Zooma in" onClick={() => zoom(0.8)}>
                <svg viewBox="0 0 28 28">
                  <path d="M4 14h20M14 4v20" />
                </svg>
              </button>
            </div>
          </nav>
        </>
      )}
      {selectionName && (
        <div id="selection" role="status">
          {selectionName}
        </div>
      )}
      {help && <Menu />}
    </>
  )
}
