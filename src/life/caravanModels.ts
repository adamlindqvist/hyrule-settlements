import { CircleGeometry, Float32BufferAttribute } from 'three'
import { Batch, tau } from '../world/geometry.ts'
import { gem } from '../build/zoraModels.ts'
import { residents } from './zoraFigures.ts'

const gold = '#ffbf40', oak = '#ac5829', blue = '#135282', mint = '#42eddd'

export function caravanModels() {
  const wagon = new Batch(), wheel = new Batch(), fish = new Batch(), crystals = new Batch(), timber = new Batch()
  wagon.box(0, 0.51, 0, 1.22, 0.19, 1.58, oak)
  wagon.box(0, 0.42, 0, 1.59, 0.12, 0.12, blue)
  for (const s of [-1, 1]) {
    wagon.box(s * 0.57, 0.74, 0, 0.11, 0.38, 1.58, blue)
    wagon.box(0, 0.74, s * 0.74, 1.12, 0.38, 0.1, blue)
    wagon.box(s * 0.57, 0.95, 0, 0.14, 0.08, 1.62, gold)
    wagon.box(0, 0.95, s * 0.74, 1.12, 0.08, 0.12, gold)
    wagon.box(0, 0.84, s * 1.18, 0.79, 0.095, 0.095, gold)
    for (const x of [-0.29, 0.29]) wagon.box(x, 0.83, s * 0.96, 0.09, 0.1, 0.53, oak)
    for (const z of [-0.59, 0.59])
      wagon.box(s * 0.63, 0.75, z, 0.08, 0.25, 0.25, mint, Math.PI / 4, Math.PI / 2)
  }
  for (let i = 0; i < 16; i++) {
    const a = tau * i / 16
    wheel.box(-0.38 * Math.sin(a), 0.38 * Math.cos(a), 0, 0.16, 0.105, 0.14, '#64351e', a)
    if (i % 2 === 0)
      wheel.box(-0.19 * Math.sin(a), 0.19 * Math.cos(a), 0, 0.067, 0.35, 0.085, oak, a)
  }
  wheel.box(0, 0, 0, 0.19, 0.19, 0.19, gold)
  for (const [x, y] of [[-0.31, 0.28], [0.31, 0.28], [0, 0.56]]) {
    fish.column(x, -0.42, -y, 0.055, 0.235, 0.58, 8, '#ff7628')
    fish.column(x, 0.16, -y, 0.235, 0, 0.36, 8, '#ffbc49')
    fish.tri([x, -0.27, -y], [x - 0.19, -0.65, -y - 0.15], [x + 0.19, -0.65, -y - 0.15], '#ff562c')
    fish.box(x, 0.27, -y - 0.16, 0.085, 0.08, 0.09, '#151c39')
  }
  for (const s of [-1, 1]) {
    gem(crystals, s * 0.3, 0, -0.28, 0.27, '#9250ff')
    gem(crystals, s * 0.28, 0, 0.34, 0.22, mint)
  }
  gem(crystals, 0, 0.35, 0.04, 0.32, '#bd67ff')
  for (const [x, y] of [[-0.32, 0.22], [0, 0.22], [0.32, 0.22], [-0.16, 0.5], [0.16, 0.5]]) {
    timber.column(x, -0.79, -y, 0.16, 0.16, 1.58, 9, oak)
    for (const s of [-1, 1]) timber.column(x, s * 0.79, -y, 0.13, 0.13, s * 0.012, 9, '#ffd68a')
  }
  // Fade from the centre of the contact shadow to a transparent rim.
  const shadow = new CircleGeometry(1, 16).rotateX(-Math.PI / 2)
  const color = new Float32BufferAttribute(shadow.getAttribute('position').count * 4, 4)
  for (let i = 0; i < color.count; i++) color.setXYZW(i, 1, 1, 1, i === 0 ? 1 : 0)
  shadow.setAttribute('color', color)
  return { ...residents(), shadow, wagon: wagon.geometry(), wheel: wheel.geometry().rotateY(Math.PI / 2), fish: fish.geometry().rotateX(Math.PI / 2),
    crystals: crystals.geometry(), timber: timber.geometry().rotateX(Math.PI / 2) }
}
