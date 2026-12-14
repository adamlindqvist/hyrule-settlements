import { CameraPanel } from './CameraPanel'
import { Toolbar } from './build/Toolbar'
import { itemName } from './build/planning'
import { useEffect, useRef, useState } from 'react'
import { reset, target, zoom } from './input'
import { useGame } from './store'

function Compass() {
  return (
    <button
      aria-label="Vänd kameran mot norr"
      className="compass"
      title="Vänd kameran mot norr"
      onClick={() => (target.heading = Math.round(target.heading / (2 * Math.PI)) * Math.PI * 2)}
    >
      <svg viewBox="-54 -54 108 108" aria-hidden="true">
        <circle r="46" fill="#123432" fillOpacity=".87" stroke="#ffe6a4" strokeWidth="2" />
        <circle r="42.5" stroke="#daba79" fill="none" strokeWidth=".8" />
        <g id="compass-ring">
          {Array.from({ length: 48 }, (_, i) => (
            <path
              key={i}
              transform={'rotate(' + i * 7.5 + ')'}
              d={i % 6 === 0 ? 'M0 -43l2 5h-4z' : 'M-.5 -42h1v3h-1z'}
              fill="#efd993"
            />
          ))}
          <g fill="#fff4cc" fontWeight="600" fontSize="13" textAnchor="middle">
            <text y="-25">N</text>
            <text x="30" y="4">
              Ö
            </text>
            <text y="34">S</text>
            <text x="-30" y="4">
              V
            </text>
          </g>
          <path d="M0-19 4-4 21 0 4 4 0 19-4 4-21 0-4-4Z" fill="#d2b778" />
          <path d="m0-23 7 23-7 22-7-22Z" fill="#fff1bb" stroke="#182d30" strokeWidth="1.25" />
          <path d="M0-23 7 0H-7Z" fill="#ff7152" />
          <path d="M0-23 7 0H0Z" fill="#d44931" />
          <path d="M0 22-7 0H0Z" fill="#caaa77" />
          <circle r="3.25" fill="#193a34" stroke="#ffedaa" strokeWidth="1.6" />
        </g>
        {[0, 90, 180, 270].map((x) => (
          <path key={x} transform={'rotate(' + x + ')'} d="M0-53 4-46 0-42-4-46Z" fill="#fbe4a4" />
        ))}
      </svg>
    </button>
  )
}

const desktop = [
  ['Panorera', 'Dra i marken eller använd W A S D'],
  ['Rotera', 'Håll ned höger musknapp och dra i sidled eller använd Q / E'],
  ['Luta', 'Håll ned höger musknapp och dra uppåt eller nedåt eller använd ↑ / ↓'],
  ['Zooma', 'Rulla med mushjulet'],
  ['Placera', 'Dra ut en byggnad från verktygsfältet och bekräfta'],
  ['Justera', 'Dra för att flytta byggnaden och tryck på R för att rotera'],
  ['Väg', 'Klicka på båda stränderna för att bygga en bro'],
  ['Mur', 'Markera hörnen och bekräfta. Dra ut en port eller ett vakttorn på muren.'],
  ['Hantera', 'Klicka på en byggnad, en väg, ett träd eller en sten'],
  ['Ångra', '⌘ Z eller Ctrl Z'],
  ['Återställ vy', 'Tryck på R eller på återställningsknappen'],
]
const touch = [
  ['Panorera', 'Dra i marken med ett finger'],
  ['Rotera', 'Vrid med två fingrar'],
  ['Luta', 'Dra två fingrar uppåt eller nedåt'],
  ['Zooma', 'För ihop eller isär två fingrar'],
  ['Placera', 'Dra ut en byggnad från verktygsfältet och bekräfta'],
  ['Justera', 'Dra byggnaden eller tryck på en rotationsknapp'],
  ['Väg', 'Tryck på båda stränderna för att bygga en bro'],
  ['Mur', 'Markera hörnen och bekräfta. Dra ut en port eller ett vakttorn på muren.'],
  ['Hantera', 'Tryck på en byggnad, en väg, ett träd eller en sten'],
  ['Återställ vy', 'Tryck på återställningsknappen'],
]
function Controls() {
  const show = useGame((s) => s.showHelp)
  const ref = useRef<HTMLDialogElement>(null)
  const [resetting, setResetting] = useState(false)
  const resetWorld = useGame((s) => s.resetWorld)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="help-title"
      onCancel={() => show(false)}
      onClick={(e) => {
        if (e.target === e.currentTarget) show(false)
      }}
    >
      <div className="sheet">
        <button className="close" aria-label="Stäng spelkontroller" onClick={() => show(false)}>
          ×
        </button>
        <img src={`${import.meta.env.BASE_URL}crest.svg`} alt="" width="58" />
        {resetting ? (
          <>
            <h2 id="help-title">Återställ världen?</h2>
            <p>Alla byggnader och vägar tas bort. Träd och stenar återställs. Ångrahistoriken rensas.</p>
            <div className="choices">
              <button onClick={() => setResetting(false)}>Avbryt</button>
              <button className="danger jewel" onClick={resetWorld}>
                Återställ världen
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 id="help-title">Spelkontroller</h2>
            <dl>
              {(matchMedia('(pointer:coarse)').matches ? touch : desktop).map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <button className="reset-world" onClick={() => setResetting(true)}>
              Återställ världen…
            </button>
          </>
        )}
      </div>
    </dialog>
  )
}

export function Hud() {
  const help = useGame((s) => s.help)
  const show = useGame((s) => s.showHelp)
  const selection = useGame((s) => s.selection)
  const editing = useGame((s) => s.action.mode !== 'explore')
  return (
    <>
      <header>
        <img src={`${import.meta.env.BASE_URL}crest.svg`} alt="" />
        <h1>Byar i Hyrule</h1>
        <div className="place">
          <span />
          Hyrules slätt
          <span />
        </div>
      </header>
      <Compass />
      <CameraPanel />
      <Toolbar />
      {!editing && (
        <>
          <button
            title="Spelkontroller"
            aria-label="Spelkontroller"
            className="controls jewel"
            onClick={() => show(true)}
          >
            <svg viewBox="0 0 32 28" aria-hidden="true">
              <path d="M12 6C8 3 5 5 3.5 10 2 15 .5 22 4 23.2c3.4 1.2 5.2-4.1 8-4.1h8c2.8 0 4.6 5.3 8 4.1 3.5-1.2 2-8.2.5-13.2C27 5 24 3 20 6Z" />
              <path d="M7.5 12h6m-3-3v6" />
              <path strokeWidth="3.4" d="M20 13.5h.02M24 10.5h.02" />
            </svg>
            <span>Spelkontroller</span>
          </button>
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
            <button
              title="Återställ vy (R)"
              aria-label="Återställ vy"
              className="reset jewel"
              onClick={reset}
            >
              <svg viewBox="0 0 32 32">
                <path d="M5 13A11.5 11.5 0 1 1 7 23M4.6 5v8.4H13" />
                <path d="m16 11 4 5-4 5-4-5Z" fill="currentColor" stroke="none" />
              </svg>
            </button>
          </nav>
        </>
      )}
      {selection && (
        <div id="selection" role="status">
          {itemName(selection)}
        </div>
      )}
      {help && <Controls />}
    </>
  )
}
