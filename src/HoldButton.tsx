import { useEffect, useRef, useState } from 'react'

const seconds = 2.5

// For what cannot be undone. A small child taps, so a tap does nothing here.
export function HoldButton({ children, onHold }: { children: string; onHold: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [holding, setHolding] = useState(false)
  useEffect(() => () => clearTimeout(timer.current), [])
  function press() {
    if (holding) return
    setHolding(true)
    timer.current = setTimeout(onHold, seconds * 1000)
  }
  function release() {
    clearTimeout(timer.current)
    setHolding(false)
  }
  return (
    <button
      className="hold jewel danger"
      data-holding={holding}
      style={{ '--hold': seconds + 's' } as React.CSSProperties}
      onPointerDown={(e) => {
        if (e.button === 0) press()
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        press()
      }}
      onKeyUp={release}
      onBlur={release}
    >
      <span>{children}</span>
    </button>
  )
}
