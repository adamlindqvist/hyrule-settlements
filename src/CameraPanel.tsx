import { useEffect, useRef, useState } from 'react'
import { target } from './input'
import { degree, limits } from './view'

const [near, far] = limits.distance
const ranges = [
  {
    label: 'Lutning',
    min: 5,
    max: 90,
    step: 0.5,
    unit: '°',
    read: () => target.pitch / degree,
    set: (n: number) => (target.pitch = n * degree),
  },
  {
    label: 'Riktning',
    min: 0,
    max: 360,
    step: 1,
    unit: '°',
    read: () => (((-target.heading / degree) % 360) + 360) % 360,
    set: (n: number) => {
      const turn = -n * degree - target.heading
      target.heading += Math.atan2(Math.sin(turn), Math.cos(turn))
    },
  },
  {
    label: 'Zoom',
    min: 0,
    max: 100,
    step: 1,
    unit: '%',
    read: () => (100 * Math.log(far / target.distance)) / Math.log(far / near),
    set: (n: number) => (target.distance = far * (near / far) ** (n / 100)),
  },
  {
    label: 'Synfält',
    min: limits.fov[0],
    max: limits.fov[1],
    step: 1,
    unit: '°',
    read: () => target.fov,
    set: (n: number) => (target.fov = n),
  },
]

function Settings({ close }: { close: () => void }) {
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    const root = panel.current!
    const sliders = root.querySelectorAll('input')
    const values = root.querySelectorAll('output')
    let frame = 0
    // Mirror keyboard and gesture changes only while the panel is open.
    const sync = () => {
      ranges.forEach((range, i) => {
        const value = Math.round(range.read() / range.step) * range.step
        if (sliders[i].valueAsNumber !== value && !(value === 0 && sliders[i].valueAsNumber === 360))
          sliders[i].valueAsNumber = value
        const caption = sliders[i].value + range.unit
        if (values[i].value !== caption) values[i].value = caption
      })
      frame = requestAnimationFrame(sync)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        close()
      }
    }
    sync()
    window.addEventListener('keydown', escape, true)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', escape, true)
    }
  }, [close])
  return (
    <section className="view-settings jewel" aria-label="Kamerainställningar" ref={panel}>
      <div className="view-title">
        Kamera
        <button aria-label="Stäng kamerainställningarna" onClick={close}>
          ×
        </button>
      </div>
      {ranges.map(({ label, min, max, step, set, read, unit }) => (
        <label key={label}>
          <span>{label}</span>
          <output aria-hidden="true">
            {(Math.round(read() / step) * step).toLocaleString('sv-SE')}
            {unit}
          </output>
          <input
            aria-label={label}
            type="range"
            min={min}
            max={max}
            step={step}
            defaultValue={read()}
            onChange={(event) => set(event.currentTarget.valueAsNumber)}
          />
        </label>
      ))}
      <div className="view-angles">
        {[
          ['Låg', 10],
          ['45°', 45],
          ['Ovanifrån', 90],
        ].map(([label, angle]) => (
          <button key={label} onClick={() => (target.pitch = Number(angle) * degree)}>
            {label}
          </button>
        ))}
      </div>
    </section>
  )
}

export function CameraPanel() {
  const [open, setOpen] = useState(false)
  return open ? (
    <Settings close={() => setOpen(false)} />
  ) : (
    <button
      className="view-toggle jewel"
      aria-label="Kamerainställningar"
      title="Kamerainställningar"
      onClick={() => setOpen(true)}
    >
      <svg viewBox="0 0 28 28" aria-hidden="true">
        <path d="M3 8h4m6 0h12M3 20h12m6 0h4" />
        <circle cx="10" cy="8" r="3" />
        <circle cx="18" cy="20" r="3" />
      </svg>
    </button>
  )
}
