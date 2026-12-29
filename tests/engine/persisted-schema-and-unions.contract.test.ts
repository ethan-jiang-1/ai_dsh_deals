import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import * as schemaBoundary from '../../packages/dsh-deals-butler/src/engine/schema-boundary.ts'
import { saveArchetypeOverride, resetArchetypeOverride } from '../../packages/dsh-deals-butler/src/engine/archetype-override-store.ts'
import { loadArchetypeBlueprints } from '../../packages/dsh-deals-butler/src/engine/policy/loader.ts'
import { loadRemoteCache } from '../../packages/dsh-deals-butler/src/engine/remote-cache.ts'

test('persisted override JSON and history snapshots stamp schemaVersion: 1 and fail closed on unknown future versions', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-schema-ver-'))
  try {
    const saved = await saveArchetypeOverride(dir, {
      archetypeId: 'fixed-delivery',
      economics: { thresholds: { floorMarginBps: 1800 } },
    })
    assert.equal(saved.ok, true)

    const econPath = join(dir, '定制叠加/archetypes/01-fixed-delivery/economics.override.json')
    const econJson = JSON.parse(readFileSync(econPath, 'utf8'))
    assert.equal(econJson.schemaVersion, 1, 'saved economics.override.json must stamp schemaVersion: 1')

    const histDir = join(dir, '定制叠加/.history/01-fixed-delivery')
    const histFiles = readdirSync(histDir).filter((f) => f.endsWith('.json'))
    assert.equal(histFiles.length, 1)
    const snapJson = JSON.parse(readFileSync(join(histDir, histFiles[0]), 'utf8'))
    assert.equal(snapJson.schemaVersion, 1, 'saved history snapshot must stamp schemaVersion: 1')

    // Forward-incompatible future schemaVersion must fail closed with warning in blueprint-loader
    writeFileSync(econPath, JSON.stringify({
      schemaVersion: 99,
      archetypeId: 'fixed-delivery',
      thresholds: { floorMarginBps: 4500 },
    }, null, 2))
    const loadedFuture = await loadArchetypeBlueprints(dir)
    const fdFuture = loadedFuture.blueprints.find((b) => b.id === 'fixed-delivery')!
    assert.notEqual(fdFuture.thresholds.floorMarginBps, 4500, 'future schemaVersion override must not be applied')
    assert.ok(loadedFuture.warnings.some((w) => /schemaVersion/i.test(w)), `expected schemaVersion warning, got: ${JSON.stringify(loadedFuture.warnings)}`)

    // Legacy file without schemaVersion stays backward-compatible (floor <= target invariant preserved).
    writeFileSync(econPath, JSON.stringify({
      archetypeId: 'fixed-delivery',
      thresholds: { floorMarginBps: 1700 },
    }, null, 2))
    const loadedLegacy = await loadArchetypeBlueprints(dir)
    assert.equal(loadedLegacy.blueprints.find((b) => b.id === 'fixed-delivery')!.thresholds.floorMarginBps, 1700)

    // Unknown future schemaVersion in history snapshot must fail closed on undo
    writeFileSync(join(histDir, histFiles[0]), JSON.stringify({ ...snapJson, schemaVersion: 99 }))
    const undoFuture = await resetArchetypeOverride(dir, { archetypeId: 'fixed-delivery', mode: 'undo' })
    assert.equal(undoFuture.ok, false)
    if (!undoFuture.ok) {
      assert.equal(undoFuture.code, 'CORRUPT_HISTORY')
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('remote-cache 来源元数据.json accepts schemaVersion: 1 or legacy omitted, rejects unknown schemaVersion', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-remote-ver-'))
  try {
    mkdirSync(join(dir, '缓存/L0'), { recursive: true })
    const metaPath = join(dir, '缓存/L0/来源元数据.json')

    writeFileSync(metaPath, JSON.stringify({
      schemaVersion: 1,
      sourceId: 'crm-v1',
      providerLabel: 'CRM',
      fetchedAt: '2026-12-26T00:00:00Z',
      readOnlyVerified: true,
    }))
    const v1 = await loadRemoteCache(dir, { asOf: '2026-12-26' })
    assert.equal(v1.configured, true)
    assert.equal(v1.skipped.length, 0)

    writeFileSync(metaPath, JSON.stringify({
      schemaVersion: 99,
      sourceId: 'crm-v99',
      providerLabel: 'CRM',
      fetchedAt: '2026-12-26T00:00:00Z',
      readOnlyVerified: true,
    }))
    const future = await loadRemoteCache(dir, { asOf: '2026-12-26' })
    assert.equal(future.configured, false)
    assert.ok(future.skipped.some((s) => /schemaVersion/i.test(s.reason)), `expected schemaVersion skip, got: ${JSON.stringify(future.skipped)}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('schema-boundary removes zero-caller shelfware parsers while keeping live null-proto, safe-error, and nullable comparator primitives', () => {
  const exportsRecord = schemaBoundary as Record<string, unknown>
  for (const removed of ['parseSafeInt', 'parseCents', 'asCents', 'parseBps', 'asBps', 'parseStrictEnum', 'parseIsoDateBoundary']) {
    assert.equal(removed in exportsRecord, false, `zero-caller shelfware ${removed} should be removed from schema-boundary.ts`)
  }
  for (const kept of ['createNullProtoDict', 'hasDictEntry', 'getDictEntry', 'setDictEntry', 'redactErrorText', 'createSafeError', 'compareNullableNumericDesc']) {
    assert.equal(typeof exportsRecord[kept], 'function', `live primitive ${kept} must remain exported`)
  }
})
