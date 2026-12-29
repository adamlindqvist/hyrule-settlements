import { seaDistance, zora, zoraSea } from '../world/field.ts'
import {
  groves, islandRadius, islands, islets, lakeWalks, ringHeight, ringRadius, seaZ, toLake, waterfalls, type Walkways,
} from '../world/zoraWalks.ts'

export const zoraCatalog = {
  shellHouse: { name: 'Zora-bostad', height: 5.3 },
  fishPool: { name: 'Fiskodling', height: 3.2 },
  crystalSpire: { name: 'Kristalltorn', height: 7.5 },
  spring: { name: 'Helig källa', height: 5.8 },
  villa: { name: 'Zora-villa', height: 7.6 },
  fishMarket: { name: 'Fiskmarknad', height: 4.4 },
  boatHouse: { name: 'Båthus', height: 4.7 },
  lakeTower: { name: 'Vakttorn', height: 13 },
} as const
export type ZoraKind = keyof typeof zoraCatalog
export const zoraKinds = Object.keys(zoraCatalog) as ZoraKind[]
export const zoraCategories = [
  { name: 'Hem & fiske', icon: 'shellHouse', items: ['shellHouse', 'villa', 'fishPool', 'fishMarket', 'boatHouse'] },
  { name: 'Magi & vakt', icon: 'crystalSpire', items: ['crystalSpire', 'spring', 'lakeTower'] },
] satisfies { name: string; icon: ZoraKind; items: ZoraKind[] }[]
export const deckHeight = ringHeight + 0.1
export const deckRadius = 3.54

type Point = { x: number; z: number }
export type ZoraPlot = Point & { id: string; kind: ZoraKind; rotation: number }

export function isZoraKind(kind: string): kind is ZoraKind {
  return Object.hasOwn(zoraCatalog, kind)
}

// A gangway spans at most the widest gap in the original lake. Beyond that a
// platform stands alone until a bridge is drawn to it.
const reach = 16

// The fixed bridges, unless given a network that includes the player's own.
const fixed = lakeWalks()
export function radial(p: Point, walks = fixed) {
  const { x, z } = toLake(p)
  const beside = walks.nearest(x, z)
  // Keep the gangway to the city when a loose bridge passes closer by.
  const city = walks.linked(beside.edge) ? beside : walks.nearest(x, z, walks.linked)
  const walkway = city.distance <= reach ? city : beside
  return { x, z, radius: Math.hypot(x, z), beside, walkway, distance: walkway.distance,
    facing: Math.atan2(walkway.x - x, walkway.z - z) }
}

function polar(angle: number, radius: number) {
  return { x: zora.x - Math.cos(angle) * radius, z: zora.z + Math.sin(angle) * radius }
}

type Site = ReturnType<typeof radial>
export const hasGangway = (site: Site) => site.distance <= reach
// The distance from a deck or grove to the gangway of another platform.
function gangwayGap(site: Site, x: number, z: number) {
  if (!hasGangway(site)) return Infinity
  const dx = site.walkway.x - site.x, dz = site.walkway.z - site.z
  const t = Math.min(1, Math.max(0, ((x - site.x) * dx + (z - site.z) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(site.x + t * dx - x, site.z + t * dz - z)
}

// Plots never change in place, so remember where each one meets a network.
const sites = new WeakMap<Walkways, WeakMap<ZoraPlot, Site>>()
function siteOf(plot: ZoraPlot, walks: Walkways) {
  let known = sites.get(walks)
  if (!known) sites.set(walks, known = new WeakMap())
  let site = known.get(plot)
  if (!site) known.set(plot, site = radial(plot, walks))
  return site
}

// Sites from before the lake grew. Older saves can pack these bays more tightly.
function inner({ radius, z }: Site) {
  return radius < ringRadius || (radius <= 30.46 && z >= 12)
}

// The rocks around an island spread a little wider than the grass on top.
const shores = [...islands.map(i => ({ ...i, radius: islandRadius })), ...islets].map(({ x, z, radius }) => ({ x, z, radius: radius * 1.26 }))
const shoreGap = 9.99

// Within reach of the spray, in the palace's coordinates.
export function underFalls(x: number, z: number, radius: number) {
  const fromSea = Math.hypot(x, z - seaZ)
  return fromSea > zoraSea.radius - 14 && waterfalls.some(({ angle, width }) => {
    const turn = Math.atan2(x, z - seaZ) - angle
    return Math.cos(turn) > 0 && Math.abs(Math.sin(turn)) * fromSea < width * 0.7 + radius + 1
  })
}

export function onLake(p: Point) {
  return Number.isFinite(p.x) && Number.isFinite(p.z) && seaDistance(p.x, p.z) < zoraSea.radius
}

// Local +Z points toward the entrance. Leave the court, stairs and bridges clear.
export function lakeProblem(plots: ZoraPlot[] = [], p: Point, moving?: string, walks = fixed) {
  const site = radial(p, walks), { x, z, radius } = site
  // The front bays reach closer to the shore than the ones below the cliffs.
  if (!onLake(p) || (!inner(site) && seaDistance(p.x, p.z) > zoraSea.radius - shoreGap))
    return 'Placera på öppet vatten i Zora Domain'
  if (site.beside.distance < 5.2 || (z > 17 && Math.abs(x) < 5.8)) return 'Lämna plats för bron'
  if (radius < ringRadius && (z < -2 || Math.hypot(x, z - 10.5) < 12 ||
    Math.hypot(x, z + 7.8) < 12)) return 'Lämna plats för palatset och fontänen'
  if (underFalls(x, z, deckRadius)) return 'Lämna plats för vattenfallet'
  if (shores.some(i => Math.hypot(i.x - x, i.z - z) < i.radius + deckRadius) ||
    groves.some(g => gangwayGap(site, g.x, g.z) < g.radius)) return 'Lämna plats för ön'
  for (const b of plots) {
    if (b.id === moving) continue
    if (Math.hypot(b.x - p.x, b.z - p.z) < 2 * deckRadius + 0.3) return 'För nära en annan plattform'
    const other = siteOf(b, walks)
    if (inner(site) && inner(other)) continue
    if (Math.min(gangwayGap(site, other.x, other.z), gangwayGap(other, x, z)) < deckRadius + 1.1)
      return 'Lämna plats för den andra gångbron'
  }
  return ''
}

// Place a platform beside a point on a walkway, on the same side as the original.
function beside(from: Point, to: Point, distance: number) {
  const dx = to.x - from.x, dz = to.z - from.z, scale = distance / (Math.hypot(dx, dz) || 1)
  return { x: zora.x - from.z - dz * scale, z: zora.z + from.x + dx * scale }
}

// Magnet assists near the edges of the walkways. Dragging elsewhere remains continuous.
export function lakePosition(plots: ZoraPlot[] | undefined, p: Point, moving?: string, walks = fixed) {
  const { x, z, radius, beside: walkway } = radial(p, walks), { distance } = walkway
  const aligned = radius > ringRadius ? 6 : 7
  if (Math.abs(distance - aligned) > 2.4) return p
  const candidate = beside(walkway, { x, z }, aligned)
  return lakeProblem(plots, candidate, moving, walks) ? p : candidate
}

// A tap starts a draggable preview near the camera focus, even over the palace.
export function lakeStart(plots: ZoraPlot[] | undefined, focus: Point, walks = fixed) {
  if (!lakeProblem(plots, focus, undefined, walks)) return focus
  let best = focus, nearest = Infinity
  for (const [edge, length] of walks.lengths.entries()) {
    for (let s = 0; s <= length; s += 0.6) {
      const { x, z, heading } = walks.along(edge, s)
      for (const offset of [6, -6, -7, 7.4, 5.21, -5.3, -9]) {
        const p = beside({ x, z }, { x: x + Math.sin(heading - Math.PI / 2), z: z + Math.cos(heading - Math.PI / 2) }, offset)
        const d = Math.hypot(focus.x - p.x, focus.z - p.z)
        if (d < nearest && !lakeProblem(plots, p, undefined, walks)) {
          best = p
          nearest = d
        }
      }
    }
  }
  // Beyond the bridges, spiral out over open water. A site beside a bridge wins if it is about as close.
  for (let r = 1; r < Math.min(120, nearest - 6); r += 1) for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12, p = { x: focus.x + r * Math.sin(a), z: focus.z + r * Math.cos(a) }
    if (!lakeProblem(plots, p, undefined, walks)) return p
  }
  return best
}

// Upgrade the original fixed platforms in saves and undo snapshots. Only check that
// the rest stand in the lake. The bridges can change between versions, and one
// platform that no longer fits must never cost the player the whole save.
export function readPlots(data: unknown): ZoraPlot[] | undefined {
  if (!Array.isArray(data)) return
  const angles = [-0.5, -0.956, -1.49, 1.49, 0.956, 0.5]
  if (data.length === angles.length && data.every(k => k === null || (typeof k === 'string' && isZoraKind(k)))) {
    return data.flatMap((kind, i) => kind === null ? [] : [{
      id: 'legacy-' + i, kind, rotation: 0, ...polar(angles[i], Math.abs(angles[i]) < 0.6 ? 28.8 : 15.4),
    }])
  }
  const plots: ZoraPlot[] = []
  for (const b of data) {
    if (!b || typeof b.id !== 'string' || !b.id || typeof b.kind !== 'string' || !isZoraKind(b.kind) ||
      !Number.isFinite(b.rotation) || !Number.isFinite(b.x) || !Number.isFinite(b.z) ||
      plots.some(other => other.id === b.id) || !onLake(b)) return
    plots.push(b)
  }
  return plots
}
