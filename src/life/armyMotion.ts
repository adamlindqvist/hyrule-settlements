import { raiderTypes } from './waves.ts'

// Radians per world unit. Each leg follows the distance travelled, even
// when the army changes pace or an ice tower slows an individual.
const styles = {
  [raiderTypes.regular.variant]: { cadence: 6.6, stride: .57, bounce: .071, roll: .105, pump: .64 },
  [raiderTypes.runner.variant]:  { cadence: 7.3, stride: .70, bounce: .026, roll: .045, pump: .76 },
  [raiderTypes.brute.variant]:   { cadence: 4.6, stride: .64, bounce: .043, roll: .083, pump: .34 },
  [raiderTypes.chief.variant]:   { cadence: 5.3, stride: .46, bounce: .038, roll: .155, pump: .29 },
}

export function armyMotion(v: number, distance: number, offset: number, gait: number, swing: number) {
  const style = styles[v as keyof typeof styles]
  const wave = gait * Math.sin(distance * style.cadence + offset)
  const step = Math.abs(wave)
  // The simulation counts down from .32s. Both envelopes vanish at rest.
  const phase = 1 - swing / .32
  const hit = 4 * phase * (1 - phase)
  const sweep = hit * (2 * phase - 1) * 2.6
  const motion = {
    leg: wave * style.stride, pump: wave * style.pump,
    bob: step * style.bounce, roll: wave * style.roll,
    pitch: 0, twist: 0, nod: 0, lift: 0, guard: 0, yaw: 0, wrist: 0,
  }
  switch (v) {
    case raiderTypes.runner.variant:
      // Low, twisting run and a quick cross-body slash.
      motion.twist = .21 * wave - .39 * sweep
      motion.pitch = .09 * step + .18 * hit
      motion.nod = -.12 * hit
      motion.lift = 1.36 * hit
      motion.guard = -.46 * hit
      motion.yaw = -.72 * sweep
      motion.wrist = .97 * hit
      break
    case raiderTypes.brute.variant:
      // Raise the club, then drop the shoulders into the blow.
      motion.pitch = .045 * step + .22 * sweep + .11 * hit
      motion.twist = -.13 * wave - .22 * sweep
      motion.nod = .095 * sweep
      motion.lift = 1.68 * hit - .52 * sweep
      motion.guard = .47 * hit
      motion.wrist = 1.66 * hit + .48 * sweep
      break
    case raiderTypes.chief.variant:
      // Heavy side-to-side steps, then a broad sweep of the sceptre.
      motion.roll += .14 * sweep
      motion.twist = .11 * wave - .56 * sweep
      motion.pitch = .12 * hit
      motion.nod = -.065 * step + .15 * hit
      motion.lift = 1.08 * hit
      motion.guard = .69 * hit
      motion.yaw = -.42 * sweep
      motion.wrist = 1.13 * hit
      break
    default:
      // Bounding steps and a short diagonal club strike.
      motion.twist = -.17 * wave - .29 * sweep
      motion.pitch = .16 * hit
      motion.roll -= .19 * sweep
      motion.nod = .12 * step + .11 * sweep
      motion.lift = 1.32 * hit - .21 * sweep
      motion.guard = -.24 * hit
      motion.yaw = -.32 * hit
      motion.wrist = 1.42 * hit
  }
  return motion
}
