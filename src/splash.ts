// Drives the loading bar in index.html. Movement is a CSS transition, which the
// browser keeps animating while a long step blocks this thread.
let shown = 0
// Where the bar stands when the scene takes over from main.tsx.
export const mounted = 0.62

// Glide to a fraction of the bar over roughly the time the next step takes.
export function showProgress(value: number, duration = 250) {
  const fill = document.getElementById('splash-fill')
  if (!fill || value <= shown) return
  if (!shown) {
    // Take over from the download animation wherever it has got to.
    const start = new DOMMatrix(getComputedStyle(fill).transform).a
    fill.style.animation = 'none'
    fill.style.transform = `scaleX(${start})`
    fill.getBoundingClientRect()
  }
  shown = value
  fill.style.transition = `transform ${duration}ms cubic-bezier(0.3, 0.4, 0.5, 1)`
  fill.style.transform = `scaleX(${value})`
  fill.parentElement!.setAttribute('aria-valuenow', String(Math.round(value * 100)))
}

// Let the browser start the transition before the next step blocks. Frames
// don't arrive in a background tab, so don't rely on them alone.
export const nextPaint = () => new Promise<void>((resolve) => {
  requestAnimationFrame(() => setTimeout(resolve))
  setTimeout(resolve, 100)
})

// Fade the crest out over the finished scene.
export function dismissSplash() {
  const splash = document.getElementById('splash')
  if (!splash) return
  splash.classList.add('done')
  setTimeout(() => splash.remove(), 700)
}
