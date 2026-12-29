import { test } from 'node:test'
import assert from 'node:assert/strict'
import { retreatDuration, warningDuration } from '../src/life/raids.ts'
import { bloodMoonIntensity } from '../src/world/bloodMoon.ts'

test('blood moon rises through the warning, holds through battle and fades during repairs', () => {
  const intensity = (phase, remaining) => bloodMoonIntensity({ phase, remaining, recoveryDuration: retreatDuration })
  assert.equal(intensity('quiet', 1), 0)
  assert.equal(intensity('warning', warningDuration), 0)
  assert.equal(intensity('warning', warningDuration / 2), 0.5)
  assert.equal(intensity('warning', 0), 1)
  assert.equal(intensity('battle', 120), 1)
  assert.equal(intensity('battle', 0), 1)
  assert.equal(intensity('triumph', 3), 1)
  assert.equal(intensity('march', 8), 1)
  assert.equal(intensity('repair', retreatDuration), 1)
  assert.equal(intensity('repair', retreatDuration - 2.5), 0.5)
  assert.equal(intensity('repair', 0), 0)
})
