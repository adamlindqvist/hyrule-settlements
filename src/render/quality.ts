export type Quality = { scale: number; samples: number; steps: number; contact: boolean; blur: boolean }
export const levels: Quality[] = [
  { scale: 1, samples: 8, steps: 16, contact: true, blur: true },
  { scale: 0.86, samples: 7, steps: 13, contact: true, blur: true },
  { scale: 0.72, samples: 6, steps: 10, contact: true, blur: false },
  { scale: 0.6, samples: 5, steps: 8, contact: false, blur: false },
]
// A frame this late has missed a 60 Hz refresh.
const late = 1.35 / 60
const tolerated = 0.08
const window = 75

// Step down when more than a few frames in every window miss their refresh. If
// a step doesn't help, the limit is elsewhere (a 30 fps low-power cap, say), so
// restore the picture.
export class Governor {
  level = 0
  private sum = 0
  private missed = 0
  private frames = 0
  private warmup = 2.5
  private before: { mean: number; missed: number } | null = null
  private settled = false

  // Returns true when the level changed.
  tick(delta: number) {
    if (this.settled || delta > 0.2) return false
    if (this.warmup > 0) {
      this.warmup -= delta
      return false
    }
    this.sum += delta
    if (delta > late) this.missed++
    if (++this.frames < window) return false
    const now = { mean: this.sum / this.frames, missed: this.missed / this.frames }
    this.sum = this.missed = this.frames = 0
    const { before } = this
    if (before && now.mean > before.mean * 0.93 && now.missed > before.missed * 0.6) {
      this.level--
      this.settled = true
      return true
    }
    this.before = null
    if (now.missed <= tolerated || this.level === levels.length - 1) return false
    this.before = now
    this.level++
    this.warmup = 0.4
    return true
  }
}
