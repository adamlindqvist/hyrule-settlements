// The build prepends version and assets. Cache Storage is shared across scopes.
const scope = self.registration.scope
const prefix = 'hyrule-city:' + scope + ':'
const cacheName = prefix + version
const index = scope + 'index.html'

self.addEventListener('install', event => {
  event.waitUntil(install())
})

async function install() {
  const cache = await caches.open(cacheName)
  // Only replace the working copy once every file matches the same build.
  await cache.addAll(Object.entries(assets).map(([path, integrity]) =>
    new Request(scope + path, { cache: 'no-cache', integrity })
  ))
  await self.skipWaiting()
}

self.addEventListener('activate', event => {
  event.waitUntil(activate())
})

async function activate() {
  const keys = await caches.keys()
  await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName)
    .map(key => caches.delete(key)))
  await self.clients.claim()
}

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return
  const url = new URL(request.url)
  url.search = ''
  const path = url.href.slice(scope.length)
  if (request.mode === 'navigate' && (path === '' || path === 'index.html')) {
    event.respondWith(networkFirst(request, index))
  } else if (Object.hasOwn(assets, path)) {
    // Vite fingerprints these URLs. A new build requests a new URL.
    event.respondWith(path.startsWith('assets/')
      ? caches.match(url.href, { cacheName }).then(hit => hit || fetch(request))
      : networkFirst(request, url.href))
  }
})

async function networkFirst(request, key) {
  try {
    const response = await fetch(request, { cache: 'no-cache', signal: AbortSignal.timeout(5000) })
    if (response.ok) return response
    return await caches.match(key, { cacheName }) || response
  } catch (error) {
    const cached = await caches.match(key, { cacheName })
    if (cached) return cached
    throw error
  }
}
