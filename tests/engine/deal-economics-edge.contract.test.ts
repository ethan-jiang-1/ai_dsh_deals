import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  evaluateDealEconomics,
  type DealAnalyzeInput,
  type DealEvaluationResult,
} from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import {
  hydrateCanvasInput,
  serializeBoundedCanvasMeta,
} from '../../packages/dsh-deals-butler/src/engine/deal-canvas-core.ts'
import type { QuoteCalcInput } from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { runQuotes } from '../../packages/dsh-deals-butler/src/engine/quote.ts'
import { buildDealMustNegotiateText } from '../../packages/dsh-deals-butler/src/tools/render.ts'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'

test('BUG-164: deals_analyze_deal fixed-delivery reads the workspace 规则.json like deals_quote', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'econ-rules-ignored-'))
  try {
    const biz = join(ws, '生意管家')
    mkdirSync(join(biz, '报价'), { recursive: true })
    writeFileSync(join(biz, '规则.json'), JSON.stringify({ quote: { floorMarginBps: 5000, targetMarginBps: 6000 } }))
    writeFileSync(join(biz, '报价/报价单.csv'), [
      '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期',
      'Q-1,测试项目,客户,工程,1000000,9%,500000,0,0,0,0,0,0,0,0,30%,是,10,2026-12-20',
    ].join('\n'))
    writeFileSync(join(biz, '报价/历史项目.csv'), '项目ID,项目类型,人天数,人天单价,工期天,实际毛利率\n')

    const qr: any = await runQuotes(biz, { asOf: '2026-12-20' })
    const q = qr.quotes[0]
    const tools: any[] = []
    registerTools({
      tools: { register(t: any) { tools.push(t); return () => {} }, guard() { return () => {} } },
      workingDirectory: { async ensure() { return ws }, get() { return ws } },
    } as any, {})
    const analyze = tools.find((t) => t.name === 'deals_analyze_deal')
    const analyzed: any = await analyze.execute({
      asOf: '2026-12-20', dealId: 'Q-1', title: '测试项目', customer: '客户', archetypeId: 'fixed-delivery',
      fixedDelivery: { quoteInput: q.inputs }, unknowns: [], evidence: [],
    }, { agent: {}, callId: 'call_rules_parity', signal: new AbortController().signal })
    assert.equal(q.verdict, '不能接')
    assert.equal(analyzed.verdict, '不能接')
    assert.equal(analyzed.summary.floorVal, 5000)
    assert.equal(analyzed.summary.targetVal, 6000)
  } finally {
    rmSync(ws, { recursive: true, force: true })
  }
})

function troughOf(result: DealEvaluationResult): bigint {
  return result.cashflow.reduce((min, m) => (m.cumulativeCents < min ? m.cumulativeCents : min), 0n)
}

const FIXED_QUOTE: QuoteCalcInput = {
  quoteAmountCents: 1_000_000,
  vatRateBps: 900,
  directCostCents: 500_000,
  personDaysHundredths: 0,
  dayRateCents: 0,
  warrantyYears: 0,
  warrantyRateBps: 0,
  avgFundedCents: 0,
  annualCapitalRateBps: 0,
  fundingDays: 0,
  surchargeRateBps: 0,
  advanceRatioBps: 3000,
  scopeDefined: true,
  plannedDurationDays: 10,
}

function fixedQuote(overrides: Partial<QuoteCalcInput> = {}): QuoteCalcInput {
  return { ...FIXED_QUOTE, ...overrides }
}

function fixedInput(quoteInput: QuoteCalcInput): DealAnalyzeInput {
  return {
    archetypeId: 'fixed-delivery',
    dealId: 'EDGE-FIXED',
    title: '边界报价',
    customer: 'C',
    asOf: '2026-12-22',
    fixedDelivery: { quoteInput },
    unknowns: [],
    evidence: [],
  }
}

function evidenceDropInput(): DealAnalyzeInput {
  const roles = Array.from({ length: 70 }, (_, i) => ({
    role: `顾问${i}`, count: 1, months: 12,
    monthlyRateCents: 3_000_000 + i, monthlyCostCents: 1_800_000 + i,
  }))
  return {
    archetypeId: 'time-material',
    dealId: 'TM-EVIDENCE-DROP',
    title: 'verified evidence 被预算裁掉',
    customer: '测试客户',
    asOf: '2026-12-21',
    timeMaterial: {
      roles, scaleBps: 10000, discountBps: 0, idleRateBps: 500, billingCycleDays: 30,
      vatRateBps: 600, surchargeRateBps: 1200, annualCapitalRateBps: 600,
      overtimeCappedFree: false, floorMarginBps: 1500, targetMarginBps: 2500,
    },
    unknowns: [],
    evidence: [{
      evidenceId: 'ev_verified_1', kind: 'document', file: '原始资料/说明.md', locator: '第 1 段',
      excerpt: '原文'.repeat(50), verified: true,
    }],
  }
}

const SAAS_169 = {
  seats: 18, listAnnualPriceCents: 3_528_394, discountBps: 560, contractYears: 4, renewalLocked: true,
  onboardingFeeCents: 17_986_878, onboardingCostCents: 19_337_754, cacCents: 37_184_042,
  variableCloudOpsBps: 2958, vatRateBps: 1536, surchargeRateBps: 1215,
  billingFrequency: 'annual' as const, annualCapitalRateBps: 2039,
  maxPaybackMonthsTenths: 450, targetPaybackMonthsTenths: 291,
  floorMarginBps: 4520, targetMarginBps: 4520,
}

test('BUG-133 composite propagates locked child verdicts and must-negotiate clauses', () => {
  const saasChild = {
    id: 'saas', label: 'SaaS 子包', lockedByContract: true, archetypeId: 'recurring-saas' as const,
    recurringSaas: {
      seats: 100, listAnnualPriceCents: 1_000_000, discountBps: 0, contractYears: 3, renewalLocked: true,
      onboardingFeeCents: 0, onboardingCostCents: 80_000_000, cacCents: 20_000_000,
      variableCloudOpsBps: 1000, vatRateBps: 600, surchargeRateBps: 1200, billingFrequency: 'annual' as const,
      annualCapitalRateBps: 600, maxPaybackMonthsTenths: 120, targetPaybackMonthsTenths: 120,
      floorMarginBps: 1000, targetMarginBps: 2000,
    },
  }
  const fdChild = {
    id: 'fd', label: '交付子包', lockedByContract: true, archetypeId: 'fixed-delivery' as const,
    fixedDelivery: {
      quoteInput: fixedQuote({
        quoteAmountCents: 880_000_000, directCostCents: 100_000_000,
        personDaysHundredths: 100_000, dayRateCents: 180_000, warrantyYears: 1,
        avgFundedCents: 100_000_000, fundingDays: 30, advanceRatioBps: 5000,
        scopeDefined: false, plannedDurationDays: 150,
      }),
    },
  }
  const res = evaluateDealEconomics({
    archetypeId: 'composite', dealId: 'COMP-CHILD-VERDICT', title: '锁约子包不能接仍整体能接',
    customer: 'C', asOf: '2026-12-21', unknowns: [], evidence: [],
    composite: { floorMarginBps: 1000, targetMarginBps: 2000, subPackages: [saasChild, fdChild] },
  })
  const saasSub = res.composite!.subPackages.find((s) => s.id === 'saas')!
  const fdSub = res.composite!.subPackages.find((s) => s.id === 'fd')!
  assert.equal(saasSub.verdict, '不能接')
  assert.notEqual(res.verdict, '能接', '锁约子包不能接时 composite 顶层不得判 能接')
  assert.equal(fdSub.verdict, '有条件接')
  assert.match(buildDealMustNegotiateText(res.clauses), /范围边界/)
})

test('BUG-134 milestone-mfg revenue and surcharge use the whole-order rounding', () => {
  const mfg = (orderQty: number) => evaluateDealEconomics({
    archetypeId: 'milestone-mfg', dealId: 'MFG-EDGE', title: 'mfg', customer: 'C', asOf: '2026-12-22',
    unknowns: [], evidence: [],
    milestoneMfg: {
      orderQty, unitPriceCents: 100, unitMaterialProcessCostCents: 0, scrapRateBps: 0,
      nreCostCents: 0, customerNreShareBps: 0, vatRateBps: 1300, surchargeRateBps: 1200,
      customerAdvanceBps: 0, prepayMaterialDays: 0, annualCapitalRateBps: 0,
      moqBindingClause: true, floorMarginBps: 9860, targetMarginBps: 9860,
    },
  })
  assert.equal(mfg(1).revExVatCents, 88n)
  assert.equal(mfg(1000).revExVatCents, 88_496n)
  assert.equal(mfg(1000).verdict, '不能接')
})

test('BUG-135 peak cash covers the lowest point of its own cashflow (loss and profit controls)', () => {
  const lossQuote = fixedQuote({
    quoteAmountCents: 1000, directCostCents: 950, advanceRatioBps: 10000, plannedDurationDays: 0,
  })
  const loss = evaluateDealEconomics(fixedInput(lossQuote))
  assert.equal(loss.peakCashOutCents, 33n)
  assert.equal(loss.peakCashOutCents, -troughOf(loss))

  const profit = evaluateDealEconomics(fixedInput(fixedQuote({
    quoteAmountCents: 10_000, directCostCents: 1_000, advanceRatioBps: 0,
  })))
  assert.equal(profit.peakCashOutCents, 1_000n)
  assert.equal(profit.peakCashOutCents, -troughOf(profit))
})

test('BUG-149 canvas pruning keeps verified evidence and hydrated confidence', () => {
  const input = evidenceDropInput()
  const host = evaluateDealEconomics(input)
  const meta = serializeBoundedCanvasMeta({
    callId: 'call_edge_evidence', asOf: input.asOf, ledgerSignature: 'sig', dataDir: '/tmp/x',
    evidenceRouteCompatible: false, input, evaluated: host,
  })
  assert.ok(meta.input, 'the canonical input must survive so hydration is possible')
  assert.ok(meta.evidenceRefs.some((e) => e.verified), 'at least one verified evidence ref must survive')
  assert.equal(evaluateDealEconomics(hydrateCanvasInput(meta)).confidence, host.confidence)
})

test('BUG-150 fixed-delivery shares the quote-core zero-quote legal domain; negatives still rejected', () => {
  const zero = evaluateDealEconomics(fixedInput(fixedQuote({ quoteAmountCents: 0, directCostCents: 0 })))
  assert.equal(zero.verdict, '不能接')
  assert.equal(zero.primaryMetric.valueBps, null)
  assert.throws(
    () => evaluateDealEconomics(fixedInput(fixedQuote({ quoteAmountCents: -1 }))),
    /quoteAmountCents/,
  )
  assert.throws(
    () => evaluateDealEconomics(fixedInput(fixedQuote({ quoteAmountCents: 1_000_000_000_001 }))),
    /quoteAmountCents/,
  )
})

test('BUG-151 fixedDelivery.rules thresholds respect RULE_LIMITS; legal overrides still apply', () => {
  const quoteInput = fixedQuote({ quoteAmountCents: 1000, directCostCents: 950, advanceRatioBps: 10000 })
  const withRules = (rules: Record<string, number>) => evaluateDealEconomics({
    ...fixedInput(quoteInput),
    fixedDelivery: { quoteInput, rules },
  })
  const outOfRange = withRules({ floorMarginBps: -1000, targetMarginBps: -1000 })
  assert.equal(outOfRange.primaryMetric.floorVal, 1200)
  assert.equal(outOfRange.verdict, '不能接')
  const legal = withRules({ floorMarginBps: 0, targetMarginBps: 0 })
  assert.equal(legal.primaryMetric.floorVal, 0)
  assert.equal(legal.primaryMetric.targetVal, 0)
})

test('BUG-152 partial historyBaseline never throws; a complete baseline still triggers stress', () => {
  const quoteInput = fixedQuote({ personDaysHundredths: 120_000, dayRateCents: 180_000 })
  const partial = evaluateDealEconomics({
    ...fixedInput(quoteInput),
    fixedDelivery: { quoteInput, historyBaseline: { personDaysHundredths: 160_000 } as any },
  })
  assert.equal(partial.fixedDelivery?.historyStress ?? null, null)
  const full = evaluateDealEconomics({
    ...fixedInput(quoteInput),
    fixedDelivery: {
      quoteInput,
      historyBaseline: {
        projectType: '工程', sampleSize: 3, personDaysHundredths: 160_000,
        dayRateCents: 180_000, durationDays: 180, thresholdBps: 1500,
      },
    },
  })
  assert.equal(full.fixedDelivery?.historyStress?.triggered, true)
})

test('BUG-165 time-material peak is the real first-cycle payroll for unequal role durations', () => {
  const tm = (roles: any[], floorMarginBps: number) => evaluateDealEconomics({
    archetypeId: 'time-material', dealId: 'TM-EDGE', title: 'tm', customer: 'C',
    asOf: '2026-12-22', unknowns: [], evidence: [],
    timeMaterial: {
      roles, scaleBps: 10000, discountBps: 0, idleRateBps: 0, billingCycleDays: 90,
      vatRateBps: 600, surchargeRateBps: 1200, annualCapitalRateBps: 600,
      overtimeCappedFree: false, floorMarginBps, targetMarginBps: floorMarginBps,
    },
  } as DealAnalyzeInput)
  const unequal = tm([
    { role: 'lead', count: 1, months: 12, monthlyRateCents: 30_000_000, monthlyCostCents: 10_000_000 },
    { role: 'jr', count: 12, months: 1, monthlyRateCents: 1_000_000, monthlyCostCents: 1_000_000 },
  ], 6153)
  assert.equal(unequal.peakCashOutCents, 42_000_000n)
  assert.equal(unequal.timeMaterial?.financingCents, 621_370n)
  assert.equal(unequal.primaryMetric.valueBps, 6149n)
  assert.equal(unequal.verdict, '不能接')

  const equal = tm([
    { role: 'dev', count: 1, months: 12, monthlyRateCents: 3_000_000, monthlyCostCents: 2_000_000 },
  ], 2800)
  assert.equal(equal.peakCashOutCents, 6_000_000n)
  assert.equal(equal.timeMaterial?.financingCents, 88_767n)
  assert.equal(equal.verdict, '有条件接')
  assert.ok(equal.clauses.length > 0, 'BUG-187: time-material clauses present -> 有条件接')
})

test('BUG-166 trade-epc must-negotiate clauses downgrade 能接; clean deals stay 能接', () => {
  const trade = {
    quoteAmountCents: 100_000_000, vatRateBps: 1300, bomCostCents: 40_000_000, bomVatRateBps: 1300,
    logisticsAndInstallCents: 0, logisticsVatRateBps: 600, surchargeRateBps: 1200,
    rebateRateBps: 0, rebateLocked: true, customerAdvanceBps: 0, retentionBps: 0,
    upstreamPrepayBps: 0, supplierPayDays: 30, customerPayDays: 30, retentionExtraDays: 60,
    annualCapitalRateBps: 600, floorNetMarginBps: 1000, targetNetMarginBps: 2000,
    peakCashCapCents: 1_000_000_000,
  }
  const tradeInput = (overrides: Record<string, number>) => evaluateDealEconomics({
    archetypeId: 'trade-epc', dealId: 'TRADE-EDGE', title: 'trade', customer: 'C',
    asOf: '2026-12-22', unknowns: [], evidence: [],
    tradeEpc: { ...trade, ...overrides },
  } as DealAnalyzeInput)
  const clean = tradeInput({})
  assert.equal(clean.verdict, '能接')
  assert.equal(clean.clauses.length, 0)
  assert.equal(tradeInput({ customerPayDays: 61 }).verdict, '有条件接')
  assert.equal(tradeInput({ retentionBps: 1000 }).verdict, '有条件接')
})

test('BUG-167 composite gate is locked economics only; locked child losses still block', () => {
  const quoteInput = fixedQuote({
    quoteAmountCents: 1_000_000, directCostCents: 500_000,
    advanceRatioBps: 3000, plannedDurationDays: 10,
  })
  const make = (cost: number, lockedDirectCost = 500_000) => evaluateDealEconomics({
    archetypeId: 'composite', dealId: 'COMP-EDGE', title: 'composite', customer: 'C',
    asOf: '2026-12-22', unknowns: [], evidence: [],
    composite: {
      floorMarginBps: 1200, targetMarginBps: 1800,
      subPackages: [
        {
          id: 'locked', label: '锁约交付', lockedByContract: true, archetypeId: 'fixed-delivery',
          fixedDelivery: { quoteInput: { ...quoteInput, directCostCents: lockedDirectCost } },
        },
        {
          id: 'open', label: '未锁通用包', lockedByContract: false, archetypeId: 'general-fallback',
          generalFallback: {
            grossRevenueCents: 1_000_000, vatRateBps: 0, surchargeRateBps: 0,
            knownCosts: [{ label: '成本', amountCents: cost, verified: true }],
            knownFundingDays: 0, annualCapitalRateBps: 0,
            floorMarginBps: -10000, targetMarginBps: -10000, hasCriticalCostUnknown: false,
          },
        },
      ],
    },
  } as DealAnalyzeInput)
  assert.equal(make(1_000_000).verdict, make(1_000_001).verdict)
  assert.equal(make(1_000_000, 1_000_000).verdict, '不能接')
})

test('BUG-168 general-fallback null knownFundingDays locks 待核实; known days still evaluate', () => {
  const make = (knownFundingDays: number | null) => evaluateDealEconomics({
    archetypeId: 'general-fallback', dealId: 'GEN-EDGE', title: 'gf', customer: 'C',
    asOf: '2026-12-22', unknowns: [], evidence: [],
    generalFallback: {
      grossRevenueCents: 100_000_000, vatRateBps: 600, surchargeRateBps: 1200,
      knownCosts: [{ label: '已知成本', amountCents: 20_000_000, verified: true }],
      knownFundingDays, annualCapitalRateBps: 600,
      floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: false,
    },
  } as DealAnalyzeInput)
  const unknown = make(null)
  assert.equal(unknown.verdict, '待核实')
  assert.equal(unknown.confidence, '缺失')
  assert.equal(unknown.primaryMetric.uncertainUpperBoundOnly, true)
  assert.equal(make(0).verdict, '有条件接')
  assert.equal(make(90).verdict, '有条件接')
  assert.ok(make(0).clauses.length > 0, 'BUG-189: general-fallback clauses present -> 有条件接')
})

test('BUG-169 recurring-saas financing fixed point covers its own year-1 trough', () => {
  const input: DealAnalyzeInput = {
    archetypeId: 'recurring-saas', dealId: 'SAAS-EDGE', title: 'saas', customer: 'C',
    asOf: '2026-12-22', recurringSaas: SAAS_169, unknowns: [], evidence: [],
  }
  const res = evaluateDealEconomics(input)
  assert.equal(res.peakCashOutCents, -troughOf(res))
  assert.equal(res.primaryMetric.valueBps, 4519n)
  assert.equal(res.verdict, '不能接')
  const quarterly = evaluateDealEconomics({
    ...input,
    recurringSaas: { ...SAAS_169, billingFrequency: 'quarterly' },
  })
  assert.equal(quarterly.peakCashOutCents, -troughOf(quarterly))
})

test('BUG-247 trade-epc cashflow endpoint and peakCashOutCents include financing cost', () => {
  const res = evaluateDealEconomics({
    archetypeId: 'trade-epc', dealId: 'TRADE-247', title: '247', customer: 'C', asOf: '2026-12-23',
    unknowns: [], evidence: [],
    tradeEpc: {
      quoteAmountCents: 1_000_000, vatRateBps: 0, bomCostCents: 1_000_000, bomVatRateBps: 0,
      logisticsAndInstallCents: 0, logisticsVatRateBps: 0, surchargeRateBps: 0,
      rebateRateBps: 0, rebateLocked: true, customerAdvanceBps: 0, retentionBps: 0,
      upstreamPrepayBps: 10000, supplierPayDays: 0, customerPayDays: 365, retentionExtraDays: 60,
      annualCapitalRateBps: 1000, floorNetMarginBps: 0, targetNetMarginBps: 500, peakCashCapCents: 5_000_000,
    },
  })
  assert.equal(res.tradeEpc!.financingCents, 100_000n)
  assert.equal(res.cashflow[res.cashflow.length - 1].cumulativeCents, res.netProfitCents)
  assert.ok(res.peakCashOutCents >= -troughOf(res))
  assert.ok(res.peakCashOutCents >= -res.netProfitCents)
})

test('BUG-248 composite peak covers trade-epc financing-induced trough and negative effectiveProfit', () => {
  const trade = {
    quoteAmountCents: 10_000_000, vatRateBps: 0, bomCostCents: 100_000_000, bomVatRateBps: 0,
    logisticsAndInstallCents: 0, logisticsVatRateBps: 0, surchargeRateBps: 0,
    rebateRateBps: 0, rebateLocked: true, customerAdvanceBps: 0, retentionBps: 0,
    upstreamPrepayBps: 10000, supplierPayDays: 0, customerPayDays: 730, retentionExtraDays: 60,
    annualCapitalRateBps: 5000, floorNetMarginBps: 0, targetNetMarginBps: 500, peakCashCapCents: 500_000_000,
  }
  const res = evaluateDealEconomics({
    archetypeId: 'composite', dealId: 'COMP-248', title: '248', customer: 'C', asOf: '2026-12-23',
    unknowns: [], evidence: [],
    composite: {
      floorMarginBps: 0, targetMarginBps: 1000,
      subPackages: [
        { id: 't1', label: 't1', lockedByContract: true, archetypeId: 'trade-epc', tradeEpc: trade },
        { id: 'g1', label: 'g1', lockedByContract: true, archetypeId: 'general-fallback', generalFallback: {
          grossRevenueCents: 1_000_000, vatRateBps: 0, surchargeRateBps: 0,
          knownCosts: [{ label: '成本', amountCents: 1_000_000, verified: true }],
          knownFundingDays: 0, annualCapitalRateBps: 0, floorMarginBps: -10000, targetMarginBps: -10000, hasCriticalCostUnknown: false,
        } },
      ],
    },
  })
  assert.ok(res.peakCashOutCents >= -troughOf(res), `peakCashOut=${res.peakCashOutCents} < -trough=${-troughOf(res)}`)
  assert.ok(res.peakCashOutCents >= -res.netProfitCents, `peakCashOut=${res.peakCashOutCents} < -netProfit=${-res.netProfitCents}`)
})

test('BUG-249 trade-epc breakdown emits locked vendorRebate as negative credit offset conserving revExVat', () => {
  const res = evaluateDealEconomics({
    archetypeId: 'trade-epc', dealId: 'TRADE-249', title: '249', customer: 'C', asOf: '2026-12-23',
    unknowns: [], evidence: [],
    tradeEpc: {
      quoteAmountCents: 10_000_000, vatRateBps: 1300, bomCostCents: 7_000_000, bomVatRateBps: 1300,
      logisticsAndInstallCents: 0, logisticsVatRateBps: 600, surchargeRateBps: 1200,
      rebateRateBps: 1000, rebateLocked: true, customerAdvanceBps: 0, retentionBps: 0,
      upstreamPrepayBps: 0, supplierPayDays: 30, customerPayDays: 30, retentionExtraDays: 0,
      annualCapitalRateBps: 0, floorNetMarginBps: 0, targetNetMarginBps: 1000, peakCashCapCents: 100_000_000,
    },
  })
  const rebateItem = res.breakdown.find((b) => b.key === 'vendorRebate')!
  assert.ok(rebateItem.amountCents < 0n, `expected negative rebate offset, got ${rebateItem.amountCents}`)
  assert.equal(rebateItem.amountCents, -res.tradeEpc!.countedRebateCents)
  const sum = res.breakdown.reduce((acc, b) => acc + b.amountCents, 0n)
  assert.equal(sum, res.revExVatCents)
})

test('BUG-251 general-fallback stressReserveCents slider does not flip belowFloorEvenBeforeUnknowns or verdict from 待核实', () => {
  const input: DealAnalyzeInput = {
    archetypeId: 'general-fallback', dealId: 'GF-251', title: '251', customer: 'C', asOf: '2026-12-23',
    unknowns: [{ item: '隐性费用', reason: '未报价', needed: '补充报价', impactsEconomics: true }],
    evidence: [],
    generalFallback: {
      grossRevenueCents: 10_000_000, vatRateBps: 600, surchargeRateBps: 1200,
      knownCosts: [{ label: '基础成本', amountCents: 2_000_000, verified: true }],
      knownFundingDays: 30, annualCapitalRateBps: 600,
      floorMarginBps: 1500, targetMarginBps: 2500, hasCriticalCostUnknown: true,
    },
  }
  const base = evaluateDealEconomics(input)
  assert.equal(base.verdict, '待核实')
  assert.equal(base.generalFallback!.belowFloorEvenBeforeUnknowns, false)

  const stressed = evaluateDealEconomics(input, { stressReserveCents: 6_000_000 })
  assert.equal(stressed.generalFallback!.belowFloorEvenBeforeUnknowns, false)
  assert.equal(stressed.verdict, '待核实')
})

test('BUG-252 recurring-saas zero upfront burden with non-negative annual contribution yields paybackTenths=0n', () => {
  const res = evaluateDealEconomics({
    archetypeId: 'recurring-saas', dealId: 'SAAS-252', title: '252', customer: 'C', asOf: '2026-12-23',
    unknowns: [], evidence: [],
    recurringSaas: {
      seats: 1, listAnnualPriceCents: 1, discountBps: 0, contractYears: 1, renewalLocked: true,
      onboardingFeeCents: 20_000_000, onboardingCostCents: 1_000_000, cacCents: 1_000_000,
      variableCloudOpsBps: 1000, vatRateBps: 600, surchargeRateBps: 1200,
      billingFrequency: 'annual', annualCapitalRateBps: 0,
      maxPaybackMonthsTenths: 120, targetPaybackMonthsTenths: 60,
      floorMarginBps: 1000, targetMarginBps: 2000,
    },
  })
  assert.equal(res.recurringSaas!.upfrontBurdenCents, 0n)
  assert.equal(res.recurringSaas!.monthlyGrossContribCents, 0n)
  assert.equal(res.recurringSaas!.paybackTenths, 0n)
  assert.equal(res.verdict, '能接')
})

test('BUG-253 fixed-delivery scopeDefined=null degrades confidence from 已证实 to 推断', () => {
  const res = evaluateDealEconomics({
    archetypeId: 'fixed-delivery', dealId: 'FD-253', title: '253', customer: 'C', asOf: '2026-12-23',
    unknowns: [],
    evidence: [{ evidenceId: 'ev1', kind: 'document', file: 'a.md', locator: 'L1', excerpt: 'ok', verified: true }],
    fixedDelivery: { quoteInput: fixedQuote({ scopeDefined: null }) },
  })
  assert.equal(res.confidence, '推断')
})

test('BUG-254 milestone-mfg with unrecovered NRE returns breakEvenQty=1n, not 0n', () => {
  const res = evaluateDealEconomics({
    archetypeId: 'milestone-mfg', dealId: 'MFG-254', title: '254', customer: 'C', asOf: '2026-12-23',
    unknowns: [], evidence: [],
    milestoneMfg: {
      orderQty: 10, unitPriceCents: 100_000, unitMaterialProcessCostCents: 20_000, scrapRateBps: 0,
      nreCostCents: 10_000, customerNreShareBps: 0, vatRateBps: 0, surchargeRateBps: 0,
      customerAdvanceBps: 0, prepayMaterialDays: 0, annualCapitalRateBps: 0,
      moqBindingClause: false, floorMarginBps: 1000, targetMarginBps: 2000,
    },
  })
  assert.equal(res.milestoneMfg!.unrecoveredNreCents, 10_000n)
  assert.equal(res.milestoneMfg!.breakEvenQty, 1n)
})

test('BUG-255 trade-epc 100% customer advance with zero peak cash does not trigger backToBackTerms danger', () => {
  const res = evaluateDealEconomics({
    archetypeId: 'trade-epc', dealId: 'TRADE-255', title: '255', customer: 'C', asOf: '2026-12-23',
    unknowns: [], evidence: [],
    tradeEpc: {
      quoteAmountCents: 100_000_000, vatRateBps: 1300, bomCostCents: 40_000_000, bomVatRateBps: 1300,
      logisticsAndInstallCents: 0, logisticsVatRateBps: 600, surchargeRateBps: 1200,
      rebateRateBps: 0, rebateLocked: true, customerAdvanceBps: 10000, retentionBps: 0,
      upstreamPrepayBps: 0, supplierPayDays: 0, customerPayDays: 90, retentionExtraDays: 60,
      annualCapitalRateBps: 600, floorNetMarginBps: 1000, targetNetMarginBps: 2000,
      peakCashCapCents: 1_000_000_000,
    },
  })
  assert.equal(res.peakCashOutCents, 0n)
  assert.equal(res.clauses.some((c) => c.key === 'trade.backToBackTerms'), false)
  assert.equal(res.verdict, '能接')
})
