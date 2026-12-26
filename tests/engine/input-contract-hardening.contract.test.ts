import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { enforceL1FetchCaps } from '../../packages/dsh-deals-butler/src/engine/connector-mapping.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const AS_OF = '2026-12-17'

test('BUG-495: empty required opportunity name/customer are recorded as unknowns, not presented as a normal deal', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-b495-'))
  try {
    cpSync(DEMO, root, { recursive: true })
    const file = join(root, '销售', '商机表.csv')
    const original = readFileSync(file, 'utf8')
    const mutated = original.replace('OPP-1101,江北机场智慧运维一期,江北机场,', 'OPP-1101,,,')
    assert.notEqual(mutated, original, 'fixture must have the expected OPP-1101 row')
    writeFileSync(file, mutated, 'utf8')
    const snap = await buildHomeSnapshot(root, { asOf: AS_OF })
    assert.equal(snap.dealBoard?.deals.some((d) => d.id === 'OPP-1101'), false, 'a row with blank required fields must not render as a normal deal')
    const unknowns = snap.dealBoard?.unknowns ?? []
    const detail = unknowns.find((u) => u.item === '商机 OPP-1101')
    assert.ok(detail, 'the skipped row must produce an explicit unknown')
    assert.match(detail.reason, /缺少商机名称/)
    assert.match(detail.reason, /缺少客户/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-497: fractional L1 caps fall back to defaults instead of rounding into a stricter window', () => {
  const items = [
    { id: 'a', oppId: 'OPP-1', date: '2026-12-17', byteLength: 10 },
    { id: 'b', oppId: 'OPP-1', date: '2026-12-16', byteLength: 10 },
    { id: 'c', oppId: 'OPP-1', date: '2026-12-15', byteLength: 10 },
  ]
  const result = enforceL1FetchCaps(items, {
    asOf: '2026-12-18',
    maxDays: 1.5,
    maxSegmentsPerDeal: 1.5,
    maxBytesPerDeal: 1.5,
  })
  assert.deepEqual(result.kept.map((i) => i.id), ['a', 'b', 'c'], 'fractional caps must fall back to the 30-day/5-segment defaults')
  assert.deepEqual(result.dropped, [])
  assert.equal(result.kept.length, 3)
})
