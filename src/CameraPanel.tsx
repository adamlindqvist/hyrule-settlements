import { useState } from 'react'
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

function cameraValues() {
  return ranges.map(({ read, step }) => Math.round(read() / step) * step)
}

export function CameraPanel() {
  // The dialog suspends game gestures, so only its own controls change the camera.
  const [values, setValues] = useState(cameraValues)
  return (
    <section className="view-settings" aria-label="Kamerainställningar">
      <h3>Kamerainställningar</h3>
      {ranges.map(({ label, min, max, step, set, unit }, i) => (
        <label key={label}>
          <span>{label}</span>
          <output aria-hidden="true">{values[i].toLocaleString('sv-SE')}{unit}</output>
          <input
            aria-label={label}
            type="range"
            min={min}
            max={max}
            step={step}
            value={values[i]}
            onChange={(event) => {
              const value = event.currentTarget.valueAsNumber
              set(value)
              setValues(values.map((v, index) => index === i ? value : v))
            }}
          />
        </label>
      ))}
      <div className="view-angles">
        {[
          ['Låg', 10],
          ['45°', 45],
          ['Ovanifrån', 90],
        ].map(([label, angle]) => (
          <button key={label} onClick={() => {
            target.pitch = Number(angle) * degree
            setValues(cameraValues())
          }}>
            {label}
          </button>
        ))}
      </div>
    </section>
  )
}
