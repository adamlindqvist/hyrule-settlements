import { layRail } from './build/goronRails.ts'
import { starterVillage } from './build/goronVillage.ts'
import { isZoraKind, lakePosition, lakeProblem, type ZoraPlot, type ZoraKind } from './build/zoraPlots.ts'
import { layBridge, planBridge } from './build/zoraSpans.ts'
import { lakeWalks, type ZoraSpan } from './world/zoraWalks.ts'
import {
  advanceForestry, newForest, reconcileForest,
} from './life/forestry.ts'
import { create } from 'zustand'
import { clearBuiltCamps } from './world/camps.ts'
import { setGround, setWater, waterDistance } from './world/field.ts'
import { goronGround } from './world/goronLand.ts'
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
  isFort,
  isGoronModel,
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
import { arrival, type MapId, type Views } from './maps.ts'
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
  | { mode: 'explore'; zora?: string }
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
      mode: 'road' | 'wall' | 'span'
      width?: RoadWidth
      rail?: true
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
type Drawing = Extract<Interaction, { mode: 'road' | 'wall' | 'span' }>

// Keep the full gesture for width changes and undo. Only green pieces
// participate in snapping, bridge checks and the eventual construction.
function previewStroke(action: Drawing, points: Point[]): Drawing {
  const { mode, draft, draftParts, width, draftProblem } = action
  const result = mode === 'road'
    ? planRoad(draft, points, width)
    : mode === 'span' ? planBridge(draft.zoraPlots, points) : planWall(draft, points)
  const stroke = action.completed.length
  return {
    ...action, points, parts: [...draftParts, ...result.parts.map(part => ({ ...part, stroke }))],
    problem: draftProblem || result.problem,
    blocked: draftProblem ? action.blocked : result.blocked,
  }
}

function appendStroke(action: Drawing, points: Point[]): Drawing {
  const { mode, completed, width, rail, draft, draftParts } = action
  const prefix = `draft-${completed.length}`
  const preview = points === action.points ? action : previewStroke(action, points)
  const next: Drawing = {
    mode, width, rail, completed: [...completed, points], points: [], draft,
    draftProblem: preview.problem, problem: preview.problem, blocked: preview.blocked,
    draftParts: preview.parts, parts: preview.parts,
  }
  const valid = preview.parts.slice(draftParts.length).filter(part => part.valid)
  if (mode === 'wall') {
    const runs = valid.flatMap(part => wallRuns(part.points)).map((run, i) => ({ ...run, id: `${prefix}-${i}` }))
    next.draft = { ...draft, buildings: [...draft.buildings, ...runs] }
  } else if (mode === 'span') {
    const spans = valid.map((part, i) => ({ kind: 'span' as const, id: `${prefix}-${i}`, points: part.points }))
    next.draft = { ...draft, zoraSpans: [...draft.zoraSpans ?? [], ...spans] }
  } else {
    const roads = valid
      .map((part, i) => ({ kind: 'road' as const, id: `${prefix}-${i}`, points: part.points, width, rail }))
    next.draft = { ...draft, roads: [...draft.roads, ...roads] }
  }
  return next
}

function drawing(world: World, mode: Drawing['mode'], completed: Point[][], width?: RoadWidth, rail?: true) {
  return completed.reduce<Drawing>(appendStroke, {
    mode, width, rail, completed: [], points: [], parts: [], draftParts: [], draft: world, draftProblem: '', problem: '',
  })
}

type State = {
  world: World
  prioritize: () => void
  history: World[]
  selection: Item | null
  activeMap: MapId
  views: Views
  zoraHistory: Save['zoraHistory']
  goronHistory: Save['goronHistory']
  inFortress: boolean
  // The village on the Goron map. `world` holds the one in Hyrule Field, and the lake.
  goron: World
  selectPlot: (id: string) => void
  movePlot: (plot: ZoraPlot) => void
  paletteOpen: boolean
  setPaletteOpen: (open: boolean) => void
  action: Interaction
  snap: boolean
  help: boolean
  raidWins: number
  goronWins: number
  raidRoll: number
  raidStatus: import('./life/raids').RaidStatus | null
  aimPower: import('./life/powers').Power | null
  castPower: ((power: import('./life/powers').Power, x: number, y: number) => void) | null
  choosingRaid: boolean
  startRaid: ((choice: import('./life/waves').RaidChoice) => boolean) | null
  volcanoRest: number
  eruption: import('./life/eruption').Stage | null
  startEruption: (() => boolean) | null
  saveFailed: boolean
  select: (item: Item | null) => void
  showHelp: (help: boolean) => void
  choose: (tool: Tool | ZoraKind | 'span') => void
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
  setBoats: (count: number) => void
  enchant: () => void
  setRoadWidth: (width: RoadWidth) => void
  undo: () => void
  resetWorld: () => void
}
export type DemolitionItem = Road | Structure | ZoraPlot | ZoraSpan
type DemolitionListener = (items: DemolitionItem[]) => void
const demolitionListeners = new Set<DemolitionListener>()

export function onDemolition(emit: DemolitionListener) {
  demolitionListeners.add(emit)
  return () => { demolitionListeners.delete(emit) }
}

export let forestTime = initial?.world.forestry?.time ?? 0
function snapshot(world: World) {
  return world.forestry ? { ...world, forestry: { ...world.forestry, time: forestTime } } : world
}

const explore = { mode: 'explore' } as const
// The village on the open map. Zora builds on the lake, which belongs to Hyrule's world.
export const siteOf = (s: Pick<State, 'activeMap' | 'world' | 'goron'>) => s.activeMap === 'goron' ? s.goron : s.world
const id = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
export const useGame = create<State>((set, get) => {
  function commitSteps(steps: ((world: World) => Partial<World>)[]) {
    if (!steps.length) return
    if (get().activeMap === 'goron') {
      let { goron, goronHistory } = get()
      for (const step of steps) {
        goronHistory = [...goronHistory.slice(-23), goron]
        goron = { ...goron, ...step(goron) }
      }
      return set({ goron, goronHistory, selection: null, action: explore })
    }
    let { world, history } = get()
    for (const step of steps) {
      history = [...history.slice(-23), snapshot(world)]
      const patch = step(world)
      world = reconcileForest(clearBuiltCamps({ ...world, ...patch }))
    }
    set({ world, history, selection: null, action: explore })
  }
  function commit(patch: Partial<World>) {
    const { world, activeMap, zoraHistory } = get()
    if (activeMap === 'zora' && patch.zoraPlots) {
      set({ world: { ...world, ...patch }, action: explore, selection: null,
        zoraHistory: [...zoraHistory.slice(-23), world.zoraPlots ?? null] })
    } else if (activeMap === 'zora' && patch.zoraSpans) {
      set({ world: { ...world, ...patch }, action: explore, selection: null,
        zoraHistory: [...zoraHistory.slice(-23), { spans: world.zoraSpans ?? null }] })
    } else if (activeMap !== 'zora') commitSteps([() => patch])
  }
  function placeBuilding(b: Structure, moving: boolean) {
    const world = siteOf(get())
    commit(installBuilding(world, moving ? b : { ...b, id: id() }))
  }
  function position(p: Point, drag = false) {
    const { action, snap } = get(), world = siteOf(get())
    if (action.mode === 'zora') {
      const walks = lakeWalks(world.zoraSpans)
      const point = snap ? lakePosition(world.zoraPlots, p, action.moving, walks) : p
      const preview = { x: point.x, z: point.z, kind: action.kind, id: action.moving ?? '', rotation: action.angle }
      set({ action: { ...action, raw: p, preview, snapped: point !== p,
        problem: lakeProblem(world.zoraPlots, preview, action.moving, walks) } })
      return
    }
    if (action.mode === 'build') {
      const raw = { x: p.x, z: p.z }
      const original = { ...raw, kind: action.kind, id: action.moving ?? '', rotation: action.angle }
      const moved = action.moving && world.buildings.find((o) => o.id === action.moving)
      const model = moved ? { ...moved, ...original } : original
      const preview = snap ? align(world, model) : model
      set({
        action: {
          ...action,
          raw,
          preview,
          snapped: preview !== model,
          problem: inspect(world, preview),
        },
      })
    } else if ('parts' in action) {
      const trace = action.samples ?? []
      const previous = action.pointer
      if (previous && distance(previous, p) < 0.1) return
      const samples = drag && previous ? dragSamples(trace, previous, p) : [...trace, p]
      // Rebuild from pointer positions so small movements cannot accumulate angle errors.
      const corners = drag ? strokeCorners(samples) : samples
      let points: Point[] = []
      if (action.mode === 'road' && action.rail) {
        points = layRail(action.draft, corners)
      } else if (action.mode === 'span') {
        points = layBridge(lakeWalks(action.draft.zoraSpans), action.draft.zoraPlots, corners, snap)
      } else if (action.mode === 'wall') {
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
    prioritize: () => {
      const { selection, world } = get()
      if (!selection || (selection.kind !== 'Oak' && selection.kind !== 'Pine')) return
      const f = world.forestry ?? newForest()
      const tree = selection.id
      if (world.removed.includes(tree) || f.planted.some(p => p.tree === tree) ||
          f.jobs.some(j => j.tree === tree)) return
      const priority = f.priority.includes(tree) ? f.priority.filter(id => id !== tree) : [...f.priority, tree]
      commit({ forestry: { ...f, priority } })
    },
    history: initial?.history ?? [],
    selection: null,
    activeMap: initial?.activeMap ?? 'hyrule',
    views: initial?.views ?? {},
    zoraHistory: initial?.zoraHistory ?? [],
    goronHistory: initial?.goronHistory ?? [],
    goron: initial?.goron ?? starterVillage(initial?.world.goronPlots),
    inFortress: false,
    selectPlot: id => {
      if (get().activeMap !== 'zora') return
      if (!id) return get().cancel()
      const { zoraPlots = [], zoraSpans = [] } = get().world
      if ([...zoraPlots, ...zoraSpans].some(p => p.id === id))
        set({ action: { mode: 'explore', zora: id }, selection: null, paletteOpen: false })
    },
    movePlot: plot => {
      if (get().activeMap !== 'zora') return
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
    goronWins: initial?.goronWins ?? 0,
    raidRoll: initial?.raidRoll ?? Math.random(),
    raidStatus: null,
    aimPower: null,
    castPower: null,
    choosingRaid: false,
    startRaid: null,
    volcanoRest: initial?.volcanoRest ?? 1,
    eruption: null,
    startEruption: null,
    saveFailed: false,
    select: (selection) => {
      set(({ action }) => ({
        selection,
        action: action.mode === 'resize' || action.mode === 'explore' ? explore : action,
      }))
    },
    showHelp: (help) => set({ help }),
    choose: (kind) => {
      const map = isGoronModel(kind) ? 'goron' : isZoraKind(kind) || kind === 'span' ? 'zora' : 'hyrule'
      // Both villages have roads, walls, towers and gates.
      if (get().activeMap !== map && !(get().activeMap === 'goron' && (kind === 'road' || kind === 'rail' || isFort(kind)))) return
      if (kind === 'rail') {
        if (get().activeMap === 'goron') set({ selection: null, action: drawing(get().goron, 'road', [], 1, true) })
        return
      }
      if (kind === 'span') {
        set({ selection: null, action: drawing(get().world, 'span', []) })
        return
      }
      if (isZoraKind(kind)) {
        set({ selection: null, action: { mode: 'zora', kind,
          angle: 0, raw: null, preview: null, problem: '', snapped: false } })
        return
      }
      set({
        selection: null,
        action:
          kind === 'road' || kind === 'wall'
            ? drawing(siteOf(get()), kind, [])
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
      if (get().activeMap !== 'hyrule') return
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
      const { action, snap } = get(), world = siteOf(get())
      if (action.mode === 'zora') {
        const angle = action.angle + by
        set({ action: { ...action, angle, preview: action.preview && { ...action.preview, rotation: angle } } })
        return
      }
      if (action.mode !== 'build') return
      const angle = (action.preview?.rotation ?? action.angle) + by
      const rotated = action.preview ? { ...action.preview, rotation: angle } : null
      const preview = rotated && snap ? freePlot(world, rotated) : rotated
      set({
        action: {
          ...action,
          angle,
          preview,
          snapped: preview !== rotated,
          problem: preview ? inspect(world, preview) : '',
        },
      })
    },
    toggleSnap: () => {
      const { action, snap } = get()
      set({ snap: !snap })
      if ((action.mode === 'build' || action.mode === 'zora') && action.raw) position(action.raw)
    },
    setRoadWidth: (width) => {
      const { action, selection, snap } = get(), world = siteOf(get())
      // Carts only fit one gauge.
      if ('rail' in action && action.rail || selection?.kind === 'road' && selection.rail) return
      if (action.mode === 'road') {
        const resize = (points: Point[]) => snap ? resizeDoorsteps(world, points, action.width, width) : points
        const updated = drawing(world, 'road', action.completed.map(resize), width)
        const points = resize(action.points)
        set({ action: { ...previewStroke(updated, points), samples: action.samples, pointer: action.pointer } })
      } else if (selection?.kind === 'road') {
        set({
          action: width === (selection.width ?? 1)
            ? explore
            : { mode: 'resize', width, ...roadFeedback(world, selection.points, width, selection.id) },
        })
      }
    },
    confirm: () => {
      const { action, selection } = get(), world = siteOf(get())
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
      if (action.mode === 'zora') {
        const { preview, moving } = action
        const plots = world.zoraPlots ?? []
        if (!preview || lakeProblem(plots, preview, moving, lakeWalks(world.zoraSpans))) return
        const zoraPlots = moving ? plots.map(b => b.id === moving ? preview : b) : [...plots, { ...preview, id: id() }]
        commit({ zoraPlots })
        return
      }
      if (action.mode === 'span') {
        const spans = action.parts.filter(part => part.valid)
          .map(part => ({ kind: 'span' as const, id: id(), points: part.points }))
        if (spans.length) commit({ zoraSpans: [...world.zoraSpans ?? [], ...spans] })
        return
      }
      if (action.mode === 'explore' || (!('parts' in action) && action.problem)) return
      if (action.mode === 'build') {
        const b = action.preview
        if (!b || inspect(world, b)) return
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
        const width = action.width ?? 1, rail = 'rail' in action && action.rail
        const original = action.mode === 'resize' && selection?.kind === 'road' ? selection : null
        const paths = 'points' in action ? action.parts.filter(part => part.valid).map(part => part.points) : original ? [original.points] : []
        if (!paths.length) return
        const cleared = [...new Set(paths.flatMap(points => roadClearing(world, points, width)))]
        commit({
          roads: original
            ? world.roads.map((r) => r.id === original.id ? { ...r, width } : r)
            : [...world.roads, ...paths.map(points => ({ kind: 'road' as const, id: id(), points, width, ...(rail && { rail }) }))],
          ...(cleared.length && { removed: [...world.removed, ...cleared] }),
        })
      }
    },
    cancel: () => set({ action: explore, selection: null }),
    turnSelected: () => {
      const { action } = get()
      if (action.mode === 'explore' && action.zora) {
        const plots = get().world.zoraPlots
        if (plots?.some(b => b.id === action.zora)) {
          commit({ zoraPlots: plots.map(b => b.id === action.zora ? { ...b, rotation: b.rotation + Math.PI / 2 } : b) })
          set({ action })
        }
        return ''
      }
      const { selection } = get(), world = siteOf(get())
      if (!selection || !('rotation' in selection)) return ''
      const rotated = { ...selection, rotation: selection.rotation + Math.PI / 2 }
      const problem = inspect(world, rotated)
      if (problem) return problem
      placeBuilding(rotated, true)
      set({ selection: rotated })
      return ''
    },
    move: (building) => {
      if (get().activeMap === 'zora') return
      const b = building ?? get().selection
      if (!b || !('rotation' in b)) return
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
      const { selection: b, action } = get(), world = siteOf(get())
      const bridge = action.mode === 'explore' && world.zoraSpans?.find(b => b.id === action.zora)
      if (bridge) {
        commit({ zoraSpans: world.zoraSpans!.filter(b => b !== bridge) })
        for (const emit of demolitionListeners) emit([bridge])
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
        const matches = (o: Structure) => b.kind === 'wall' ? sameWallStroke(o, b) : o.id === b.id
        commit({ buildings: world.buildings.filter((o) => !matches(o)) })
        for (const emit of demolitionListeners) emit(world.buildings.filter(matches))
      } else {
        commit({ removed: [...world.removed, b.id] })
      }
    },
    enchant: () => {
      const { selection, world } = get()
      const b = world.buildings.find(o => o.id === selection?.id)
      if (!b || !canEnchant(world, b)) return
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
      const { action, history } = get(), world = siteOf(get())
      if (action.mode === 'water' && (action.points.length || action.completed.length)) {
        const completed = action.points.length ? action.completed : action.completed.slice(0, -1)
        set({ action: { ...action, points: [], pointer: undefined, completed, preview: waterDraft(world, completed) } })
      } else if ('parts' in action && (action.points.length || action.completed.length)) {
        const kept = action.points.length ? action.completed : action.completed.slice(0, -1)
        set({ action: drawing(world, action.mode, kept, action.width, action.rail) })
      } else if (action.mode !== 'explore') get().cancel()
      else if (get().activeMap === 'zora') {
        const { zoraHistory } = get()
        const last = zoraHistory.at(-1)
        if (last === undefined) return
        const before = last && 'spans' in last ? { zoraSpans: last.spans ?? undefined } : { zoraPlots: last ?? undefined }
        set({ world: { ...world, ...before }, action: explore, zoraHistory: zoraHistory.slice(0, -1) })
      } else if (get().activeMap === 'goron') {
        const { goronHistory } = get()
        if (goronHistory.length) set({ goron: goronHistory.at(-1)!, goronHistory: goronHistory.slice(0, -1), action: explore, selection: null })
      } else if (history.length) {
        const previous = history.at(-1)!
        forestTime = previous.forestry?.time ?? 0
        const village = previous.zoraPlots === world.zoraPlots && previous.zoraSpans === world.zoraSpans && previous.goronPlots === world.goronPlots
          ? previous : { ...previous, zoraPlots: world.zoraPlots, zoraSpans: world.zoraSpans, goronPlots: world.goronPlots }
        set({ world: village,
          action: explore, history: history.slice(0, -1), selection: null })
      }
    },
    resetWorld: () => {
      forestTime = 0
      Object.assign(target, home)
      setGround(null)
      set({
        world: emptyWorld(),
        goron: starterVillage(),
        activeMap: 'hyrule',
        views: {},
        zoraHistory: [],
        goronHistory: [],
        inFortress: false,
        raidWins: 0,
        goronWins: 0,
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
if (useGame.getState().activeMap === 'goron') setGround(goronGround)
useGame.subscribe(({ world }, before) => {
  if (world.water !== before.world.water) setWater(world.water)
})

let nextCheck = 0
let checked: World | undefined
export function tickForestry(dt: number) {
  const { world, selection } = useGame.getState()
  if (!world.forestry && !world.buildings.some(b => b.kind === 'sawmill')) return
  forestTime += dt
  if (world === checked && forestTime < nextCheck) return
  nextCheck = forestTime + 0.2
  const next = advanceForestry(world, forestTime)
  checked = next
  if (next === world) return
  const treeGone = typeof selection?.id === 'number' &&
    (next.removed.includes(selection.id) || next.forestry?.planted.some(p => p.tree === selection.id))
  useGame.setState({
    world: next,
    ...(treeGone && { selection: null }),
  })
}

// Only a confirmed new plot emits construction feedback. Loading, moving or
// undoing demolition can also mount a building mesh, without building anything.
export function onConstruction(emit: (building: Structure | ZoraPlot) => void) {
  return useGame.subscribe((state, before) => {
    const { action } = state, world = siteOf(state), old = siteOf(before), draft = before.action
    if (state.activeMap !== before.activeMap) return
    if (draft.mode === 'zora' && !draft.moving && draft.preview && action.mode === 'explore' &&
      (world.zoraPlots?.length ?? 0) > (old.zoraPlots?.length ?? 0)) {
      const built = world.zoraPlots!.at(-1)!
      if (built.x === draft.preview.x && built.z === draft.preview.z) return emit(built)
    }
    if (world.buildings === old.buildings) return
    if (
      (before.action.mode === 'wall' || (before.action.mode === 'build' && !before.action.moving)) &&
      action.mode === 'explore' &&
      world.buildings.length
    )
      emit(world.buildings.at(-1)!)
  })
}

let timer: ReturnType<typeof setTimeout> | undefined
export function travel(destination: MapId, aspect = 1) {
  const { activeMap, views } = useGame.getState()
  if (destination === activeMap) return
  const next = { ...views, [activeMap]: { ...target } }
  Object.assign(target, next[destination] ?? arrival(destination, aspect))
  delete next[destination]
  setGround(destination === 'goron' ? goronGround : null)
  useGame.setState({
    activeMap: destination, views: next, inFortress: false, help: false, aimPower: null,
    action: explore, paletteOpen: false, selection: null,
  })
  if (typeof window !== 'undefined') flushSave()
}

export function flushSave() {
  clearTimeout(timer)
  const { activeMap, views, world, goron, history, zoraHistory, goronHistory, snap, raidWins, goronWins, raidRoll, volcanoRest } = useGame.getState()
  // Don't duplicate the towns in every village snapshot on disk.
  const villageHistory = history.map(({ zoraPlots, zoraSpans, goronPlots, ...village }) => village)
  const save: Save = { version: 3, activeMap, views, world: snapshot(world), goron, history: villageHistory, zoraHistory, goronHistory,
    camera: target, snap, raidWins, goronWins, raidRoll, volcanoRest }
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
          !(save.history.length || save.zoraHistory.length || save.goronHistory.length)
        )
          throw error
        save.history = save.history.slice(Math.ceil(save.history.length / 2))
        save.zoraHistory = save.zoraHistory.slice(Math.ceil(save.zoraHistory.length / 2))
        save.goronHistory = save.goronHistory.slice(Math.ceil(save.goronHistory.length / 2))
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
    if (next.raidWins !== prev.raidWins || next.goronWins !== prev.goronWins || next.volcanoRest !== prev.volcanoRest || next.world !== prev.world || next.goron !== prev.goron || next.snap !== prev.snap) scheduleSave()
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
