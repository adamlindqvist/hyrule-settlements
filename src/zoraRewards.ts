import { Vector3, type Camera } from 'three'
import { deckHeight, type ZoraPlot } from './build/zoraPlots'
import { product } from './life/zoraWork'

let chime: AudioContext | undefined
let lastNote = -1

// Browsers require a player gesture before Web Audio can start.
export function enableRewardSound() {
  if (!window.AudioContext) return
  function unlock() {
    try {
      chime ??= new AudioContext()
      if (chime.state === 'suspended') void chime.resume().catch(() => {})
    } catch { /* Visual rewards still work when audio is unavailable. */ }
  }
  window.addEventListener('pointerup', unlock)
  window.addEventListener('keydown', unlock)
  return () => {
    window.removeEventListener('pointerup', unlock)
    window.removeEventListener('keydown', unlock)
    void chime?.close()
    chime = undefined
    lastNote = -1
  }
}

function ping(crystal: boolean) {
  if (!chime || chime.state !== 'running' || document.hidden) return
  const now = chime.currentTime
  if (now - lastNote < 0.35) return
  lastNote = now
  const tone = chime.createOscillator(), gain = chime.createGain()
  tone.frequency.value = crystal ? 1046.5 : 784
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(0.055, now + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46)
  tone.connect(gain).connect(chime.destination)
  tone.start(now)
  tone.stop(now + 0.48)
}

function fly(node: Element, x: number, y: number, frames: Keyframe[], duration: number) {
  node.classList.add('zora-reward')
  node.setAttribute('aria-hidden', 'true')
  node.setAttribute('style', `left:${x}px; top:${y}px`)
  document.body.append(node)
  const flight = node.animate(frames, { duration, fill: 'both' })
  flight.onfinish = flight.oncancel = () => node.remove()
  return flight.finished
}

// Project only real production events. Loading a save or undoing a build never plays a reward.
export function showRewards(plots: ZoraPlot[], camera: Camera) {
  if (document.hidden) return
  const quiet = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  for (const plot of plots) {
    const crystal = plot.kind === 'crystalSpire'
    const counter = document.querySelector(`[data-catch="${product(plot)!.stock}"]`)
    const icon = counter?.querySelector('svg')
    if (!counter || !icon) continue
    const arrival = () => {
      if (!counter.isConnected) return
      if (!quiet) icon.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45)' }, { transform: 'scale(1)' }], 320)
      ping(crystal)
    }
    const p = new Vector3(plot.x, deckHeight + (crystal ? 6 : 1.1), plot.z).project(camera)
    if (quiet || Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) > 1) {
      arrival()
      continue
    }
    const x = (1 + p.x) * innerWidth / 2, y = (1 - p.y) * innerHeight / 2
    const bounds = icon.getBoundingClientRect()
    const dx = bounds.left + bounds.width / 2 - x, dy = bounds.top + bounds.height / 2 - y
    if (crystal) {
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3
        const spark = document.createElement('i')
        spark.className = 'zora-spark'
        void fly(spark, x, y, [
          { transform: 'scale(0)' },
          { transform: `translate(${32 * Math.sin(a)}px,${32 * Math.cos(a)}px) scale(1.1)` },
          { transform: `translate(${56 * Math.sin(a)}px,${56 * Math.cos(a)}px) scale(0)` },
        ], 670)
      }
    }
    void fly(icon.cloneNode(true) as SVGElement, x, y, [
      { transform: 'scale(0.25)', easing: 'ease-out' },
      { transform: `translateY(-56px) rotate(${crystal ? 0 : 25}deg) scale(1.25)`, offset: 0.28 },
      { transform: 'translateY(-48px) scale(1.1)', offset: 0.42, easing: 'ease-in' },
      { transform: `translate(${dx * 0.46}px,${dy * 0.48 - 72}px) scale(1)`, offset: 0.72 },
      { transform: `translate(${dx}px,${dy}px) scale(0.7)` },
    ], 1150).then(arrival)
  }
}
