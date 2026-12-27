import { icePosition, type IceTowers } from './iceTowers.ts'

type Screen = { x: number; y: number; pixelsPerUnit: number; behind: boolean }

export function drawSnowflake(c: CanvasRenderingContext2D, p: Screen) {
  if (p.behind) return
  c.save()
  c.translate(p.x, p.y - 17)
  c.beginPath()
  for (let i = 0; i < 6; i++) {
    c.rotate(Math.PI / 3)
    c.moveTo(0, 0)
    c.lineTo(0, 10)
    c.moveTo(-3, 7)
    c.lineTo(0, 4)
    c.lineTo(3, 7)
  }
  c.lineCap = c.lineJoin = 'round'
  c.lineWidth = 5
  c.strokeStyle = '#0068bc'
  c.stroke()
  c.lineWidth = 2
  c.strokeStyle = '#ecffff'
  c.stroke()
  c.restore()
}

export function drawIce(c: CanvasRenderingContext2D, ice: IceTowers,
  project: (x: number, y: number, z: number) => Screen) {
  for (const shot of ice.shots) {
    c.save()
    for (let i = 9; i >= 0; i--) {
      const age = shot.age - i * .023
      if (age < 0) continue
      const { x, y, z } = icePosition(shot, age)
      const p = project(x, y, z)
      if (p.behind) continue
      const r = Math.max(10, Math.min(28, p.pixelsPerUnit * .57)) * (1 - i * .084)
      c.globalAlpha = 1 - i * .094
      c.fillStyle = '#3ddfff'
      if (!i) {
        const light = c.createRadialGradient(p.x - r * .26, p.y - r * .28, 0, p.x, p.y, r)
        light.addColorStop(0, '#ffffff')
        light.addColorStop(.52, '#97faff')
        light.addColorStop(1, '#257dff')
        c.fillStyle = light
        c.shadowBlur = 17
        c.shadowColor = '#55fbff'
      }
      c.beginPath()
      c.arc(p.x, p.y, r, 0, Math.PI * 2)
      c.fill()
      if (!i) {
        c.lineWidth = 2
        c.strokeStyle = '#edffff'
        c.stroke()
      } else {
        c.fillStyle = '#fff'
        c.fillRect(p.x + Math.cos(i * 5) * r * 2, p.y + Math.sin(i * 5) * r * 2, 4, 4)
      }
    }
    c.restore()
  }
}
