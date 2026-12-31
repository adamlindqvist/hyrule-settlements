import { emptyOutpost } from '../src/build/desertTown.ts'

// The original save also provides an open battlefield for the combat balance tests.
export function oldOutpost() {
  return {
    ...emptyOutpost(),
    buildings: [
      { id: 'start-0', kind: 'domeHome', x: -39.76612633582234, z: 0.3004441741474331, rotation: 5.641592653589793 },
      { id: 'start-1', kind: 'windHome', x: -60.23387366417766, z: 0.3004441741474331, rotation: 0.6415926535897931 },
    ],
    removed: [465, 735],
  }
}
