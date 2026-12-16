import test from 'node:test'
import assert from 'node:assert/strict'
import { flushSave, useGame } from '../src/store.ts'
import { readSave } from '../src/save.ts'
import { emptyWorld } from '../src/build/planning.ts'

test('raid wins survive saves and building undo, reset with the world and default to zero', () => {
  let raw
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, value) => { raw = value } } }
  try {
    useGame.setState({ raidWins: 5, raidRoll: 0.6, history: [emptyWorld()] })
    useGame.getState().undo()
    flushSave()
    assert.equal(readSave().raidWins, 5)
    assert.equal(readSave().raidRoll, 0.6)
    const legacy = JSON.parse(raw)
    delete legacy.raidRoll
    delete legacy.raidWins
    raw = JSON.stringify(legacy)
    assert.equal(readSave().raidWins, 0)
    raw = JSON.stringify({ ...legacy, raidWins: -9 })
    assert.equal(readSave().raidWins, 0)
    useGame.getState().resetWorld()
    flushSave()
    assert.equal(readSave().raidWins, 0)
  } finally {
    delete globalThis.window
  }
})
