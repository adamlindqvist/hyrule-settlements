import { RaidMenu } from './RaidMenu'
import { useState } from 'react'
import { GameIcon } from './GameIcon'
import { bonusPeaceMinutes } from './life/raids'
import { villageSize } from './life/waves'
import { siteOf, useGame, victories } from './store'

// Shows the wait as a walk towards a picture, for those who cannot read a clock yet.
const goals = {
  quiet: { from: 'troll', to: 'build', label: 'Monstren kommer' },
  battle: { from: 'troll', to: 'sun', label: 'Natten är slut' },
  repair: { from: 'hammer', to: 'build', label: 'Byn är hel' },
} as const

export function RaidPanel() {
  const hasVillage = useGame(s => villageSize(siteOf(s)) > 0)
  const status = useGame(s => s.raidStatus)
  const wins = useGame(victories)
  // In Ganondorf's town it is the heroes who attack.
  const heroes = useGame(s => s.activeMap === 'shadow'), foe = heroes ? 'shield' : 'troll'
  const start = useGame(s => s.startRaid)
  const [open, setOpen] = useState(false)
  if (!hasVillage || !status) return null
  const { phase, seconds, duration, alive, boss, victory, bonus } = status
  const quiet = phase === 'quiet'
  const repair = phase === 'repair'
  const goal = goals[quiet ? 'quiet' : repair ? 'repair' : 'battle']
  const label = !heroes ? goal.label : quiet ? 'Hjältarna kommer' : repair ? 'Staden är hel' : 'Hjältarna ger upp'
  const celebrate = victory && seconds > duration - 4
  const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  return <>
    {open && quiet && start && <RaidMenu start={start} close={() => setOpen(false)} />}
    <section id="raid-panel" className="jewel" data-phase={phase} aria-label="Anfall">
    <div className="raid-clock">
      <span className="raid-wins" aria-label={wins === 1 ? '1 seger' : `${wins} segrar`}>★ {wins}</span>
      <span className="raid-track" role="img" aria-label={`${label} om ${time}`}>
        <span className="raid-road"><span style={{ left: 100 * (1 - Math.min(1, seconds / duration)) + '%' }}>
          <GameIcon name={repair ? goal.from : foe} />
        </span></span>
        <GameIcon name={goal.to} />
      </span>
      <span className="raid-time" aria-hidden="true">{time}</span>
    </div>
    {quiet ? <button className="raid-start" disabled={!start} aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <GameIcon name={foe} />Välj anfall
    </button> : phase === 'triumph' || phase === 'march' ? <div className="raid-result" role="status">
      <GameIcon name={foe} />{phase === 'triumph' ? heroes ? 'Staden har fallit!' : 'Byn har fallit!' : 'Segermarsch'}
    </div> : repair ? <div className="raid-result" role="status">
      {celebrate ? <><GameIcon name={heroes ? 'troll' : 'shield'} />★ Seger! ★</> :
        <><GameIcon name="hammer" /> {status.repairing ? heroes ? 'Staden repareras' : 'Byn repareras' : 'Anfallet är över'}</>}
      {bonus && <small>+{bonusPeaceMinutes} min fred</small>}
    </div> : <div className="raid-enemies">
      <span className="direction" aria-hidden="true" />
      {boss ? <span className="raid-portrait"><img src={import.meta.env.BASE_URL + 'ganondorf.png'} alt="Ganondorf" /></span> : <GameIcon name={foe} />}
      {phase === 'warning' ? `Anfall! ×${alive}` : `${alive} kvar`}
      <span className="direction second" aria-hidden="true" />
    </div>}
  </section></>
}
