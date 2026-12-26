export type Quality = { scale: number; samples: number; steps: number; contact: boolean; blur: boolean }
export const levels: Quality[] = [
  { scale: 1, samples: 10, steps: 22, contact: true, blur: true },
  { scale: 0.82, samples: 8, steps: 16, contact: true, blur: true },
  { scale: 0.68, samples: 6, steps: 12, contact: true, blur: false },
  { scale: 0.56, samples: 5, steps: 8, contact: false, blur: false },
]
const budget = 1 / 50
const window = 75

// Step down when frames are consistently late. If a step doesn't help, the
// limit is elsewhere (a 30 fps low-power cap, say), so restore the picture.
export class Governor {
  level = 0
  private sum = 0
  private frames = 0
  private warmup = 2.5
  private before = 0
  private settled = false

  // Returns true when the level changed.
  tick(delta: number) {
    if (this.settled || delta > 0.2) return false
    if (this.warmup > 0) {
      this.warmup -= delta
      return false
    }
    this.sum += delta
    if (++this.frames < window) return false
    const mean = this.sum / this.frames
    this.sum = this.frames = 0
    if (this.before && mean > this.before * 0.93) {
      this.level--
      this.settled = true
      return true
    }
    this.before = 0
    if (mean < budget || this.level === levels.length - 1) return false
    this.before = mean
    this.level++
    this.warmup = 0.4
    return true
  }
}
