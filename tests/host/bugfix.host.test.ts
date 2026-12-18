import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { apply } from '../../packages/dsh-deals-butler/src/host/index.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

function snapshotRoute(config: any = {}) {
  let route: any
  apply({
    effect(fn: any) {
      fn()
    },
    webServer: {
      register(value: any) {
        if (value.path === '/deals-butler/snapshot') route = value
        return () => {}
      },
    },
  }, config)
  return route
}

const owner = { principal: { kind: 'owner' } }

test('BUG-001: an existing data directory without readable tables reports DATA_EMPTY', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bugfix-empty-'))
  const data = join(root, '生意管家')
  mkdirSync(data, { recursive: true })
  try {
    const response = await snapshotRoute({ dataDir: data }).resource(new Request('http://localhost/deals-butler/snapshot'), owner)
    assert.equal(response.status, 200)
    const payload = await response.json()
    assert.equal(payload.ok, false)
    assert.equal(payload.code, 'DATA_EMPTY')
    assert.equal(typeof payload.message, 'string')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-022: low four-digit years in quarter/asOf are processed rather than returning 500', async () => {
  const route = snapshotRoute({ dataDir: DEMO })
  for (const query of ['?quarter=0050Q4&asOf=2026-12-17', '?asOf=0100-01-01', '?asOf=0999-12-31']) {
    const response = await route.resource(new Request(`http://localhost/deals-butler/snapshot${query}`), owner)
    assert.notEqual(response.status, 500, query)
    assert.equal(response.status, 200, query)
  }
})
