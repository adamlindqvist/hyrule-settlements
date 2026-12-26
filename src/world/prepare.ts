import { fortressModel } from './fortressModel'
import { goronModel } from './goronModel'
import { ground, landscapeArt } from './landscapeGeometry'
import { landscapeSurface } from './surface'
import { zoraLake } from './zoraLake'
import { zoraModel } from './zoraModel'

// Build the static world in steps, pausing between them so the loading bar can
// move. The callback receives how far along the build will be after each step.
export async function prepareWorld(pause: (progress: number) => Promise<void>) {
  await pause(0.45)
  const terrain = ground()
  await pause(0.62)
  const landmarks = landscapeArt(), city = goronModel(), keep = fortressModel()
  await pause(0.92)
  const domain = { ...zoraModel(), ...zoraLake() }
  await pause(1)
  return { terrain, landmarks, city, keep, domain, surface: landscapeSurface(terrain, landmarks, keep.rock, domain, city) }
}
export type PreparedWorld = Awaited<ReturnType<typeof prepareWorld>>
