import { zora } from '../world/field.ts'
import {
  along, crescentRadius, lakeZ, nearestWalkway, ringHeight, ringRadius, towerRadius, towers, walkways, waterfalls,
} from '../world/zoraWalks.ts'

export const zoraCatalog = {
  shellHouse: { name: 'Zora-bostad', height: 5.3 },
  fishPool: { name: 'Fiskodling', height: 3.2 },
  crystalSpire: { name: 'Kristalltorn', height: 7.5 },
  spring: { name: 'Helig källa', height: 5.8 },
} as const
export type ZoraKind = keyof typeof zoraCatalog
export const zoraKinds = Object.keys(zoraCatalog) as ZoraKind[]
export const deckHeight = ringHeight + 0.1
export const deckRadius = 3.54

type Point = { x: number; z: number }
export type ZoraPlot = Point & { id: string; kind: ZoraKind; rotation: number }

export function isZoraKind(kind: string): kind is ZoraKind {
  return Object.hasOwn(zoraCatalog, kind)
}

export function radial(p: Point) {
  const x = p.z - zora.z, z = zora.x - p.x
  const walkway = nearestWalkway(x, z)
  return { x, z, radius: Math.hypot(x, z), walkway, distance: walkway.distance,
    facing: Math.atan2(walkway.x - x, walkway.z - z) }
}

function polar(angle: number, radius: number) {
  return { x: zora.x - Math.cos(angle) * radius, z: zora.z + Math.sin(angle) * radius }
}

type Site = ReturnType<typeof radial>
// The distance from a deck or tower to the gangway of another platform.
function gangwayGap(site: Site, x: number, z: number) {
  const dx = site.walkway.x - site.x, dz = site.walkway.z - site.z
  const t = Math.min(1, Math.max(0, ((x - site.x) * dx + (z - site.z) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(site.x + t * dx - x, site.z + t * dz - z)
}

// Sites from before the lake grew. Older saves can pack these bays more tightly.
function inner({ radius, z }: Site) {
  return radius < ringRadius || (radius <= 30.46 && z >= 12)
}

// Local +Z points toward the entrance. Leave the court, stairs and bridges clear.
export function lakeProblem(plots: ZoraPlot[] = [], p: Point, moving?: string) {
  const site = radial(p), { x, z, radius, distance } = site
  const fromCentre = Math.hypot(x, z - lakeZ)
  // The front bays reach closer to the shore than the ones below the cliffs.
  if (!Number.isFinite(radius) || (fromCentre > 46 && !inner(site)))
    return 'Placera på öppet vatten i Zora Domain'
  if (distance < 5.2 || (z > 17 && Math.abs(x) < 5.8)) return 'Lämna plats för bron'
  if (radius < ringRadius && (z < -2 || Math.hypot(x, z - 10.5) < 12 ||
    Math.hypot(x, z + 7.8) < 12)) return 'Lämna plats för palatset och fontänen'
  if (fromCentre > crescentRadius + 5.4 && waterfalls.some(({ angle, width }) => {
    const turn = Math.atan2(x, z - lakeZ) - angle
    return Math.cos(turn) > 0 && Math.abs(Math.sin(turn)) * fromCentre < width * 0.7 + deckRadius + 1
  })) return 'Lämna plats för vattenfallet'
  if (towers.some(t => Math.hypot(t.x - x, t.z - z) < towerRadius + deckRadius + 0.3 ||
    gangwayGap(site, t.x, t.z) < towerRadius + 1.1)) return 'Lämna plats för tornet'
  for (const b of plots) {
    if (b.id === moving) continue
    if (Math.hypot(b.x - p.x, b.z - p.z) < 2 * deckRadius + 0.3) return 'För nära en annan plattform'
    const other = radial(b)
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
export function lakePosition(plots: ZoraPlot[] | undefined, p: Point, moving?: string) {
  const { x, z, radius, distance, walkway } = radial(p)
  const aligned = radius > ringRadius ? 6 : 7
  if (Math.abs(distance - aligned) > 2.4) return p
  const candidate = beside(walkway, { x, z }, aligned)
  return lakeProblem(plots, candidate, moving) ? p : candidate
}

// A tap starts a draggable preview near the camera focus, even over the palace.
export function lakeStart(plots: ZoraPlot[] | undefined, focus: Point) {
  if (!lakeProblem(plots, focus)) return focus
  let best = focus, nearest = Infinity
  for (const [edge, length] of walkways.entries()) {
    for (let s = 0; s <= length; s += 0.6) {
      const { x, z, heading } = along(edge, s)
      for (const offset of [6, -6, -7, 7.4, 5.21, -5.3, -9]) {
        const p = beside({ x, z }, { x: x + Math.sin(heading - Math.PI / 2), z: z + Math.cos(heading - Math.PI / 2) }, offset)
        const d = Math.hypot(focus.x - p.x, focus.z - p.z)
        if (d < nearest && !lakeProblem(plots, p)) {
          best = p
          nearest = d
        }
      }
    }
  }
  return best
}

// Upgrade the original fixed platforms in saves and undo snapshots.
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
      plots.some(other => other.id === b.id) || lakeProblem(plots, b)) return
    plots.push(b)
  }
  return plots
}
