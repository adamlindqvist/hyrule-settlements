import { deckHeight, radial, type ZoraPlot } from '../build/zoraPlots.ts'
import { ringHeight, ringRadius } from '../world/zoraModel.ts'

export const production = {
  fishPool: { seconds: 10, item: 'fisk', stock: 'fish' },
  crystalSpire: { seconds: 30, item: 'kristall', stock: 'crystals' },
} as const

export function product(plot: ZoraPlot) {
  return plot.kind === 'fishPool' || plot.kind === 'crystalSpire' ? production[plot.kind] : undefined
}

type Timer = { workplace: string; progress: number }
export type ZoraStock = { fish: number; crystals: number; timers: Timer[] }

// Every producer runs independently. Moving a plot keeps its clock.
export function syncStock(plots: ZoraPlot[], stock?: ZoraStock): ZoraStock {
  const timers = plots.filter(product).map(plot => ({
    workplace: plot.id,
    progress: stock?.timers.find(timer => timer.workplace === plot.id)?.progress ?? 0,
  }))
  return { fish: stock?.fish ?? 0, crystals: stock?.crystals ?? 0, timers }
}

// Earlier saves only had timers for staffed buildings. Travel time no longer applies.
export function loadStock(plots: ZoraPlot[], stock?: ZoraStock & { jobs?: Timer[] }) {
  if (stock === undefined) return syncStock(plots)
  if (!stock || ![stock.fish, stock.crystals].every(n => Number.isSafeInteger(n) && n >= 0)) return
  const timers = stock.timers ?? stock.jobs
  if (!Array.isArray(timers)) return
  const seen = new Set<string>()
  for (const timer of timers) {
    if (!timer || !Number.isFinite(timer.progress) || seen.has(timer.workplace)) return
    const plot = plots.find(b => b.id === timer.workplace)
    const recipe = plot && product(plot)
    if (!recipe || timer.progress >= recipe.seconds || (stock.timers && timer.progress < 0)) return
    seen.add(timer.workplace)
  }
  return syncStock(plots, { ...stock, timers: timers.map(t => ({ ...t, progress: Math.max(0, t.progress) })) })
}

export function advanceStock(plots: ZoraPlot[], stock: ZoraStock, seconds: number, rewards?: ZoraPlot[]): ZoraStock {
  const next = { ...stock }
  next.timers = stock.timers.map(timer => {
    const plot = plots.find(b => b.id === timer.workplace)!
    const recipe = product(plot)!
    const elapsed = timer.progress + seconds
    const units = Math.floor((elapsed + 1e-8) / recipe.seconds)
    if (units) rewards?.push(plot)
    next[recipe.stock] += units
    return { ...timer, progress: Math.max(0, elapsed - units * recipe.seconds) }
  })
  return next
}

// Residents visit the buildings for atmosphere only.
const speed = 3.2
function access(plot: ZoraPlot) {
  const { x, z, radius } = radial(plot)
  const side = Math.sign(radius - ringRadius)
  const length = Math.abs(radius - ringRadius) - 3
  return { angle: Math.atan2(x, z), side, length }
}

function spot(angle: number, radius: number, y: number, heading: number) {
  return { x: Math.sin(angle) * radius, z: Math.cos(angle) * radius, y, heading }
}

// Follow both gangways and the shorter arc of the ring, in palace-local space.
export function commute(home: ZoraPlot, workplace: ZoraPlot) {
  const a = access(home), b = access(workplace)
  const delta = b.angle - a.angle
  const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
  const arc = Math.abs(turn) * ringRadius
  const duration = (a.length + arc + b.length) / speed
  function pose(progress: number) {
    const d = Math.max(0, duration + progress) * speed
    if (progress >= 0)
      return spot(b.angle, ringRadius + b.side * b.length, deckHeight, b.angle + (b.side < 0 ? Math.PI : 0))
    if (d < a.length)
      return spot(a.angle, ringRadius + a.side * (a.length - d), deckHeight, a.angle + (a.side > 0 ? Math.PI : 0))
    if (d < a.length + arc) {
      const angle = a.angle + turn * (d - a.length) / arc
      return spot(angle, ringRadius, ringHeight, angle + Math.sign(turn) * Math.PI / 2)
    }
    return spot(b.angle, ringRadius + b.side * (d - a.length - arc), deckHeight, b.angle + (b.side < 0 ? Math.PI : 0))
  }
  return { duration, pose }
}
