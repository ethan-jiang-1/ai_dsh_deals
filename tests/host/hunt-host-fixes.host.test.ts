import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../../packages/dsh-deals-butler/src/host/index.ts'

function captureRoute(config: any) {
  const routes = new Map()
  apply({
    effect(fn: any) { fn() },
    webServer: { register(value: any) { routes.set(value.path, value); return () => {} } },
  }, config)
  return routes.get('/deals-butler/snapshot')
}

test('BUG-077 DATA_EMPTY carries the real skip reason for an existing but malformed business table', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-hunt-077-'))
  try {
    const dir = join(root, '生意管家')
    mkdirSync(join(dir, '销售'), { recursive: true })
    writeFileSync(join(dir, '销售/商机表.csv'), '商机ID,商机名称\nOPP-1,缺列的表\n')
    const route = captureRoute({ dataDir: dir })
    const response = await route.resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), { principal: { kind: 'owner' } })
    const payload = await response.json()
    assert.equal(payload.ok, false)
    assert.equal(payload.code, 'DATA_EMPTY')
    assert.match(payload.message, /缺少必需列/)
    assert.match(JSON.stringify(payload), /商机表\.csv/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
