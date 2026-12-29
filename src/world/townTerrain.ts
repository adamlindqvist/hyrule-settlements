import { goron, random, smooth, zoraSea } from './field.ts'
import { Batch, outer, tau, type Point } from './geometry.ts'

// Each town has its own ground, horizon and exit. Keep the saved plot
// coordinates so old platforms and terraces fit without resampling.
export function townTerrain(map: 'zora' | 'goron') {
  const lake = map === 'zora'
  const { x, z } = lake ? zoraSea : goron
  const exit = lake ? -Math.PI / 2 : 0
  const rand = random(lake ? 842 : 905)
  const b = new Batch()
  const colors = lake
    ? ['#75cbc3', '#78bf8a', '#4b9986', '#418092', '#51749b']
    : ['#753f42', '#a05040', '#783e41', '#643b46', '#493547']
  const radii = lake ? [0, 88, 93, 101, 121, 141, 180, 245, 345] : [0, 27, 38, 45, 59, 80, 120, 185, 310]
  let prev: Point[] = []
  for (const [j, radius] of radii.entries()) {
    const ring = Array.from({ length: 96 }, (_, i) => {
      const a = i * tau / 96
      const pass = smooth(0.82, 0.99, Math.cos(a - exit))
      const hills = (1 - pass) * (0.65 + 0.24 * Math.sin(7 * a) + 0.34 * rand())
      const base = lake && j < 2 ? -2 : 1.48
      const rise = [0, 0, 0, 5, 17, 9, 29, 17, 4][j]
      return outer(x, base + rise * hills, z, radius, a)
    })
    if (j) for (let i = 0; i < ring.length; i++) {
      const k = (i + 1) % ring.length
      b.quad(prev[i], ring[i], ring[k], prev[k], colors[Math.min(j - 1, 4)])
    }
    prev = ring
  }
  const peaks = lake ? 94 : 66
  for (let i = 0; i < peaks; i++) {
    const a = exit + 0.42 + (tau - 0.84) * i / peaks
    const r = (lake ? 124 : 68) + rand() * 49
    const [u, , v] = outer(x, 0, z, r, a)
    const h = 16 + rand() * 33
    const width = 10 + rand() * 17
    b.column(u, 0, v, width, width * 0.29, h * 0.85, 7, colors[i % 3 + 2])
    b.column(u, h * 0.85, v, width * 0.29, 0, h * 0.15, 7,
      lake && h > 34 ? '#cee8f0' : colors[i % 2 + 1])
  }
  // A small skyline beyond the pass, independent of the actual village.
  const [u, , v] = outer(x, 0, z, lake ? 167 : 133, exit)
  b.column(u, -1, v, 41, 18, 12, 12, '#5c9470')
  for (let i = -2; i <= 2; i++) {
    const px = u + i * Math.cos(exit) * 5, pz = v - i * Math.sin(exit) * 5
    const h = i === 0 ? 15 : 8 + Math.abs(i)
    b.column(px, 11, pz, 3.1, 2.8, h, 8, '#d4cbae')
    b.column(px, 11 + h, pz, 3.6, 0, 8, 8, '#375475')
  }
  return b
}
