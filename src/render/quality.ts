// Scale applies to the drawn scene, output to the larger image that temporal
// upscaling assembles from it. Lowering both keeps moving edges smooth.
export type Quality = { scale: number; output: number; samples: number; steps: number; contact: boolean; blur: boolean }
const desktop: Quality[] = [
  { scale: 1, output: 1, samples: 8, steps: 16, contact: true, blur: true },
  { scale: 0.9, output: 0.88, samples: 7, steps: 13, contact: true, blur: true },
  { scale: 0.8, output: 0.76, samples: 6, steps: 10, contact: true, blur: false },
  { scale: 0.68, output: 0.64, samples: 5, steps: 8, contact: false, blur: false },
]
// Spend less on lighting and motion blur before sacrificing fine edges on touch screens.
const touch: Quality[] = [
  { scale: 1, output: 1, samples: 6, steps: 10, contact: true, blur: false },
  { scale: 0.94, output: 0.94, samples: 5, steps: 8, contact: false, blur: false },
  { scale: 0.86, output: 0.88, samples: 4, steps: 6, contact: false, blur: false },
  { scale: 0.8, output: 0.8, samples: 3, steps: 5, contact: false, blur: false },
]
export const renderBudget = (coarse: boolean) => coarse
  ? { dpr: 1.5, pixels: 1_200_000, shadow: 3072, levels: touch }
  : { dpr: 1.75, pixels: 1_350_000, shadow: 4096, levels: desktop }

export const budget = renderBudget(typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches)
export const levels = budget.levels
// A frame this late has missed a 60 Hz refresh.
const late = 1.35 / 60
const tolerated = 0.08
const window = 75
const recoverySeconds = 20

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
  private stable = 0
  private retryAfter = recoverySeconds
  private probing = false

  // Returns true when the level changed.
  tick(delta: number) {
    if (delta > 0.2) return false
    if (this.warmup > 0) {
      this.warmup -= delta
      return false
    }
    this.sum += delta
    if (delta > late) this.missed++
    if (++this.frames < window) return false
    const now = { mean: this.sum / this.frames, missed: this.missed / this.frames }
    this.sum = this.missed = this.frames = 0
    const { before, probing } = this
    this.probing = false
    if (this.settled && now.missed > tolerated) return false
    this.settled = false
    if (probing) this.retryAfter = now.missed > tolerated ? Math.min(120, this.retryAfter * 2) : recoverySeconds
    if (before && now.mean > before.mean * 0.93 && now.missed > before.missed * 0.6) {
      this.level--
      this.before = null
      this.settled = true
      return true
    }
    this.before = null
    // A wide view or a raid can be expensive only briefly. Probe one step
    // higher after sustained smooth play, spacing out unsuccessful probes.
    if (now.missed <= tolerated) {
      this.stable = now.missed < 0.02 && now.mean <= 1 / 55 ? this.stable + now.mean * window : 0
      if (!this.level || this.stable < this.retryAfter) return false
      this.level--
      this.stable = 0
      this.warmup = 0.4
      this.probing = true
      return true
    }
    this.stable = 0
    if (this.level === levels.length - 1) return false
    this.before = now
    this.level++
    this.warmup = 0.4
    return true
  }
}
