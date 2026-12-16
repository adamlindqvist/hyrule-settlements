import { catalog, MAX_BOATS, roadWidths, type Point, type World } from './build/planning.ts'
import { LIMIT, fortress } from './world/field.ts'
import { clearBuiltCamps } from './world/camps.ts'

import { home, legacyView, limits } from './view.ts'
export { home }
export const SAVE_KEY = 'hyrule-settlements'
export type Save = { version: 2; world: World; history: World[]; camera: typeof home; snap: boolean }

function validPoint(p: Point) {
  return Number.isFinite(p.x) && Number.isFinite(p.z) && Math.max(Math.abs(p.x), Math.abs(p.z)) <= LIMIT
}
function validWorld(w: World) {
  return (
    Number.isInteger(w.seed) &&
    Array.isArray(w.removed) &&
    w.removed.every(Number.isInteger) &&
    (w.clearedCamps === undefined ||
      (Array.isArray(w.clearedCamps) && w.clearedCamps.every((id) => typeof id === 'string'))) &&
    Array.isArray(w.buildings) &&
    w.buildings.every(
      (b) =>
        Object.hasOwn(catalog, b.kind) &&
        (b.kind !== 'wall' || (Number.isFinite(b.length) && b.length! > 0 && b.length! <= 3 * LIMIT)) &&
        (b.strokeId === undefined || (b.kind === 'wall' && typeof b.strokeId === 'string' && b.strokeId.length > 0)) &&
        (b.boats === undefined || (Number.isInteger(b.boats) && b.boats >= 1 && b.boats <= MAX_BOATS)) &&
        validPoint(b) &&
        Number.isFinite(b.rotation) &&
        typeof b.id === 'string',
    ) &&
    Array.isArray(w.roads) &&
    w.roads.every(
      (r) =>
        typeof r.id === 'string' &&
        r.kind === 'road' &&
        (r.width === undefined || roadWidths.some((option) => option.width === r.width)) &&
        Array.isArray(r.points) &&
        r.points.length >= 2 &&
        r.points.every(validPoint),
    )
  )
}
export function readSave(): Save | undefined {
  try {
    if (typeof window === 'undefined') return
    const raw = window.localStorage.getItem(SAVE_KEY)
    if (!raw) return
    const s: Save | (Omit<Save, 'version'> & { version: 1 }) = JSON.parse(raw)
    if (s.version !== 1 && s.version !== 2) return
    if (
      validWorld(s.world) &&
      typeof s.snap === 'boolean' &&
      Array.isArray(s.history) &&
      s.history.every(validWorld)
    ) {
      // Keep the entire village even if a camera preference is unsupported.
      const c = s.version === 1 && s.camera ? legacyView(s.camera) : s.camera
      const valid =
        c &&
        Number.isFinite(c.x) && c.x >= fortress.x && c.x <= LIMIT &&
        Number.isFinite(c.z) && Math.abs(c.z) <= LIMIT &&
        Number.isFinite(c.heading) &&
        (['pitch', 'distance', 'fov'] as const).every(
          (k) => Number.isFinite(c[k]) && c[k] >= limits[k][0] && c[k] <= limits[k][1],
        )
      return {
        ...s,
        version: 2,
        world: clearBuiltCamps(s.world),
        history: s.history.map(clearBuiltCamps),
        camera: valid ? c : { ...home },
      }
    }
  } catch {
    /* Missing storage access is reported when saving. */
  }
}
export const initial = readSave()
export const target = { ...(initial?.camera ?? home) }
