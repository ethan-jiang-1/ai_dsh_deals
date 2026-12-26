import test from 'node:test'
import assert from 'node:assert/strict'
import { waitFor } from '../../probes/shared/wait-for.ts'

test('waitFor returns the first ready value and tolerates delayed state', async () => {
  let calls = 0
  const value = await waitFor(async () => {
    calls += 1
    return calls >= 3 ? 'ready' : null
  }, { timeoutMs: 500, intervalMs: 1, label: 'fixture' })
  assert.equal(value, 'ready')
  assert.equal(calls, 3)
})

test('waitFor fails loud with the label when the deadline expires', async () => {
  await assert.rejects(
    () => waitFor(async () => null, { timeoutMs: 5, intervalMs: 1, label: 'missing dom' }),
    /missing dom did not become ready/,
  )
})
