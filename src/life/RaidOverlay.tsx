import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { Vector3 } from 'three'
import { useGame } from '../store'
import { roof } from '../view'
import { height } from '../world/field'
import { repairSeconds } from './repairs'
import { raiderTypes } from './waves'
import { orbDuration, type Raids } from './raids'

// Offer a raid or an eruption only while it can start.
function updateControls(raids: Raids) {
  const { startRaid, startEruption, eruption } = useGame.getState()
  const { stage } = raids.eruption
  if (eruption !== stage) useGame.setState({ eruption: stage })
  const { canRaid } = raids
  if (!!startRaid !== canRaid)
    useGame.setState({ startRaid: canRaid ? () => raids.startNow(useGame.getState().world) : null })
  if (!!startEruption !== raids.canErupt)
    useGame.setState({ startEruption: raids.canErupt ? () => raids.erupt(useGame.getState().world) : null })
}

export function RaidOverlay({ raids }: { raids: Raids }) {
  const layer = useRef<HTMLCanvasElement | null>(null)
  const panel = useRef<HTMLElement | null>(null)
  useEffect(() => {
    updateControls(raids)
    const canvas = document.createElement('canvas')
    canvas.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1'
    canvas.style.display = 'none'
    document.body.append(canvas)
    layer.current = canvas
    return () => {
      useGame.setState({ startRaid: null, raidStatus: null, startEruption: null, eruption: null })
      canvas.remove()
    }
  }, [raids])

  useFrame(({ camera, size, clock }) => {
    const layerCanvas = layer.current
    if (!layerCanvas) return
    const { phase, damage, remaining, effects } = raids
    updateControls(raids)
    const previous = useGame.getState().raidStatus
    const status = raids.status
    if (!previous || previous.seconds !== status.seconds || previous.phase !== phase ||
      previous.alive !== status.alive || previous.repairing !== status.repairing || previous.duration !== status.duration ||
      previous.bridgeHits !== status.bridgeHits) {
      useGame.setState({ raidStatus: status })
    }
    const escaping = raids.bossDefeated && !!raids.returningBoss
    const resources = useGame.getState().gameMode === 'resources'
    const hidden = (phase === 'quiet' && !damage.size) ||
      (phase === 'repair' && !escaping && !damage.size && remaining < status.duration - 4)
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
    const alive = phase === 'repair' ? [] : raids.trolls.filter((t) => t.hp > 0 && !t.gateDelay)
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
    const { buildings, repairs } = useGame.getState().world
    for (const b of buildings) {
      const loss = damage.get(b.id)
      if (!loss) continue
      const p = project(b.x, height(b.x, b.z) + Math.max(1.4, roof[b.kind] * raids.buildingScale(b.id)), b.z)
      const job = resources && repairs?.[b.id]
      if (job && (phase === 'quiet' || phase === 'repair')) {
        bar(p, 1 - job.remaining / repairSeconds(job.loss), '#89e98b', 48)
        continue
      }
      bar(p, 1 - loss, raids.healing ? '#89e98b' : '#ffc452', 48)
      if (p.behind || raids.healing || phase === 'repair') continue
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
        c.save()
        const magic = e.kind === 'magic'
        c.strokeStyle = magic ? '#91ffff' : '#fff4af'
        c.lineWidth = magic ? 5 : 3
        if (magic) {
          c.shadowBlur = 10
          c.shadowColor = '#8348ff'
        }
        c.beginPath()
        for (const k of [Math.max(0, t - 0.17), t])
          c.lineTo(a.x + (p.x - a.x) * k, a.y + (p.y - a.y) * k - 60 * k * (1 - k))
        c.stroke()
        c.restore()
        continue
      }
      if (e.kind === 'heal' || e.kind === 'shield') {
        const t = e.age / 0.85
        c.save()
        c.globalAlpha = 1 - t
        c.translate(p.x, p.y - t * 26)
        if (e.kind === 'heal') {
          c.fillStyle = '#64ffb2'
          c.shadowColor = '#087050'
          c.shadowBlur = 4
          c.fillRect(-3, -10, 6, 20)
          c.fillRect(-10, -3, 20, 6)
        } else {
          c.strokeStyle = '#b2ffff'
          c.lineWidth = 4
          c.beginPath()
          c.arc(0, 0, 14 + 45 * t, 0, Math.PI * 2)
          c.stroke()
        }
        c.restore()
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
        c.fillStyle = smoke ? '#fff6dc' : e.kind === 'magic' ? (i % 2 ? '#a981ff' : '#8affff') : i % 2 ? '#ff943e' : '#fff3a0'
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
    if (!panel.current?.isConnected) panel.current = document.getElementById('raid-panel')
    panel.current?.toggleAttribute('data-split', leads.length > 1)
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
      panel.current?.style.setProperty(`--direction-${index}`, `${angle}rad`)
    }
  })
  return null
}
