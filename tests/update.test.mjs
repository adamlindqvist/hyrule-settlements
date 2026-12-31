import assert from 'node:assert/strict'
import test from 'node:test'
import { useGame } from '../src/store.ts'
import { buildOf, loadLatest } from '../src/update.ts'

const page = (js, css) => `<script type="module" crossorigin src="./assets/index-${js}.js"></script>
  <link rel="stylesheet" crossorigin href="./assets/index-${css}.css">`

test('a build is recognised by its bundles', () => {
  assert.equal(buildOf(page('a_1', 'b-2')), buildOf('<title>x</title>' + page('a_1', 'b-2')))
  assert.notEqual(buildOf(page('a', 'b')), buildOf(page('c', 'b')))
  assert.notEqual(buildOf(page('a', 'b')), buildOf(page('a', 'c')))
  assert.equal(buildOf('<h1>Log in to the Wi-Fi</h1>'), '')
})

test('loading the latest version saves first and stays put if saving fails', () => {
  const events = []
  let full = false
  globalThis.window = {
    localStorage: { setItem() { if (full) throw new Error('full'); events.push('save') } },
    location: { reload() { events.push('reload') } },
  }
  try {
    loadLatest()
    assert.deepEqual(events, ['save', 'reload'])
    full = true
    loadLatest()
    assert.deepEqual(events, ['save', 'reload'])
    assert.equal(useGame.getState().saveFailed, true)
  } finally {
    delete globalThis.window
    useGame.setState({ saveFailed: false })
  }
})
