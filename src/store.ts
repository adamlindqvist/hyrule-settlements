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
  wallCorners,
  splitWall,
  distance,
  emptyWorld,
  inspect,
  extendRoad,
  resizeDoorsteps,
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
      checkpoints: number[]
      samples?: Point[]
      problem: string
    }
type State = {
  world: World
  history: World[]
  selection: Item | null
  action: Interaction
  snap: boolean
  help: boolean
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
const explore = { mode: 'explore' } as const
const id = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
export const useGame = create<State>((set, get) => {
  function commit(patch: Partial<World>) {
    const { world, history } = get()
    set({
      world: clearBuiltCamps({ ...world, ...patch }),
      history: [...history.slice(-23), world],
      selection: null,
      action: explore,
    })
  }
  function placeBuilding(b: Structure, moving: boolean) {
    const { world } = get()
    const buildings = world.buildings.flatMap((o) => {
      if (o.id === b.id) return [b]
      const pieces = splitWall(o, b)
      return pieces ? pieces.map((piece) => ({ ...piece, id: id() })) : [o]
    })
    if (!moving) buildings.push({ ...b, id: id() })
    const cleared = buildingClearing(world, [b])
    commit({ buildings, ...(cleared.length && { removed: [...world.removed, ...cleared] }) })
  }
  function position(p: Point, drag = false) {
    const { world, action, snap } = get()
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
    } else if (action.mode === 'wall') {
      // Simplify only the current stroke, anchored at the last release.
      const start = Math.max(0, (action.checkpoints.at(-1) ?? 0) - 1)
      const trace = action.samples ?? action.points.slice(start)
      const point = snap ? snapWall(world, p, action.points) : p
      if (trace.length && distance(trace.at(-1)!, point) < 0.1) return
      const samples = [...trace, point]
      const points = action.points.slice(0, start).concat(drag ? wallCorners(samples) : samples)
      set({ action: { ...action, samples, points, problem: checkWall(world, points) } })
    } else if (action.mode === 'road') {
      const points = action.points.slice()
      // Keep the tip under the pointer, fixing a new control point roughly
      // every 1.2 units, independent of pointer event frequency.
      const fixed = action.checkpoints.at(-1) ?? 1
      if (drag && points.length > fixed && distance(points.at(-2)!, points.at(-1)!) < 1.2)
        points.pop()
      const next = extendRoad(world, points, p, snap, action.width)
      if (next) set({ action: { ...action, ...next } })
    }
  }
  return {
    world: initial?.world ?? emptyWorld(),
    history: initial?.history ?? [],
    selection: null,
    action: explore,
    snap: initial?.snap ?? true,
    help: false,
    saveFailed: false,
    select: (selection) =>
      set(({ action }) => ({ selection, action: action.mode === 'resize' ? explore : action })),
    showHelp: (help) => set({ help }),
    choose: (kind) =>
      set({
        selection: null,
        action:
          kind === 'road' || kind === 'wall'
            ? { mode: kind, points: [], checkpoints: [], problem: '' }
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
      if (!('points' in action) || action.points.length <= (action.checkpoints.at(-1) ?? 1)) return
      const checkpoints = [...action.checkpoints, action.points.length]
      set({ action: { ...action, checkpoints, samples: undefined } })
    },
    rotate: (by) => {
      const { world, action, snap } = get()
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
      const { world, action, selection, snap } = get()
      if (action.mode === 'road') {
        const points = snap ? resizeDoorsteps(world, action.points, action.width, width) : action.points
        set({ action: { ...action, points, width, problem: checkRoad(world, points, width) } })
      } else if (selection?.kind === 'road') {
        set({
          action: width === (selection.width ?? 1)
            ? explore
            : { mode: 'resize', width, problem: checkRoad(world, selection.points, width, selection.id) },
        })
      }
    },
    confirm: () => {
      const { world, action, selection } = get()
      if (action.mode === 'explore' || action.problem) return
      if (action.mode === 'build') {
        const b = action.preview
        if (!b || inspect(world, b)) return
        placeBuilding(b, !!action.moving)
      } else if (action.mode === 'wall') {
        if (action.points.length < 2 || checkWall(world, action.points)) return
        const runs = wallRuns(action.points).map((wall) => ({ ...wall, id: id() }))
        const cleared = buildingClearing(world, runs)
        commit({
          buildings: [...world.buildings, ...runs],
          ...(cleared.length && { removed: [...world.removed, ...cleared] }),
        })
      } else {
        const width = action.width ?? 1
        const original = action.mode === 'resize' && selection?.kind === 'road' ? selection : null
        const points = 'points' in action ? action.points : original?.points
        if (!points || points.length < 2) return
        if (checkRoad(world, points, width, original?.id)) return
        const cleared = roadClearing(world, points, width)
        commit({
          roads: original
            ? world.roads.map((r) => r.id === original.id ? { ...r, width } : r)
            : [...world.roads, { kind: 'road', id: id(), points, width }],
          ...(cleared.length && { removed: [...world.removed, ...cleared] }),
        })
      }
    },
    cancel: () => set({ action: explore, selection: null }),
    turnSelected: () => {
      const { selection, world } = get()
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
      const { world, selection: b } = get()
      if (!b) return
      if ('rotation' in b) commit({ buildings: world.buildings.filter((o) => o.id !== b.id) })
      else if (b.kind === 'road') commit({ roads: world.roads.filter((o) => o.id !== b.id) })
      else commit({ removed: [...world.removed, b.id] })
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
      if ('points' in action && action.points.length) {
        const checkpoints = action.checkpoints.slice(0, -1)
        const points = action.points.slice(0, checkpoints.at(-1) ?? 0)
        const problem = action.mode === 'wall' ? checkWall(world, points) : checkRoad(world, points, action.width)
        set({ action: { ...action, checkpoints, points, problem, samples: undefined } })
      } else if (action.mode !== 'explore') get().cancel()
      else if (history.length)
        set({ world: history.at(-1), history: history.slice(0, -1), selection: null })
    },
    resetWorld: () => {
      Object.assign(target, home)
      set({
        world: emptyWorld(),
        history: [],
        selection: null,
        action: explore,
        help: false,
        snap: true,
      })
    },
  }
})

// Only a confirmed new plot emits construction feedback. Loading, moving or
// undoing demolition can also mount a building mesh, without building anything.
export function onConstruction(emit: (building: Structure) => void) {
  return useGame.subscribe(({ world }, before) => {
    if (
      (before.action.mode === 'wall' || (before.action.mode === 'build' && !before.action.moving)) &&
      world.buildings !== before.world.buildings &&
      world.buildings.length
    )
      emit(world.buildings.at(-1)!)
  })
}

let timer: ReturnType<typeof setTimeout> | undefined
export function flushSave() {
  clearTimeout(timer)
  const { world, history, snap } = useGame.getState()
  const save: Save = { version: 2, world, history, camera: target, snap }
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
    if (next.world !== prev.world || next.snap !== prev.snap) scheduleSave()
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
