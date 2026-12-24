import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { apply as applyHost } from '../../packages/dsh-deals-butler/src/host/index.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_DATA_DIR = resolve(REPO_ROOT, 'deals-workspace', '生意管家')

test('buildHomeSnapshot exposes read-only archetypes projection without leaking skillMarkdown', async () => {
  const snapshot = await buildHomeSnapshot(DEMO_DATA_DIR, { asOf: '2026-12-21', demo: true })
  assert.ok(snapshot.archetypes, 'snapshot must expose archetypes projection')
  assert.equal(snapshot.archetypes.schemaVersion, 1)
  assert.equal(snapshot.archetypes.blueprints.length, 7)
  assert.equal(snapshot.archetypes.stages.length, 5)
  assert.ok(snapshot.archetypes.workflows.length >= 3)
  assert.equal(snapshot.archetypes.overlayStatus, 'none')
  for (const bp of snapshot.archetypes.blueprints) {
    assert.equal('skillMarkdown' in bp, false, 'projection must not send raw skillMarkdown to client')
  }
  for (const wf of snapshot.archetypes.workflows) {
    assert.equal('skillMarkdown' in wf, false, 'workflow projection must not send raw skillMarkdown to client')
  }
})

test('/deals-butler/snapshot HTTP route reflects Layer 1 *.override.json customizations cleanly', async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'deals-host-arch-'))
  const tradeDir = join(tempRoot, '定制叠加', 'archetypes', '02-trade-epc')
  mkdirSync(join(tempRoot, '销售'), { recursive: true })
  mkdirSync(tradeDir, { recursive: true })
  writeFileSync(join(tempRoot, '销售', '目标.csv'), '季度,目标金额\n2026Q4,100000000\n')
  writeFileSync(
    join(tradeDir, 'economics.override.json'),
    JSON.stringify({
      archetypeId: 'trade-epc',
      thresholds: { floorNetMarginBps: 880 },
      costAdjusters: [
        { id: 'channel-rebate-fee', label: '渠道管理费', kind: 'cost', basis: 'revExVat', rateBps: 150, enabled: true },
      ],
    }),
  )
  try {
    const routes = new Map<string, { resource?: (req: Request, meta?: { readonly principal?: { readonly kind?: string } }) => Promise<Response> }>()
    applyHost({
      effect(fn: () => unknown) { return fn() },
      webServer: {
        register(route: { path: string; resource?: (req: Request, meta?: { readonly principal?: { readonly kind?: string } }) => Promise<Response> }) {
          routes.set(route.path, route)
          return () => {}
        },
      },
    }, { dataDir: tempRoot, demo: false })

    const res = await routes.get('/deals-butler/snapshot')!.resource!(
      new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-21'),
      { principal: { kind: 'owner' } },
    )
    assert.equal(res.status, 200)
    const payload = await res.json() as {
      ok: boolean
      archetypes: {
        overlayStatus: string
        overlayFileCount: number
        blueprints: Array<{ id: string; customized: boolean; thresholds: Record<string, number> }>
      }
    }
    assert.equal(payload.ok, true)
    assert.equal(payload.archetypes.overlayStatus, 'applied')
    assert.equal(payload.archetypes.overlayFileCount, 1)
    const trade = payload.archetypes.blueprints.find((b) => b.id === 'trade-epc')!
    assert.equal(trade.customized, true)
    assert.equal(trade.thresholds.floorNetMarginBps, 880)
  } finally {
    rmSync(tempRoot, { recursive: true, force: true })
  }
})
