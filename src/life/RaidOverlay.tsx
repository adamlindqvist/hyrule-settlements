import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { Vector3 } from 'three'
import { useGame } from '../store'
import { roof } from '../view'
import { height } from '../world/field'
import { raiderTypes } from './waves'
import { bonusPeaceMinutes, flightDuration, orbDuration, repairDuration, type Raids } from './raids'

function ring(audio: AudioContext) {
  for (const delay of [0, 0.62, 1.24]) {
    for (const frequency of [523, 1053, 1570]) {
      const start = audio.currentTime + delay
      const tone = audio.createOscillator()
      const gain = audio.createGain()
      tone.frequency.value = frequency
      gain.gain.setValueAtTime(0.001, start)
      gain.gain.exponentialRampToValueAtTime(60 / frequency, start + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.6)
      tone.connect(gain).connect(audio.destination)
      tone.start(start)
      tone.stop(start + 1.62)
    }
  }
}

function updateRaidControl(raids: Raids) {
  useGame.setState({
    startRaid: raids.phase === 'quiet' ? () => raids.startNow(useGame.getState().world) : null,
  })
}

export function RaidOverlay({ raids }: { raids: Raids }) {
  const layer = useRef<HTMLCanvasElement | null>(null)
  const portrait = useRef<HTMLImageElement | null>(null)
  const audio = useRef<AudioContext | null>(null)
  const last = useRef(raids.phase)
  useEffect(() => {
    updateRaidControl(raids)
    const image = new Image()
    image.src = import.meta.env.BASE_URL + 'ganondorf.png'
    portrait.current = image
    const canvas = document.createElement('canvas')
    canvas.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1'
    canvas.style.display = 'none'
    document.body.append(canvas)
    layer.current = canvas
    function unlock() {
      if (!window.AudioContext) return
      audio.current ??= new AudioContext()
      if (audio.current.state === 'suspended') void audio.current.resume()
    }
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
      void audio.current?.close()
      audio.current = null
      useGame.setState({ startRaid: null })
      canvas.remove()
    }
  }, [raids])

  useFrame(({ camera, size, clock }) => {
    const layerCanvas = layer.current
    if (!layerCanvas) return
    const { phase, damage, remaining, effects } = raids
    if (phase !== last.current) {
      if (phase === 'warning' && audio.current) ring(audio.current)
      updateRaidControl(raids)
      last.current = phase
    }
    const escaping = raids.bossDefeated && remaining > repairDuration - flightDuration
    const hidden = phase === 'quiet' ||
      (phase === 'repair' && !escaping && !damage.size && remaining < repairDuration - 4)
    const display = hidden ? 'none' : 'block'
    if (layerCanvas.style.display !== display) layerCanvas.style.display = display
    if (hidden) return
    const c = layerCanvas.getContext('2d')!
    const { width: w, height: h } = size
    const scale = Math.min(2, window.devicePixelRatio)
    if (
      layerCanvas.width !== Math.round(w * scale) ||
      layerCanvas.height !== Math.round(h * scale)
    ) {
      layerCanvas.width = Math.round(w * scale)
      layerCanvas.height = Math.round(h * scale)
    }
    c.setTransform(scale, 0, 0, scale, 0, 0)
    c.clearRect(0, 0, w, h)
    const project = (x: number, y: number, z: number) => {
      const p = new Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse)
      const pixelsPerUnit = (h * camera.projectionMatrix.elements[5]) / (2 * Math.max(1, -p.z))
      p.applyMatrix4(camera.projectionMatrix)
      return {
        pixelsPerUnit,
        x: ((1 + p.x) * w) / 2,
        y: ((1 - p.y) * h) / 2,
        behind: p.z > 1 || p.z < -1,
      }
    }
    function bar(p: ReturnType<typeof project>, value: number, color: string, width = 29) {
      if (p.behind) return
      const scale = Math.min(1, Math.max(0.35, p.pixelsPerUnit / 24))
      c.save()
      c.translate(p.x, p.y)
      c.scale(scale, Math.max(0.55, scale))
      c.fillStyle = '#281d18'
      c.beginPath()
      c.roundRect(-width / 2 - 2, -2, width + 4, 8, 4)
      c.fill()
      c.fillStyle = color
      c.fillRect(-width / 2, 0, width * value, 4)
      c.restore()
    }
    const alive = phase === 'repair' ? [] : raids.trolls.filter((t) => t.hp > 0)
    for (const t of alive) {
      const chief = t.kind === 'chief' || t.kind === 'ganondorf'
      bar(
        project(t.x, t.y + 2.1 * raiderTypes[t.kind].scale, t.z),
        t.hp,
        chief ? '#ffca45' : '#ff674b',
        chief ? 45 : 29,
      )
    }
    for (const f of raids.defenders.values()) {
      if (f.hp && (f.hp < 1 || f.cooldown > 0)) bar(project(f.x, f.y + 2.1, f.z), f.hp, '#8be870')
    }
    for (const b of useGame.getState().world.buildings) {
      const loss = damage.get(b.id)
      if (!loss) continue
      const p = project(b.x, height(b.x, b.z) + Math.max(1.4, roof[b.kind] * raids.buildingScale(b.id)), b.z)
      bar(p, 1 - loss, phase === 'repair' ? '#89e98b' : '#ffc452', 48)
      if (p.behind || phase === 'repair') continue
      for (let i = 0; i < 5; i++) {
        const t = (clock.elapsedTime * 0.6 + i / 5) % 1
        c.fillStyle = 'rgba(77,57,51,' + (1 - t) * 0.7 + ')'
        c.beginPath()
        c.arc(p.x + Math.sin(i + t * 3) * 7, p.y - 8 - t * 36, 3 + t * 9, 0, Math.PI * 2)
        c.fill()
      }
    }
    for (const e of effects) {
      if (e.age < 0) continue
      const p = project(e.x, e.y + 1, e.z)
      if (p.behind) continue
      if (e.kind === 'orb') {
        const a = project(e.from.x, e.from.y + 1, e.from.z)
        if (a.behind) continue
        const progress = e.age / orbDuration
        const r = Math.min(33, Math.max(6, p.pixelsPerUnit * 0.4))
        c.save()
        for (let i = 5; i >= 0; i--) {
          const k = Math.max(0, progress - i * 0.046)
          const x = a.x + (p.x - a.x) * k
          const y = a.y + (p.y - a.y) * k - r * 9 * k * (1 - k)
          c.beginPath()
          c.arc(x, y, r * (1 - i * 0.14), 0, Math.PI * 2)
          c.fillStyle = i ? '#9a39df88' : '#210d39'
          c.shadowBlur = r
          c.shadowColor = '#b324ff'
          c.fill()
          if (!i) {
            c.strokeStyle = '#e78aff'
            c.lineWidth = 2
            c.stroke()
          }
        }
        c.restore()
        continue
      }
      if (e.from) {
        const t = e.age / 0.25
        if (t > 1) continue
        const a = project(e.from.x, e.from.y + 1, e.from.z)
        if (a.behind) continue
        c.strokeStyle = '#fff4af'
        c.lineWidth = 3
        c.beginPath()
        for (const k of [Math.max(0, t - 0.17), t])
          c.lineTo(a.x + (p.x - a.x) * k, a.y + (p.y - a.y) * k - 60 * k * (1 - k))
        c.stroke()
        continue
      }
      const smoke = e.kind === 'smoke'
      const t = e.age / (smoke ? 0.85 : 0.38)
      if (t > 1) continue
      c.globalAlpha = 1 - t
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4
        c.save()
        c.translate(p.x, p.y - (smoke ? t * 28 : 0))
        c.rotate(a)
        c.fillStyle = smoke ? '#fff6dc' : i % 2 ? '#ff943e' : '#fff3a0'
        if (smoke) {
          c.beginPath()
          c.arc(16 * t, 0, 6 + t * 6, 0, 2 * Math.PI)
          c.fill()
        } else c.fillRect(t * 21, -1.6, 10 * (1 - t), 3.2)
        c.restore()
      }
      c.globalAlpha = 1
    }
    const leads = alive.filter((t, i) => alive.findIndex((other) => other.group === t.group) === i)
    const lead = leads[0]
    const seconds = Math.ceil(remaining)
    const boss = !!raids.boss
    let label: string
    if (phase === 'warning') {
      let warning = leads.length > 1 ? 'Från två håll!' : 'Trollanfall!'
      if (boss) warning = 'Ganondorf'
      label = warning + ' · ' + (alive.length - Number(boss)) + ' troll · ' + seconds + ' s'
    } else if (phase === 'battle') {
      const timer = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
      label = (boss ? 'Ganondorf' : 'Trollanfall!') + ' · ' + alive.length + ' kvar · ' + timer
    } else if (escaping) {
      label = 'Ganondorf flyr! · ' + bonusPeaceMinutes + ' min extra fred'
    } else {
      label = damage.size ? 'Byn repareras · ' + seconds + ' s' : 'Faran är över!'
    }
    const y = w < 680 ? 101 : 42
    c.font = w < 360 ? '600 16px Georgia, serif' : '600 19px "EB Garamond", Georgia, serif'
    const portraitWidth = boss ? 46 : 0
    const padding = 34 + leads.length * 28 + portraitWidth
    const width = Math.min(w - 12, c.measureText(label).width + padding)
    c.fillStyle = lead ? '#62281eee' : '#153e35ee'
    c.strokeStyle = '#ffdb87'
    c.lineWidth = 2
    c.beginPath()
    c.roundRect((w - width) / 2, y - 21, width, 42, 21)
    c.fill()
    c.stroke()
    c.textAlign = 'center'
    c.fillStyle = '#fff3cd'
    c.fillText(label, w / 2 + (leads.length === 1 ? 14 : 0) + portraitWidth / 2, y + 6, width - padding)
    if (boss && portrait.current?.naturalWidth) {
      const x = (w - width) / 2 + 60
      c.save()
      c.beginPath()
      c.arc(x, y, 23, 0, Math.PI * 2)
      c.fillStyle = '#2c1227'
      c.fill()
      c.stroke()
      c.clip()
      c.drawImage(portrait.current, 31, 0, 124, 124, x - 24, y - 22, 48, 48)
      c.restore()
    }
    for (const [index, t] of leads.entries()) {
      const p = project(t.x, t.y + 2.1 * raiderTypes[t.kind].scale, t.z)
      const angle = Math.atan2(p.y - h / 2, p.x - w / 2) + (p.behind ? Math.PI : 0)
      if (!p.behind) {
        const top = p.y - 12 + 3 * Math.sin(clock.elapsedTime * 5)
        c.beginPath()
        c.moveTo(p.x, top)
        c.lineTo(p.x - 8, top - 10)
        c.lineTo(p.x + 8, top - 10)
        c.closePath()
        c.strokeStyle = '#602318'
        c.fillStyle = '#ffcb5c'
        c.stroke()
        c.fill()
      }
      c.save()
      c.translate(index ? (w + width) / 2 - 23 : (w - width) / 2 + 23, y)
      c.rotate(angle)
      c.beginPath()
      c.moveTo(12, 0)
      c.lineTo(-8, -8)
      c.lineTo(-4, 0)
      c.lineTo(-8, 8)
      c.fillStyle = '#ffcf64'
      c.fill()
      c.restore()
    }
  })
  return null
}
