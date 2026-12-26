import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Pipeline } from './Pipeline'
import { levels } from './quality'

// Open the game with ?fps in the address to test it on a device.
export const showFrameStats = new URLSearchParams(window.location.search).has('fps')

export function FrameStats({ pipeline }: { pipeline: Pipeline }) {
  const panel = useRef<HTMLElement>(null!)
  const sample = useRef({ time: 0, frames: 0, worst: 0 })
  useEffect(() => {
    const element = document.createElement('output')
    element.className = 'frame-stats'
    element.setAttribute('aria-live', 'off')
    document.body.append(element)
    panel.current = element
    return () => element.remove()
  }, [])
  useFrame((_, delta) => {
    const s = sample.current
    s.time += delta
    s.frames++
    s.worst = Math.max(s.worst, delta)
    if (s.time < 0.5) return
    const { width, height, governor: { level } } = pipeline
    panel.current.textContent = [
      `${Math.round(s.frames / s.time)} fps`,
      `${(1000 * s.time / s.frames).toFixed(1)} ms, värst ${(1000 * s.worst).toFixed(0)} ms`,
      `Kvalitet ${levels.length - level} av ${levels.length}`,
      `${width} × ${height}`,
    ].join('\n')
    sample.current = { time: 0, frames: 0, worst: 0 }
  })
  return null
}
