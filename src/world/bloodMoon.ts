import { warningDuration, type Raids } from '../life/raids.ts'
import { smooth } from './field.ts'

export function bloodMoonIntensity({ phase, remaining, recoveryDuration }: Pick<Raids, 'phase' | 'remaining' | 'recoveryDuration'>) {
  switch (phase) {
    case 'warning':
      return smooth(0, warningDuration, warningDuration - remaining)
    case 'battle':
    case 'triumph':
    case 'march':
      return 1
    case 'repair':
      return 1 - smooth(0, Math.min(5, recoveryDuration), recoveryDuration - remaining)
    case 'quiet':
      return 0
  }
}
