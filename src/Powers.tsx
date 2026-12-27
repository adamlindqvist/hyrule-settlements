import { useLayoutEffect } from 'react'
import { recharge, type Power } from './life/powers'
import { useGame } from './store'
import './powers.css'

function Rune({ power }: { power: Power }) {
  return <svg viewBox="0 0 80 80" aria-hidden="true">
    {power === 'lightning' ? <>
      <path fill="#92f5ff" d="M7 39 28 9h9L16 39h10L7 58l9-19zm45 8h13l-9-5 18-19-7 16 8 4-23 23z" />
      <path fill="#ffb629" stroke="#fffacc" strokeWidth="3" strokeLinejoin="round" d="M42 6h21L43 32h17L20 74l12-30H16z" />
      <path fill="#fff9a6" d="m43 9 10 1-19 26h16L29 59l8-19H23z" />
    </> : <>
      <path fill="#ff5624" stroke="#ffca4b" strokeWidth="2" d="M9 49Q8 31 35 15l-4 12Q58 17 70 4l-6 24 11-7Q66 48 51 64C36 80 9 72 9 49Z" />
      <path fill="#ffad20" d="M14 50Q14 39 31 28l-3 9Q47 27 61 17L50 42l13-8Q49 68 33 68A18 18 0 0 1 14 50Z" />
      <circle cx="32" cy="50" r="15" fill="#ffed73" />
      <circle cx="30" cy="52" r="10" fill="#fffed5" />
      <path stroke="#ffda59" strokeWidth="4" strokeLinecap="round" d="m48 9 5-4m10 53 6-7M12 27l5-6" />
    </>}
  </svg>
}

export function Powers() {
  const active = useGame(s => s.aimPower)
  const status = useGame(s => s.raidStatus)
  useLayoutEffect(() => () => useGame.setState({ aimPower: null }), [])
  if (!status) return null
  return <div className="powers" role="group" aria-label="Magiska krafter">
    {active && <span className="power-hint">Tryck på ett monster!</span>}
    {(['lightning', 'fireball'] as const).map(power => {
      const remaining = status[power]
      const name = power === 'lightning' ? 'Blixt' : 'Eldklot'
      return <button key={power} className={power} aria-pressed={active === power}
        aria-label={remaining ? name + ' laddas' : name}
        onClick={() => useGame.setState({ aimPower: active === power ? null : power })}>
        <Rune power={power} />
        <span className="power-shade" style={{ height: 100 * remaining / recharge[power] + '%' }} />
        <span className="power-label">{name}</span>
      </button>
    })}
  </div>
}
