import { flight, type Power } from './powers.ts'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')

export function drawPower(c: CanvasRenderingContext2D, kind: Power, age: number, x: number, y: number, radius: number) {
  c.save()
  c.translate(x, y)
  const fire = kind === 'fireball'
  const color = fire ? '#ff611d' : '#46beff'
  const core = fire ? '#fff29b' : '#eeffff'
  const t = fire ? (age - flight) / (0.85 - flight) : age / 0.65
  c.lineCap = c.lineJoin = 'round'
  c.shadowColor = color
  c.shadowBlur = 12
  if (t < 0) {
    // A hot core with a curved trail, converging on the moving target.
    for (let i = 9; i >= 0; i--) {
      const k = -t + i * .039
      const size = 20 - 1.65 * i
      const px = reduced.matches ? 0 : -k * 116
      const py = reduced.matches ? -26 : -k * (180 + k * 120)
      c.globalAlpha = 1 - i * .095
      c.fillStyle = i ? '#ff9c24' : color
      c.beginPath()
      c.arc(px, py, size, 0, Math.PI * 2)
      c.fill()
      if (!i) {
        c.fillStyle = core
        c.beginPath()
        c.arc(px, py, 13, 0, Math.PI * 2)
        c.fill()
      }
    }
  } else if (t < 1) {
    c.globalAlpha = 1 - t
    if (!fire) {
      c.beginPath()
      c.moveTo(-48, reduced.matches ? -115 : -y - 10)
      c.lineTo(14, -94)
      c.lineTo(-14, -83)
      c.lineTo(7, -47)
      c.lineTo(-10, -39)
      c.lineTo(0, 0)
      c.moveTo(-14, -83)
      c.lineTo(-40, -74)
      c.lineTo(-52, -44)
      for (const width of [12, 5]) {
        c.lineWidth = width
        c.strokeStyle = width === 5 ? core : color
        c.stroke()
      }
    }
    const r = (fire ? radius : 42) * (reduced.matches ? .7 : .2 + .8 * Math.sqrt(t))
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, r)
    glow.addColorStop(0, core)
    glow.addColorStop(.52, color + 'b0')
    glow.addColorStop(1, color + '00')
    c.fillStyle = glow
    c.fillRect(-r, -r, 2 * r, 2 * r)
    c.lineWidth = 4
    c.strokeStyle = core
    c.beginPath()
    c.ellipse(0, 0, r, r * .67, 0, 0, Math.PI * 2)
    c.stroke()
    if (!reduced.matches) {
      c.fillStyle = core
      for (let i = 0; i < 13; i++) {
        c.rotate(Math.PI * 2 / 13)
        c.fillRect(r * (i % 2 ? .77 : 1), -2, 13 * (1 - t), 4)
      }
    }
  }
  c.restore()
}
