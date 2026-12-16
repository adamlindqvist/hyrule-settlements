import {
  bridgeSections, buildingClearing, distance, entrance, features, footprint, installBuilding, transform, walkable,
  type Point, type Structure, type Tool, type World,
} from '../build/planning.ts'
import { channel, height, LIMIT, type Feature } from '../world/field.ts'
import { routine } from './routines.ts'
import { deckAt, route } from './walking.ts'

export type GameMode = 'free' | 'resources'
export type Plan = { building: Structure; paid: number; trees: number[] }
type Spot = { x: number; y: number; z: number }
type Job = { mill: string; tree: number; start: number; path: Spot[]; felled: boolean }
export type Forestry = {
  wood: number
  priority: number[]
  jobs: Job[]
  planted: { tree: number; at: number }[]
  plans: Plan[]
  time: number
}
export const growthTime = 90
export const yieldPerTree = 5
export const fallTime = 1.15
export const newForest = (): Forestry => ({
  wood: 0, priority: [], jobs: [], planted: [], plans: [], time: 0,
})

const reservations = new WeakMap<World, World>()
export function withPlans(w: World): World {
  const plans = w.forestry?.plans
  if (!plans?.length) return w
  let reserved = reservations.get(w)
  if (!reserved) {
    reserved = { ...w, buildings: [...w.buildings, ...plans.map(p => p.building)] }
    reservations.set(w, reserved)
  }
  return reserved
}

export const prices: Partial<Record<Tool, number>> = { cottage: 5, manor: 15, farm: 10, sawmill: 20 }
export function woodCost(w: World, mode: GameMode, kind: Tool) {
  if (mode === 'free' || (kind === 'sawmill' && !withPlans(w).buildings.some(b => b.kind === kind && w.damage?.[b.id] !== 1))) return 0
  return prices[kind] ?? 0
}

export function treesOnPlot(w: World, b: Structure) {
  const clearing = buildingClearing(w, [b])
  if (!clearing.length) return []
  const ids = new Set(clearing)
  for (const p of w.forestry?.planted ?? []) ids.delete(p.tree)
  return features(w.seed).filter(f => ids.has(f.id) && f.kind !== 'Boulder').map(f => f.id)
}

// Player edits can remove trees or mills while a worker is on the road.
// A log already on its way home survives clearing of its former site.
export function reconcileForest(w: World): World {
  const f = w.forestry
  if (!f) return w
  const removed = new Set(w.removed)
  const owners = new Set(withPlans(w).buildings.filter(b => b.kind === 'sawmill').map(b => b.id))
  const jobs = f.jobs.filter(j => owners.has(j.mill) && (j.felled || !removed.has(j.tree)))
  const planted = f.planted.filter(p => !removed.has(p.tree))
  const priority = f.priority.filter(id => !removed.has(id))
  if (jobs.length === f.jobs.length && planted.length === f.planted.length && priority.length === f.priority.length) return w
  return { ...w, forestry: { ...f, jobs, planted, priority } }
}

function trip(job: Job, tree: Feature) {
  const { path } = job
  const last = path.at(-1)!
  const facing = Math.atan2(tree.x - last.x, tree.z - last.z)
  const worker = routine(job.mill, 'logger', path, 1.95, 0, 1.05)
  for (const p of path.slice(1)) worker.walk(p)
  worker.wait(3.6, 'work', facing)
  const fall = worker.duration
  worker.wait(fallTime, 'watch', facing)
  worker.wait(1.05, 'rest', facing)
  const pickup = worker.duration
  for (let i = path.length - 2; i >= 0; i--) worker.walk(path[i])
  worker.wait(0.55, 'rest', facing + Math.PI)
  const person = worker.finish()
  person.delivery = { cargo: 'log', pickup, dropoff: person.duration }
  return { person, facing, fall }
}
const trips = new WeakMap<Job, ReturnType<typeof trip>>()
export function loggerTrip(job: Job, seed: number) {
  let result = trips.get(job)
  if (!result) {
    result = trip(job, features(seed).find(t => t.id === job.tree)!)
    trips.set(job, result)
  }
  return result
}

// A tree or a house can block the main entrance. The open shed also
// has room to leave by either side or by the rear of the yard.
function millExits(w: World, mill: Structure) {
  const { width, depth } = footprint(mill)
  const exits = [
    entrance(mill, 0.45),
    transform(mill, mill.rotation, -width / 2 - 0.45, 0),
    transform(mill, mill.rotation, width / 2 + 0.45, 0),
    transform(mill, mill.rotation, 0, -depth / 2 - 0.45),
  ]
  const open = exits.filter(p => walkable(w, p, mill.id))
  return open.length ? open : [exits[0]]
}

function pathToTree(w: World, start: Point, tree: Feature, crew: boolean) {
  const reach = 0.68 + tree.scale * 0.29
  const points = [start]
  // A new sawmill's team can walk straight across its own unbuilt plot.
  if (!crew && distance(start, tree) > 2.2) {
    if ((tree.x - channel(tree.z)) * (start.x - channel(start.z)) < 0 && !bridgeSections(w).length) return
    const path = route(w, start, tree, false, 1.1 + tree.scale * 0.84)
    if (!path.length) return
    points.push(...path)
  }
  const last = points.at(-1)!
  points.push(transform(tree, Math.atan2(tree.x - last.x, tree.z - last.z), 0, -reach))
  return points.map(({ x, z }) => ({ x, z, y: (deckAt(w, { x, z }) ?? height(x, z)) + 0.045 }))
}

function findPath(w: World, exits: Point[], tree: Feature, crew = false) {
  for (const exit of exits) {
    const path = pathToTree(w, exit, tree, crew)
    if (path) return path
  }
}

export function reachable(w: World, tree: Feature, resources = false) {
  return w.buildings.some(b => b.kind === 'sawmill' &&
    (!resources || w.damage?.[b.id] !== 1) && findPath(w, millExits(w, b), tree))
}

function assign(w: World, f: Forestry, now: number, resources: boolean) {
  const sites = f.plans.filter(p => p.building.kind === 'sawmill')
  const mills = [...sites.map(p => p.building), ...w.buildings.filter(b => b.kind === 'sawmill')]
  if (!mills.length || f.jobs.length >= mills.length * 2) return f.jobs
  const busy = new Set([...w.removed, ...f.planted.map(p => p.tree), ...f.jobs.map(j => j.tree)])
  const wanted = [...f.plans.flatMap(p => p.trees), ...f.priority]
  const available = features(w.seed).filter(t => t.kind !== 'Boulder' && !busy.has(t.id) &&
    (wanted.includes(t.id) || Math.max(Math.abs(t.x), Math.abs(t.z)) < LIMIT))
  const jobs = [...f.jobs]
  for (const mill of mills) {
    let count = jobs.filter(j => j.mill === mill.id).length
    const damage = resources ? w.damage?.[mill.id] ?? 0 : 0
    const limit = damage === 1 ? 0 : damage >= 0.5 ? 1 : 2
    if (count >= limit) continue
    const site = sites.find(p => p.building.id === mill.id)
    const exits = site ? [entrance(mill, 0.45)] : millExits(w, mill)
    const candidates = site ? available.filter(t => site.trees.includes(t.id)) : available
    const ranked = candidates.map(t => {
      const index = wanted.indexOf(t.id)
      return { t, rank: index === -1 ? distance(exits[0], t) : index - wanted.length }
    }).sort((a, b) => a.rank - b.rank)
    let attempts = 0
    for (const { t } of ranked) {
      if (busy.has(t.id)) continue
      if (++attempts > wanted.length + 12) break
      const path = findPath(w, exits, t, !!site)
      if (!path) continue
      jobs.push({ mill: mill.id, tree: t.id, start: now + (count ? 0.45 : 0), path, felled: false })
      busy.add(t.id)
      if (++count === limit) break
    }
  }
  return jobs.length === f.jobs.length ? f.jobs : jobs
}

// Only publish changes at gameplay events. Interpolate all motion against
// the same play clock between events, without saving a new world every frame.
export function advanceForestry(world: World, now: number, resources = true): World {
  const old = world.forestry ?? newForest()
  let w = world
  let f = old
  for (const job of old.jobs) {
    if (resources && world.damage?.[job.mill] === 1) {
      f = { ...f, jobs: f.jobs.filter(j => j !== job) }
      continue
    }
    const { person, fall } = loggerTrip(job, world.seed)
    const age = now - job.start
    if (!job.felled && age >= fall + fallTime) {
      const site = f.plans.some(p => p.trees.includes(job.tree))
      if (site) w = { ...w, removed: [...w.removed, job.tree] }
      f = {
        ...f, priority: f.priority.filter(id => id !== job.tree),
        planted: site ? f.planted : [...f.planted, { tree: job.tree, at: now }],
        jobs: f.jobs.map(j => j === job ? { ...j, felled: true } : j),
      }
    }
    if (age >= person.duration) {
      f = { ...f, wood: f.wood + yieldPerTree, jobs: f.jobs.filter(j => j.tree !== job.tree) }
    }
  }
  if (f.planted.some(p => now - p.at >= growthTime))
    f = { ...f, planted: f.planted.filter(p => now - p.at < growthTime) }
  for (const plan of f.plans) {
    if (plan.trees.some(id => !w.removed.includes(id))) continue
    w = installBuilding(w, plan.building)
    f = { ...f, plans: f.plans.filter(p => p !== plan) }
  }
  const jobs = assign(w, f, now, resources)
  if (f === old && jobs === f.jobs) return world
  return reconcileForest({ ...w, forestry: { ...f, jobs, time: now } })
}
