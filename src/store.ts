import {
  advanceForestry, newForest, reconcileForest, treesOnPlot, withPlans, woodCost, type GameMode,
} from './life/forestry.ts'
import { create } from 'zustand'
import { clearBuiltCamps } from './world/camps.ts'
import {
  align,
  freePlot,
  checkRoad,
  roadClearing,
  buildingClearing,
  boatCount,
  berths,
  checkWall,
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

type Interaction =
  | { mode: 'explore' }
  | { mode: 'resize'; width: RoadWidth; problem: string }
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
      samples?: Point[]
      pointer?: Point
      problem: string
    }
type Drawing = Extract<Interaction, { mode: 'road' | 'wall' }>

export function strokes(action: Drawing) {
  return action.points.length > 1 ? [...action.completed, action.points] : action.completed
}

// Include released strokes in snapping and collision checks without changing the saved world.
function appendStroke(action: Drawing, points: Point[]): Drawing {
  const { mode, completed, width, draft } = action
  const prefix = `draft-${completed.length}`
  const problem = action.draftProblem ||
    (mode === 'wall' ? checkWall(draft, points) : checkRoad(draft, points, width))
  const next: Drawing = {
    mode, width, completed: [...completed, points], points: [], draft, draftProblem: problem, problem,
  }
  if (mode === 'wall') {
    const runs = wallRuns(points).map((run) => ({ ...run, id: `${prefix}-${run.id}` }))
    next.draft = { ...draft, buildings: [...draft.buildings, ...runs] }
  } else {
    next.draft = { ...draft, roads: [...draft.roads, { kind: 'road', id: prefix, points, width }] }
  }
  return next
}

function drawing(world: World, mode: Drawing['mode'], completed: Point[][], width?: RoadWidth) {
  return completed.reduce<Drawing>(appendStroke, {
    mode, width, completed: [], points: [], draft: withPlans(world), draftProblem: '', problem: '',
  })
}

type State = {
  world: World
  gameMode: GameMode
  setGameMode: (mode: GameMode) => void
  prioritize: () => void
  history: World[]
  selection: Item | null
  paletteOpen: boolean
  setPaletteOpen: (open: boolean) => void
  action: Interaction
  snap: boolean
  help: boolean
  startRaid: (() => boolean) | null
  saveFailed: boolean
  select: (item: Item | null) => void
  showHelp: (help: boolean) => void
  choose: (tool: Tool) => void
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
  setRoadWidth: (width: RoadWidth) => void
  undo: () => void
  resetWorld: () => void
}
type DemolitionListener = (items: (Road | Structure)[]) => void
const demolitionListeners = new Set<DemolitionListener>()

export function onDemolition(emit: DemolitionListener) {
  demolitionListeners.add(emit)
  return () => { demolitionListeners.delete(emit) }
}

export let forestTime = initial?.world.forestry?.time ?? 0
function snapshot(world: World) {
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
      world = reconcileForest(clearBuiltCamps({ ...world, ...step(world) }))
    }
    set({ world, history, selection: null, action: explore })
  }
  function commit(patch: Partial<World>) {
    commitSteps([() => patch])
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
    } else if ('points' in action) {
      const trace = action.samples ?? []
      const previous = action.pointer
      if (previous && distance(previous, p) < 0.1) return
      const samples = drag && previous ? dragSamples(trace, previous, p) : [...trace, p]
      // Rebuild from pointer positions so small movements cannot accumulate angle errors.
      const corners = drag ? strokeCorners(samples) : samples
      let points: Point[] = []
      let problem = ''
      if (action.mode === 'wall') {
        for (const corner of corners) {
          const target = snap ? snapWall(action.draft, corner, points) : corner
          const last = points.at(-1)
          if (!last || distance(last, target) >= 0.1) points.push(target)
        }
        problem = checkWall(action.draft, points)
      } else {
        for (const corner of corners) {
          // Only the start should stick to another preview.
          const snapWorld = points.length ? world : action.draft
          const next = extendRoad(action.draft, points, corner, snap, action.width, snapWorld, drag)
          if (next) ({ points, problem } = next)
        }
      }
      set({ action: { ...action, samples, pointer: p, points, problem: action.draftProblem || problem } })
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
    paletteOpen: false,
    setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
    action: explore,
    snap: initial?.snap ?? true,
    help: false,
    startRaid: null,
    saveFailed: false,
    select: (selection) => {
      // A mature canopy can completely obscure a small blueprint.
      const tree = selection?.id
      const plan = typeof tree === 'number'
        ? get().world.forestry?.plans.find(p => p.trees.includes(tree))
        : undefined
      set(({ action }) => ({
        selection: plan?.building ?? selection,
        action: action.mode === 'resize' ? explore : action,
      }))
    },
    showHelp: (help) => set({ help }),
    choose: (kind) =>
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
      }),
    position,
    finishStroke: () => {
      const { action } = get()
      if (!('points' in action) || action.points.length < 2) return
      set({ action: appendStroke(action, action.points) })
    },
    rotate: (by) => {
      const { world, action, snap } = get()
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
      if (action.mode === 'build' && action.raw) position(action.raw)
    },
    setRoadWidth: (width) => {
      const { world, action, selection, snap } = get()
      if (action.mode === 'road') {
        const resize = (points: Point[]) => snap ? resizeDoorsteps(world, points, action.width, width) : points
        const updated = drawing(world, 'road', action.completed.map(resize), width)
        const points = resize(action.points)
        set({ action: { ...updated, samples: action.samples, pointer: action.pointer, points, problem: updated.problem || checkRoad(updated.draft, points, width) } })
      } else if (selection?.kind === 'road') {
        set({
          action: width === (selection.width ?? 1)
            ? explore
            : { mode: 'resize', width, problem: checkRoad(withPlans(world), selection.points, width, selection.id) },
        })
      }
    },
    confirm: () => {
      const { world, action, selection } = get()
      if (action.mode === 'explore' || action.problem) return
      if (action.mode === 'build') {
        const b = action.preview
        if (!b || placementProblem(world, get().gameMode, b)) return
        placeBuilding(b, !!action.moving)
      } else if (action.mode === 'wall') {
        // Publish once, but keep the world before each drag for Undo.
        commitSteps(strokes(action).map(points => (before: World) => {
          const strokeId = id()
          const runs = wallRuns(points).map(wall => ({ ...wall, id: id(), strokeId }))
          const cleared = buildingClearing(before, runs)
          return {
            buildings: [...before.buildings, ...runs],
            removed: [...before.removed, ...cleared],
          }
        }))
      } else {
        const width = action.width ?? 1
        const original = action.mode === 'resize' && selection?.kind === 'road' ? selection : null
        const paths = 'points' in action ? strokes(action) : original ? [original.points] : []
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
      const { world, selection: b } = get()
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
      if ('points' in action && (action.points.length || action.completed.length)) {
        const kept = action.points.length ? action.completed : action.completed.slice(0, -1)
        set({ action: drawing(world, action.mode, kept, action.width) })
      } else if (action.mode !== 'explore') get().cancel()
      else if (history.length) {
        const previous = history.at(-1)!
        forestTime = previous.forestry?.time ?? 0
        set({ world: previous, history: history.slice(0, -1), selection: null })
      }
    },
    resetWorld: () => {
      forestTime = 0
      Object.assign(target, home)
      set({
        world: emptyWorld(),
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

let nextCheck = 0
let checked: World | undefined
export function tickForestry(dt: number) {
  const { world, selection, action, gameMode } = useGame.getState()
  if (!world.forestry && !world.buildings.some(b => b.kind === 'sawmill')) return
  forestTime += dt
  if (world === checked && forestTime < nextCheck) return
  nextCheck = forestTime + 0.2
  const progress = advanceForestry(world, forestTime)
  const next = progress.buildings === world.buildings ? progress : clearBuiltCamps(progress)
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
export function onConstruction(emit: (building: Structure) => void) {
  return useGame.subscribe(({ world, action }, before) => {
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
  const { world, history, snap, gameMode } = useGame.getState()
  const save: Save = { version: 2, world: snapshot(world), history, camera: target, snap, gameMode }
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
    if (next.world !== prev.world || next.snap !== prev.snap || next.gameMode !== prev.gameMode) scheduleSave()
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
