import { useGame } from './store'

function StockIcon({ type }: { type: 'fish' | 'crystal' }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      {type === 'fish' ? <>
        <path fill="#ffb349" d="M2 16Q12 2 24 13L31 8L29 16L31 24L24 19Q12 30 2 16Z"/>
        <path fill="#f46a30" d="M10 10L18 4L22 11M11 22L17 27L21 21"/>
        <path fill="#fff3c9" d="M13 9Q19 16 13 23L17 23Q23 16 17 9Z"/>
        <circle cx="9" cy="15" r="2" fill="#133b55"/>
      </> : <>
        <path fill="#a081ff" d="M16 1L26 10V22L16 31L6 22V10Z"/>
        <path fill="#e1d6ff" d="M16 1L12 10V22L6 22V10Z"/>
        <path fill="#7143cc" d="M26 10L20 12V21L16 31L26 22Z"/>
        <path fill="#faf7ff" d="M16 1L20 12L12 10Z"/>
      </>}
    </svg>
  )
}

export function ZoraInventory() {
  const stock = useGame(s => s.world.zoraStock)
  return (
    <div className="zora-inventory">
      <output data-catch="fish" aria-label="Fisk"><StockIcon type="fish" />{stock?.fish ?? 0}</output>
      <output data-catch="crystals" aria-label="Kristaller"><StockIcon type="crystal" />{stock?.crystals ?? 0}</output>
    </div>
  )
}
