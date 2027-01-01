import { useLayoutEffect, useRef, useState } from 'react'
import { useThumbnails } from './build/thumbnails'
import { GameIcon } from './GameIcon'
import { armyLimit, armySizes, enlist, heroes, monsters, resizeArmy, surpriseArmy, type RaiderType } from './life/waves'
import { useGame } from './store'
import './raidMenu.css'

// From the smallest to the most dangerous.
const ranks = ['regular', 'runner', 'brute', 'chief', 'hinox', 'stone', 'ganondorf'] as const
const heroRanks = ['knight', 'gerudo', 'zora', 'goron', 'captain', 'link'] as const
const names = { stone: 'Stenjätte', hinox: 'Hinox', regular: 'Bokoblin', runner: 'Lizalfos', brute: 'Moblin', chief: 'Boss Bokoblin', ganondorf: 'Ganondorf',
  knight: 'Riddare', gerudo: 'Gerudo', zora: 'Zora', goron: 'Goron', captain: 'Riddarkapten', link: 'Link' }
const sizes = [['Litet', armySizes.small], ['Stort', armySizes.medium], ['Jättestort', armySizes.large]] as const
type Member = { id: number; kind: RaiderType }

// Every tap on a monster puts one more in line. A tap in the line sends it away,
// and a size fills or thins out the line.
export function RaidMenu({ start, close }: { start: (army: RaiderType[]) => boolean; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const nextId = useRef(0)
  const images = useThumbnails(s => s.images)
  // Ganondorf never leaves Hyrule.
  const away = useGame(s => s.activeMap !== 'hyrule')
  const shadow = useGame(s => s.activeMap === 'shadow'), side = shadow ? heroes : monsters, foe = shadow ? 'shield' : 'troll'
  const [line, setLine] = useState<Member[]>([])
  // A chosen size holds until it is pressed again or someone is sent away.
  const [size, setSize] = useState<number>()
  const [failed, setFailed] = useState(false)
  const army = line.map(m => m.kind)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    useGame.setState({ choosingRaid: true })
    return () => {
      dialog.close()
      useGame.setState({ choosingRaid: false })
    }
  }, [])

  function portrait(kind: RaiderType) {
    return kind === 'ganondorf' ? import.meta.env.BASE_URL + 'ganondorf.png' : images[kind]
  }
  // Those who stay keep their identity, so only the newcomers move.
  function change(next: RaiderType[]) {
    const rest = [...line]
    setLine(next.map(kind => {
      const i = rest.findIndex(m => m.kind === kind)
      return i < 0 ? { id: nextId.current++, kind } : rest.splice(i, 1)[0]
    }))
    setFailed(false)
  }
  function launch() {
    if (start(army)) {
      const game = useGame.getState()
      if (game.action.mode === 'explore') game.select(null)
      game.setPaletteOpen(false)
      close()
    }
    else setFailed(true)
  }
  return <dialog ref={ref} className="raid-menu" aria-labelledby="raid-title" onCancel={close}
    onClick={(e) => {
      if (e.target === e.currentTarget) close()
    }}>
    <div className="raid-sheet">
      <div className="menu-head">
        <h2 id="raid-title">Vilka ska anfalla?</h2>
        <button className="close" onClick={close} aria-label="Stäng">
          <svg viewBox="0 0 30 30" aria-hidden="true"><path d="M7 7l16 16M23 7 7 23" /></svg>
        </button>
      </div>
      <div className="raid-picks" role="group" aria-labelledby="raid-title">
        {(shadow ? heroRanks : ranks).filter(kind => !away || kind !== 'ganondorf').map(kind => {
          const count = army.filter(k => k === kind).length
          return <button key={kind} data-kind={kind} data-picked={count > 0} disabled={enlist(army, kind, size) === army}
            aria-label={`Lägg till ${names[kind]}${count ? `, ${count} med` : ''}`}
            onClick={() => change(enlist(army, kind, size))}>
            <img src={portrait(kind)} alt="" draggable={false} />
            <span>{names[kind]}</span>
            {count > 0 && <b key={count}>{count}</b>}
          </button>
        })}
      </div>
      <div className="raid-sizes" role="group" aria-label="Hur stort anfall?">
        {sizes.map(([name, count], i) => (
          <button key={count} aria-pressed={count === size} aria-label={`${name}, ${count} ${shadow ? 'hjältar' : 'monster'}`} onClick={() => {
            setSize(count === size ? undefined : count)
            if (count !== size) change(resizeArmy(army, count, side))
          }}>
            <span>{Array.from({ length: i + 1 }, (_, k) => <GameIcon key={k} name={foe} />)}</span>
            {name}
          </button>
        ))}
      </div>
      <div className="raid-line" role="group" aria-label="De som ska anfalla" data-full={line.length === armyLimit}>
        {line.length ? line.map(({ id, kind }) => (
          <button key={id} data-kind={kind} aria-label={`Ta bort ${names[kind]}`} onClick={() => {
            setLine(line.filter(m => m.id !== id))
            setSize(undefined)
          }}>
            <img src={portrait(kind)} alt="" draggable={false} />
          </button>
        )) : <p><GameIcon name="hand" />{shadow ? 'Tryck på hjältarna!' : 'Tryck på monstren!'}</p>}
      </div>
      {failed && <p role="alert">Ingen väg till byn. Prova igen!</p>}
      <div className="raid-go">
        <button className="raid-dice jewel" onClick={() =>
          change(surpriseArmy(Math.random, side.bosses.filter(kind => !away || kind !== 'ganondorf'), size, side.troops))}>
          <GameIcon name="dice" />Slumpa
        </button>
        <button className="raid-launch" disabled={!line.length} onClick={launch}>
          <svg viewBox="0 0 32 32" width="32" aria-hidden="true"><path fill="currentColor" d="M7 3L29 16 7 29Z" /></svg>
          Anfall nu!
        </button>
      </div>
    </div>
  </dialog>
}
