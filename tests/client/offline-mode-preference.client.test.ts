import test from 'node:test'
import assert from 'node:assert/strict'
import { createConnectorOverlayStore } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'

function memoryStorage(): { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void; removeItem: (k: string) => void } {
  const map = new Map<string, string>()
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v) },
    removeItem: (k) => { map.delete(k) },
  }
}

test('offline cache mode persists across store re-creation through localStorage', () => {
  const target = globalThis as { localStorage?: unknown }
  const prior = target.localStorage
  const storage = memoryStorage()
  target.localStorage = storage
  try {
    const first = createConnectorOverlayStore(null)
    assert.equal(first.getSnapshot().offlineMode, false)
    first.setOfflineMode(true)
    assert.equal(first.getSnapshot().offlineMode, true)

    const second = createConnectorOverlayStore(null)
    assert.equal(second.getSnapshot().offlineMode, true, 'a reloaded browser store must restore the offline preference')
    second.setOfflineMode(false)
    assert.equal(createConnectorOverlayStore(null).getSnapshot().offlineMode, false)
  } finally {
    target.localStorage = prior
  }
})

test('offline cache mode fails closed to false when localStorage throws', () => {
  const target = globalThis as { localStorage?: unknown }
  const prior = target.localStorage
  target.localStorage = {
    getItem: () => { throw new Error('denied') },
    setItem: () => { throw new Error('denied') },
  }
  try {
    const store = createConnectorOverlayStore(null)
    assert.equal(store.getSnapshot().offlineMode, false)
    assert.doesNotThrow(() => store.setOfflineMode(true))
    assert.equal(store.getSnapshot().offlineMode, true)
  } finally {
    target.localStorage = prior
  }
})
