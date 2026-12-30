import { useLayoutEffect, useRef, useState } from 'react'
import { useThumbnails } from './build/thumbnails'
import { chosenWave, portraitKinds, type RaidChoice, type RaiderType } from './life/waves'
import { useGame } from './store'
import './raidMenu.css'

const monsters = [...portraitKinds, 'ganondorf'] as const
const names = { stone: 'Stenjätte', hinox: 'Hinox', regular: 'Bokoblin', runner: 'Lizalfos', brute: 'Moblin', chief: 'Boss Bokoblin', ganondorf: 'Ganondorf' }
const sizes = { small: 'Litet', medium: 'Stort', large: 'Jättestort' }

export function RaidMenu({ start, close }: { start: (choice: RaidChoice) => boolean; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const images = useThumbnails(s => s.images)
  // Ganondorf never leaves Hyrule.
  const goron = useGame(s => s.activeMap === 'goron')
  const [kinds, setKinds] = useState<RaiderType[]>([])
  const [size, setSize] = useState<RaidChoice['size']>('small')
  const [failed, setFailed] = useState(false)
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
  function launch() {
    if (start({ kinds, size })) {
      const game = useGame.getState()
      if (game.action.mode === 'explore') game.select(null)
      game.setPaletteOpen(false)
      close()
    }
    else setFailed(true)
  }
  return <dialog ref={ref} className="raid-menu" aria-labelledby="raid-title" onCancel={close}>
    <button className="raid-close" onClick={close} aria-label="Stäng">×</button>
    <h2 id="raid-title">Vilka ska anfalla?</h2>
    <div className="raid-picks" role="group" aria-labelledby="raid-title">
      {monsters.filter(kind => !goron || kind !== 'ganondorf').map(kind => {
        const picked = kinds.includes(kind)
        return <button key={kind} aria-pressed={picked} data-kind={kind} onClick={() => {
          setKinds(picked ? kinds.filter(k => k !== kind) : [...kinds, kind])
          setFailed(false)
        }}>
          <img src={portrait(kind)} alt="" draggable={false} />
          {names[kind]}
        </button>
      })}
    </div>
    <h3 id="army-title">Hur många?</h3>
    <div className="raid-sizes" role="group" aria-labelledby="army-title">
      {(['small', 'medium', 'large'] as const).map(option => {
        const { types } = chosenWave({ kinds: kinds.length ? kinds : ['regular'], size: option })
        return <button key={option} aria-pressed={size === option} onClick={() => {
          setSize(option)
          setFailed(false)
        }}>
          <span className="raid-pack" data-size={option} data-crowded={types.length > 6} data-empty={!kinds.length}>
            {types.map((kind, i) => <img key={i} src={portrait(kind)} draggable={false} alt="" />)}
          </span>
          <span>{sizes[option]} · {types.length}</span>
        </button>
      })}
    </div>
    {failed && <p role="alert">Ingen väg till byn. Prova igen!</p>}
    <button className="raid-launch" disabled={!kinds.length} onClick={launch}>
      <svg viewBox="0 0 32 32" width="32" aria-hidden="true"><path fill="currentColor" d="M7 3L29 16 7 29Z" /></svg>
      Anfall nu!
    </button>
  </dialog>
}
