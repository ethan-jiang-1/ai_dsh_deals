import test from 'node:test'
import assert from 'node:assert/strict'
import { readSnapshotSources, snapshotJargonDataStrings, snapshotJargonLeaks } from '../../probes/e2e/snapshot-read.ts'

test('e2e snapshot sources reader accepts the real {read, skipped} shape and rejects an array', () => {
  const section = { sources: { read: [{ file: 'a.csv', sheet: 't' }], skipped: [{ file: 'b.csv' }] } }
  assert.deepEqual(readSnapshotSources(section).read.map((s) => s.file), ['a.csv'])
  assert.deepEqual(readSnapshotSources(section).skipped.map((s) => s.file), ['b.csv'])
  assert.deepEqual(readSnapshotSources({ sources: { read: [], skipped: [] } }), { read: [], skipped: [] })
  assert.throws(() => readSnapshotSources({ sources: [{ file: 'a.csv' }] }), /形状漂移/)
  assert.deepEqual(readSnapshotSources(undefined), { read: [], skipped: [] })
})

test('e2e snapshot jargon gate ignores data occurrences but still flags the same term in static chrome', () => {
  const payload = {
    remoteCache: { sources: [{ id: 'crm-cache', providerLabel: 'CRM 缓存镜像' }] },
    notes: ['CRM in an unrelated payload string', 'CRM again', '.json in payload'],
  }
  assert.deepEqual(snapshotJargonLeaks('CRM 缓存镜像 已接通', payload, ['CRM', 'MCP']), [])
  assert.deepEqual(snapshotJargonLeaks('CRM 缓存镜像 已接通 MCP 表单', payload, ['CRM', 'MCP']), ['MCP'])
  assert.deepEqual(snapshotJargonLeaks('CRM 缓存镜像 又一处 CRM', payload, ['CRM']), ['CRM'], 'unrelated payload strings must not excuse a chrome leak')
  assert.deepEqual(snapshotJargonLeaks('CRM 缓存镜像 规则.json', payload, ['.json']), ['.json'])
  assert.deepEqual(snapshotJargonDataStrings(payload), ['CRM 缓存镜像'])
})
