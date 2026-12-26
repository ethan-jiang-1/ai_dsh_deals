import test from 'node:test'
import assert from 'node:assert/strict'
import { waitFor, withDeadline } from '../../probes/shared/wait-for.ts'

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

test('waitFor rejects at the deadline even when the probe itself never settles', async () => {
  const outcome = await Promise.race([
    waitFor(() => new Promise<false>(() => {}), { timeoutMs: 20, intervalMs: 1, label: 'hung probe' })
      .then(() => 'resolved', (error: unknown) => (error instanceof Error ? error.message : String(error))),
    new Promise<string>((resolve) => setTimeout(() => resolve('STILL_HANGING'), 500)),
  ])
  assert.match(outcome, /hung probe did not become ready/)
})

test('withDeadline rejects a never-settling step promise and clears its timer on success', async () => {
  await assert.rejects(
    () => withDeadline(new Promise<void>(() => {}), 15, 'E2E step never'),
    /E2E step never exceeded its 15ms deadline/,
  )
  assert.equal(await withDeadline(Promise.resolve('ok'), 50, 'quick step'), 'ok')
})
