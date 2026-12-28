import { readGoronPlots } from './build/goronPlots.ts'
import { readPlots } from './build/zoraPlots.ts'
import { reconcileForest } from './life/forestry.ts'
import { installBuilding, catalog, features, spells, type Structure, MAX_BOATS, roadWidths, type Point, type World } from './build/planning.ts'
import { LIMIT, fortress, eastLimit, northLimit, waterSize } from './world/field.ts'
import { restoreZora } from './world/zoraRoad.ts'
import { clearBuiltCamps } from './world/camps.ts'

import { home, legacyView, limits } from './view.ts'
export { home }
export const SAVE_KEY = 'hyrule-settlements'
export type Save = { version: 2; raidWins?: number; raidRoll?: number; volcanoRest?: number; world: World; history: World[]; camera: typeof home; snap: boolean }

function validPoint(p: Point) {
  return Number.isFinite(p.x) && Number.isFinite(p.z) && Math.max(Math.abs(p.x), Math.abs(p.z)) <= LIMIT
}
function validBuilding(b: Structure) {
  // Older saves and undo snapshots may still have the princess's former home.
  if ((b.kind as string) === 'zeldaHouse') b.kind = 'cottage'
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
  return time(f.time) && (f.logs === undefined || (Number.isInteger(f.logs) && f.logs >= 0 && f.logs <= 6)) &&
    Array.isArray(f.priority) && f.priority.every(id => trees.has(id)) &&
    Array.isArray(f.planted) && f.planted.every(p => trees.has(p.tree) && time(p.at)) &&
    Array.isArray(f.jobs) && f.jobs.every(j => typeof j.mill === 'string' && trees.has(j.tree) &&
      time(j.start) && typeof j.felled === 'boolean' && Array.isArray(j.path) && j.path.length >= 2 &&
      j.path.every(p => Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.y)))
}
// Finish paid building sites once, including those in undo history.
function freeVillage(world: World) {
  if ('zoraStock' in world) delete world.zoraStock
  if ('damage' in world) delete world.damage
  if ('repairs' in world) delete world.repairs
  const forest = world.forestry
  if (!forest) return world
  const { plans = [], wood = 0 } = forest as typeof forest & {
    plans?: { building: Structure }[]
    wood?: number
  }
  forest.logs ??= Math.min(6, Math.floor(wood / 5))
  if ('wood' in forest) delete forest.wood
  if ('plans' in forest) delete forest.plans
  for (const { building } of plans) {
    if (!validBuilding(building)) throw new Error('Invalid building site')
    world = installBuilding(world, building)
  }
  return reconcileForest(world)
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
      validWorld(s.world) &&
      typeof s.snap === 'boolean' &&
      Array.isArray(s.history) &&
      s.history.every(validWorld)
    ) {
      if ('gameMode' in s) delete s.gameMode
      s.world = freeVillage(s.world)
      s.history = s.history.map(freeVillage)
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
