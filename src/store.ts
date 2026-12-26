import { goronPlacement, goronProblem, isGoronKind, starterPlots, type GoronKind, type GoronPlot } from './build/goronPlots.ts'
import { isZoraKind, lakePosition, lakeProblem, type ZoraPlot, type ZoraKind } from './build/zoraPlots.ts'
import {
  advanceForestry, newForest, reconcileForest, treesOnPlot, withPlans, woodCost, type GameMode,
} from './life/forestry.ts'
import { repairCost, repairSeconds } from './life/repairs.ts'
import { create } from 'zustand'
import { restoreZora } from './world/zoraRoad.ts'
import { clearBuiltCamps } from './world/camps.ts'
import { goron, setWater, waterDistance } from './world/field.ts'
import { previewWater, type WaterMode, type WaterPreview } from './build/water.ts'
import {
  align,
  canEnchant,
  features,
  freePlot,
  roadFeedback,
  planRoad,
  type StrokePart,
  type Section,
  roadClearing,
  buildingClearing,
  boatCount,
  berths,
  planWall,
  snapWall,
  wallRuns,
  sameWallStroke,
  strokeCorners,
  dragSamples,
  installBuilding,
  distance,
  emptyWorld,
  inspect,
  extendRoad,
  resizeDoorsteps,
  type Road,
  type RoadWidth,
  type World,
  type Item,
  type Model,
  type Point,
  type Tool,
  type Structure,
} from './build/planning.ts'
import { home, initial, SAVE_KEY, target, type Save } from './save.ts'

type DrawnPart = StrokePart & { stroke: number }

type WaterDrawing = {
  mode: 'water'
  tool: WaterMode
  radius: number
  points: Point[]
  pointer?: Point
  preview: WaterPreview
  completed: WaterPreview[]
}

function waterDraft(world: World, completed: WaterPreview[]): WaterPreview {
  return completed.at(-1) ?? { water: world.water ?? [], allowed: [], blocked: [] }
}

function waterStroke(world: World, action: WaterDrawing, points: Point[]): WaterDrawing {
  const draft = action.preview
  const { water, blocked } = previewWater(world, points.slice(-2), action.radius, action.tool, draft.water)
  // Highlight the net edit, including earlier strokes and excluding cells painted then erased.
  const changed = new Set(world.water)
  for (const key of water) if (!changed.delete(key)) changed.add(key)
  const preview = { water, allowed: [...changed], blocked: [...new Set([...draft.blocked, ...blocked])] }
  return { ...action, points, pointer: points.at(-1), preview }
}

type Interaction =
  | { mode: 'explore'; zora?: string; goron?: number }
  | { mode: 'goron'; kind: GoronKind; preview?: GoronPlot; moving?: number; dragging?: boolean; problem: string }
  | { mode: 'zora'; kind: ZoraKind; moving?: string; dragging?: boolean; angle: number
      raw: Point | null; preview: ZoraPlot | null; problem: string; snapped: boolean }
  | WaterDrawing
  | { mode: 'resize'; width: RoadWidth; problem: string; blocked?: Section }
  | {
      mode: 'build'
      kind: Model
      moving?: string
      dragging?: boolean
      angle: number
      raw: Point | null
      preview: Structure | null
      problem: string
      snapped: boolean
    }
  | {
      mode: 'road' | 'wall'
      width?: RoadWidth
      points: Point[]
      completed: Point[][]
      draft: World
      draftProblem: string
      draftParts: DrawnPart[]
      parts: DrawnPart[]
      blocked?: Point & { deck?: number | null }
      samples?: Point[]
      pointer?: Point
      problem: string
    }
type Drawing = Extract<Interaction, { mode: 'road' | 'wall' }>

// Keep the full gesture for width changes and undo. Only green pieces
// participate in snapping, bridge checks and the eventual construction.
function previewStroke(action: Drawing, points: Point[]): Drawing {
  const { mode, draft, draftParts, width, draftProblem } = action
  const result = mode === 'road'
    ? planRoad(draft, points, width)
    : planWall(draft, points)
  const stroke = action.completed.length
  return {
    ...action, points, parts: [...draftParts, ...result.parts.map(part => ({ ...part, stroke }))],
    problem: draftProblem || result.problem,
    blocked: draftProblem ? action.blocked : result.blocked,
  }
}

function appendStroke(action: Drawing, points: Point[]): Drawing {
  const { mode, completed, width, draft, draftParts } = action
  const prefix = `draft-${completed.length}`
  const preview = points === action.points ? action : previewStroke(action, points)
  const next: Drawing = {
    mode, width, completed: [...completed, points], points: [], draft,
    draftProblem: preview.problem, problem: preview.problem, blocked: preview.blocked,
    draftParts: preview.parts, parts: preview.parts,
  }
  const valid = preview.parts.slice(draftParts.length).filter(part => part.valid)
  if (mode === 'wall') {
    const runs = valid.flatMap(part => wallRuns(part.points)).map((run, i) => ({ ...run, id: `${prefix}-${i}` }))
    next.draft = { ...draft, buildings: [...draft.buildings, ...runs] }
  } else {
    const roads = valid
      .map((part, i) => ({ kind: 'road' as const, id: `${prefix}-${i}`, points: part.points, width }))
    next.draft = { ...draft, roads: [...draft.roads, ...roads] }
  }
  return next
}

function drawing(world: World, mode: Drawing['mode'], completed: Point[][], width?: RoadWidth) {
  return completed.reduce<Drawing>(appendStroke, {
    mode, width, completed: [], points: [], parts: [], draftParts: [], draft: withPlans(world), draftProblem: '', problem: '',
  })
}

type State = {
  world: World
  gameMode: GameMode
  setGameMode: (mode: GameMode) => void
  prioritize: () => void
  history: World[]
  selection: Item | null
  inGoron: boolean
  inFortress: boolean
  selectGoron: (site: number | undefined) => void
  moveGoron: (site: number) => void
  inZora: boolean
  selectPlot: (id: string) => void
  movePlot: (plot: ZoraPlot) => void
  paletteOpen: boolean
  setPaletteOpen: (open: boolean) => void
  action: Interaction
  snap: boolean
  help: boolean | 'zora'
  raidWins: number
  raidRoll: number
  raidStatus: import('./life/raids').RaidStatus | null
  startRaid: (() => boolean) | null
  volcanoRest: number
  eruption: import('./life/eruption').Stage | null
  startEruption: (() => boolean) | null
  saveFailed: boolean
  select: (item: Item | null) => void
  showHelp: (help: boolean | 'zora') => void
  choose: (tool: Tool | ZoraKind | GoronKind) => void
  startWater: (tool?: WaterMode, radius?: number) => void
  waterDown: (p: Point) => void
  waterMove: (p: Point) => void
  waterUp: () => void
  position: (p: Point, drag?: boolean) => void
  finishStroke: () => void
  rotate: (by: number) => void
  toggleSnap: () => void
  confirm: () => void
  cancel: () => void
  move: (building?: Structure) => void
  turnSelected: () => string
  remove: () => void
  repair: (id?: string) => void
  recordDamage: (hits: Map<string, number>) => void
  syncBridge: (raid: Pick<import('./life/raids').Raids, 'phase' | 'bridgeFell'>) => void
  setBoats: (count: number) => void
  enchant: () => void
  setRoadWidth: (width: RoadWidth) => void
  undo: () => void
  resetWorld: () => void
}
export type DemolitionItem = Road | Structure | GoronPlot | ZoraPlot
type DemolitionListener = (items: DemolitionItem[]) => void
const demolitionListeners = new Set<DemolitionListener>()

export function onDemolition(emit: DemolitionListener) {
  demolitionListeners.add(emit)
  return () => { demolitionListeners.delete(emit) }
}

export let forestTime = initial?.world.forestry?.time ?? 0
// Keep sub-second progress per job so staggered repairs never share a tick.
const partialTicks = new WeakMap<object, number>()
function snapshot(world: World) {
  if (world.repairs) {
    const repairs = Object.fromEntries(Object.entries(world.repairs).map(([id, job]) =>
      [id, { ...job, remaining: job.remaining - (partialTicks.get(job) ?? 0) }]))
    world = { ...world, repairs }
  }
  return world.forestry ? { ...world, forestry: { ...world.forestry, time: forestTime } } : world
}

function placementProblem(world: World, mode: GameMode, b: Structure) {
  const problem = inspect(withPlans(world), b)
  if (problem || b.id) return problem
  const cost = woodCost(world, mode, b.kind)
  if (cost > (world.forestry?.wood ?? 0)) return 'Du behöver ' + cost + ' trä'
  return ''
}

const explore = { mode: 'explore' } as const
const id = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
export const useGame = create<State>((set, get) => {
  function commitSteps(steps: ((world: World) => Partial<World>)[]) {
    if (!steps.length) return
    let { world, history } = get()
    for (const step of steps) {
      history = [...history.slice(-23), snapshot(world)]
      const patch = step(world)
      world = reconcileForest(clearBuiltCamps({ ...world, ...patch }))
      if (patch.roads || patch.buildings) world = restoreZora(world)
      if (world.damage) {
        const ids = new Set(world.buildings.map(b => b.id))
        if (world.repairs) world.repairs = Object.fromEntries(Object.entries(world.repairs).filter(([id]) => ids.has(id)))
        world.damage = Object.fromEntries(Object.entries(world.damage).filter(([id]) => ids.has(id)))
      }
    }
    set({ world, history, selection: null, action: explore })
  }
  function commit(patch: Partial<World>) {
    commitSteps([() => patch])
  }
  function setBridgeBroken(broken: boolean) {
    const { world, history } = get()
    if (!world.zoraBridge || !!world.zoraBridgeBroken === broken) return
    // Undoing a building edit must not reverse a siege or a repair.
    const apply = (w: World) => w.zoraBridge ? { ...w, zoraBridgeBroken: broken } : w
    set({ world: apply(world), history: history.map(apply) })
  }
  function placeBuilding(b: Structure, moving: boolean) {
    const { world, gameMode } = get()
    const cost = moving ? 0 : woodCost(world, gameMode, b.kind)
    const forest = world.forestry ?? newForest()
    const forestry = { ...forest, wood: forest.wood - cost }
    if (!moving && gameMode === 'resources') {
      const trees = treesOnPlot(world, b)
      if (trees.length) {
        const plan = { building: { ...b, id: id() }, paid: cost, trees }
        commit({ forestry: { ...forestry, plans: [...forestry.plans, plan] } })
        return
      }
    }
    const built = installBuilding(world, moving ? b : { ...b, id: id() })
    commit(cost ? { ...built, forestry } : built)
  }
  function position(p: Point, drag = false) {
    const { world, action, snap } = get()
    if (action.mode === 'goron') {
      const { kind, moving } = action
      const x = p.x - goron.x, z = p.z - goron.z
      const placement = goronPlacement(world.goronPlots ?? starterPlots, { kind, x, z }, moving)
      set({ action: { ...action, ...placement } })
      return
    }
    if (action.mode === 'zora') {
      const point = snap ? lakePosition(world.zoraPlots, p, action.moving) : p
      const preview = { x: point.x, z: point.z, kind: action.kind, id: action.moving ?? '', rotation: action.angle }
      set({ action: { ...action, raw: p, preview, snapped: point !== p,
        problem: lakeProblem(world.zoraPlots, preview, action.moving) } })
      return
    }
    if (action.mode === 'build') {
      const raw = { x: p.x, z: p.z }
      const original = { ...raw, kind: action.kind, id: action.moving ?? '', rotation: action.angle }
      const moved = action.moving && world.buildings.find((o) => o.id === action.moving)
      const model = moved ? { ...moved, ...original } : original
      const preview = snap ? align(withPlans(world), model) : model
      set({
        action: {
          ...action,
          raw,
          preview,
          snapped: preview !== model,
          problem: placementProblem(world, get().gameMode, preview),
        },
      })
    } else if (action.mode === 'road' || action.mode === 'wall') {
      const trace = action.samples ?? []
      const previous = action.pointer
      if (previous && distance(previous, p) < 0.1) return
      const samples = drag && previous ? dragSamples(trace, previous, p) : [...trace, p]
      // Rebuild from pointer positions so small movements cannot accumulate angle errors.
      const corners = drag ? strokeCorners(samples) : samples
      let points: Point[] = []
      if (action.mode === 'wall') {
        for (const corner of corners) {
          const target = snap ? snapWall(action.draft, corner, points) : corner
          const last = points.at(-1)
          if (!last || distance(last, target) >= 0.1) points.push(target)
        }
      } else {
        for (const corner of corners) {
          // Only the start should stick to another preview.
          const snapWorld = points.length ? world : action.draft
          const next = extendRoad(action.draft, points, corner, snap, action.width, snapWorld, drag)
          if (next) points = next.points
        }
      }
      set({ action: { ...previewStroke(action, points), samples, pointer: p } })
    }
  }
  return {
    world: initial?.world ?? emptyWorld(),
    gameMode: initial?.gameMode ?? 'free',
    setGameMode: (gameMode) => set({ gameMode, action: explore, selection: null }),
    prioritize: () => {
      const { selection, world } = get()
      if (!selection || (selection.kind !== 'Oak' && selection.kind !== 'Pine')) return
      const f = world.forestry ?? newForest()
      const tree = selection.id
      if (world.removed.includes(tree) || f.planted.some(p => p.tree === tree) ||
          f.jobs.some(j => j.tree === tree) || f.plans.some(p => p.trees.includes(tree))) return
      const priority = f.priority.includes(tree) ? f.priority.filter(id => id !== tree) : [...f.priority, tree]
      commit({ forestry: { ...f, priority } })
    },
    history: initial?.history ?? [],
    selection: null,
    inGoron: false,
    inFortress: false,
    selectGoron: site => {
      const { action, world } = get()
      const plots = world.goronPlots ?? starterPlots
      if (action.mode === 'explore') {
        set({ selection: null, paletteOpen: false, action: site !== undefined && plots[site] ? { mode: 'explore', goron: site } : explore })
      }
    },
    moveGoron: moving => {
      const plots = get().world.goronPlots ?? starterPlots
      const preview = plots[moving]
      if (!preview) return
      set({ selection: null, action: { mode: 'goron', kind: preview.kind, moving, ...goronPlacement(plots, preview, moving) } })
    },
    inZora: false,
    selectPlot: id => {
      if (get().world.zoraPlots?.some(p => p.id === id))
        set({ action: { mode: 'explore', zora: id }, selection: null, paletteOpen: false })
    },
    movePlot: plot => {
      if (!get().world.zoraPlots?.includes(plot)) return
      set({ selection: null, action: { mode: 'zora', moving: plot.id, kind: plot.kind,
        angle: plot.rotation, raw: plot, preview: plot, problem: '', snapped: false } })
    },
    paletteOpen: false,
    setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
    action: explore,
    snap: initial?.snap ?? true,
    help: false,
    raidWins: initial?.raidWins ?? 0,
    raidRoll: initial?.raidRoll ?? Math.random(),
    raidStatus: null,
    startRaid: null,
    volcanoRest: initial?.volcanoRest ?? 1,
    eruption: null,
    startEruption: null,
    saveFailed: false,
    select: (selection) => {
      // A mature canopy can completely obscure a small blueprint.
      const tree = selection?.id
      const plan = typeof tree === 'number'
        ? get().world.forestry?.plans.find(p => p.trees.includes(tree))
        : undefined
      set(({ action }) => ({
        selection: plan?.building ?? selection,
        action: action.mode === 'resize' || action.mode === 'explore' ? explore : action,
      }))
    },
    showHelp: (help) => set({ help }),
    choose: (kind) => {
      if (isGoronKind(kind)) {
        const plots = get().world.goronPlots ?? starterPlots
        const placement = goronPlacement(plots, { kind, x: target.x - goron.x, z: target.z - goron.z }, undefined, true)
        set({ selection: null, paletteOpen: false, action: { mode: 'goron', kind, ...placement } })
        return
      }
      if (isZoraKind(kind)) {
        if (get().world.zoraBridge) set({ selection: null, action: { mode: 'zora', kind,
          angle: 0, raw: null, preview: null, problem: '', snapped: false } })
        return
      }
      set({
        selection: null,
        action:
          kind === 'road' || kind === 'wall'
            ? drawing(get().world, kind, [])
            : {
                mode: 'build',
                kind,
                angle: target.heading,
                raw: null,
                preview: null,
                problem: '',
                snapped: false,
              },
      })
    },
    startWater: (tool, radius) => {
      const { world, action } = get()
      const current = action.mode === 'water' ? action : undefined
      const completed = current?.completed ?? []
      set({
        selection: null,
        action: {
          mode: 'water', tool: tool ?? current?.tool ?? 'brush', radius: radius ?? current?.radius ?? 4,
          points: [], completed, preview: waterDraft(world, completed),
        },
      })
    },
    waterDown: p => {
      const { world, action } = get()
      if (action.mode !== 'water') return
      set({ action: waterStroke(world, action, [p]) })
    },
    waterMove: p => {
      const { world, action } = get()
      if (action.mode !== 'water' || !action.pointer || distance(action.pointer, p) < 0.1) return
      set({ action: waterStroke(world, action, [...action.points, p]) })
    },
    waterUp: () => {
      const { action } = get()
      if (action.mode !== 'water' || !action.pointer) return
      set({ action: {
        ...action, points: [], pointer: undefined, completed: [...action.completed, action.preview],
      } })
    },
    position,
    finishStroke: () => {
      const { action } = get()
      if (!('parts' in action) || action.points.length < 2) return
      set({ action: appendStroke(action, action.points) })
    },
    rotate: (by) => {
      const { world, action, snap } = get()
      if (action.mode === 'zora') {
        const angle = action.angle + by
        set({ action: { ...action, angle, preview: action.preview && { ...action.preview, rotation: angle } } })
        return
      }
      if (action.mode !== 'build') return
      const angle = (action.preview?.rotation ?? action.angle) + by
      const rotated = action.preview ? { ...action.preview, rotation: angle } : null
      const preview = rotated && snap ? freePlot(withPlans(world), rotated) : rotated
      set({
        action: {
          ...action,
          angle,
          preview,
          snapped: preview !== rotated,
          problem: preview ? placementProblem(world, get().gameMode, preview) : '',
        },
      })
    },
    toggleSnap: () => {
      const { action, snap } = get()
      set({ snap: !snap })
      if ((action.mode === 'build' || action.mode === 'zora') && action.raw) position(action.raw)
    },
    setRoadWidth: (width) => {
      const { world, action, selection, snap } = get()
      if (action.mode === 'road') {
        const resize = (points: Point[]) => snap ? resizeDoorsteps(world, points, action.width, width) : points
        const updated = drawing(world, 'road', action.completed.map(resize), width)
        const points = resize(action.points)
        set({ action: { ...previewStroke(updated, points), samples: action.samples, pointer: action.pointer } })
      } else if (selection?.kind === 'road') {
        set({
          action: width === (selection.width ?? 1)
            ? explore
            : { mode: 'resize', width, ...roadFeedback(withPlans(world), selection.points, width, selection.id) },
        })
      }
    },
    confirm: () => {
      const { world, action, selection } = get()
      if (action.mode === 'water') {
        const { water, allowed } = action.preview
        if (!allowed.length) return
        const shore = waterDistance(water)
        const removed = new Set(world.removed)
        for (const id of world.floodedTrees ?? []) removed.delete(id)
        const floodedTrees: number[] = []
        for (const f of features(world.seed)) {
          if (removed.has(f.id) || shore(f.x, f.z) >= 1.5) continue
          removed.add(f.id)
          if (f.kind !== 'Boulder') floodedTrees.push(f.id)
        }
        commit({ water, removed: [...removed], floodedTrees })
        return
      }
      if (action.mode === 'goron') {
        const { preview, moving } = action
        const plots = world.goronPlots ?? starterPlots
        if (!preview || action.problem || goronProblem(plots, preview, moving)) return
        if (moving !== undefined && plots[moving]?.kind !== preview.kind) return
        if (moving !== undefined && plots[moving].x === preview.x && plots[moving].z === preview.z) return get().cancel()
        commit({ goronPlots: moving === undefined ? [...plots, preview] : plots.map((b, i) => i === moving ? preview : b) })
        return
      }
      if (action.mode === 'zora') {
        const { preview, moving } = action
        const plots = world.zoraPlots ?? []
        if (!world.zoraBridge || !preview || lakeProblem(plots, preview, moving)) return
        const zoraPlots = moving ? plots.map(b => b.id === moving ? preview : b) : [...plots, { ...preview, id: id() }]
        commit({ zoraPlots })
        return
      }
      if (action.mode === 'explore' || (!('parts' in action) && action.problem)) return
      if (action.mode === 'build') {
        const b = action.preview
        if (!b || placementProblem(world, get().gameMode, b)) return
        placeBuilding(b, !!action.moving)
      } else if (action.mode === 'wall') {
        // Publish once, but keep the world before each drag for Undo.
        const groups = new Map<number, Structure[]>()
        for (const part of action.parts) {
          if (!part.valid) continue
          const group = groups.get(part.stroke) ?? []
          group.push(...wallRuns(part.points))
          groups.set(part.stroke, group)
        }
        commitSteps([...groups.values()].map(group => (before: World) => {
          const strokeId = id()
          const runs = group.map(wall => ({ ...wall, id: id(), strokeId }))
          const cleared = buildingClearing(before, runs)
          return {
            buildings: [...before.buildings, ...runs],
            removed: [...before.removed, ...cleared],
          }
        }))
      } else {
        const width = action.width ?? 1
        const original = action.mode === 'resize' && selection?.kind === 'road' ? selection : null
        const paths = 'points' in action ? action.parts.filter(part => part.valid).map(part => part.points) : original ? [original.points] : []
        if (!paths.length) return
        const cleared = [...new Set(paths.flatMap(points => roadClearing(world, points, width)))]
        commit({
          roads: original
            ? world.roads.map((r) => r.id === original.id ? { ...r, width } : r)
            : [...world.roads, ...paths.map(points => ({ kind: 'road' as const, id: id(), points, width }))],
          ...(cleared.length && { removed: [...world.removed, ...cleared] }),
        })
      }
    },
    cancel: () => set({ action: explore, selection: null }),
    turnSelected: () => {
      const { action } = get()
      if (action.mode === 'explore' && action.zora) {
        const plots = get().world.zoraPlots
        if (plots) {
          commit({ zoraPlots: plots.map(b => b.id === action.zora ? { ...b, rotation: b.rotation + Math.PI / 2 } : b) })
          set({ action })
        }
        return ''
      }
      const { selection, world } = get()
      if (!selection || !('rotation' in selection)) return ''
      const rotated = { ...selection, rotation: selection.rotation + Math.PI / 2 }
      if (world.forestry?.plans.some(p => p.building.id === selection.id)) return ''
      const problem = inspect(withPlans(world), rotated)
      if (problem) return problem
      placeBuilding(rotated, true)
      set({ selection: rotated })
      return ''
    },
    move: (building) => {
      const b = building ?? get().selection
      if (!b || !('rotation' in b) || get().world.forestry?.plans.some(p => p.building.id === b.id)) return
      set({
        selection: null,
        action: {
          mode: 'build',
          kind: b.kind,
          angle: b.rotation,
          moving: b.id,
          preview: b,
          raw: { x: b.x, z: b.z },
          problem: '',
          snapped: false,
        },
      })
    },
    remove: () => {
      const { world, selection: b, action } = get()
      if (action.mode === 'explore' && action.goron !== undefined) {
        const plots = world.goronPlots ?? starterPlots
        const removed = plots[action.goron]
        if (!removed) return
        commit({ goronPlots: plots.filter((_, i) => i !== action.goron) })
        for (const emit of demolitionListeners) emit([removed])
        return
      }
      if (action.mode === 'explore' && action.zora) {
        const removed = world.zoraPlots?.find(b => b.id === action.zora)
        if (!removed) return
        commit({ zoraPlots: world.zoraPlots!.filter(b => b !== removed) })
        for (const emit of demolitionListeners) emit([removed])
        return
      }
      if (!b) return
      if (b.kind === 'road') {
        commit({ roads: world.roads.filter((o) => o.id !== b.id) })
        for (const emit of demolitionListeners) emit([b])
      } else if ('rotation' in b) {
        const f = world.forestry
        const plan = f?.plans.find(p => p.building.id === b.id)
        if (f && plan) {
          commit({ forestry: { ...f, wood: f.wood + plan.paid, plans: f.plans.filter(p => p !== plan) } })
          return
        }
        const matches = (o: Structure) => b.kind === 'wall' ? sameWallStroke(o, b) : o.id === b.id
        commit({ buildings: world.buildings.filter((o) => !matches(o)) })
        for (const emit of demolitionListeners) emit(world.buildings.filter(matches))
      } else if (get().gameMode === 'free' || b.kind === 'Boulder') {
        commit({ removed: [...world.removed, b.id] })
      }
    },
    repair: id => {
      const { world, gameMode, raidStatus, selection } = get()
      if (gameMode !== 'resources' || raidStatus?.phase === 'battle' || raidStatus?.phase === 'warning') return
      const repairs = { ...world.repairs }
      let cost = 0
      for (const b of world.buildings) {
        const loss = world.damage?.[b.id]
        if (!loss || repairs[b.id] || (id !== undefined && id !== b.id)) continue
        cost += repairCost(world, b)
        repairs[b.id] = { remaining: repairSeconds(loss), loss }
      }
      const forestry = world.forestry ?? newForest()
      if (!cost || cost > forestry.wood) return
      commit({ repairs, forestry: { ...forestry, wood: forestry.wood - cost } })
      set({ selection })
    },
    syncBridge: ({ phase, bridgeFell }) => {
      if (phase === 'repair' || phase === 'quiet') setBridgeBroken(false)
      else if (bridgeFell) setBridgeBroken(true)
    },
    recordDamage: hits => {
      const { world, history, action, gameMode } = get()
      if (gameMode !== 'resources' || !hits.size) return
      // An unrelated building undo must never heal a raid hit.
      function apply(w: World) {
        const damage = { ...w.damage }
        for (const [id, loss] of hits) {
          if (w.buildings.some(b => b.id === id)) damage[id] = Math.max(damage[id] ?? 0, loss)
        }
        return { ...w, damage }
      }
      const next = apply(world)
      const preview = action.mode === 'build' && action.preview
      set({ world: next, history: history.map(apply),
        ...(preview && { action: { ...action, problem: placementProblem(next, gameMode, preview) } }) })
    },
    enchant: () => {
      const { selection, world, gameMode } = get()
      const b = world.buildings.find(o => o.id === selection?.id)
      if (!b || !canEnchant(world, b) || (gameMode === 'resources' && world.damage?.[b.id] === 1)) return
      const next = { ...b, enchanted: !b.enchanted }
      const buildings = world.buildings.map(o =>
        o === b ? next : sameWallStroke(o, b) ? { ...o, enchanted: next.enchanted } : o)
      commit({ buildings })
      set({ selection: next })
    },
    setBoats: (count) => {
      const { world, selection: b } = get()
      if (!b || !('rotation' in b) || b.kind !== 'harbor') return
      const boats = Math.min(berths(b), Math.max(1, Math.round(count)))
      if (boats === boatCount(b)) return
      const next = { ...b, boats }
      commit({ buildings: world.buildings.map((o) => (o.id === b.id ? next : o)) })
      set({ selection: next })
    },
    undo: () => {
      const { action, history, world } = get()
      if (action.mode === 'water' && (action.points.length || action.completed.length)) {
        const completed = action.points.length ? action.completed : action.completed.slice(0, -1)
        set({ action: { ...action, points: [], pointer: undefined, completed, preview: waterDraft(world, completed) } })
      } else if ('parts' in action && (action.points.length || action.completed.length)) {
        const kept = action.points.length ? action.completed : action.completed.slice(0, -1)
        set({ action: drawing(world, action.mode, kept, action.width) })
      } else if (action.mode !== 'explore') get().cancel()
      else if (history.length) {
        const previous = history.at(-1)!
        forestTime = previous.forestry?.time ?? 0
        set({ world: restoreZora(previous), action: explore, history: history.slice(0, -1), selection: null })
      }
    },
    resetWorld: () => {
      forestTime = 0
      Object.assign(target, home)
      set({
        world: emptyWorld(),
        inZora: false,
        inGoron: false,
        raidWins: 0,
        raidRoll: Math.random(),
        volcanoRest: 1,
        history: [],
        selection: null,
        action: explore,
        paletteOpen: false,
        help: false,
        snap: true,
      })
    },
  }
})

setWater(useGame.getState().world.water)
useGame.subscribe(({ world }, before) => {
  if (world.water !== before.world.water) setWater(world.water)
})

// Publish only countdown changes and completions, not every animation frame.
export function tickRepairs(dt: number) {
  const { world, gameMode, raidStatus } = useGame.getState()
  if (!world.repairs || gameMode !== 'resources' || raidStatus?.phase === 'warning' || raidStatus?.phase === 'battle') return
  let repairs: World['repairs']
  let updatedDamage: World['damage']
  for (const [id, job] of Object.entries(world.repairs)) {
    const elapsed = (partialTicks.get(job) ?? 0) + dt
    const remaining = job.remaining - elapsed
    if (remaining > 1e-8 && Math.ceil(remaining) === Math.ceil(job.remaining)) {
      partialTicks.set(job, elapsed)
      continue
    }
    repairs ??= { ...world.repairs }
    if (remaining > 1e-8) repairs[id] = { ...job, remaining }
    else {
      delete repairs[id]
      // A later raid can add damage beyond what the player paid to fix.
      const damage = updatedDamage ??= { ...world.damage }
      const extra = Math.round(((damage[id] ?? 0) - job.loss) * 100)
      if (extra > 0) damage[id] = extra / 100
      else delete damage[id]
    }
  }
  if (!repairs) return
  useGame.setState({ world: { ...world, damage: updatedDamage ?? world.damage,
    repairs: Object.keys(repairs).length ? repairs : undefined } })
}

let nextCheck = 0
let checked: World | undefined
export function tickForestry(dt: number) {
  const { world, selection, action, gameMode } = useGame.getState()
  if (!world.forestry && !world.buildings.some(b => b.kind === 'sawmill')) return
  forestTime += dt
  if (world === checked && forestTime < nextCheck) return
  nextCheck = forestTime + 0.2
  const progress = advanceForestry(world, forestTime, gameMode === 'resources')
  const next = progress.buildings === world.buildings ? progress : restoreZora(clearBuiltCamps(progress))
  checked = next
  if (next === world) return
  const treeGone = typeof selection?.id === 'number' &&
    (next.removed.includes(selection.id) || next.forestry?.planted.some(p => p.tree === selection.id))
  const preview = action.mode === 'build' && action.preview
  useGame.setState({
    world: next,
    ...(treeGone && { selection: null }),
    ...(preview && { action: { ...action, problem: placementProblem(next, gameMode, preview) } }),
  })
}

// Only a confirmed new plot emits construction feedback. Loading, moving or
// undoing demolition can also mount a building mesh, without building anything.
export function onConstruction(emit: (building: Structure | GoronPlot | ZoraPlot) => void) {
  return useGame.subscribe(({ world, action }, before) => {
    const draft = before.action
    if (draft.mode === 'goron' && draft.moving === undefined && draft.preview &&
      action.mode === 'explore' && world.goronPlots?.at(-1) === draft.preview &&
      world.goronPlots.length > (before.world.goronPlots ?? starterPlots).length)
      return emit(draft.preview)
    if (draft.mode === 'zora' && !draft.moving && draft.preview && action.mode === 'explore' &&
      (world.zoraPlots?.length ?? 0) > (before.world.zoraPlots?.length ?? 0)) {
      const built = world.zoraPlots!.at(-1)!
      if (built.x === draft.preview.x && built.z === draft.preview.z) return emit(built)
    }
    if (world.buildings === before.world.buildings) return
    if (before.world.forestry?.plans.length && world.buildings.length > before.world.buildings.length) {
      const plans = before.world.forestry.plans
      const built = world.buildings.filter(b => plans.some(p => p.building.id === b.id))
      if (built.length) return built.forEach(emit)
    }
    if (
      (before.action.mode === 'wall' || (before.action.mode === 'build' && !before.action.moving)) &&
      action.mode === 'explore' &&
      world.buildings.length
    )
      emit(world.buildings.at(-1)!)
  })
}

let timer: ReturnType<typeof setTimeout> | undefined
export function flushSave() {
  clearTimeout(timer)
  const { world, history, snap, gameMode, raidWins, raidRoll, volcanoRest } = useGame.getState()
  const save: Save = { version: 2, world: snapshot(world), history, camera: target, snap, gameMode, raidWins, raidRoll, volcanoRest }
  try {
    // When storage is nearly full, preserve the current village first.
    // The full undo stack stays available in memory for the current session.
    while (true) {
      try {
        window.localStorage.setItem(SAVE_KEY, JSON.stringify(save))
        break
      } catch (error) {
        if (
          !(error instanceof DOMException) ||
          error.name !== 'QuotaExceededError' ||
          !save.history.length
        )
          throw error
        save.history = save.history.slice(Math.ceil(save.history.length / 2))
      }
    }
    if (useGame.getState().saveFailed) useGame.setState({ saveFailed: false })
  } catch {
    useGame.setState({ saveFailed: true })
  }
}
export function scheduleSave() {
  clearTimeout(timer)
  timer = setTimeout(flushSave, 380)
}
export function connectStorage() {
  const unsub = useGame.subscribe((next, prev) => {
    if (next.raidWins !== prev.raidWins || next.volcanoRest !== prev.volcanoRest || next.world !== prev.world || next.snap !== prev.snap || next.gameMode !== prev.gameMode) scheduleSave()
  })
  const visibility = () => {
    if (document.hidden) flushSave()
  }
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', flushSave)
  return () => {
    clearTimeout(timer)
    unsub()
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('pagehide', flushSave)
  }
}
