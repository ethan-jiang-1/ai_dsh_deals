import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import * as schemaBoundary from '../../packages/dsh-deals-butler/src/engine/schema-boundary.ts'
import * as connectorMapping from '../../packages/dsh-deals-butler/src/engine/connector-mapping.ts'
import * as dealCore from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { createSessionFusionStore } from '../../packages/dsh-deals-butler/src/client/session-fusion.ts'
import { findSessionEvidence, rememberSessionEvidence } from '../../packages/dsh-deals-butler/src/engine/session-evidence.ts'

test('schema-boundary: null-proto dicts, branded numeric/date parsers, and secret-redacted errors', () => {
  const dict = (schemaBoundary as any).createNullProtoDict()
  assert.equal(Object.getPrototypeOf(dict), null)
  ;(schemaBoundary as any).setDictEntry(dict, '__proto__', 'safe-proto')
  ;(schemaBoundary as any).setDictEntry(dict, 'constructor', 'safe-ctor')
  ;(schemaBoundary as any).setDictEntry(dict, 'toString', 'safe-str')
  assert.equal((schemaBoundary as any).getDictEntry(dict, '__proto__'), 'safe-proto')
  assert.equal((schemaBoundary as any).getDictEntry(dict, 'constructor'), 'safe-ctor')
  assert.equal((schemaBoundary as any).getDictEntry(dict, 'toString'), 'safe-str')
  assert.equal((schemaBoundary as any).hasDictEntry(dict, '__proto__'), true)
  assert.equal(({} as any).polluted, undefined)

  assert.equal((schemaBoundary as any).parseCents(12500), 12500)
  assert.equal((schemaBoundary as any).parseBps(1500), 1500)
  assert.equal((schemaBoundary as any).parseIsoDateBoundary('2026-12-23'), '2026-12-23')
  for (const bad of [1.5, Number.NaN, Number.POSITIVE_INFINITY, '100', null]) {
    assert.throws(() => (schemaBoundary as any).parseCents(bad))
    assert.throws(() => (schemaBoundary as any).parseBps(bad))
  }
  for (const badDate of ['2026-02-29', '2026-13-01', '2026-12-23T00:00:00Z', 'not-a-date', 20261223]) {
    assert.throws(() => (schemaBoundary as any).parseIsoDateBoundary(badDate))
  }
  assert.equal((schemaBoundary as any).parseStrictEnum('wan', ['wan', 'yuan'] as const, 'unit'), 'wan')
  assert.throws(() => (schemaBoundary as any).parseStrictEnum('usd', ['wan', 'yuan'] as const, 'unit'))

  const fakeSecret = ['sk', '1234567890abcdefghijklmnop'].join('-')
  const err: Error = (schemaBoundary as any).createSafeError(`auth failed for ${fakeSecret}`)
  assert.ok(!err.message.includes(fakeSecret), `secret leaked in error: ${err.message}`)
  assert.ok(err.message.includes('[REDACTED_SECRET]'))
})

test('connector-mapping: strict CNY/unit allowlist rejects exotic currencies and scales in autoDraft, dryRun, and parseMappingJson', () => {
  const validHeaders = [
    '金额',
    '金额（元）',
    '金额（万元）',
    '金额(万)',
    '金额（人民币万元）',
    '金额（CNY）',
    '金额（RMB元）',
    '预估金额（¥）',
  ]
  for (const header of validHeaders) {
    const draft = connectorMapping.autoDraftColumnMapping(['商机ID', '商机名称', '客户', header, '阶段'], { sourceId: 'v', sourceLabel: 'V' })
    assert.equal(draft.fields.amount.sourceColumn, header, `valid CNY header rejected: ${header}`)
  }

  const exoticCurrencies = [
    '金额（美刀）',
    '金额（港纸）',
    '金额（坡币）',
    '金额（BTC）',
    '金额（ETH）',
    'Amount (XAU)',
    '金额（摩洛哥迪拉姆）',
    '金额（人民币/USD）',
  ]
  for (const header of exoticCurrencies) {
    const draft = connectorMapping.autoDraftColumnMapping(['商机ID', '商机名称', '客户', header, '阶段'], { sourceId: 'fx', sourceLabel: 'FX' })
    assert.equal(draft.fields.amount.sourceColumn, null, `exotic currency auto-mapped: ${header}`)
    const explicit = {
      ...draft,
      fields: {
        ...draft.fields,
        amount: { ...draft.fields.amount, sourceColumn: header, status: 'mapped' as const },
      },
    }
    const run = connectorMapping.dryRunMappingRows(explicit, [{ 商机ID: 'OPP-1', 商机名称: 'X', 客户: 'C', [header]: '100', 阶段: '商务谈判' }])
    assert.equal(run.ok, false, `exotic currency passed dryRun: ${header}`)
    assert.equal(run.unitAlert?.code, 'FOREIGN_CURRENCY_UNSUPPORTED', `wrong code for ${header}: ${run.unitAlert?.code}`)
    const parsed = connectorMapping.parseMappingJson(connectorMapping.serializeMappingJson(explicit))
    assert.equal(parsed.ok, false, `exotic currency passed parseMappingJson: ${header}`)
  }

  const exoticScales = [
    '金额（百万元）',
    '金额（十万）',
    '金额（千）',
    'Amount (k)',
    'Amount (M)',
    '金额（亿）',
  ]
  for (const header of exoticScales) {
    const draft = connectorMapping.autoDraftColumnMapping(['商机ID', '商机名称', '客户', header, '阶段'], { sourceId: 'sc', sourceLabel: 'SC' })
    assert.equal(draft.fields.amount.sourceColumn, null, `exotic scale auto-mapped: ${header}`)
    const explicit = {
      ...draft,
      fields: {
        ...draft.fields,
        amount: { ...draft.fields.amount, sourceColumn: header, status: 'mapped' as const },
      },
    }
    const run = connectorMapping.dryRunMappingRows(explicit, [{ 商机ID: 'OPP-1', 商机名称: 'X', 客户: 'C', [header]: '10', 阶段: '商务谈判' }])
    assert.equal(run.ok, false, `exotic scale passed dryRun: ${header}`)
    assert.equal(run.unitAlert?.code, 'UNSUPPORTED_UNIT_MULTIPLIER', `wrong code for ${header}: ${run.unitAlert?.code}`)
    const parsed = connectorMapping.parseMappingJson(connectorMapping.serializeMappingJson(explicit))
    assert.equal(parsed.ok, false, `exotic scale passed parseMappingJson: ${header}`)
  }
})

test('deal-economics-core: exports DEAL_LEVER_BOUNDS, resolveCanvasLeverRange, and fail-loud finalizeDealEvaluation', () => {
  const bounds = (dealCore as any).DEAL_LEVER_BOUNDS
  assert.ok(bounds && typeof bounds === 'object')
  assert.deepEqual(bounds.timeMaterial.scaleBps, { min: 1000, max: 50000 })

  const tmRange = (dealCore as any).resolveCanvasLeverRange('time-material', 'scaleBps', { base: 10000, current: 50000 })
  assert.ok(tmRange.min <= 1000 && tmRange.max >= 50000, `tmRange must cover legal domain: ${JSON.stringify(tmRange)}`)

  const fixedFundRange = (dealCore as any).resolveCanvasLeverRange('fixed-delivery', 'fundingDays', { base: 30, current: 36500 })
  assert.ok(fixedFundRange.min <= 0 && fixedFundRange.max >= 36500)

  const baseEval: dealCore.DealEvaluationResult = {
    archetypeId: 'trade-epc',
    verdict: '能接',
    confidence: '已证实',
    isModified: false,
    revExVatCents: 1000n,
    netProfitCents: 200n,
    peakCashOutCents: 300n,
    primaryMetric: {
      unit: 'bps',
      direction: 'higher-better',
      valueBps: 2000n,
      valueTenthsMonth: null,
      floorVal: 500,
      targetVal: 1500,
      uncertainUpperBoundOnly: false,
    },
    breakdown: [
      { key: 'bomCost', amountCents: 800n, shareBps: 8000n, tone: 'brand' },
      { key: 'netProfit', amountCents: 200n, shareBps: 2000n, tone: 'success' },
    ],
    cashflow: [
      { day: 0, dayLabel: 'T+0d', kind: 'advance', deltaCents: -300n, cumulativeCents: -300n },
      { day: 30, dayLabel: 'T+30d', kind: 'close', deltaCents: 500n, cumulativeCents: 200n },
    ],
    clauses: [{ key: 'trade.arrivalAcceptance', severity: 'warn' }],
  }
  const finalized = (dealCore as any).finalizeDealEvaluation(baseEval)
  assert.equal(finalized.verdict, '有条件接', '能接 with clauses must downgrade to 有条件接')

  assert.throws(
    () => (dealCore as any).finalizeDealEvaluation({ ...baseEval, peakCashOutCents: 100n }),
    /peakCashOutCents/,
  )
  assert.throws(
    () => (dealCore as any).finalizeDealEvaluation({
      ...baseEval,
      breakdown: [{ key: 'bomCost', amountCents: 700n, shareBps: 7000n, tone: 'brand' }],
    }),
    /breakdown/,
  )
})

test('session-fusion: discriminated loadState never stalls in loading across malformed JSON, AbortError, and stale epochs', async () => {
  const store = createSessionFusionStore()
  assert.equal((store.getSnapshot() as any).loadState?.status, 'idle')

  await store.ensureLoaded(async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('bad json') } }), '/api/snapshot')
  assert.equal((store.getSnapshot() as any).loadState?.status, 'error')

  await store.forceRefresh(async () => {
    const err = new Error('aborted')
    err.name = 'AbortError'
    throw err
  }, '/api/snapshot')
  assert.notEqual((store.getSnapshot() as any).loadState?.status, 'loading')

  // Stale epoch response must not overwrite newer ready snapshot.
  let resolveOld: (val: any) => void = () => {}
  const oldReq = store.forceRefresh(() => new Promise((r) => { resolveOld = r }), '/api/snapshot')
  assert.equal((store.getSnapshot() as any).loadState?.status, 'loading')
  await Promise.resolve()
  store.setSnapshotData({ ok: true, shellMode: 'shared', generatedAt: '2026-12-23' })
  assert.equal((store.getSnapshot() as any).loadState?.status, 'ready')
  resolveOld({ ok: true, status: 200, json: async () => ({ ok: true, stale: true }) })
  await oldReq
  assert.equal((store.getSnapshot() as any).loadState?.status, 'ready')
  assert.equal((store.getSnapshot() as any).snapshot?.stale, undefined)

  // Refresh failure with existing snapshot transitions to stale (not empty error).
  await store.forceRefresh(async () => ({ ok: false, status: 503, json: async () => ({ message: 'offline' }) }), '/api/snapshot')
  assert.equal((store.getSnapshot() as any).loadState?.status, 'stale')
})

test('session-evidence: uses safe-path realpathIfExists and explicit session null-delimited canonical key', async () => {
  const src = readFileSync('packages/dsh-deals-butler/src/engine/session-evidence.ts', 'utf8')
  assert.match(src, /from ['"]\.\/safe-path\.ts['"]/, 'session-evidence must import safe-path.ts')
  assert.match(src, /session\\u0000|session\\0/, 'session-evidence must use explicit session\\0 key prefix')

  const root = mkdtempSync(join(tmpdir(), 'deals-se-key-'))
  try {
    const realData = join(root, '生意管家')
    const linkData = join(root, 'alias-data')
    mkdirSync(realData, { recursive: true })
    symlinkSync(realData, linkData)
    rememberSessionEvidence(realData, { evidenceId: 'ev_1234567890abcdef1234', kind: 'document', file: '原始资料/a.md', excerpt: 'ok', verified: true })
    assert.equal(findSessionEvidence(linkData, 'ev_1234567890abcdef1234')?.excerpt, 'ok')
    assert.equal(findSessionEvidence(join(root, 'other'), 'ev_1234567890abcdef1234'), null)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Wave 2 interrogate regressions: secret redaction, year>=1, NFKC/bracket headers, strict parseMappingJson, BigInt convergence, composite check, lever bounds, abort/empty error, null-byte bucket, export-overlay zero-echo', async () => {
  // Finding 1: AIza/gho_/ghs_/ghr_/Bearer(+/=) and shorter prefix in rawValues must not leak secrets.
  const aiza = ['AIza', 'SyA1234567890123456789012345'].join('')
  const gho = ['gho', '1234567890abcdef1234567890'].join('_')
  const ghs = ['ghs', '1234567890abcdef1234567890'].join('_')
  const ghr = ['ghr', '1234567890abcdef1234567890'].join('_')
  const bearerB64 = 'Bearer abcdefghijklmnop+qrs/tuv=SECRET999'
  for (const secret of [aiza, gho, ghs, ghr, bearerB64]) {
    const err = schemaBoundary.createSafeError(`err ${secret}`)
    assert.ok(!err.message.includes(secret), `secret leaked: ${err.message}`)
    assert.ok(!err.message.includes('SECRET999'), `bearer tail leaked: ${err.message}`)
  }
  const skFull = ['sk', '12345678_REAL_SECRET_SUFFIX_999999'].join('-')
  const skErr = schemaBoundary.createSafeError(`bad key ${skFull}`, [['sk', '12345678'].join('-')])
  assert.ok(!skErr.message.includes('REAL_SECRET_SUFFIX_999999'), `rawValues prefix clipped sk-: ${skErr.message}`)
  const jwtErr = schemaBoundary.createSafeError('Auth: Bearer eyJhbGciOiJIUzI1NiJ9.REAL_PAYLOAD.REAL_SIG', ['Bearer eyJhbGciOiJIUzI1NiJ9'])
  assert.ok(!jwtErr.message.includes('REAL_PAYLOAD') && !jwtErr.message.includes('REAL_SIG'), `rawValues prefix clipped jwt: ${jwtErr.message}`)
  const qErr = schemaBoundary.createSafeError('URL https://x.com/?token=abcREAL_REST_999', ['?token=abc'])
  assert.ok(!qErr.message.includes('REAL_REST_999'), `rawValues prefix clipped query token: ${qErr.message}`)

  // Finding 2: year 0000 must be rejected.
  assert.throws(() => schemaBoundary.parseIsoDateBoundary('0000-01-01'))

  // Finding 3: NFKC/fullwidth, alternate brackets, unbracketed/punctuated scales, zero-width obfuscation.
  const disallowedHeaders = [
    '金额ＵＳＤ', '金额ＥＵＲ', '金额ｋ', '金额Ｍ', '金额𝐔𝐒𝐃',
    '金额「美刀」', '金额「百万」', '金额《万亿》', '金额{千万}', '金额<亿>', '金额「万元/人」', '金额「万刀」',
    '金额万亿', '金额百万', '金额千万', '金额十万', '金额亿', '金额千', '金额百', '金额十',
    '金额:千', '金额.千', '金额·百万', '金额:百万',
    '金额（U\u200bSD）',
  ]
  for (const header of disallowedHeaders) {
    const kind = connectorMapping.classifyAmountHeader(header).kind
    assert.ok(kind === 'foreign-currency' || kind === 'unsupported-scale', `bypassed classifyAmountHeader(${JSON.stringify(header)}) -> ${kind}`)
  }

  // Finding 4: parseMappingJson rejects whitespace-only sourceColumn, wrong multiplier, unit contradiction, __proto__ stageMap.
  const validDraft = connectorMapping.autoDraftColumnMapping(['商机ID', '商机名称', '客户', '金额（万元）', '阶段'], { sourceId: 's', sourceLabel: 'S' })
  assert.equal(connectorMapping.parseMappingJson(JSON.stringify({
    ...validDraft,
    fields: { ...validDraft.fields, amount: { ...validDraft.fields.amount, sourceColumn: '   ' } },
  })).ok, false)
  assert.equal(connectorMapping.parseMappingJson(JSON.stringify({
    ...validDraft,
    unit: 'wan',
    amountMultiplierToCents: 100,
  })).ok, false)
  assert.equal(connectorMapping.parseMappingJson(JSON.stringify({
    ...validDraft,
    unit: 'yuan',
    amountMultiplierToCents: 100,
  })).ok, false)
  assert.equal(connectorMapping.parseMappingJson(JSON.stringify({
    ...connectorMapping.autoDraftColumnMapping(['商机ID', '商机名称', '客户', '金额（元）', '阶段'], { sourceId: 's', sourceLabel: 'S' }),
    unit: 'wan',
    amountMultiplierToCents: 1_000_000,
  })).ok, false)
  const protoStageJson = JSON.stringify(validDraft).replace('"stageMap":{', '"stageMap":{"__proto__":"EVIL",')
  assert.ok(protoStageJson.includes('"__proto__"'), 'fixture must inject __proto__')
  assert.equal(connectorMapping.parseMappingJson(protoStageJson).ok, false)

  // Finding 5: huge-loss time-material and huge milestone-mfg converge cleanly and pass finalizeDealEvaluation.
  const tmHuge = dealCore.evaluateDealEconomics({
    archetypeId: 'time-material',
    dealId: 'TM-HUGE',
    title: 'TM Huge',
    customer: 'C',
    asOf: '2026-12-23',
    unknowns: [],
    evidence: [],
    timeMaterial: {
      roles: [{ role: 'A', count: 10000, months: 120, monthlyRateCents: 1, monthlyCostCents: 100_000_000_000_000 }],
      discountBps: 9500,
      idleRateBps: 0,
      billingCycleDays: 365,
      vatRateBps: 600,
      surchargeRateBps: 1200,
      annualCapitalRateBps: 5000,
      overtimeCappedFree: false,
      floorMarginBps: 1000,
      targetMarginBps: 2000,
    },
  })
  assert.equal(tmHuge.verdict, '不能接')

  const mfgHuge = dealCore.evaluateDealEconomics({
    archetypeId: 'milestone-mfg',
    dealId: 'MFG-HUGE',
    title: 'MFG Huge',
    customer: 'C',
    asOf: '2026-12-23',
    unknowns: [],
    evidence: [],
    milestoneMfg: {
      orderQty: 100_000_000,
      unitPriceCents: 100_000_000_000_000,
      unitMaterialProcessCostCents: 100_000_000_000_000,
      scrapRateBps: 0,
      nreCostCents: 100_000_000_000_000,
      customerNreShareBps: 0,
      vatRateBps: 1300,
      surchargeRateBps: 1200,
      customerAdvanceBps: 0,
      prepayMaterialDays: 365,
      annualCapitalRateBps: 5000,
      moqBindingClause: true,
      floorMarginBps: 1000,
      targetMarginBps: 2000,
    },
  })
  assert.equal(mfgHuge.verdict, '不能接')

  // Finding 6: composite without composite summary throws fail-loud.
  assert.throws(() => dealCore.finalizeDealEvaluation({
    archetypeId: 'composite',
    verdict: '待核实',
    confidence: '缺失',
    isModified: false,
    revExVatCents: 0n,
    netProfitCents: 0n,
    peakCashOutCents: 0n,
    primaryMetric: { unit: 'bps', direction: 'higher-better', valueBps: null, valueTenthsMonth: null, floorVal: 0, targetVal: 0, uncertainUpperBoundOnly: true },
    breakdown: [],
    cashflow: [],
    clauses: [],
  }), /composite/)

  // Finding 7: resolveCanvasLeverRange covers every DEAL_LEVER_BOUNDS lever and clamps inside bounds.
  const allLevers: Array<[dealCore.DealArchetypeId, string, { min: number; max: number }, number]> = [
    ['fixed-delivery', 'advanceRatioBps', dealCore.DEAL_LEVER_BOUNDS.fixedDelivery.advanceRatioBps, 12000],
    ['fixed-delivery', 'warrantyYears', dealCore.DEAL_LEVER_BOUNDS.fixedDelivery.warrantyYears, 150],
    ['fixed-delivery', 'fundingDays', dealCore.DEAL_LEVER_BOUNDS.fixedDelivery.fundingDays, 50000],
    ['trade-epc', 'rebateRateBps', dealCore.DEAL_LEVER_BOUNDS.tradeEpc.rebateRateBps, 7000],
    ['trade-epc', 'customerPayDays', dealCore.DEAL_LEVER_BOUNDS.tradeEpc.customerPayDays, 900],
    ['trade-epc', 'supplierPayDays', dealCore.DEAL_LEVER_BOUNDS.tradeEpc.supplierPayDays, 900],
    ['recurring-saas', 'discountBps', dealCore.DEAL_LEVER_BOUNDS.recurringSaas.discountBps, 9999],
    ['recurring-saas', 'contractYears', dealCore.DEAL_LEVER_BOUNDS.recurringSaas.contractYears, 20],
    ['time-material', 'scaleBps', dealCore.DEAL_LEVER_BOUNDS.timeMaterial.scaleBps, 60000],
    ['time-material', 'discountBps', dealCore.DEAL_LEVER_BOUNDS.timeMaterial.discountBps, 9999],
    ['time-material', 'idleRateBps', dealCore.DEAL_LEVER_BOUNDS.timeMaterial.idleRateBps, 6000],
    ['time-material', 'billingCycleDays', dealCore.DEAL_LEVER_BOUNDS.timeMaterial.billingCycleDays, 500],
    ['milestone-mfg', 'scrapRateBps', dealCore.DEAL_LEVER_BOUNDS.milestoneMfg.scrapRateBps, 9999],
    ['composite', 'priceDeltaBps:p1', dealCore.DEAL_LEVER_BOUNDS.composite.priceDeltaBps, 8000],
    ['composite', 'costDeltaBps:p1', dealCore.DEAL_LEVER_BOUNDS.composite.costDeltaBps, 8000],
    ['general-fallback', 'fundingDays', dealCore.DEAL_LEVER_BOUNDS.generalFallback.fundingDays, 900],
  ]
  for (const [arch, key, bound, overCurrent] of allLevers) {
    const r = dealCore.resolveCanvasLeverRange(arch, key, { base: bound.min, current: overCurrent })
    assert.ok(r.min >= bound.min && r.max <= bound.max && r.min <= r.max, `${arch}.${key} out of bounds: ${JSON.stringify(r)} vs ${JSON.stringify(bound)}`)
    assert.ok(r.max > bound.min || bound.max === bound.min, `${arch}.${key} collapsed range: ${JSON.stringify(r)}`)
  }

  // Finding 8: empty-message error stays stale/error across AbortError.
  const storeErr = createSessionFusionStore()
  await storeErr.ensureLoaded(async () => { throw new Error('') }, '/api/snapshot')
  assert.equal(storeErr.getSnapshot().loadState.status, 'error')
  await storeErr.forceRefresh(async () => { const e = new Error('abort'); e.name = 'AbortError'; throw e }, '/api/snapshot')
  assert.equal(storeErr.getSnapshot().loadState.status, 'error')
  storeErr.setSnapshotData({ ok: true, shellMode: 'shared' })
  await storeErr.forceRefresh(async () => { throw new Error('') }, '/api/snapshot')
  assert.equal(storeErr.getSnapshot().loadState.status, 'stale')
  await storeErr.forceRefresh(async () => { const e = new Error('abort'); e.name = 'AbortError'; throw e }, '/api/snapshot')
  assert.equal(storeErr.getSnapshot().loadState.status, 'stale')

  // Finding 9: external beginSnapshotRequest + abortSnapshotRequest settles loadState; forceRefresh after setSnapshotData fetches.
  const extEpoch = storeErr.beginSnapshotRequest()
  ;(storeErr as any).abortSnapshotRequest(extEpoch)
  assert.notEqual(storeErr.getSnapshot().loadState.status, 'loading')
  let calls = 0
  let resolveSlow: (v: any) => void = () => {}
  const slow = storeErr.forceRefresh(() => { calls += 1; return new Promise((r) => { resolveSlow = r }) }, '/api/snapshot')
  await Promise.resolve()
  storeErr.setSnapshotData({ ok: true, fresh: 1 })
  let callsAfter = 0
  const fresh = storeErr.forceRefresh(async () => { callsAfter += 1; return { ok: true, status: 200, json: async () => ({ ok: true, fresh: 2 }) } }, '/api/snapshot')
  await Promise.resolve()
  await fresh
  resolveSlow({ ok: true, status: 200, json: async () => ({ ok: true, fresh: 0 }) })
  await slow
  assert.equal(calls, 1)
  assert.equal(callsAfter, 1)
  assert.equal(storeErr.getSnapshot().snapshot.fresh, 2)

  // Finding 10: session-evidence two-level Map prevents null-byte collisions.
  rememberSessionEvidence('/nonexistent-a\u0000ev_1', { evidenceId: '2', kind: 'document', file: 'x', excerpt: 'COLLIDED', verified: true })
  assert.equal(findSessionEvidence('/nonexistent-a', 'ev_1\u00002'), null)
  assert.equal(findSessionEvidence('/nonexistent-a\u0000ev_1', '2')?.excerpt, 'COLLIDED')

  // Finding 11: export-overlay never echoes AIza/gho_/unknown secret option/raw cred key.
  const rawSecretKey = 'my_raw_secret_value_xyz'
  for (const [args, forbidden] of [
    [['--mcp-http-cred', `${aiza}=`], aiza],
    [['--mcp-http-header', `${gho}=`], gho],
    [[`--${aiza}`], aiza],
    [['--mcp-http-cred', `${rawSecretKey}=`], rawSecretKey],
  ] as Array<[string[], string]>) {
    const res = spawnSync(process.execPath, ['tools/deals/export-overlay.ts', ...args], { encoding: 'utf8' })
    assert.notEqual(res.status, 0)
    assert.ok(!`${res.stdout}\n${res.stderr}`.includes(forbidden), `export-overlay leaked ${forbidden}: ${res.stderr}`)
  }
})
