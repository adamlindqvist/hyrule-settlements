import { contains, distance, features, roadProfile, type World } from '../build/planning.ts'

// Fixed clearings in the two northern woods. Their identity survives tree
// removal, changes to the village, and even demolition of a replacement plot.
export const clearings = [
  { id: 'west', x: -60, z: -23.7 },
  { id: 'east', x: 42, z: -55 },
]
export type Camp = (typeof clearings)[number]
export const campRadius = 4.25
export const fireOffset = 0.56

export function camps(world: World) {
  return clearings.filter(
    (c) =>
      !world.clearedCamps?.includes(c.id) &&
      !features(world.seed).some((f) => distance(c, f) < campRadius + f.scale),
  )
}

// Only committed footprints clear a site. Record this in the same snapshot
// as the edit so undo restores the entire camp in one step.
export function clearBuiltCamps(world: World): World {
  const built = clearings.filter(
    (c) =>
      !world.clearedCamps?.includes(c.id) &&
      (world.buildings.some((b) => contains(b, c, campRadius)) ||
        world.roads.some((r) =>
          roadProfile(r.points, r.width).some((p) => distance(p, c) <= campRadius + p.radius),
        )),
  )
  if (!built.length) return world
  return { ...world, clearedCamps: [...(world.clearedCamps ?? []), ...built.map((c) => c.id)] }
}
