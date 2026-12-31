import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useThumbnails } from './build/thumbnails'
import type { Tool } from './build/planning'
import { CameraPanel } from './CameraPanel'
import { GameIcon } from './GameIcon'
import { HoldButton } from './HoldButton'
import { reset, visitFortress } from './input'
import { mapNames, maps, type MapId } from './maps'
import { travel, useGame, winsOf } from './store'
import { loadLatest, useUpdate } from './update'
import './menu.css'

const aspect = () => window.innerWidth / window.innerHeight

// One building from each world, drawn like the ones in the build menu.
const sights: Record<MapId, Tool> = {
  hyrule: 'castle', zora: 'villa', goron: 'chiefHall', desert: 'sunHall', rito: 'windHall',
}

function Place({ id, name, here, wins = 0, picture, onClick }: {
  id: string; name: string; here?: boolean; wins?: number; picture: ReactNode; onClick: () => void
}) {
  return (
    <button className="place" data-place={id} aria-current={here ? 'location' : undefined} onClick={onClick}>
      {here && <span className="here">Du är här</span>}
      <span className="sight">
        {picture}
        {wins > 0 && <span className="wins" aria-label={wins === 1 ? '1 seger' : `${wins} segrar`}>★ {wins}</span>}
      </span>
      <span className="plate">{name}</span>
    </button>
  )
}

// The worlds lie as they do around Hyrule Field, so the map agrees with the horizon.
function WorldMap({ close }: { close: () => void }) {
  const current = useGame(s => s.activeMap)
  const inFortress = useGame(s => s.inFortress)
  // The scene behind cannot win a raid without closing this first.
  const game = useGame.getState()
  const images = useThumbnails(s => s.images)
  return (
    <div className="world-map">
      <svg className="trails" viewBox="0 0 300 300" preserveAspectRatio="none" aria-hidden="true">
        <path d="M150 150 50 50M150 150 250 50M150 150H250M150 150 50 250M150 150H50" />
      </svg>
      {maps.map(id => (
        <Place key={id} id={id} name={mapNames[id]} here={id === current && !inFortress} wins={game[winsOf[id]]}
          picture={images[sights[id]] ? <img src={images[sights[id]]} alt="" draggable={false} /> : <GameIcon name="castle" />}
          onClick={() => {
            if (id === current) reset()
            else travel(id, aspect())
            close()
          }} />
      ))}
      <Place id="fortress" name="Ganondorf" here={inFortress}
        picture={<img src={import.meta.env.BASE_URL + 'ganondorf.png'} alt="" draggable={false} />}
        onClick={() => {
          visitFortress(aspect())
          close()
        }} />
    </div>
  )
}

const finger = 'M0 0v-13a3.4 3.4 0 0 1 6.8 0v8q9-1 8 6l-2 9H1L-5 2q1-4 5-2Z'
const gestures = {
  pan: <><path className="move" d="M12 24h40m-7-7 7 7-7 7M19 17l-7 7 7 7" /><path className="finger" transform="translate(29 47)" d={finger} /></>,
  pinch: <><path className="move" d="M26 38 10 54m0-11v11h11M38 26 54 10M43 10h11v11" /><circle className="finger" cx="26" cy="38" r="5" /><circle className="finger" cx="38" cy="26" r="5" /></>,
  turn: <><path className="move" d="M14 40a20 20 0 0 1 32-22m1-10v11H36M50 24a20 20 0 0 1-32 22M17 56V45h11" /><circle className="finger" cx="25" cy="38" r="5" /><circle className="finger" cx="39" cy="26" r="5" /></>,
}
function Gesture({ name }: { name: keyof typeof gestures }) {
  return <svg className="gesture" viewBox="0 0 64 64" aria-hidden="true">{gestures[name]}</svg>
}

function Guide() {
  const images = useThumbnails(s => s.images)
  const touch = matchMedia('(pointer:coarse)').matches
  const steps: [ReactNode, string, string][] = [
    [<GameIcon name="build" />, 'Bygg', 'Dra ut ett hus'],
    [<GameIcon name="hand" />, 'Flytta', 'Dra i huset'],
    [images.road ? <img src={images.road} alt="" draggable={false} /> : <GameIcon name="hand" />, 'Väg', touch ? 'Rita med fingret' : 'Rita med musen'],
    [<Gesture name="pan" />, 'Åk runt', 'Dra i marken'],
    [<Gesture name="pinch" />, 'Zooma', touch ? 'Nyp med två fingrar' : 'Rulla med hjulet'],
    [<Gesture name="turn" />, 'Snurra', touch ? 'Vrid med två fingrar' : 'Dra med höger knapp'],
  ]
  return (
    <ul className="guide">
      {steps.map(([picture, name, text]) => (
        <li key={name}>{picture}<b>{name}</b>{text}</li>
      ))}
    </ul>
  )
}

const building = [
  ['Placera', 'Dra ut en byggnad och släpp när den är grön.'],
  ['Justera', 'Dra en byggnad för att flytta den. Markera den för att rotera eller riva.'],
  ['Väg och mur', 'Dra fritt och bekräfta med ✓. Dra tillbaka längs linjen för att sudda. Ångra tar bort senaste draget.'],
  ['Vägbredd', 'Välj bredd innan du drar, eller markera en väg för att ändra den.'],
  ['Broar', 'Dra vägen från strand till strand. I Rito Village blir en väg mellan två klipphyllor en hängbro.'],
  ['Korsningar', 'Överlappande vägar bildar en gemensam yta. Tryck igen för att välja nästa väg.'],
  ['Port och torn', 'Dra ut en port eller ett vakttorn på muren.'],
  ['Vatten', 'Välj vatten eller mark, välj radie och dra. Bekräfta med ✓.'],
  ['Magnet', 'Med magneten på fäster hus, vägar och murar i varandra. Stäng av den för att placera helt fritt.'],
]
const desktop = [
  ['Panorera', 'Dra i marken eller använd W A S D'],
  ['Rotera', 'Dra i sidled med höger musknapp eller använd Q / E'],
  ['Luta', 'Dra uppåt eller nedåt med höger musknapp eller använd ↑ / ↓'],
  ['Zooma', 'Rulla med mushjulet'],
  ['Ångra', '⌘ Z eller Ctrl Z'],
  ['Hem', 'Tryck på R eller på huset'],
]
const touch = [
  ['Panorera', 'Dra med ett finger. Använd två fingrar när du ritar vatten, väg eller mur.'],
  ['Rotera', 'Vrid med två fingrar'],
  ['Luta', 'Dra fågelknappen uppåt eller nedåt'],
  ['Zooma', 'För ihop eller isär två fingrar'],
  ['Hem', 'Tryck på huset'],
]

function Parents({ startOver }: { startOver: () => void }) {
  const snap = useGame(s => s.snap)
  const toggleSnap = useGame(s => s.toggleSnap)
  return (
    <div className="parents">
      <button className="switch" role="switch" aria-checked={snap} onClick={toggleSnap}>
        <span>Magnet<small>Hus, vägar och murar fäster i varandra</small></span><i aria-hidden="true" />
      </button>
      <details name="parents"><summary>Kamera</summary><CameraPanel /></details>
      <details name="parents">
        <summary>Alla kontroller</summary>
        <dl>
          {[...(matchMedia('(pointer:coarse)').matches ? touch : desktop), ...building].map(([name, value]) => (
            <div key={name}><dt>{name}</dt><dd>{value}</dd></div>
          ))}
        </dl>
      </details>
      <button className="start-over" onClick={startOver}>Börja om från början…</button>
    </div>
  )
}

const titles = { map: 'Vart vill du åka?', guide: 'Så gör man', parents: 'För föräldrar', reset: 'Börja om från början?' }

export function Menu() {
  const show = useGame(s => s.showHelp)
  const resetWorld = useGame(s => s.resetWorld)
  const update = useUpdate(s => s.available)
  const ref = useRef<HTMLDialogElement>(null)
  const [page, setPage] = useState<keyof typeof titles>('map')
  const close = () => show(false)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog ref={ref} className="menu" data-page={page} aria-labelledby="menu-title" onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}>
      <div className="sheet">
        <div className="menu-head">
          {page !== 'map' && (
            <button className="back" aria-label="Tillbaka" onClick={() => setPage(page === 'reset' ? 'parents' : 'map')}>
              <svg viewBox="0 0 30 30" aria-hidden="true"><path d="M18 6l-9 9 9 9" /></svg>
            </button>
          )}
          <h2 id="menu-title">{titles[page]}</h2>
          <button className="close" aria-label="Stäng" onClick={close}>
            <svg viewBox="0 0 30 30" aria-hidden="true"><path d="M7 7l16 16M23 7 7 23" /></svg>
          </button>
        </div>
        {page === 'map' ? <>
          <WorldMap close={close} />
          <div className="menu-foot">
            <button className="jewel" onClick={() => setPage('guide')}><GameIcon name="hand" />Så gör man</button>
            {update && (
              <button className="jewel update" onClick={() => {
                loadLatest()
                // Reveals the warning in the toolbar if the game could not be saved.
                close()
              }}><GameIcon name="update" />Ladda senaste versionen</button>
            )}
            <button className="for-parents" onClick={() => setPage('parents')}>För föräldrar</button>
          </div>
        </> : page === 'guide' ? <Guide />
          : page === 'parents' ? <Parents startOver={() => setPage('reset')} />
          : <>
            <p>Alla fem världar börjar om. Allt som är byggt och alla segrar försvinner, och det går inte att ångra.</p>
            <div className="choices">
              <button className="jewel" onClick={() => setPage('parents')}>Avbryt</button>
              <HoldButton onHold={resetWorld}>Håll in för att börja om</HoldButton>
            </div>
          </>}
      </div>
    </dialog>
  )
}
