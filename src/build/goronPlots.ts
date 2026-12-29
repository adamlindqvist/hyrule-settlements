import { goron } from '../world/field.ts'
import type { Point } from '../world/geometry.ts'
import { bridgeZ, climbRoute, forge, homes, ring } from '../world/goronLayout.ts'

export const goronCatalog = {
  rockHouse: { name: 'Goron-bostad', label: 'Bostad' },
  stoneMine: { name: 'Stengruva', label: 'Sten\u00adgruva' },
  ironMine: { name: 'Järngruva', label: 'Järn\u00adgruva' },
  lavaForge: { name: 'Lavasmedja', label: 'Lava\u00adsmedja' },
  guardHall: { name: 'Krigarhall', label: 'Krigar\u00adhall' },
  hotSpring: { name: 'Varm källa', label: 'Varm källa' },
}
export type GoronKind = keyof typeof goronCatalog
export type GoronPlots = readonly GoronPlot[]
export const goronKinds = Object.keys(goronCatalog) as GoronKind[]
export const isGoronKind = (kind: string): kind is GoronKind => Object.hasOwn(goronCatalog, kind)

// The door is the anchor. Coordinates are relative to the town, just like
// the terrace geometry. The entrance turns continuously towards the plaza.
export type GoronPlot = { kind: GoronKind; x: number; z: number }
type Location = Pick<GoronPlot, 'x' | 'z'>
const firstDoor = ring(10.25, -0.69, goron.plaza)
export const starterPlots: GoronPlots = [{ kind: 'rockHouse', x: firstDoor[0], z: firstDoor[2] }]
export const isMine = (plot: GoronPlot) => plot.kind === 'stoneMine' || plot.kind === 'ironMine'
export const atBridge = (p: Location) => p.x > 25
export const polar = ({ x, z }: Location) => ({
  radius: Math.hypot(x, (4 - z) / 0.86), angle: Math.atan2(x, (4 - z) / 0.86),
})

export function terraceAt(p: Location) {
  const { radius, angle } = polar(p)
  if (atBridge(p) || (p.x > 17 && Math.abs(p.z - bridgeZ) < 2)) return goron.middle
  if (radius >= 20 && angle >= -1.24 && angle <= 0.96 && p.x < 18.3) return goron.upper
  if (radius >= 13 && angle >= -1.96 && angle <= 1.53 && p.x < 18.3) return goron.middle
  return goron.plaza
}

export function facing(plot: GoronPlot) {
  if (atBridge(plot)) return -0.3
  return -polar(plot).angle * 0.8
}

export function localPoint(plot: GoronPlot, right: number, forward: number): Point {
  const yaw = facing(plot), c = Math.cos(yaw), s = Math.sin(yaw)
  return [plot.x + c * right + s * forward, terraceAt(plot), plot.z - s * right + c * forward]
}

// Include the rolling lane on the inner edge of the wide eastern ramp.
const paths = [...climbRoute(true), ...climbRoute(false), ...climbRoute(false, -2.14)]

export function goronProblem(plots: GoronPlots, p: GoronPlot, moving?: number) {
  const { x, z } = p
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 'Placera på en terrass i Goron'
  const y = terraceAt(p)
  if (plots.some((b, i) => i !== moving && Math.hypot(b.x - x, b.z - z) < (terraceAt(b) === y ? 6.6 : 5.2)))
    return 'För nära en annan byggnad'
  if (atBridge(p)) {
    if (Math.hypot(x - 29, z - bridgeZ + 2.25) > 1.45) return 'Placera på klippan vid bron'
    return z <= bridgeZ - 1.95 ? '' : 'Lämna plats för bron'
  }
  const { radius: r, angle: a } = polar(p)
  if (paths.some(([px, py, pz]) => (x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2 < 3.9 ** 2))
    return 'Lämna trappan och vägen fria'
  if (y === goron.upper) {
    if (r < 21.8 || r > 25.6 || a < -1.03 || a > 0.79 || x > 15.6) return 'Placera på den övre terrassen'
    if (Math.abs(x - 1) < 6.6) return 'Lämna plats för stora hallen'
    if (Math.abs(a - 0.435) < 0.175) return 'Lämna vägen fri'
  } else if (y === goron.middle) {
    if (r < 15.5 || r > 19.8 || a < -1.75 || x > 15.6) return 'Placera på mittterrassen'
    if (Math.abs(a + 1.105) < 0.305 || Math.abs(a - 0.73) < 0.33) return 'Lämna trappan och vägen fria'
    if (x > 12 && z > bridgeZ - 3.35) return 'Lämna plats för bron'
  } else {
    if (r < 8.9) return 'Lämna plats kring brasan'
    if (r > 12.97 || Math.abs(a) > 1.56) return 'Placera på en terrass i Goron'
    if (a < -1.09 || Math.abs(a - 0.435) < 0.49) return 'Lämna trappan och vägen fria'
  }
  return ''
}

// Each recess has a facade line and a clear floor further forward. The
// bath needs room behind its centre for the pool and both canopy posts.
// The forge needs clearance behind the chimney and in front of the anvil.
const recesses = [
  { door: firstDoor, bath: ring(9, -0.6, goron.plaza), chimney: ring(10, -0.62, goron.plaza) },
  { door: homes[1].door, bath: ring(17, -1.55, goron.middle) },
  { door: ring(17.65, -0.49, goron.middle), bath: ring(15.95, -0.47, goron.middle), chimney: ring(16.65, -0.48, goron.middle) },
  { door: ring(17.3, 0, goron.middle), bath: ring(15.95, 0, goron.middle), chimney: ring(16.6, 0, goron.middle) },
  { door: homes[4].door, bath: ring(23.45, -0.83, goron.upper) },
  { door: homes[5].door, bath: ring(22.6, 0.65, goron.upper) },
  { door: ring(23.6, -0.31, goron.upper), bath: ring(22.35, -0.3, goron.upper) },
  { door: [29, goron.middle, bridgeZ - 2.55], narrow: true },
  { door: ring(10.3, 1.37, goron.plaza), bath: ring(9.45, 1.3, goron.plaza) },
]

export function goronSpots(plots: GoronPlots, kind: GoronKind, moving?: number) {
  return recesses.flatMap(({ door, bath, chimney, narrow }) => {
    // The bridge landing ends at the tracks, leaving no room for an anvil.
    if (narrow && kind === 'lavaForge') return []
    const point = kind === 'hotSpring' ? bath : kind === 'lavaForge' ? chimney ?? door : door
    if (!point) return []
    const plot = { kind, x: point[0], z: point[2] }
    return goronProblem(plots, plot, moving) ? [] : [plot]
  })
}

// The preview and commit share exactly the same coordinates. Keep the
// magnet on the shelf being pointed at, even where tiers overlap in view.
export function goronPlacement(plots: GoronPlots, raw: GoronPlot, moving?: number, initial = false) {
  const options = goronSpots(plots, raw.kind, moving)
  let distance = initial ? Infinity : 4.25
  let preview: GoronPlot | undefined
  for (const option of options) {
    if (!initial && terraceAt(option) !== terraceAt(raw)) continue
    const d = Math.hypot(option.x - raw.x, option.z - raw.z)
    if (d < distance) {
      preview = option
      distance = d
    }
  }
  if (preview) return { preview, problem: '' }
  const problem = options.length ? goronProblem(plots, raw, moving) || 'Dra till en gyllene markering'
    : 'Inga lediga platser för den här byggnaden'
  return { preview: raw, problem }
}

// Preserve towns built during the original fixed-site version, including undo.
export function readGoronPlots(data: unknown): GoronPlots | undefined {
  if (!Array.isArray(data)) return
  const legacy: Point[] = [...homes.map(h => h.door), [-7.4, goron.upper, -16.45],
    [29, goron.middle, bridgeZ - 2.25], forge, [22, goron.middle, bridgeZ]]
  const old = data.length === legacy.length && data.every(k => k === null || typeof k === 'string')
  const plots: GoronPlot[] = [], strays: GoronKind[] = []
  for (const [i, item] of data.entries()) {
    // Only the trial version of Goron, with open ground outside the town, let a building turn.
    if (typeof item === 'object' && item && 'rotation' in item) {
      if (typeof item.kind === 'string' && isGoronKind(item.kind)) strays.push(item.kind)
      continue
    }
    if (old && (item === null || (i === 9 && item === 'mineRail'))) continue
    const plot = old ? { kind: item, x: legacy[i][0], z: legacy[i][2] } : item
    if (!plot || typeof plot.kind !== 'string' || !isGoronKind(plot.kind) || goronProblem(plots, plot)) return
    plots.push(plot)
  }
  // Align older free placements only within their own recess. Never discard
  // a saved building if no suitable spot remains on that terrace.
  for (const [i, plot] of plots.entries()) {
    const next = goronPlacement(plots, plot, i)
    if (!next.problem) plots[i] = next.preview
  }
  // Bring those buildings home for as long as there are free spots in the town.
  for (const kind of strays) {
    const next = goronPlacement(plots, { kind, x: 0, z: 4 }, undefined, true)
    if (!next.problem) plots.push(next.preview)
  }
  return plots
}
