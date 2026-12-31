import { create } from 'zustand'
import { flushSave, useGame } from './store.ts'

// True once the server has a different build from the one running.
export const useUpdate = create(() => ({ available: false }))

// Vite fingerprints the bundles, so their names identify a build.
export const buildOf = (html: string) =>
  [...new Set(html.match(/assets\/[\w.-]+\.(?:js|css)/g))].sort().join()

export function watchForUpdates() {
  const running = buildOf(document.head.innerHTML)
  const check = async () => {
    if (document.hidden || useUpdate.getState().available) return
    try {
      const response = await fetch('./index.html', { cache: 'no-cache' })
      const latest = response.ok ? buildOf(await response.text()) : ''
      // A Wi-Fi login page has no bundles.
      if (!latest || latest === running) return
      useUpdate.setState({ available: true })
      // Fetch the offline copy too, so that the reload is quick.
      await (await navigator.serviceWorker?.getRegistration())?.update()
    } catch {
      // Offline. Try again later.
    }
  }
  check()
  setInterval(check, 10 * 60_000)
  // A game on the home screen can stay open for days between visits.
  document.addEventListener('visibilitychange', check)
  window.addEventListener('online', check)
}

// The towns exist only in this browser. Never reload past a failed save.
export function loadLatest() {
  flushSave()
  if (!useGame.getState().saveFailed) window.location.reload()
}
