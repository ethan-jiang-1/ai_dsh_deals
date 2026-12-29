import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { runOverview } from '../../packages/dsh-deals-butler/src/engine/overview.ts'
import { loadContext, sliceLoadedContext } from '../../packages/dsh-deals-butler/src/engine/ledger/context.ts'
import { loadWorkspaceLedger, withLedgerReadAudit } from '../../packages/dsh-deals-butler/src/engine/ledger/workspace.ts'
import { TABLE_NAMES } from '../../packages/dsh-deals-butler/src/engine/table-specs.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

test('buildHomeSnapshot reads every table and rules.json exactly once through one ledger load', async () => {
  const { result, audit } = await withLedgerReadAudit(() => buildHomeSnapshot(DEMO, { asOf: '2026-12-17' }))
  assert.ok(result.overview !== undefined)
  for (const name of TABLE_NAMES) {
    assert.equal(audit.tables[name], 1, `${name} must be read exactly once`)
  }
  assert.equal(audit.rules, 1, 'rules.json must be read exactly once')
})

test('sliceLoadedContext yields exactly the context a fresh loadContext would load', async () => {
  const ledger = await loadWorkspaceLedger(DEMO, {
    asOf: '2026-12-17',
    includeL1: true,
    includeSnapshot: true,
  })
  const views = [
    ['targets', 'opportunities', 'contracts', 'receivables', 'arReconciliation'],
    ['opportunities', 'interactions', 'signals', 'contracts'],
    ['quotes', 'history'],
    ['targets', 'opportunities', 'contracts', 'receivables', 'history'],
  ] as const
  for (const names of views) {
    const sliced = sliceLoadedContext(ledger.context, names)
    const fresh = await loadContext(DEMO, names)
    assert.deepEqual(JSON.parse(JSON.stringify(sliced)), JSON.parse(JSON.stringify(fresh)), names.join(','))
  }
})

test('a preloaded ledger without includeSnapshot still reads the snapshot exactly like the fresh path', async () => {
  const ledger = await loadWorkspaceLedger(DEMO, { asOf: '2026-12-17' })
  assert.equal(ledger.snapshotLoaded, false)
  const viaLedger = await runOverview(DEMO, { asOf: '2026-12-17', ledger })
  const fresh = await runOverview(DEMO, { asOf: '2026-12-17' })
  assert.deepEqual(JSON.parse(JSON.stringify(viaLedger)), JSON.parse(JSON.stringify(fresh)))
})

test('a preloaded ledger for a different asOf fails closed instead of mixing weeks', async () => {
  const ledger = await loadWorkspaceLedger(DEMO, { asOf: '2026-12-17', includeSnapshot: true })
  await assert.rejects(() => runOverview(DEMO, { asOf: '2026-12-18', ledger }), /preloaded ledger asOf/)
})
