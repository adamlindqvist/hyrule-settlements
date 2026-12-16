import { useState } from 'react'
import { GameIcon } from './GameIcon'
import { bonusPeaceMinutes } from './life/raids'
import { villageSize } from './life/waves'
import { useGame } from './store'

export function RaidPanel() {
  const resources = useGame(s => s.gameMode === 'resources')
  const hasVillage = useGame(s => resources
    ? s.world.buildings.some(b => b.kind !== 'wall' && s.world.damage?.[b.id] !== 1)
    : villageSize(s.world) > 0)
  const status = useGame(s => s.raidStatus)
  const wins = useGame(s => s.raidWins)
  const start = useGame(s => s.startRaid)
  const [retry, setRetry] = useState(false)
  if (!hasVillage || !status) return null
  const { phase, seconds, duration, alive, boss, victory, bonus } = status
  const quiet = phase === 'quiet'
  const repair = phase === 'repair'
  const celebrate = victory && seconds > duration - 4
  const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  return <section id="raid-panel" className="jewel" data-phase={phase} aria-label="Anfall">
    <div className="raid-clock">
      <GameIcon name="shield" /> Våg {wins + (victory ? 0 : 1)}
      <span className="sand">
        <svg viewBox="0 0 36 36" aria-hidden="true">
          <circle cx="18" cy="18" r="16" stroke="#ffffff38" />
          <circle cx="18" cy="18" r="16" pathLength="100" strokeDasharray="100"
            strokeDashoffset={100 * (1 - Math.min(1, seconds / duration))} />
        </svg>
        <GameIcon name="hourglass" />
      </span>{time}
    </div>
    {quiet ? <button className="raid-start" disabled={!start} onClick={() => setRetry(!start?.())}>
      <GameIcon name="troll" />{retry ? 'Försök igen' : 'Anfall nu!'}
    </button> : repair ? <div className="raid-result" role="status">
      {celebrate ? <><GameIcon name="shield" />★ Seger! ★</> :
        <><GameIcon name="hammer" /> {status.repairing ? 'Byn repareras' : 'Anfallet är över'}</>}
      {bonus && <small>+{bonusPeaceMinutes} min fred</small>}
    </div> : <div className="raid-enemies">
      <span className="direction" aria-hidden="true" />
      {boss ? <span className="raid-portrait"><img src={import.meta.env.BASE_URL + 'ganondorf.png'} alt="Ganondorf" /></span> : <GameIcon name="troll" />}
      {phase === 'warning' ? `Anfall! ×${alive}` : `${alive} kvar`}
      <span className="direction second" aria-hidden="true" />
    </div>}
  </section>
}
