import type { Structure, World } from '../build/planning.ts'
import { prices } from './forestry.ts'

export const fullRepairSeconds = 30

export function repairSeconds(loss: number) {
  return Math.round(loss * fullRepairSeconds * 10) / 10
}

export function bulkRepairSeconds(w: World) {
  return w.buildings.reduce((longest, b) => w.repairs?.[b.id] ? longest :
    Math.max(longest, repairSeconds(w.damage?.[b.id] ?? 0)), 0)
}

export function repairCost(w: World, b: Structure) {
  const loss = w.damage?.[b.id] ?? 0
  if (!loss || w.repairs?.[b.id]) return 0
  // Previously free buildings still require timber to restore.
  const value = prices[b.kind] ?? (b.kind === 'wall' ? 2 : 10)
  // Hits deal whole percentage points. Round before charging whole logs.
  return Math.max(1, Math.ceil(value * Math.round(loss * 100) / 200))
}

export function repairTotal(w: World) {
  return w.buildings.reduce((sum, b) => sum + repairCost(w, b), 0)
}
