import { repairDuration, warningDuration, type Raids } from '../life/raids.ts'
import { smooth } from './field.ts'

export function bloodMoonIntensity({ phase, remaining }: Pick<Raids, 'phase' | 'remaining'>) {
  switch (phase) {
    case 'warning':
      return smooth(0, warningDuration, warningDuration - remaining)
    case 'battle':
      return 1
    case 'repair':
      return 1 - smooth(0, 5, repairDuration - remaining)
    case 'quiet':
      return 0
  }
}
