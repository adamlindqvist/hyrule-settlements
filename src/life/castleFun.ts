import { smooth } from '../world/field.ts'

// Counts the taps on everything playful at Ganondorf's castle. Each owner
// compares the count with the last one it saw and runs its own clock.
export const taps = { guard: 0, bats: 0, boss: 0 }
export type CastleToy = keyof typeof taps

// The guard jumps up, salutes and dozes off again. All ages are in seconds.
export const guardDuration = 4.4
export function guardMood(age: number) {
  if (age < 0 || age >= guardDuration) return { awake: 0, salute: 0, hop: 0 }
  return {
    awake: smooth(0, 0.22, age) * (1 - smooth(3.3, guardDuration, age)),
    salute: smooth(0.45, 0.75, age) * (1 - smooth(2.7, 3.1, age)),
    hop: age < 0.5 ? Math.sin((Math.PI * age) / 0.5) : 0,
  }
}

const moves = ['stamp', 'swirl', 'laugh'] as const
export const moveDuration = 2.4
// Ganondorf answers each tap with the next of his three moves.
export function bossMove(count: number, age: number) {
  const pose = { stamp: 0, swirl: 0, turn: 0, laugh: 0 }
  if (!count || age < 0 || age >= moveDuration) return pose
  const move = moves[(count - 1) % moves.length]
  const ease = smooth(0, 0.3, age) * (1 - smooth(moveDuration - 0.4, moveDuration, age))
  pose[move] = ease
  if (move === 'swirl') pose.turn = 2 * Math.PI * smooth(0.25, 1.7, age)
  return pose
}

export const flockSize = 14
export const flightDuration = 9
// Bats burst out of the keep, circle the towers and return to the crown.
export function batPosition(i: number, age: number) {
  const t = Math.min(1, Math.max(0, (age - i * 0.06) / (flightDuration - flockSize * 0.06)))
  const out = smooth(0, 0.22, t) * (1 - smooth(0.76, 1, t))
  const angle = i * 2.4 + t * 9.5 * (i % 2 ? 1 : 0.86)
  const r = 2 + out * (17 + (i % 5) * 2.2)
  return {
    x: Math.sin(angle) * r,
    y: 28 - out * (3 + (i % 4) * 3.4) + 1.4 * out * Math.sin(age * 1.7 + i),
    z: Math.cos(angle) * r - 5,
    heading: angle + Math.PI / 2,
    size: smooth(0, 0.05, t) * (1 - smooth(0.95, 1, t)),
  }
}
