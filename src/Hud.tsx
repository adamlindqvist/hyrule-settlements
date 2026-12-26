import { bulkRepairSeconds, repairTotal } from './life/repairs'
import { ZoraQuest } from './ZoraQuest'
import { CameraPanel } from './CameraPanel'
import { Toolbar } from './build/Toolbar'
import { itemName } from './build/planning'
import { useEffect, useRef, useState } from 'react'
import { followSpell, orbit, reset, target, visitFortress, visitGoron, visitVolcano, visitZora, visitZoraBridge, zoom } from './input'
import { useGame } from './store'
import { RaidPanel } from './RaidPanel'
import { GameIcon } from './GameIcon'
import { degree } from './view'

function TiltControl() {
  const drag = useRef<{ id: number; y: number; moved: boolean } | null>(null)
  return (
    <div className="tilt jewel" role="group" aria-label="Luta kameran">
      {[1, -1].map((sign) => (
        <button
          key={sign}
          aria-label={sign === 1 ? 'Luta mot fågelperspektiv' : 'Luta mot horisonten'}
          title="Dra uppåt eller nedåt för att luta kameran"
          onPointerDown={(e) => {
            if (e.button !== 0 || !e.isPrimary) return
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { id: e.pointerId, y: e.clientY, moved: false }
          }}
          onPointerMove={(e) => {
            const p = drag.current
            if (!p || p.id !== e.pointerId) return
            const dy = p.y - e.clientY
            if (!p.moved && Math.abs(dy) < 4) return
            p.moved = true
            p.y = e.clientY
            orbit(0, dy * degree * 0.4)
          }}
          onPointerUp={(e) => {
            const p = drag.current
            if (p?.id !== e.pointerId) return
            if (!p.moved) orbit(0, sign * 5 * degree)
            drag.current = null
          }}
          onLostPointerCapture={(e) => {
            if (drag.current?.id === e.pointerId) drag.current = null
          }}
          onClick={(e) => {
            if (e.detail === 0) orbit(0, sign * 5 * degree)
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={sign === 1 ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'} />
          </svg>
        </button>
      ))}
    </div>
  )
}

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

const waterHelp = ['Vatten', 'Välj Skapa vatten eller Återställ mark. Välj radie och dra över marken. Bekräfta med ✓ eller avbryt med ×.']
const desktop = [
  waterHelp,
  ['Panorera', 'Dra i marken eller använd W A S D'],
  ['Rotera', 'Håll ned höger musknapp och dra i sidled eller använd Q / E'],
  ['Luta', 'Håll ned höger musknapp och dra uppåt eller nedåt eller använd ↑ / ↓'],
  ['Zooma', 'Rulla med mushjulet'],
  ['Placera', 'Dra ut en byggnad och släpp när den är grön'],
  ['Justera', 'Dra byggnaden för att flytta. Klicka på den för att rotera 90°'],
  ['Väg och mur', 'Dra fritt. Dra tillbaka längs linjen för att sudda. Fäst på ger exakta anslutningar. Ångra tar bort senaste draget.'],
  ['Väg', 'Välj bredd och dra. Dra mellan stränder för en bro. Markera en väg för att ändra bredd.'],
  ['Korsningar', 'Överlappande vägar bildar en gemensam yta. Tryck igen för att välja nästa väg.'],
  ['Mur', 'Dra för att måla en mur och bekräfta. Dra ut en port eller ett vakttorn på muren.'],
  ['Hantera', 'Klicka på en byggnad, en väg, ett träd eller en sten'],
  ['Ångra', '⌘ Z eller Ctrl Z'],
  ['Återställ vy', 'Tryck på R eller på återställningsknappen'],
]
const touch = [
  waterHelp,
  ['Panorera', 'Dra med två fingrar när du målar vatten, väg eller mur, annars med ett finger'],
  ['Rotera', 'Vrid med två fingrar'],
  ['Luta', 'Dra pilarna bredvid kompassen uppåt eller nedåt'],
  ['Zooma', 'För ihop eller isär två fingrar'],
  ['Placera', 'Dra ut en byggnad och släpp när den är grön'],
  ['Justera', 'Dra byggnaden för att flytta. Tryck på den för att rotera 90°'],
  ['Väg och mur', 'Dra fritt. Dra tillbaka längs linjen för att sudda. Fäst på ger exakta anslutningar. Ångra tar bort senaste draget.'],
  ['Väg', 'Välj bredd och dra. Dra mellan stränder för en bro. Markera en väg för att ändra bredd.'],
  ['Korsningar', 'Överlappande vägar bildar en gemensam yta. Tryck igen för att välja nästa väg.'],
  ['Mur', 'Dra för att måla en mur och bekräfta. Dra ut en port eller ett vakttorn på muren.'],
  ['Hantera', 'Tryck på en byggnad, en väg, ett träd eller en sten'],
  ['Återställ vy', 'Tryck på återställningsknappen'],
]
function ModePicker() {
  const mode = useGame(s => s.gameMode)
  const setMode = useGame(s => s.setGameMode)
  return (
    <section className="game-mode">
      <h3>Spelläge</h3>
      <div role="group" aria-label="Spelläge">
        <button aria-pressed={mode === 'free'} onClick={() => setMode('free')}><GameIcon name="free" />Fritt bygge</button>
        <button aria-pressed={mode === 'resources'} onClick={() => setMode('resources')}><GameIcon name="wood" />Resursläge</button>
      </div>
      <p>{mode === 'free'
        ? 'Allt är gratis och byggs direkt. Du kan byta läge och behålla din by.'
        : 'Bygg ditt första sågverk gratis under Resurser. Varje leverans ger 5 trä. Tryck på ett träd för att prioritera det. På skogsmark röjer skogshuggarna tomten före bygget. Efter anfall kan du reparera skadade byggnader med trä.'}</p>
    </section>
  )
}

function WoodStock() {
  const wood = useGame(s => s.world.forestry?.wood ?? 0)
  const resources = useGame(s => s.gameMode === 'resources')
  const mill = useGame(s => s.world.buildings.some(b => b.kind === 'sawmill' && (!resources || s.world.damage?.[b.id] !== 1)) ||
    s.world.forestry?.plans.some(p => p.building.kind === 'sawmill'))
  const duration = useGame(s => s.gameMode === 'resources' && s.world.damage ? bulkRepairSeconds(s.world) : 0)
  const total = useGame(s => s.gameMode === 'resources' && s.world.damage ? repairTotal(s.world) : 0)
  const safe = useGame(s => s.action.mode === 'explore' && s.raidStatus?.phase !== 'battle' && s.raidStatus?.phase !== 'warning')
  const repair = useGame(s => s.repair)
  const visiting = useGame(s => s.inGoron || (s.inZora && s.world.zoraBridge))
  if (visiting || (!resources && !mill && !wood)) return null
  return (
    <div className="stock jewel">
      <svg viewBox="0 0 42 36" aria-hidden="true">
        {[[10, 25], [25, 25], [17.5, 13]].map(([x, y]) => (
          <g key={x} transform={`translate(${x},${y})`} strokeWidth="1.5" stroke="#432719">
            <path d="M-5-5L2-10A7.4 7.4 0 0 1 12 1L5 6Z" fill="#a35729" />
            <circle r="7.5" fill="#ffcc78" />
            <circle r="4" fill="none" stroke="#b2622b" />
            <path d="M0 0l6-4" stroke="#b2622b" />
          </g>
        ))}
      </svg>
      <output aria-label="Trälager">{wood} trä</output>
      {total > 0 && safe && <button className="repair-all jewel" disabled={wood < total}
        onClick={() => repair()}>Reparera alla · {total} trä · {duration.toLocaleString("sv-SE")} s</button>}
      {resources && !mill && <small>Resurser → Sågverk</small>}
    </div>
  )
}

function ZoraNotice() {
  const restored = useGame(s => !!s.world.zoraBridge)
  const broken = useGame(s => !!s.world.zoraBridgeBroken)
  const danger = useGame(s => !!s.raidStatus?.bridgeHits)
  const mode = useGame(s => s.action.mode)
  const inZora = useGame(s => s.inZora)
  const previous = useRef(restored)
  const [celebrate, setCelebrate] = useState(false)
  useEffect(() => {
    const opened = restored && !previous.current
    previous.current = restored
    setCelebrate(opened)
    if (!opened) return
    const timer = setTimeout(() => setCelebrate(false), 8000)
    return () => clearTimeout(timer)
  }, [restored])
  if (mode === 'road' && !restored)
    return <div id="zora-marker" className="zora-target">! Zora Domain</div>
  if (mode !== 'explore') return null
  if (restored && (broken || danger)) {
    return (
      <button className="zora-success jewel" onClick={visitZoraBridge}>
        <GameIcon name="shield" />
        {broken ? 'Zora-bron är trasig!' : 'Zora-bron anfalls!'}
      </button>
    )
  }
  if (!restored)
    return <button id="zora-marker" className="zora-quest jewel" aria-label="Bron till Zora Domain"
      onClick={() => useGame.getState().showHelp('zora')}>!</button>
  if (celebrate && !inZora) return (
    <button className="zora-success jewel" onClick={() => {
      visitZora(window.innerWidth / window.innerHeight)
      setCelebrate(false)
    }}>
      <GameIcon name="brush" /> Vägen till Zora Domain är klar! <small>Besök staden</small>
    </button>
  )
  return null
}

function VolcanoNotice() {
  const stage = useGame(s => s.eruption)
  const start = useGame(s => s.startEruption)
  const visiting = useGame(s => s.inGoron || s.inFortress)
  const idle = useGame(s => s.action.mode === 'explore' && !s.selection && s.action.goron === undefined && !s.action.zora)
  if (!idle) return null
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

function Controls() {
  const quest = useGame(s => s.help === 'zora')
  const show = useGame((s) => s.showHelp)
  const ref = useRef<HTMLDialogElement>(null)
  const [page, setPage] = useState<'help' | 'parents' | 'reset'>('help')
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
        <button className="close" aria-label="Stäng menyn" onClick={() => show(false)}>
          ×
        </button>
        {!quest && <img src={`${import.meta.env.BASE_URL}crest.svg`} alt="" width="58" />}
        {quest ? (
          <ZoraQuest start={() => {
            show(false)
            visitZoraBridge()
            useGame.getState().setPaletteOpen(false)
            useGame.getState().choose('road')
          }} />
        ) : page === 'reset' ? (
          <>
            <h2 id="help-title">Återställ världen?</h2>
            <p>Alla byggnader och vägar tas bort. Träd och stenar återställs. Ångrahistoriken och alla segrar nollställs.</p>
            <div className="choices">
              <button onClick={() => setPage('parents')}>Avbryt</button>
              <button className="danger jewel" onClick={resetWorld}>
                Återställ världen
              </button>
            </div>
          </>
        ) : page === 'parents' ? (
          <>
            <h2 id="help-title">Föräldrameny</h2>
            <CameraPanel />
            <button className="reset-world" onClick={() => setPage('reset')}>
              Återställ världen…
            </button>
            <button className="menu-link jewel" onClick={() => setPage('help')}>Tillbaka</button>
          </>
        ) : (
          <>
            <h2 id="help-title">Spelkontroller</h2>
            <ModePicker />
            <button className="menu-link jewel" onClick={() => setPage('parents')}>Föräldrameny</button>
            <button className="menu-link jewel" onClick={() => {
              visitFortress(window.innerWidth / window.innerHeight)
              show(false)
            }}><GameIcon name="castle" />Visa Ganondorfs borg</button>
            <button className="menu-link jewel" onClick={() => {
              visitZora(window.innerWidth / window.innerHeight)
              show(false)
            }}><GameIcon name="brush" />Visa Zora Domain</button>
            <button className="menu-link jewel" onClick={() => {
              visitGoron(window.innerWidth / window.innerHeight)
              show(false)
            }}><GameIcon name="volcano" />Visa Goron</button>
            <dl>
              {(matchMedia('(pointer:coarse)').matches ? touch : desktop).map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </div>
    </dialog>
  )
}

export function Hud() {
  const help = useGame((s) => s.help)
  const show = useGame((s) => s.showHelp)
  const selectionName = useGame(({ selection, action, world }) => {
    if (!selection) return ''
    if (selection.kind === 'road' && action.mode === 'resize')
      return itemName({ ...selection, width: action.width })
    const plan = world.forestry?.plans.find(p => p.building.id === selection.id)
    if (plan) return 'Ritning · ' + itemName(selection)
    return itemName(selection)
  })
  const editing = useGame((s) => s.action.mode !== 'explore')
  return (
    <>
      <div className="orientation">
        <TiltControl />
        <Compass />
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
      </div>
      <ZoraNotice />
      <VolcanoNotice />
      <WoodStock />
      <RaidPanel />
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
          </nav>
        </>
      )}
      {selectionName && (
        <div id="selection" role="status">
          {selectionName}
        </div>
      )}
      {help && <Controls />}
    </>
  )
}
