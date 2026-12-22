import { zora } from '../world/field.ts'
import { ringHeight, ringRadius } from '../world/zoraModel.ts'

export const zoraCatalog = {
  shellHouse: { name: 'Zora-bostad', wood: 5, height: 5.3 },
  fishPool: { name: 'Fiskodling', wood: 10, height: 3.2 },
  crystalSpire: { name: 'Kristalltorn', wood: 15, height: 7.5 },
  spring: { name: 'Helig källa', wood: 20, height: 5.8 },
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
  const radius = Math.hypot(x, z)
  return { x, z, radius, facing: Math.atan2(x, z) + (radius > ringRadius ? Math.PI : 0) }
}

function polar(angle: number, radius: number) {
  return { x: zora.x - Math.cos(angle) * radius, z: zora.z + Math.sin(angle) * radius }
}

// Local +Z points toward the entrance. Leave the court, stairs and bridges clear.
export function lakeProblem(plots: ZoraPlot[] = [], p: Point, moving?: string) {
  const { x, z, radius } = radial(p)
  if (!Number.isFinite(radius) || radius > zora.radius - deckRadius ||
    (radius > ringRadius && z < 12)) return 'Placera på öppet vatten i Zora Domain'
  if (Math.abs(radius - ringRadius) < 5.2 || (z > 17 && Math.abs(x) < 5.8))
    return 'Lämna plats för bron'
  if (radius < ringRadius && (z < -2 || Math.hypot(x, z - 10.5) < 12 ||
    Math.hypot(x, z + 7.8) < 12)) return 'Lämna plats för palatset och fontänen'
  if (plots.some(b => b.id !== moving && Math.hypot(b.x - p.x, b.z - p.z) < 2 * deckRadius + 0.3))
    return 'För nära en annan plattform'
  return ''
}

// Magnet assists near the two edges of the ring. Dragging elsewhere remains continuous.
export function lakePosition(plots: ZoraPlot[] | undefined, p: Point, moving?: string) {
  const { x, z, radius } = radial(p)
  const aligned = radius > ringRadius ? 29 : 16
  if (Math.abs(radius - aligned) > 2.4) return p
  const candidate = polar(Math.atan2(x, z), aligned)
  return lakeProblem(plots, candidate, moving) ? p : candidate
}

// A tap starts a draggable preview near the camera focus, even over the palace.
export function lakeStart(plots: ZoraPlot[] | undefined, focus: Point) {
  if (!lakeProblem(plots, focus)) return focus
  let best = focus, distance = Infinity
  for (const radius of [29, 16, 17.7, 14, 30.4, 28.2]) {
    for (let i = -90; i <= 90; i++) {
      const p = polar(i * 0.02, radius)
      const d = Math.hypot(focus.x - p.x, focus.z - p.z)
      if (d < distance && !lakeProblem(plots, p)) {
        best = p
        distance = d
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
