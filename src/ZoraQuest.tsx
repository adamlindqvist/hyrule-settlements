import { useEffect, useRef, useState } from 'react'

const instructions = 'Hjälp till att laga bron! Tryck på Bygg väg. Sätt fingret vid dörren på ett hus i byn. Dra en väg till bron vid utropstecknet. Tryck på den gröna bocken. Då blir bron hel igen!'

function Listen() {
  const reading = useRef<SpeechSynthesisUtterance | null>(null)
  const [playing, setPlaying] = useState(false)
  useEffect(() => () => {
    if (reading.current) {
      reading.current = null
      speechSynthesis.cancel()
    }
  }, [])

  function toggle() {
    if (reading.current) {
      reading.current = null
      setPlaying(false)
      speechSynthesis.cancel()
      return
    }
    const voice = new SpeechSynthesisUtterance(instructions)
    voice.lang = 'sv-SE'
    voice.rate = 0.88
    voice.onend = voice.onerror = () => {
      if (reading.current !== voice) return
      reading.current = null
      setPlaying(false)
    }
    reading.current = voice
    setPlaying(true)
    speechSynthesis.speak(voice)
  }

  return (
    <button className="jewel" onClick={toggle}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {playing ? <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" /> :
          <path d="M3 9h4l5-5v16l-5-5H3z M16 9q3 3 0 6 M19 5q7 7 0 14" />}
      </svg>
      {playing ? 'Stopp' : 'Lyssna'}
    </button>
  )
}

export function ZoraQuest({ start }: { start: () => void }) {
  return (
    <div className="bridge-guide">
      <h2 id="help-title">Laga bron till Zora!</h2>
      <svg className="bridge-map" viewBox="0 0 380 156" role="img"
        aria-label="Dra från husets dörr till utropstecknet vid bron.">
        <rect width="380" height="156" fill="#91c868" />
        <path fill="#79b659" d="M0 0h265Q240 80 165 49T0 75Z M0 134Q75 100 149 130T300 107v49H0Z" />
        <path fill="#35abc4" stroke="#ffdf91" strokeWidth="9" d="M310 -10Q266 31 293 74T275 170H395V-10Z" />
        <g strokeLinecap="round" strokeLinejoin="round">
          <path stroke="#98eff2" strokeWidth="4" d="M325 22h19m-6 10h22m-44 97h16m12-11h19" />
          <g fill="#338452" stroke="#236348" strokeWidth="3">
            <path d="M115 58l17-38 17 38h-8l12 15h-42l12-15Z M203 139l14-31 14 31Z M11 133l10-25 11 25Z" />
          </g>
          <path stroke="#fff1a1" strokeWidth="6" d="M173 30h1m11 7h1m-83 96h1m149-25h1" />
          <g stroke="#3b5560" strokeWidth="3">
            <path fill="#9bb6c1" d="M265 70h56v29h-10q0-15-20-15v18h-26Z M358 70h25v32h-10q0-15-15-15Z" />
            <path fill="#fff1c8" d="M265 61h56v13h-56z M358 61h25v13h-25z" />
            <path d="M282 62v11m20-11v11m69-11v11" />
          </g>
          <g stroke="#683e2e" strokeWidth="4">
            <path fill="#ffe5a7" d="M29 91V49l34-29 34 29v42Z" />
            <path fill="#eb6042" d="M17 51 63 10l46 41-9 9-37-32-37 32Z" />
            <path fill="#955434" d="M51 92V71a12 12 0 0 1 24 0v21Z" />
          </g>
          <circle cx="69" cy="78" r="2.5" fill="#ffda59" />
          <path id="bridge-road" d="M63 93C127 149 188 68 267 68" pathLength="1" fill="none" />
          <use href="#bridge-road" stroke="#a5743d" strokeWidth="21" />
          <use href="#bridge-road" stroke="#ffda83" strokeWidth="15" />
          <use href="#bridge-road" className="road-trace" stroke="#fffbe0" strokeWidth="6" />
          <path d="m170 79 16 6-7 15" fill="none" stroke="#71411e" strokeWidth="5" />
          <circle cx="63" cy="93" r="8" fill="#fffde0" stroke="#894e26" strokeWidth="3" />
          <path fill="#ffe6a4" d="M258 49h18l-9 14Z" />
          <circle cx="267" cy="32" r="21" fill="#14372f" stroke="#ffe6a4" strokeWidth="3" />
          <path d="M267 21v12m0 9v.5" stroke="#ffdd76" strokeWidth="6" />
          <g className="road-hand">
            <path fill="#fff9e4" stroke="#483227" strokeWidth="3"
              d="M-5 24V4a5 5 0 0 1 10 0v12q3-5 9 0 5-3 9 3 8-1 8 7l-4 20H3l-16-20q-4-10 8-2Z" />
          </g>
        </g>
      </svg>
      <p>Dra en väg från husets dörr till bron.</p>
      <p>Tryck på den gröna bocken <span className="jewel accept" aria-hidden="true">
        <svg className="action-check" viewBox="0 0 30 30"><path d="M5 15l7 7L26 7" /></svg>
      </span></p>
      <div className="bridge-actions">
        {'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window && <Listen />}
        <button className="jewel" onClick={start}>Bygg väg
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7" /></svg>
        </button>
      </div>
    </div>
  )
}
