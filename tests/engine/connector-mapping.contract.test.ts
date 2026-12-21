import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  L1_FETCH_LIMITS,
  applyConfirmedMappingDeterministic,
  arbitrateL0Conflict,
  autoDraftColumnMapping,
  dryRunMappingRows,
  enforceL1FetchCaps,
  evaluateSourceFreshnessAndSwr,
  parseMappingJson,
  resolveEntityAlias,
  serializeMappingJson,
} from '../../packages/dsh-deals-butler/src/engine/connector-mapping.ts'
import { loadL1Sources } from '../../packages/dsh-deals-butler/src/engine/l1.ts'

test('L0 heterogeneous column mapper drafts columns, keeps missing fields unmapped, and blocks 10,000x unit mismatch', () => {
  const headers = ['项目编号', '单子叫啥', '金额（万元）', '进度', '客户名称']
  const draft = autoDraftColumnMapping(headers, { sourceId: 'crm-demo', sourceLabel: 'CRM 导表' })
  assert.equal(draft.fields.id.sourceColumn, '项目编号')
  assert.equal(draft.fields.name.sourceColumn, '单子叫啥')
  assert.equal(draft.fields.amount.sourceColumn, '金额（万元）')
  assert.equal(draft.fields.stage.sourceColumn, '进度')
  assert.equal(draft.fields.customer.sourceColumn, '客户名称')
  // Missing column MUST stay unmapped (never invent default 是/否)
  assert.equal(draft.fields.budgetSeen.sourceColumn, null)
  assert.equal(draft.fields.budgetSeen.status, 'unmapped')

  const sampleRows = [
    { 项目编号: 'OPP-1101', 单子叫啥: '江北机场一期', '金额（万元）': '1200', 进度: '快签了', 客户名称: '江北机场' },
    { 项目编号: 'OPP-1102', 单子叫啥: '岚山港数字孪生', '金额（万元）': '900', 进度: '方案评审中', 客户名称: '岚山港' },
    { 项目编号: 'OPP-1105', 单子叫啥: '锦程物流', '金额（万元）': '200', 进度: '赢单待盖章', 客户名称: '锦程物流' },
  ]
  // Intentionally mis-configure unit as yuan -> 10,000x mismatch MUST block save
  const badUnit = { ...draft, unit: 'yuan' as const }
  const badRun = dryRunMappingRows(badUnit, sampleRows)
  assert.equal(badRun.ok, false)
  assert.equal(badRun.unitAlert?.severity, 'block')
  assert.equal(badRun.unitAlert?.code, 'UNIT_MISMATCH_10000X')

  // Corrected unit = wan -> exact BigInt cents, 0 blocking alerts
  const goodUnit = { ...draft, unit: 'wan' as const }
  const goodRun = dryRunMappingRows(goodUnit, sampleRows)
  assert.equal(goodRun.ok, true)
  assert.equal(goodRun.previewRows.length, 3)
  assert.equal(goodRun.previewRows[0].amountCents, 1_200_000_000n)
  assert.equal(goodRun.previewRows[1].amountCents, 900_000_000n)
  assert.equal(goodRun.previewRows[2].amountCents, 200_000_000n)

  // Explicit header unit precedence: small deal with explicit 金额（元） under unit='yuan' must NOT false-positive
  const yuanDraft = autoDraftColumnMapping(['项目编号', '金额（元）', '客户名称'], { sourceId: 'small-yuan', sourceLabel: '小额表' })
  assert.equal(yuanDraft.unit, 'yuan')
  const smallYuanRun = dryRunMappingRows(yuanDraft, [{ 项目编号: 'OPP-S1', '金额（元）': '30000', 客户名称: '小客户' }])
  assert.equal(smallYuanRun.ok, true, 'explicit 金额（元） with 30000 under unit=yuan must not false-positive')
  assert.equal(smallYuanRun.previewRows[0].amountCents, 3_000_000n)
  // Explicit 金额（万元） with 30000 under unit='yuan' MUST block
  const misWanDraft = autoDraftColumnMapping(['项目编号', '金额（万元）', '客户名称'], { sourceId: 'mis-wan', sourceLabel: '错配表' })
  const misWanRun = dryRunMappingRows({ ...misWanDraft, unit: 'yuan' }, [{ 项目编号: 'OPP-S2', '金额（万元）': '30000', 客户名称: '大客户' }])
  assert.equal(misWanRun.ok, false)
  assert.equal(misWanRun.unitAlert?.code, 'UNIT_MISMATCH_10000X')

  // Deterministic JSON round-trip & row transform (zero LLM)
  const json = serializeMappingJson(goodUnit)
  const parsed = parseMappingJson(json)
  assert.equal(parsed.ok, true)
  if (!parsed.ok) return
  const transformed = applyConfirmedMappingDeterministic(parsed.mapping, sampleRows)
  assert.equal(transformed.rows[0].amountCents, 1_200_000_000n)
  assert.equal(transformed.rows[0].stage, '商务谈判')
  assert.equal(transformed.rows[0].budgetSeen, null) // degrades to 待核实
})

test('explicit entity alias resolution enforces strict single match and ignores pending aliases', () => {
  const entities = [
    { id: 'OPP-1101', name: '江北机场智慧运维一期', customer: '江北机场' },
    { id: 'OPP-1102', name: '岚山港设备数字孪生', customer: '岚山港' },
  ]
  const aliases = [
    { alias: '上海江北国际机场', entityId: 'OPP-1101', confirmed: true },
    { alias: '机场项目', entityId: 'OPP-1101', confirmed: false },
    { alias: '重名客户', entityId: 'OPP-1101', confirmed: true },
    { alias: '重名客户', entityId: 'OPP-1102', confirmed: true },
  ]
  assert.deepEqual(resolveEntityAlias('上海江北国际机场', entities, aliases), { status: 'matched', entityId: 'OPP-1101', via: 'alias' })
  assert.deepEqual(resolveEntityAlias('机场项目', entities, aliases), { status: 'unmatched' })
  assert.deepEqual(resolveEntityAlias('重名客户', entities, aliases), { status: 'ambiguous', candidates: ['OPP-1101', 'OPP-1102'] })
  assert.deepEqual(resolveEntityAlias('未知公司', entities, aliases), { status: 'unmatched' })
})

test('cross-source conflict arbitration never overwrites or averages, and SWR isolates single-source failures', () => {
  const conflict = arbitrateL0Conflict({
    id: 'c-jiangbei',
    dealId: 'OPP-1101',
    dealName: '江北机场',
    localSource: { label: '本机表格', amountCents: 1_000_000_000n, stage: '方案报价', updatedAt: '2026-12-10' },
    remoteSource: { label: '公司销售系统', amountCents: 1_200_000_000n, stage: '商务谈判', updatedAt: '2026-12-18', verified: true },
    preference: 'prefer-newer-verified',
  })
  assert.equal(conflict.deltaCents, 200_000_000n)
  assert.equal(conflict.localAmountCents, 1_000_000_000n)
  assert.equal(conflict.remoteAmountCents, 1_200_000_000n)
  assert.equal(conflict.selectedSide, 'remote')
  assert.equal(conflict.selectedAmountCents, 1_200_000_000n)
  assert.notEqual(conflict.selectedAmountCents, 1_100_000_000n, 'must never average')
  assert.match(conflict.compareMarkdown, /1,000/)
  assert.match(conflict.compareMarkdown, /1,200/)

  const localPref = arbitrateL0Conflict({
    id: 'c-jiangbei',
    dealId: 'OPP-1101',
    dealName: '江北机场',
    localSource: { label: '本机表格', amountCents: 1_000_000_000n, stage: '方案报价', updatedAt: '2026-12-10' },
    remoteSource: { label: '公司销售系统', amountCents: 1_200_000_000n, stage: '商务谈判', updatedAt: '2026-12-18', verified: true },
    preference: 'prefer-local',
  })
  assert.equal(localPref.selectedSide, 'local')
  assert.equal(localPref.selectedAmountCents, 1_000_000_000n)

  // SWR & offline isolation
  const swr = evaluateSourceFreshnessAndSwr([
    { id: 'local', plane: 'hybrid-ledger', lastSyncAt: '2026-12-18T09:00:00Z', error: null },
    { id: 'crm', plane: 'hybrid-ledger', lastSyncAt: '2026-12-18T09:44:00Z', error: 'ETIMEDOUT' },
    { id: 'wecom', plane: 'live-cloud-query', lastSyncAt: '2026-12-18T09:40:00Z', error: null },
  ], { offline: true })
  assert.equal(swr.canRenderCachedHome, true)
  assert.equal(swr.sources.find((s) => s.id === 'local')?.usable, true)
  assert.equal(swr.sources.find((s) => s.id === 'crm')?.state, 'stale-cache')
  assert.equal(swr.sources.find((s) => s.id === 'wecom')?.liveQueryAllowed, false)
})

test('L1 fetch caps strictly enforce 30 days / 5 segments / 2 MiB and loadL1Sources honors confirmed aliases', async () => {
  assert.equal(L1_FETCH_LIMITS.maxDays, 30)
  assert.equal(L1_FETCH_LIMITS.maxSegmentsPerDeal, 5)
  assert.equal(L1_FETCH_LIMITS.maxBytesPerDeal, 2 * 1024 * 1024)

  const capped = enforceL1FetchCaps([
    { id: 'old', oppId: 'OPP-1', date: '2026-10-01', byteLength: 100 },
    { id: 'spoof-future', oppId: 'OPP-1', date: '2099-12-31', byteLength: 10 },
    { id: 'bad-date', oppId: 'OPP-1', date: 'not-a-date', byteLength: 10 },
    { id: 'cal-invalid', oppId: 'OPP-1', date: '2026-02-31', byteLength: 10 },
    { id: 'nan-bytes', oppId: 'OPP-1', date: '2026-12-18', byteLength: Number.NaN },
    { id: 'neg-bytes', oppId: 'OPP-1', date: '2026-12-17', byteLength: -5_000_000 },
    { id: 's1', oppId: 'OPP-1', date: '2026-12-18', byteLength: 100 },
    { id: 's2', oppId: 'OPP-1', date: '2026-12-17', byteLength: 100 },
    { id: 's3', oppId: 'OPP-1', date: '2026-12-16', byteLength: 100 },
    { id: 's4', oppId: 'OPP-1', date: '2026-12-15', byteLength: 100 },
    { id: 's5', oppId: 'OPP-1', date: '2026-12-14', byteLength: 100 },
    { id: 's6', oppId: 'OPP-1', date: '2026-12-13', byteLength: 100 },
    { id: 'huge', oppId: 'OPP-2', date: '2026-12-18', byteLength: 3 * 1024 * 1024 },
  ], { asOf: '2026-12-18' })
  assert.deepEqual(capped.kept.map((x) => x.id), ['s1', 's2', 's3', 's4', 's5'])
  assert.equal(capped.dropped.some((d) => d.id === 'old' && d.reason.includes('30')), true)
  assert.equal(capped.dropped.some((d) => d.id === 'spoof-future'), true)
  assert.equal(capped.dropped.some((d) => d.id === 'bad-date'), true)
  assert.equal(capped.dropped.some((d) => d.id === 'cal-invalid'), true)
  assert.equal(capped.dropped.some((d) => d.id === 'nan-bytes'), true)
  assert.equal(capped.dropped.some((d) => d.id === 'neg-bytes'), true)
  assert.equal(capped.dropped.some((d) => d.id === 's6' && d.reason.includes('5')), true)
  assert.equal(capped.dropped.some((d) => d.id === 'huge' && d.reason.includes('MiB')), true)

  // P2-2: parseMappingJson rejects array/incomplete fields; foreign currencies are not CNY yuan
  assert.equal(parseMappingJson('{"schemaVersion":1,"unit":"wan","fields":[]}').ok, false)
  assert.equal(parseMappingJson('{"schemaVersion":1,"unit":"wan","fields":{"id":{}}}').ok, false)
  for (const header of ['金额（美元）', '金额（新加坡元）', '金额（澳元）', '金额（韩元）']) {
    const fxDraft = autoDraftColumnMapping(['项目编号', header, '客户名称'], { sourceId: 'fx', sourceLabel: '外币表' })
    const fxRun = dryRunMappingRows({ ...fxDraft, unit: 'wan' }, [{ 项目编号: 'OPP-FX', [header]: '50', 客户名称: 'GlobalCo' }])
    assert.equal(fxRun.ok, true, `foreign currency ${header} must not trigger CNY 元 mismatch`)
  }
  // enforceL1FetchCaps falls back safely when maxDays is NaN
  const nanDays = enforceL1FetchCaps([{ id: 'old', oppId: 'OPP-1', date: '2026-10-01', byteLength: 100 }], { asOf: '2026-12-18', maxDays: Number.NaN })
  assert.equal(nanDays.kept.length, 0, 'maxDays: NaN must not disable the 30-day window cap')

  const root = mkdtempSync(join(tmpdir(), 'deals-l1-alias-'))
  try {
    mkdirSync(join(root, '原始资料', 'L1'), { recursive: true })
    writeFileSync(
      join(root, '原始资料', 'L1', '2026-12-18-上海江北国际机场-纪要.md'),
      '---\nsource: meeting\n---\n# 标前会议\n\n客户已完成技术评审。\n',
      'utf8',
    )
    const loaded = await loadL1Sources(root, {
      opportunities: {
        status: 'read',
        rows: [{ fields: { id: 'OPP-1101', name: '江北机场智慧运维一期', customer: '江北机场' } }],
      },
      aliases: [{ alias: '上海江北国际机场', entityId: 'OPP-1101', confirmed: true }],
      caps: { asOf: '2026-12-18' },
    })
    assert.equal(loaded.sources.read.length, 1)
    assert.equal(loaded.interactions[0].fields.oppId, 'OPP-1101')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('autoDraftColumnMapping excludes foreign-currency amount columns instead of scaling them as CNY wan (BUG-128)', () => {
  const m = autoDraftColumnMapping(['项目编号', '单子叫啥', '客户名称', '金额（万美元）', '进度'], { sourceId: 'fx', sourceLabel: 'USD' })
  assert.equal(m.fields.amount.sourceColumn, null, 'foreign-currency amount column must not be auto-mapped')
  assert.equal(m.fields.amount.status, 'unmapped')
  const run = dryRunMappingRows(m, [{ 项目编号: 'OPP-FX', 单子叫啥: 'USD deal', 客户名称: 'Global', '金额（万美元）': '50', 进度: '商务谈判' }])
  assert.ok(run.previewRows[0].amountCents !== 50000000n, 'must not read 50 USD wan as 50,000,000 CNY cents')
  assert.ok(run.missingColumns.includes('金额'))
})
