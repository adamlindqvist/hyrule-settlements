import { readGoronPlots } from './build/goronPlots.ts'
import { readPlots } from './build/zoraPlots.ts'
import { repairSeconds } from './life/repairs.ts'
import type { GameMode } from './life/forestry.ts'
import { catalog, features, spells, type Structure, MAX_BOATS, roadWidths, type Point, type World } from './build/planning.ts'
import { LIMIT, fortress, eastLimit, northLimit, waterSize } from './world/field.ts'
import { restoreZora } from './world/zoraRoad.ts'
import { clearBuiltCamps } from './world/camps.ts'

import { home, legacyView, limits } from './view.ts'
export { home }
export const SAVE_KEY = 'hyrule-settlements'
export type Save = { version: 2; raidWins?: number; raidRoll?: number; volcanoRest?: number; world: World; history: World[]; camera: typeof home; snap: boolean; gameMode?: GameMode }

function validPoint(p: Point) {
  return Number.isFinite(p.x) && Number.isFinite(p.z) && Math.max(Math.abs(p.x), Math.abs(p.z)) <= LIMIT
}
function validBuilding(b: Structure) {
  return (
    Object.hasOwn(catalog, b.kind) &&
    (b.enchanted === undefined || (typeof b.enchanted === 'boolean' && !!spells[b.kind])) &&
    (b.kind !== 'wall' || (Number.isFinite(b.length) && b.length! > 0 && b.length! <= 3 * LIMIT)) &&
    (b.strokeId === undefined || (b.kind === 'wall' && typeof b.strokeId === 'string' && b.strokeId.length > 0)) &&
    (b.boats === undefined || (Number.isInteger(b.boats) && b.boats >= 1 && b.boats <= MAX_BOATS)) &&
    validPoint(b) &&
    Number.isFinite(b.rotation) &&
    typeof b.id === 'string'
  )
}
function validForestry(w: World) {
  const f = w.forestry
  if (f === undefined) return true
  const trees = new Set(features(w.seed).filter(t => t.kind !== 'Boulder').map(t => t.id))
  const time = (n: number) => Number.isFinite(n) && n >= 0
  const wood = (n: number) => Number.isSafeInteger(n) && n >= 0
  return wood(f.wood) && time(f.time) &&
    Array.isArray(f.priority) && f.priority.every(id => trees.has(id)) &&
    Array.isArray(f.planted) && f.planted.every(p => trees.has(p.tree) && time(p.at)) &&
    Array.isArray(f.plans) && f.plans.every(p => validBuilding(p.building) && wood(p.paid) &&
      Array.isArray(p.trees) && p.trees.every(id => trees.has(id))) &&
    Array.isArray(f.jobs) && f.jobs.every(j => typeof j.mill === 'string' && trees.has(j.tree) &&
      time(j.start) && typeof j.felled === 'boolean' && Array.isArray(j.path) && j.path.length >= 2 &&
      j.path.every(p => Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.y)))
}
function validWorld(w: World) {
  if (w.goronPlots !== undefined) {
    const plots = readGoronPlots(w.goronPlots)
    if (!plots) return false
    w.goronPlots = plots
  }
  if (w.zoraPlots !== undefined) {
    const plots = readPlots(w.zoraPlots)
    if (!w.zoraBridge || !plots) return false
    w.zoraPlots = plots
  }
  return (
    Number.isInteger(w.seed) &&
    (w.zoraBridge === undefined || typeof w.zoraBridge === 'boolean') &&
    (w.zoraBridgeBroken === undefined || (w.zoraBridge && typeof w.zoraBridgeBroken === 'boolean')) &&
    (w.water === undefined || (Array.isArray(w.water) && w.water.length <= waterSize ** 2 &&
      w.water.every(i => Number.isInteger(i) && i >= 0 && i < waterSize ** 2))) &&
    (w.floodedTrees === undefined || (Array.isArray(w.floodedTrees) && w.floodedTrees.every(Number.isInteger))) &&
    Array.isArray(w.removed) &&
    w.removed.every(Number.isInteger) &&
    (w.clearedCamps === undefined ||
      (Array.isArray(w.clearedCamps) && w.clearedCamps.every((id) => typeof id === 'string'))) &&
    Array.isArray(w.buildings) &&
    w.buildings.every(validBuilding) &&
    (w.damage === undefined || (typeof w.damage === 'object' && !Array.isArray(w.damage) &&
      Object.values(w.damage).every(n => Number.isFinite(n) && n > 0 && n <= 1))) &&
    (w.repairs === undefined || (typeof w.repairs === 'object' && !Array.isArray(w.repairs) &&
      Object.entries(w.repairs).every(([id, job]) => Number.isFinite(job.remaining) && job.remaining > 0 &&
        Number.isFinite(job.loss) && job.loss > 0 && job.loss <= (w.damage?.[id] ?? 0)))) &&
    validForestry(w) &&
    Array.isArray(w.roads) &&
    w.roads.every(
      (r) =>
        typeof r.id === 'string' &&
        r.kind === 'road' &&
        (r.width === undefined || roadWidths.some((option) => option.width === r.width)) &&
        Array.isArray(r.points) &&
        r.points.length >= 2 &&
        r.points.every(validPoint),
    )
  )
}
export function readSave(): Save | undefined {
  try {
    if (typeof window === 'undefined') return
    const raw = window.localStorage.getItem(SAVE_KEY)
    if (!raw) return
    const s: Save | (Omit<Save, 'version'> & { version: 1 }) = JSON.parse(raw)
    if (s.version !== 1 && s.version !== 2) return
    if (
      (s.gameMode === undefined || s.gameMode === 'resources' || s.gameMode === 'free') &&
      validWorld(s.world) &&
      typeof s.snap === 'boolean' &&
      Array.isArray(s.history) &&
      s.history.every(validWorld)
    ) {
      // Earlier saves assigned 30 seconds even to small repairs.
      for (const world of [s.world, ...s.history]) {
        // Retire the old lake inventory in the current world and every undo snapshot.
        if ('zoraStock' in world) delete world.zoraStock
        for (const job of Object.values(world.repairs ?? {}))
          job.remaining = Math.min(job.remaining, repairSeconds(job.loss))
      }
      const versions = [...s.history, s.world]
      for (let i = 1; i < versions.length; i++) {
        const world = versions[i], previous = versions[i - 1]
        if (!world.water?.length || world.floodedTrees) continue
        const flooded = new Set<number>(previous.floodedTrees)
        if (world.water.some((key, j) => key !== previous.water?.[j])) {
          const before = new Set(previous.removed)
          const removed = new Set(world.removed)
          for (const f of features(world.seed))
            if (f.kind !== 'Boulder' && removed.has(f.id) && !before.has(f.id)) flooded.add(f.id)
        }
        world.floodedTrees = [...flooded]
      }
      // Keep the entire village even if a camera preference is unsupported.
      const c = s.version === 1 && s.camera ? legacyView(s.camera) : s.camera
      const valid =
        c &&
        Number.isFinite(c.x) && c.x >= fortress.x && c.x <= eastLimit &&
        Number.isFinite(c.z) && c.z >= northLimit(c.x) && c.z <= LIMIT &&
        Number.isFinite(c.heading) &&
        (['pitch', 'distance', 'fov'] as const).every(
          (k) => Number.isFinite(c[k]) && c[k] >= limits[k][0] && c[k] <= limits[k][1],
        )
      return {
        ...s,
        version: 2,
        raidRoll: typeof s.raidRoll === 'number' && s.raidRoll >= 0 && s.raidRoll < 1 ? s.raidRoll : undefined,
        raidWins: Number.isSafeInteger(s.raidWins) && s.raidWins! >= 0 ? s.raidWins : 0,
        volcanoRest: Number.isSafeInteger(s.volcanoRest) && s.volcanoRest! >= 0 ? s.volcanoRest : 1,
        world: restoreZora(clearBuiltCamps(s.world)),
        history: s.history.map(clearBuiltCamps),
        camera: valid ? c : { ...home },
      }
    }
  } catch {
    /* Missing storage access is reported when saving. */
  }
}
export const initial = readSave()
export const target = { ...(initial?.camera ?? home) }
