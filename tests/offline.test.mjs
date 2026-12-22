import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const worker = await readFile(new URL('../scripts/sw.js', import.meta.url), 'utf8')
const scope = 'https://example.org/game/'

function simulate(fetch) {
  const handlers = {}
  const files = new Map([
    [scope + 'index.html', 'saved page'],
    [scope + 'assets/game-old.js', 'saved script'],
  ])
  runInNewContext(worker, {
    self: {
      registration: { scope },
      addEventListener(type, handler) { handlers[type] = handler },
    },
    version: 'old',
    assets: Object.fromEntries([...files.keys()].map(url => [url.slice(scope.length), 'hash'])),
    caches: { match: async url => files.get(url) },
    URL, AbortSignal, fetch,
  })

  return (path, mode = 'navigate') => {
    let response
    handlers.fetch({
      request: { url: scope + path, method: 'GET', mode },
      respondWith(value) { response = value },
    })
    return response
  }
}

test('online navigation revalidates the page and lets new bundle URLs reach the network', async () => {
  const latest = { ok: true }
  let policy
  const visit = simulate(async (_, options) => {
    policy = options.cache
    return latest
  })
  assert.equal(await visit(''), latest)
  assert.equal(policy, 'no-cache')
  assert.equal(visit('assets/game-new.js', 'cors'), undefined)
})

test('offline launches and server errors use the saved game under its project path', async () => {
  for (const fetch of [async () => { throw new Error('offline') }, async () => ({ ok: false })]) {
    const visit = simulate(fetch)
    assert.equal(await visit('?start'), 'saved page')
    assert.equal(await visit('index.html'), 'saved page')
    assert.equal(await visit('assets/game-old.js', 'cors'), 'saved script')
    assert.equal(visit('unrelated/'), undefined)
  }
})
