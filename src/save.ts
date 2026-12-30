import { arrival, focusOnMap, maps, type MapId, type Views } from './maps.ts'
import { readGoronPlots } from './build/goronPlots.ts'
import { emptyVillage } from './build/goronVillage.ts'
import { readPlots } from './build/zoraPlots.ts'
import { readSpans } from './build/zoraSpans.ts'
import { reconcileForest } from './life/forestry.ts'
import { installBuilding, isFort, isGoronModel, catalog, features, spells, type Structure, MAX_BOATS, roadWidths, type Road, type Point, type World } from './build/planning.ts'
import { LIMIT, fortress, eastLimit, northLimit, SOUTH, fieldEdge, waterCells } from './world/field.ts'
import { clearBuiltCamps } from './world/camps.ts'

import { home, legacyView, limits, type View } from './view.ts'
export { home }
export const SAVE_KEY = 'hyrule-settlements'
export type Save = {
  version: 3
  activeMap: MapId
  views: Views
  camera: View
  world: World
  history: World[]
  // Each entry holds what one edit replaced: the platforms, or the drawn bridges.
  zoraHistory: (World['zoraPlots'] | { spans: World['zoraSpans'] | null } | null)[]
  // The village on the Goron map. Missing until the landscape has been visited.
  goron?: World
  goronHistory: World[]
  snap: boolean
  raidWins?: number
  goronWins?: number
  raidRoll?: number
  volcanoRest?: number
}

function validCamera(c: View | undefined): c is View {
  return !!c && Number.isFinite(c.x) && c.x >= fortress.x && c.x <= eastLimit &&
    Number.isFinite(c.z) && c.z >= northLimit(c.x) && c.z <= SOUTH && Number.isFinite(c.heading) &&
    (['pitch', 'distance', 'fov'] as const).every(k =>
      Number.isFinite(c[k]) && c[k] >= limits[k][0] && c[k] <= limits[k][1])
}

function localView(map: MapId, c: View) {
  const focus = focusOnMap(map, c.x, c.z)
  // A trial version of Goron reached further out. A view from there would face the rocks.
  if (map === 'goron' && Math.hypot(focus.x - c.x, focus.z - c.z) > 1) return arrival(map)
  return { ...c, ...focus }
}

function readStack<T>(data: unknown, read: (value: unknown) => T | undefined): (T | null)[] {
  if (!Array.isArray(data)) return []
  const result: (T | null)[] = []
  for (const entry of data.slice(-24)) {
    const plots = entry === null ? null : read(entry)
    if (plots === undefined) return []
    result.push(plots)
  }
  return result
}

// Skip whatever is damaged in the Gorons' village. It must never spoil the rest of the save.
function readVillage(w: World | undefined): World | undefined {
  if (!w || !Array.isArray(w.buildings) || !Array.isArray(w.roads)) return
  const count = features(emptyVillage().seed).length
  return {
    ...emptyVillage(),
    buildings: w.buildings.filter(b => b && (isGoronModel(b.kind) || isFort(b.kind)) && validBuilding(b)),
    roads: w.roads.filter(r => r && validRoad(r)),
    removed: Array.isArray(w.removed) ? w.removed.filter(id => Number.isInteger(id) && id >= 0 && id < count) : [],
  }
}
function readLakeEdit(data: unknown) {
  if (Array.isArray(data)) return readPlots(data)
  if (typeof data === 'object' && data && 'spans' in data) return { spans: data.spans === null ? null : readSpans(data.spans) }
}

// Older saves interleaved all three towns in one undo stack. Each edit
// affected one town. Keep only the relevant part of each previous state.
function splitHistory(versions: World[]) {
  const history: World[] = [], zoraHistory: Save['zoraHistory'] = []
  for (let i = 1; i < versions.length; i++) {
    const before = versions[i - 1], after = versions[i]
    if (JSON.stringify(before.zoraPlots) !== JSON.stringify(after.zoraPlots))
      zoraHistory.push(before.zoraPlots ?? null)
    // The old town in the volcano can no longer be edited, so its steps are left out.
    else if (JSON.stringify(before.goronPlots) === JSON.stringify(after.goronPlots)) history.push(before)
  }
  return { history, zoraHistory }
}

function validPoint(p: Point) {
  return Number.isFinite(p.x) && Number.isFinite(p.z) && fieldEdge(p.x, p.z) <= 0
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
function validRoad(r: Road) {
  return typeof r.id === 'string' &&
    r.kind === 'road' &&
    (r.rail === undefined || r.rail === true) &&
    (r.width === undefined || roadWidths.some((option) => option.width === r.width)) &&
    Array.isArray(r.points) &&
    r.points.length >= 2 &&
    r.points.every(validPoint)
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
  if ('zoraBridge' in world) delete world.zoraBridge
  if ('zoraBridgeBroken' in world) delete world.zoraBridgeBroken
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
    if (!plots) return false
    w.zoraPlots = plots
  }
  // Roads and rails belonged to the trial version of Goron.
  if ('goronTrails' in w) delete w.goronTrails
  if (w.zoraSpans !== undefined) w.zoraSpans = readSpans(w.zoraSpans)
  return (
    Number.isInteger(w.seed) &&
    (w.water === undefined || (Array.isArray(w.water) && w.water.length <= waterCells &&
      w.water.every(i => Number.isInteger(i) && i >= 0 && i < waterCells))) &&
    (w.floodedTrees === undefined || (Array.isArray(w.floodedTrees) && w.floodedTrees.every(Number.isInteger))) &&
    Array.isArray(w.removed) &&
    w.removed.every(Number.isInteger) &&
    (w.clearedCamps === undefined ||
      (Array.isArray(w.clearedCamps) && w.clearedCamps.every((id) => typeof id === 'string'))) &&
    Array.isArray(w.buildings) &&
    w.buildings.every(validBuilding) &&
    validForestry(w) &&
    Array.isArray(w.roads) &&
    w.roads.every(validRoad)
  )
}
export function readSave(): Save | undefined {
  try {
    if (typeof window === 'undefined') return
    const raw = window.localStorage.getItem(SAVE_KEY)
    if (!raw) return
    const s: Omit<Save, 'version'> & { version: 1 | 2 | 3 } = JSON.parse(raw)
    if (s.version !== 1 && s.version !== 2 && s.version !== 3) return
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
      const activeMap = s.version === 3 && maps.includes(s.activeMap) ? s.activeMap :
        validCamera(c) && c.z < -LIMIT ? 'goron' : validCamera(c) && c.x > LIMIT ? 'zora' : 'hyrule'
      const views: Views = {}
      for (const map of maps) {
        const view = s.version === 3 ? s.views?.[map] : undefined
        if (map !== activeMap && validCamera(view)) views[map] = localView(map, view)
      }
      const stacks = s.version === 3 ? {
        history: s.history,
        zoraHistory: readStack(s.zoraHistory, readLakeEdit),
      } : splitHistory(versions)
      return {
        version: 3, activeMap, views, snap: s.snap,
        zoraHistory: stacks.zoraHistory,
        goron: readVillage(s.goron),
        goronHistory: Array.isArray(s.goronHistory) ? s.goronHistory.slice(-24).map(readVillage).filter(w => w !== undefined) : [],
        raidRoll: typeof s.raidRoll === 'number' && s.raidRoll >= 0 && s.raidRoll < 1 ? s.raidRoll : undefined,
        goronWins: Number.isSafeInteger(s.goronWins) && s.goronWins! >= 0 ? s.goronWins : 0,
        raidWins: Number.isSafeInteger(s.raidWins) && s.raidWins! >= 0 ? s.raidWins : 0,
        volcanoRest: Number.isSafeInteger(s.volcanoRest) && s.volcanoRest! >= 0 ? s.volcanoRest : 1,
        world: clearBuiltCamps(s.world),
        history: stacks.history.map(clearBuiltCamps),
        camera: validCamera(c) ? localView(activeMap, c) : arrival(activeMap),
      }
    }
  } catch {
    /* Missing storage access is reported when saving. */
  }
}
export const initial = readSave()
export const target = { ...(initial?.camera ?? home) }
