import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Batch, tau } from '../world/geometry.ts'
import { random } from '../world/field.ts'
import { cup, pivot, restAngle } from '../life/catapults.ts'

const iron = '#384055', brass = '#ffc34c', timber = '#8d4825', oak = '#cd7a38', dark = '#542c22'

function platform() {
  const b = new Batch()
  b.column(0, -1.2, 0, 2.26, 2.26, 1.47, 20, '#776555')
  for (let i = 0; i < 16; i++) {
    const a = i * tau / 16
    b.box(2.07 * Math.sin(a), .21, 2.07 * Math.cos(a), .78, .43, .47,
      ['#b2a292', '#e4c59f', '#c4ae90'][i % 3], 0, a)
  }
  b.column(0, .27, 0, 1.94, 1.9, .18, 24, iron)
  b.column(0, .45, 0, 1.88, 1.88, .065, 24, brass)
  return b.geometry()
}

function carriage() {
  const b = new Batch()
  b.column(0, .51, 0, 1.89, 1.84, .19, 24, dark)
  for (let i = -4; i <= 4; i++) {
    const x = i * .38
    b.box(x, .73, 0, .37, .1, 2 * Math.sqrt(1.84 ** 2 - (Math.abs(x) + .18) ** 2), i % 2 ? oak : timber)
  }
  for (const s of [-1, 1]) {
    b.box(s * .88, .9, 0, .34, .31, 3.2, timber)
    b.box(0, .94, s * 1.12, 2.58, .22, .29, dark)
    for (const k of [-1, 1]) {
      // A-frame supports, brass-bound feet and rivets.
      b.box(s * .88, 1.46, k * .52, 1.57, .26, .29, oak, -k * .83, -Math.PI / 2)
      b.box(s * .88, .97, k * 1.34, .36, .34, .17, iron)
      b.box(s * .88, 1.16, k * 1.34, .14, .06, .12, brass)
    }
    b.box(s * .88, pivot, 0, .4, .51, .49, iron)
    b.box(s * 1.12, pivot, 0, .13, .32, .32, brass)
    b.box(s * 1.22, pivot, 0, .12, .17, .17, dark)
    // Spoked winding wheels on either side of the axle.
    for (let i = 0; i < 12; i++) {
      const a = i * tau / 12
      b.box(s * 1.33, pivot + .6 * Math.cos(a), .6 * Math.sin(a), .33, .13, .14,
        i % 3 ? timber : brass, -a, -Math.PI / 2)
      if (i < 3) b.box(s * 1.33, pivot, 0, 1.21, .095, .09, oak, -a * 2, -Math.PI / 2)
    }
    b.box(s * 1.39, pivot, 0, .22, .22, .22, brass)
    b.box(s * .88, 1.51, 0, .38, .58, .15, '#b42c29')
    b.box(s * .88, 1.48, .09, .16, .16, .04, brass, Math.PI / 4)
  }
  b.box(0, pivot, 0, 2.37, .26, .27, dark)
  return b.geometry()
}

function arm() {
  const b = new Batch()
  b.box(0, 0, -.49, .28, .3, 2.66, oak)
  b.box(0, .14, -.47, .16, .05, 2.36, '#ffd083')
  for (const z of [-1.17, -.84, -.36, .35, .68])
    b.box(0, 0, z, .32, .36, .13, iron)
  b.box(0, 0, .8, .91, .54, .52, iron)
  for (const s of [-1, 1]) b.box(.32 * s, 0, .8, .1, .58, .56, brass)
  b.column(0, -.16, cup.z, .34, .7, .33, 12, timber)
  b.column(0, .15, cup.z, .7, .71, .1, 12, brass)
  b.column(0, .25, cup.z, .71, .67, .06, 12, iron)
  return b.geometry()
}

function boulder() {
  const b = new Batch()
  const rand = random(731)
  b.blob(0, 0, 0, .62, .64, .6, 9, '#696676', rand)
  for (let i = 0; i < b.colors.length; i += 9) {
    const shade = .64 + rand() * .76
    for (let j = 0; j < 9; j++) b.colors[i + j] *= shade
  }
  return b.geometry()
}

export function catapultParts() {
  return { base: platform(), frame: carriage(), arm: arm(), stone: boulder() }
}

export function catapultPreview() {
  const parts = catapultParts()
  parts.arm.rotateX(restAngle).translate(0, pivot, 0)
  parts.stone.translate(0, cup.y, cup.z).rotateX(restAngle).translate(0, pivot, 0)
  const geometry = mergeGeometries(Object.values(parts))
  for (const part of Object.values(parts)) part.dispose()
  return geometry
}
