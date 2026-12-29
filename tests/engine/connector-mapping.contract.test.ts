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
  classifyAmountHeader,
  dryRunMappingRows,
  enforceL1FetchCaps,
  evaluateSourceFreshnessAndSwr,
  parseMappingJson,
  resolveEntityAlias,
  serializeMappingJson,
} from '../../packages/dsh-deals-butler/src/engine/connector-mapping.ts'
import { loadL1Sources } from '../../packages/dsh-deals-butler/src/engine/l1.ts'
import { loadTable } from '../../packages/dsh-deals-butler/src/engine/ledger/context.ts'
import { loadRemoteCache } from '../../packages/dsh-deals-butler/src/engine/remote-cache.ts'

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

test('BUG-245: unsupported Chinese scale multipliers are excluded by autoDraft and blocked by dryRunMappingRows', () => {
  const unsupportedHeaders = [
    '金额（亿）', '金额（亿元）', '金额（千）', '金额（千元）',
    '金额（百万）', '金额（百万元）', '金额（十万）', '金额（十万元）',
    '金额（千万）', '金额（千万元）', '金额（万亿）', '金额（百元）', '金额（十元）',
  ]
  for (const header of unsupportedHeaders) {
    const draft = autoDraftColumnMapping(['商机ID', '商机名称', '客户', header, '阶段'], { sourceId: 'scale', sourceLabel: 'Scale' })
    assert.equal(draft.fields.amount.sourceColumn, null, `BUG-245: ${header} must not auto-map`)
    const explicit = {
      ...draft,
      fields: {
        ...draft.fields,
        amount: { ...draft.fields.amount, sourceColumn: header, status: 'mapped' as const },
      },
    }
    const run = dryRunMappingRows(explicit, [{ 商机ID: 'OPP-1', 商机名称: 'X', 客户: 'C', [header]: '10', 阶段: '商务谈判' }])
    assert.equal(run.ok, false, `BUG-245: dryRun must block ${header}`)
    assert.equal(run.unitAlert?.code, 'UNSUPPORTED_UNIT_MULTIPLIER', `BUG-245: expected UNSUPPORTED_UNIT_MULTIPLIER for ${header}`)
    assert.equal(run.unitAlert?.severity, 'block')
  }
  // Bare/CNY 元 and 万元 must remain allowed
  for (const allowed of ['金额（元）', '金额（万元）', '金额（人民币元）', '金额（CNY）', '金额（RMB）', '金额（¥）', '金额（￥）']) {
    const draft = autoDraftColumnMapping(['商机ID', '商机名称', '客户', allowed, '阶段'], { sourceId: 'ok', sourceLabel: 'CNY' })
    assert.equal(draft.fields.amount.sourceColumn, allowed, `${allowed} must still auto-map`)
  }
})

test('BUG-246: foreign currency symbols, ISO 4217 codes, and Chinese aliases are blocked in autoDraft and dryRun', () => {
  const fxHeaders = [
    '金额（$）', '金额（€）', '金额（£）', '金额（₩）', '金额（₹）', '金额（₫）', '金额（₱）', '金额（฿）', '金额（₽）',
    '金额（R$）', '金额（S$）', '金额（HK$）', '金额（A$）', '金额（C$）', '金额（NZ$）', '金额（NT$）',
    '金额（USD）', '金额（eur）', '金额（GBP）', '金额（JPY）', '金额（KRW）', '金额（HKD）', '金额（SGD）',
    '金额（AUD）', '金额（CAD）', '金额（CHF）', '金额（NZD）', '金额（TWD）', '金额（MOP）', '金额（MYR）',
    '金额（THB）', '金额（VND）', '金额（IDR）', '金额（PHP）', '金额（INR）', '金额（RUB）', '金额（BRL）',
    '金额（MXN）', '金额（ZAR）', '金额（AED）', '金额（SAR）', '金额（SEK）', '金额（NOK）', '金额（DKK）',
    '金额（PLN）', '金额（TRY）',
    '金额（美金）', '金额（美元）', '金额（欧元）', '金额（英镑）', '金额（日元）', '金额（韩元）',
    '金额（港元）', '金额（港币）', '金额（新币）', '金额（新加坡元）', '金额（澳元）', '金额（澳币）',
    '金额（加元）', '金额（瑞士法郎）', '金额（新西兰元）', '金额（纽币）', '金额（台币）', '金额（新台币）',
    '金额（澳门元）', '金额（葡币）', '金额（马币）', '金额（林吉特）', '金额（泰铢）', '金额（越南盾）',
    '金额（印尼盾）', '金额（卢比）', '金额（卢布）', '金额（巴西雷亚尔）', '金额（比索）', '金额（兰特）',
    '金额（迪拉姆）', '金额（克朗）', '金额（里拉）',
  ]
  for (const header of fxHeaders) {
    const draft = autoDraftColumnMapping(['商机ID', '商机名称', '客户', header, '阶段'], { sourceId: 'fx', sourceLabel: 'FX' })
    assert.equal(draft.fields.amount.sourceColumn, null, `BUG-246: ${header} must not auto-map`)
    const explicit = {
      ...draft,
      fields: {
        ...draft.fields,
        amount: { ...draft.fields.amount, sourceColumn: header, status: 'mapped' as const },
      },
    }
    const run = dryRunMappingRows(explicit, [{ 商机ID: 'OPP-FX', 商机名称: 'X', 客户: 'C', [header]: '100000', 阶段: '商务谈判' }])
    assert.equal(run.ok, false, `BUG-246: dryRun must block explicit foreign currency column ${header}`)
    assert.equal(run.unitAlert?.severity, 'block')
  }
})

test('BUG-293 (connector-mapping): unit=wan rejects bare 元 suffix and mid-token currency/percent symbols', () => {
  const wanDraft = autoDraftColumnMapping(['商机ID', '商机名称', '客户', '金额（万元）', '阶段'], { sourceId: 'w', sourceLabel: 'W' })
  assert.equal(wanDraft.unit, 'wan')
  const wanYuanRun = dryRunMappingRows(wanDraft, [{ 商机ID: 'OPP-1', 商机名称: 'X', 客户: 'C', '金额（万元）': '12.34元', 阶段: '商务谈判' }])
  assert.equal(wanYuanRun.ok, false, 'BUG-293: 12.34元 under unit=wan must be blocked')
  assert.equal(wanYuanRun.previewRows[0].amountCents, null)

  const transformed = applyConfirmedMappingDeterministic(wanDraft, [{ 商机ID: 'OPP-1', 商机名称: 'X', 客户: 'C', '金额（万元）': '12.34元', 阶段: '商务谈判' }])
  assert.equal(transformed.rows[0].amountCents, null)

  // Mid-token symbols must fail parsing
  const yuanDraft = autoDraftColumnMapping(['商机ID', '商机名称', '客户', '金额（元）', '阶段'], { sourceId: 'y', sourceLabel: 'Y' })
  for (const bad of ['100元200', '¥100¥200', '1%2%', '100万元']) {
    const run = dryRunMappingRows(yuanDraft, [{ 商机ID: 'OPP-1', 商机名称: 'X', 客户: 'C', '金额（元）': bad, 阶段: '商务谈判' }])
    assert.equal(run.ok, false, `BUG-293: malformed amount ${bad} under unit=yuan must be rejected`)
    assert.equal(run.previewRows[0].amountCents, null)
  }
})

test('BUG-294 (arbitrateL0Conflict): invalid updatedAt never wins lexicographically over valid ISO date', () => {
  const res = arbitrateL0Conflict({
    id: 'c-bad-date',
    dealId: 'OPP-1',
    dealName: '测试单',
    localSource: { label: '本机表格', amountCents: 100_000n, stage: '商务谈判', updatedAt: '2026-12-23' },
    remoteSource: { label: '远端', amountCents: 200_000n, stage: '商务谈判', updatedAt: 'not-a-date', verified: true },
    preference: 'prefer-newer-verified',
  })
  assert.equal(res.selectedSide, 'local', 'invalid updatedAt must not beat a valid ISO date')
  assert.equal(res.selectedAmountCents, 100_000n)

  // Valid ISO timestamp vs date-only still works
  const isoRes = arbitrateL0Conflict({
    id: 'c-iso',
    dealId: 'OPP-2',
    dealName: '测试单2',
    localSource: { label: '本机表格', amountCents: 100_000n, stage: '商务谈判', updatedAt: '2026-12-17' },
    remoteSource: { label: '远端', amountCents: 200_000n, stage: '商务谈判', updatedAt: '2026-12-17T09:30:00Z', verified: true },
    preference: 'prefer-newer-verified',
  })
  assert.equal(isoRes.selectedSide, 'remote')
})

test('BUG-297: enforceL1FetchCaps sorts by parsed/trimmed date so leading-whitespace newer doc is kept', () => {
  const capped = enforceL1FetchCaps([
    { id: 'old', oppId: 'O1', date: '2026-12-01', byteLength: 10 },
    { id: 'new_ws', oppId: 'O1', date: ' 2026-12-22', byteLength: 10 },
  ], { asOf: '2026-12-23', maxSegmentsPerDeal: 1 })
  assert.deepEqual(capped.kept.map((item) => item.id), ['new_ws'])
  assert.deepEqual(capped.dropped.map((item) => item.id), ['old'])
})


test('BUG-361: Chinese currency-name variants classify as foreign-currency and are never auto-mapped as CNY', () => {
  for (const header of [
    '金额 澳大利亚元', '金额 加拿大元', '金额 美圆', '金额 日圆', '金额 韩圆', '金额 英磅',
    '金额 第纳尔', '金额 瑞尔', '金额 基普', '金额 坚戈', '金额 德拉姆', '金额 列弗', '金额 奈拉', '金额 先令', '金额 塔卡',
    '金额 苏姆', '金额 索姆', '金额 马纳特', '金额 拉里', '金额 列伊', '金额 列克', '金额 库纳', '金额 比尔', '金额 塞地',
    '金额 宽扎', '金额 梅蒂卡尔', '金额 索尔', '金额 瓜拉尼', '金额 玻利瓦尔', '金额 基那', '金额 瓦图', '金额 塔拉', '金额 潘加', '金额 法郎',
  ]) {
    assert.equal(classifyAmountHeader(header).kind, 'foreign-currency', `must reject ${header}`)
    const draft = autoDraftColumnMapping(['项目编号', header, '客户名称'], { sourceId: 'fx-alias', sourceLabel: 'FX' })
    assert.equal(draft.fields.amount.sourceColumn, null, `must not map ${header} as amount`)
  }
  for (const allowed of ['金额（万元）', '金额（元）', '金额（人民币元）', '金额 人民币', '金额（万元人民币）', '金额 元 整', '金额 万元 整', '金额 元 含税']) {
    assert.notEqual(classifyAmountHeader(allowed).kind, 'foreign-currency', `must keep CNY form ${allowed}`)
  }
})

test('BUG-438: explicit unit conflicts and magnitude guard run before UNIT_PARSE_ERROR across dryRun, loadTable, and loadRemoteCache', async () => {
  const makeMapping = (unit: 'yuan' | 'wan', amountCol = '预估金额') => ({
    schemaVersion: 1 as const,
    sourceId: 'bug438',
    sourceLabel: 'BUG-438',
    targetTable: '销售/商机表' as const,
    unit,
    amountMultiplierToCents: unit === 'wan' ? 1_000_000 : 100,
    unmappedBehavior: 'degrade-to-unknown' as const,
    fields: {
      id: { canonicalField: 'id', canonicalLabel: '商机ID', required: true, sourceColumn: '商机ID', status: 'mapped' as const, degradeBehavior: 'degrade-to-unknown' as const },
      name: { canonicalField: 'name', canonicalLabel: '商机名称', required: true, sourceColumn: '商机名称', status: 'mapped' as const, degradeBehavior: 'degrade-to-unknown' as const },
      customer: { canonicalField: 'customer', canonicalLabel: '客户', required: true, sourceColumn: '客户', status: 'mapped' as const, degradeBehavior: 'degrade-to-unknown' as const },
      amount: { canonicalField: 'amount', canonicalLabel: '金额', required: true, sourceColumn: amountCol, status: 'mapped' as const, degradeBehavior: 'degrade-to-unknown' as const },
      stage: { canonicalField: 'stage', canonicalLabel: '阶段', required: true, sourceColumn: '阶段', status: 'mapped' as const, degradeBehavior: 'degrade-to-unknown' as const },
      budgetSeen: { canonicalField: 'budgetSeen', canonicalLabel: '已见预算口', required: false, sourceColumn: null, status: 'unmapped' as const, degradeBehavior: 'degrade-to-unknown' as const },
      decisionMakerSeen: { canonicalField: 'decisionMakerSeen', canonicalLabel: '已见决策人', required: false, sourceColumn: null, status: 'unmapped' as const, degradeBehavior: 'degrade-to-unknown' as const },
    },
    stageMap: {},
  })
  const rowsOf = (amounts: readonly string[], amountCol = '预估金额') => amounts.map((amt, i) => ({
    商机ID: `OPP-${i + 1}`,
    商机名称: `单${i + 1}`,
    客户: `客户${i + 1}`,
    [amountCol]: amt,
    阶段: '商务谈判',
  }))

  // dryRun reproducers & adjacent variants
  const yuanWanSuffix = dryRunMappingRows(makeMapping('yuan'), rowsOf(['120万', '85', '200']))
  assert.equal(yuanWanSuffix.ok, false)
  assert.equal(yuanWanSuffix.unitAlert?.code, 'UNIT_MISMATCH_10000X')

  const yuanUnparseableLead = dryRunMappingRows(makeMapping('yuan'), rowsOf(['待定', '85', '200']))
  assert.equal(yuanUnparseableLead.ok, false)
  assert.equal(yuanUnparseableLead.unitAlert?.code, 'UNIT_MISMATCH_10000X')

  const yuanExplicitHeaderWanCell = dryRunMappingRows(makeMapping('yuan', '金额（元）'), rowsOf(['120万', '1200000', '850000'], '金额（元）'))
  assert.equal(yuanExplicitHeaderWanCell.ok, false)
  assert.equal(yuanExplicitHeaderWanCell.unitAlert?.code, 'UNIT_MISMATCH_10000X')

  const wanExplicitHeaderYuanCell = dryRunMappingRows(makeMapping('wan', '金额（万元）'), rowsOf(['12.34元', '85', '200'], '金额（万元）'))
  assert.equal(wanExplicitHeaderYuanCell.ok, false)
  assert.equal(wanExplicitHeaderYuanCell.unitAlert?.code, 'UNIT_MISMATCH_10000X')

  const wanUnparseableLeadLarge = dryRunMappingRows(makeMapping('wan'), rowsOf(['待定', '1200000', '850000']))
  assert.equal(wanUnparseableLeadLarge.ok, false)
  assert.equal(wanUnparseableLeadLarge.unitAlert?.code, 'UNIT_MISMATCH_10000X')

  for (const scaleAmt of ['1.2亿', '500千', '3百万', '50k']) {
    const res = dryRunMappingRows(makeMapping('yuan'), rowsOf([scaleAmt, '85', '200']))
    assert.equal(res.ok, false, `must block unsupported scale ${scaleAmt}`)
    assert.equal(res.unitAlert?.code, 'UNSUPPORTED_UNIT_MULTIPLIER', `wrong code for ${scaleAmt}`)
  }

  for (const fxAmt of ['$120', '120USD', '120美元']) {
    const res = dryRunMappingRows(makeMapping('yuan'), rowsOf([fxAmt, '85', '200']))
    assert.equal(res.ok, false, `must block foreign currency ${fxAmt}`)
    assert.equal(res.unitAlert?.code, 'FOREIGN_CURRENCY_UNSUPPORTED', `wrong code for ${fxAmt}`)
  }

  // Negative/complementary controls
  const allUnparseable = dryRunMappingRows(makeMapping('yuan'), rowsOf(['待定', 'TBD', 'N/A']))
  assert.equal(allUnparseable.ok, false)
  assert.equal(allUnparseable.unitAlert?.code, 'UNIT_PARSE_ERROR')

  const unparseableWithNormalYuan = dryRunMappingRows(makeMapping('yuan'), rowsOf(['待定', '1200000', '850000']))
  assert.equal(unparseableWithNormalYuan.ok, false)
  assert.equal(unparseableWithNormalYuan.unitAlert?.code, 'UNIT_PARSE_ERROR')

  const normalYuan = dryRunMappingRows(makeMapping('yuan'), rowsOf(['1200000', '850000', '2000000']))
  assert.equal(normalYuan.ok, true)
  assert.equal(normalYuan.unitAlert, null)

  const normalWan = dryRunMappingRows(makeMapping('wan'), rowsOf(['120', '85', '200']))
  assert.equal(normalWan.ok, true)
  assert.equal(normalWan.unitAlert, null)

  // End-to-end loadTable and loadRemoteCache fail-closed verification
  const cases: Array<{ label: string; amounts: readonly string[]; expectBlock: boolean }> = [
    { label: 'wan-suffix-in-yuan', amounts: ['120万', '85', '200'], expectBlock: true },
    { label: 'unparseable-lead-small-yuan', amounts: ['待定', '85', '200'], expectBlock: true },
    { label: 'normal-yuan', amounts: ['1200000', '850000', '2000000'], expectBlock: false },
  ]
  for (const tc of cases) {
    const root = mkdtempSync(join(tmpdir(), `deals-bug438-${tc.label}-`))
    try {
      mkdirSync(join(root, '销售'), { recursive: true })
      mkdirSync(join(root, '缓存', 'L0'), { recursive: true })
      writeFileSync(join(root, '数据源映射.json'), JSON.stringify(makeMapping('yuan')), 'utf8')
      const csv = [
        '商机ID,商机名称,客户,预估金额,阶段,预计签约日',
        ...tc.amounts.map((amt, i) => `OPP-${i + 1},单${i + 1},客户${i + 1},${amt},商务谈判,2026-12-28`),
      ].join('\n') + '\n'
      writeFileSync(join(root, '销售', '商机表.csv'), csv, 'utf8')
      writeFileSync(join(root, '缓存', 'L0', '商机表.csv'), csv, 'utf8')

      const table = await loadTable(root, 'opportunities')
      const remote = await loadRemoteCache(root, { asOf: '2026-12-26', localOpportunities: [] })
      if (tc.expectBlock) {
        assert.equal(table.status, 'error', `${tc.label}: loadTable must fail closed`)
        assert.match(String(table.reason ?? ''), /单位守卫拦截.*10,000 倍单位错配/, `${tc.label}: loadTable reason`)
        assert.equal(remote.sources.length, 0, `${tc.label}: loadRemoteCache must block source`)
        assert.ok(
          remote.skipped.some((s) => s.reason.includes('单位守卫拦截') && s.reason.includes('10,000 倍单位错配')),
          `${tc.label}: loadRemoteCache skipped=${JSON.stringify(remote.skipped)}`,
        )
      } else {
        assert.equal(table.status, 'read', `${tc.label}: loadTable must read normal yuan`)
        assert.equal(table.rows.length, 3)
        assert.equal(remote.sources.length, 1, `${tc.label}: loadRemoteCache must accept normal yuan`)
      }
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }
})
