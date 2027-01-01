import { layRail } from './build/goronRails.ts'
import { starterVillage } from './build/goronVillage.ts'
import { starterTown } from './build/zoraTown.ts'
import { starterRoost } from './build/ritoTown.ts'
import { starterLair } from './build/shadowTown.ts'
import { starterOutpost } from './build/desertTown.ts'
import {
  advanceForestry, newForest, reconcileForest,
} from './life/forestry.ts'
import { create } from 'zustand'
import { clearBuiltCamps } from './world/camps.ts'
import { setGround, setWater, waterDistance } from './world/field.ts'
import { goronGround } from './world/goronLand.ts'
import { zoraGround } from './world/zoraLand.ts'
import { ritoGround } from './world/ritoLand.ts'
import { shadowGround } from './world/shadowLand.ts'
import { desertGround } from './world/desertLand.ts'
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
  isZoraKind,
  isDesertKind,
  isRitoKind,
  isShadowKind,
  hasMagic,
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
import { arrival, maps, type MapId, type Views } from './maps.ts'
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
  | { mode: 'explore' }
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
  zoraHistory: World[]
  goronHistory: World[]
  ritoHistory: World[]
  desertHistory: World[]
  shadowHistory: World[]
  inFortress: boolean
  // The towns on the other maps. `world` holds the village in Hyrule Field.
  goron: World
  zora: World
  rito: World
  desert: World
  shadow: World
  paletteOpen: boolean
  setPaletteOpen: (open: boolean) => void
  action: Interaction
  snap: boolean
  help: boolean
  raidWins: number
  goronWins: number
  zoraWins: number
  ritoWins: number
  desertWins: number
  shadowWins: number
  raidRoll: number
  raidStatus: import('./life/raids').RaidStatus | null
  aimPower: import('./life/powers').Power | null
  castPower: ((power: import('./life/powers').Power, x: number, y: number) => void) | null
  choosingRaid: boolean
  startRaid: ((army: import('./life/waves').RaiderType[]) => boolean) | null
  volcanoRest: number
  eruption: import('./life/eruption').Stage | null
  startEruption: (() => boolean) | null
  saveFailed: boolean
  select: (item: Item | null) => void
  showHelp: (help: boolean) => void
  choose: (tool: Tool) => void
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
export type DemolitionItem = Road | Structure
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
// The town on the open map.
type Away = Exclude<MapId, 'hyrule'>
export const siteOf = (s: Pick<State, 'activeMap' | 'world' | Away>) => s.activeMap === 'hyrule' ? s.world : s[s.activeMap]
// What has been done on the open map, and what can be undone there.
const stacks = { goron: 'goronHistory', zora: 'zoraHistory', desert: 'desertHistory', rito: 'ritoHistory', shadow: 'shadowHistory' } as const
export const historyOf = (s: State) => s.activeMap === 'hyrule' ? s.history : s[stacks[s.activeMap]]
export const winsOf = { hyrule: 'raidWins', goron: 'goronWins', zora: 'zoraWins', desert: 'desertWins', rito: 'ritoWins', shadow: 'shadowWins' } as const
export const victories = (s: State) => s[winsOf[s.activeMap]]
const id = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
export const useGame = create<State>((set, get) => {
  function commitSteps(steps: ((world: World) => Partial<World>)[]) {
    if (!steps.length) return
    const { activeMap } = get()
    if (activeMap !== 'hyrule') {
      let town = get()[activeMap], past = get()[stacks[activeMap]]
      for (const step of steps) {
        past = [...past.slice(-23), town]
        town = { ...town, ...step(town) }
      }
      return set({ [activeMap]: town, [stacks[activeMap]]: past, selection: null, action: explore })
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
    commitSteps([() => patch])
  }
  function placeBuilding(b: Structure, moving: boolean) {
    const world = siteOf(get())
    commit(installBuilding(world, moving ? b : { ...b, id: id() }))
  }
  function position(p: Point, drag = false) {
    const { action, snap } = get(), world = siteOf(get())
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
    zoraHistory: initial?.zoraSteps ?? [],
    goronHistory: initial?.goronHistory ?? [],
    goron: initial?.goron ?? starterVillage(initial?.world.goronPlots),
    zora: initial?.zora ?? starterTown(initial?.world.zoraPlots, initial?.world.zoraSpans),
    ritoHistory: initial?.ritoHistory ?? [],
    desertHistory: initial?.desertHistory ?? [],
    shadowHistory: initial?.shadowHistory ?? [],
    rito: initial?.rito ?? starterRoost(),
    desert: initial?.desert ?? starterOutpost(),
    shadow: initial?.shadow ?? starterLair(),
    inFortress: false,
    paletteOpen: false,
    setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
    action: explore,
    snap: initial?.snap ?? true,
    help: false,
    raidWins: initial?.raidWins ?? 0,
    goronWins: initial?.goronWins ?? 0,
    zoraWins: initial?.zoraWins ?? 0,
    ritoWins: initial?.ritoWins ?? 0,
    desertWins: initial?.desertWins ?? 0,
    shadowWins: initial?.shadowWins ?? 0,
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
      const map = isGoronModel(kind) ? 'goron' : isZoraKind(kind) ? 'zora' : isDesertKind(kind) ? 'desert' : isRitoKind(kind) ? 'rito' : isShadowKind(kind) ? 'shadow' : 'hyrule', { activeMap } = get()
      // Every town has roads, walls, towers and gates.
      if (activeMap !== map && kind !== 'road' && !isFort(kind) && !(activeMap === 'goron' && kind === 'rail')) return
      if (kind === 'rail') {
        if (get().activeMap === 'goron') set({ selection: null, action: drawing(get().goron, 'road', [], 1, true) })
        return
      }
      set({
        selection: null,
        action:
          kind === 'road' || kind === 'wall'
            // The Zora lay wide avenues.
            ? drawing(siteOf(get()), kind, [], kind === 'road' && activeMap === 'zora' ? 2 : undefined)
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
      if (action.mode === 'build' && action.raw) position(action.raw)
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
      const { selection: b } = get(), world = siteOf(get())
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
      if (!b || !canEnchant(b, hasMagic(get().zora))) return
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
      else if (get().activeMap !== 'hyrule') {
        const map = get().activeMap as Away, past = get()[stacks[map]]
        if (past.length) set({ [map]: past.at(-1)!, [stacks[map]]: past.slice(0, -1), action: explore, selection: null })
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
        zora: starterTown(),
        rito: starterRoost(),
        desert: starterOutpost(),
        shadow: starterLair(),
        shadowHistory: [],
        shadowWins: 0,
        ritoHistory: [],
        desertHistory: [],
        ritoWins: 0,
        desertWins: 0,
        activeMap: 'hyrule',
        views: {},
        zoraHistory: [],
        goronHistory: [],
        inFortress: false,
        raidWins: 0,
        goronWins: 0,
        zoraWins: 0,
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
const grounds = { hyrule: null, zora: zoraGround, goron: goronGround, desert: desertGround, rito: ritoGround, shadow: shadowGround }
setGround(grounds[useGame.getState().activeMap])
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
export function onConstruction(emit: (building: Structure) => void) {
  return useGame.subscribe((state, before) => {
    const { action } = state, world = siteOf(state), old = siteOf(before)
    if (state.activeMap !== before.activeMap) return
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
  setGround(grounds[destination])
  useGame.setState({
    activeMap: destination, views: next, inFortress: false, help: false, aimPower: null,
    action: explore, paletteOpen: false, selection: null,
  })
  if (typeof window !== 'undefined') flushSave()
}

export function flushSave() {
  clearTimeout(timer)
  const { activeMap, views, world, goron, zora, desert, history, zoraHistory, goronHistory, desertHistory, rito, ritoHistory, shadow, shadowHistory, snap, raidWins, goronWins, zoraWins, desertWins, ritoWins, shadowWins, raidRoll, volcanoRest } = useGame.getState()
  // Don't duplicate the towns in every village snapshot on disk.
  const villageHistory = history.map(({ zoraPlots, zoraSpans, goronPlots, ...village }) => village)
  const save: Save = { version: 3, activeMap, views, world: snapshot(world), goron, zora, history: villageHistory, zoraSteps: zoraHistory, goronHistory, desert, desertHistory, rito, ritoHistory, shadow, shadowHistory,
    camera: target, snap, raidWins, goronWins, zoraWins, desertWins, ritoWins, shadowWins, raidRoll, volcanoRest }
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
          !(save.history.length || save.zoraSteps.length || save.goronHistory.length || save.desertHistory.length || save.ritoHistory.length || save.shadowHistory.length)
        )
          throw error
        save.history = save.history.slice(Math.ceil(save.history.length / 2))
        save.zoraSteps = save.zoraSteps.slice(Math.ceil(save.zoraSteps.length / 2))
        save.goronHistory = save.goronHistory.slice(Math.ceil(save.goronHistory.length / 2))
        save.ritoHistory = save.ritoHistory.slice(Math.ceil(save.ritoHistory.length / 2))
        save.desertHistory = save.desertHistory.slice(Math.ceil(save.desertHistory.length / 2))
        save.shadowHistory = save.shadowHistory.slice(Math.ceil(save.shadowHistory.length / 2))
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
    const changed = maps.some(map => {
      const town = map === 'hyrule' ? 'world' : map
      const wins = winsOf[map]
      return next[town] !== prev[town] || next[wins] !== prev[wins]
    })
    if (changed || next.volcanoRest !== prev.volcanoRest || next.snap !== prev.snap) scheduleSave()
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
