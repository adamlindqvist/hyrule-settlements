import { Color, Euler, IcosahedronGeometry, MathUtils, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Batch } from '../world/geometry.ts'

// Each rock starts as a sphere. Flatten its faces and shear the strata,
// keeping shared corners together so the cracks never open into holes.
function rock(b: Batch, x: number, y: number, z: number, w: number, h: number, d: number,
  seed: number, color: string, tilt = 0, detail = 2) {
  const sphere = new IcosahedronGeometry(1, detail)
  const points = sphere.getAttribute('position')
  const p = new Vector3()
  const tint = new Color(color)
  const { sin, cos, abs } = Math
  for (let i = 0; i < points.count; i++) {
    p.fromBufferAttribute(points, i)
    const grain = sin(p.x * 7 + seed + p.z * 3) * cos(p.y * 8 + seed) + .4 * sin(15 * p.z + p.x * 9)
    const seam = sin(9 * p.y + p.x * 2 + sin(p.z * 4 + seed))
    const radius = (1 + grain * .065 + seam * .035) /
      Math.pow(p.x ** 4 + p.y ** 4 + p.z ** 4, .25)
    p.multiplyScalar(radius)
    const shade = .86 + .17 * grain + .15 * p.y - (abs(seam) < .16 ? .26 : 0)
    b.positions.push(x + w * p.x + tilt * p.y, y + h * p.y + tilt * p.x, z + d * p.z)
    b.colors.push(tint.r * shade, tint.g * shade, tint.b * shade)
  }
  sphere.dispose()
}

export function giantParts() {
  const trunk = new Batch(), arm = new Batch(), leg = new Batch()
  rock(trunk, -.08, -.4, 0, .56, .28, .45, 11, '#35585c')
  rock(trunk, 0, 0, 0, .96, .54, .62, 3, '#61828a', .105, 6)
  rock(trunk, -.51, .49, -.09, .146, .17, .14, 4, '#00ffda', -.022, 1)
  rock(trunk, -.48, .62, -.09, .093, .045, .095, 6, '#77fff2', 0, 0)
  rock(arm, 0, -.07, 0, .19, .23, .19, 5, '#466871')
  rock(arm, 0, -.32, .025, .154, .19, .15, 2, '#56757c')
  rock(arm, 0, -.66, .05, .345, .33, .34, 7, '#567781', .045, 4)
  rock(leg, 0, -.09, 0, .138, .16, .14, 8, '#38565b')
  rock(leg, 0, -.304, .045, .175, .137, .2, 9, '#4b6a71')
  return { trunk: trunk.geometry(), arm: arm.geometry(), leg: leg.geometry() }
}

export const hipHeight = .44
export const shoulderWidth = .91
export const armSpread = .32

export const contactTime = .98
export const recoveryEnd = 1.76
export type Strike = { age: number; hand: number }

// Rotate the shoulder back as the fist rises. Lead the downswing with
// the whole slab, then let the fist catch up and stay planted briefly.
export function giantPose(step: number, strike?: Strike) {
  const age = strike?.age ?? 0
  const hand = strike?.hand ?? 1
  const raise = MathUtils.smoothstep(age, 0, .63)
  const release = MathUtils.smoothstep(age, 1.18, recoveryEnd)
  const turn = MathUtils.smoothstep(age, .64, contactTime)
  const fall = MathUtils.clamp((age - .72) / (contactTime - .72), 0, 1) ** 2
  const wind = raise * (1 - turn)
  const hit = turn * (1 - release)
  const rebound = MathUtils.smoothstep(age, contactTime, 1.13) * (1 - release)
  const y = 1.1 + .044 * Math.abs(step) + .09 * wind - .037 * hit + .055 * rebound
  const yaw = .055 * step + hand * (.38 * wind - 1.29 * hit)
  function arm(side: number) {
    if (side !== hand) return { pitch: .29 * side * step - .42 * wind + .24 * hit, roll: side * (armSpread + .42 * hit) }
    return {
      pitch: .29 * side * step - 2.92 * raise * (1 - fall) - .18 * fall * (1 - release),
      roll: side * (armSpread + .42 * wind - .14 * hit),
    }
  }
  return { y, yaw, roll: .06 * step + hand * .14 * wind, arm }
}

// Use the same shoulder and fist pivots as the renderer for impact debris.
export function giantContact(hand: number) {
  const pose = giantPose(0, { age: contactTime, hand })
  const arm = pose.arm(hand)
  return new Vector3(0, -.66, .05)
    .applyEuler(new Euler(arm.pitch, 0, arm.roll, 'YXZ'))
    .add(new Vector3(hand * shoulderWidth, -.08, 0))
    .applyEuler(new Euler(0, pose.yaw, pose.roll, 'YXZ'))
    .add(new Vector3(0, pose.y, 0))
}

export function giantPortrait() {
  const { trunk, arm, leg } = giantParts()
  const pieces = [trunk.translate(0, 1.1, 0)]
  for (const side of [-1, 1]) {
    pieces.push(arm.clone().rotateZ(side * armSpread).translate(side * shoulderWidth, 1.02, 0))
    pieces.push(leg.clone().translate(side * .32, hipHeight, 0))
  }
  return mergeGeometries(pieces)
}
