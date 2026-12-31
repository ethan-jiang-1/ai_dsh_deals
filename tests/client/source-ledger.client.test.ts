import test from 'node:test'
import assert from 'node:assert/strict'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { deriveSourceLedger } from '../../packages/dsh-deals-butler/src/client/source-ledger.ts'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const demoSnapshot = await buildHomeSnapshot(resolve(repoRoot, 'deals-workspace/生意管家'), { asOf: '2026-12-31', demo: true })
const NO_HOST = { official: [], hostManagedServers: [], hostQuarantinedServers: [] }

test('source ledger counts demo local read entries once: 8 tables + 10 notes + 1 snapshot + 1 rules = 20', () => {
  const ledger = deriveSourceLedger(demoSnapshot as never, NO_HOST)
  assert.deepEqual(
    { tables: ledger.local.tables, docs: ledger.local.docs, snapshots: ledger.local.snapshots, rules: ledger.local.rules, total: ledger.local.total },
    { tables: 8, docs: 10, snapshots: 1, rules: 1, total: 20 },
  )
  assert.equal(ledger.remoteCache.length, 0)
  assert.equal(ledger.externalCount, 0)
})

test('source ledger counts a remoteCache source as external, and dedupes it against the host-managed source id', () => {
  const withRemote = {
    ...(demoSnapshot as object),
    remoteCache: {
      configured: true,
      sources: [{ id: 'crm-cache', providerLabel: 'CRM 缓存镜像', fetchedAt: '2026-12-16T08:00:00Z' }],
    },
  }
  assert.equal(deriveSourceLedger(withRemote as never, NO_HOST).externalCount, 1)
  assert.equal(deriveSourceLedger(withRemote as never, {
    official: [],
    hostQuarantinedServers: [],
    hostManagedServers: [{ serverName: 'crm-cache', enabled: true, status: 'connected' }],
  }).externalCount, 1, 'same source id from host state and remoteCache must count once')
  assert.equal(deriveSourceLedger(withRemote as never, {
    official: [{ id: 'official-x', phase: 'connected' }],
    hostQuarantinedServers: [],
    hostManagedServers: [{ serverName: 'crm-cache', enabled: true, status: 'connected' }],
  }).externalCount, 2, 'a connected official source adds one external source')
  assert.equal(deriveSourceLedger(withRemote as never, {
    official: [{ id: 'official-x', phase: 'disconnected' }],
    hostQuarantinedServers: ['crm-cache'],
    hostManagedServers: [{ serverName: 'crm-cache', enabled: true, status: 'connected' }],
  }).externalCount, 0, 'a quarantined remoteCache id is not counted (same as the cloud list)')
  assert.equal(deriveSourceLedger(withRemote as never, {
    official: [{ id: 'official-y', phase: 'connected', bossVisible: false }],
    hostQuarantinedServers: [],
    hostManagedServers: [],
  }).externalCount, 1, 'non-boss-visible official sources do not count')
})

test('source ledger is fail-closed for missing / non-ok snapshot input', () => {
  const ledger = deriveSourceLedger(null, null)
  assert.equal(ledger.local.total, 0)
  assert.equal(ledger.externalCount, 0)
  const nonOk = deriveSourceLedger({ ...(demoSnapshot as object), ok: false } as never, NO_HOST)
  assert.equal(nonOk.local.total, 0, 'an ok:false snapshot must not produce source counts')
})
