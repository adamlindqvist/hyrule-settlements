import { smooth } from './field.ts'

// Every flash swells and fades softly, and at least three seconds pass between
// two of them. Young or photosensitive players must never see a strobe.
export const flashCycle = 7
export function flashAt(time: number) {
  const n = Math.floor(time / flashCycle)
  const roll = (salt: number) => {
    const v = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453
    return v - Math.floor(v)
  }
  const age = time - n * flashCycle - 0.5 - 3 * roll(1)
  return { power: smooth(0, 0.28, age) * (1 - smooth(0.4, 1.7, age)), angle: 2 * Math.PI * roll(2), reach: 14 + 16 * roll(3) }
}

// The daylight dims while the camera looks at the castle. The distance runs from
// the lookout to the camera's focus, and the meadow begins 42 units away.
export const stormShade = (distance: number) => 1 - smooth(24, 41, distance)
