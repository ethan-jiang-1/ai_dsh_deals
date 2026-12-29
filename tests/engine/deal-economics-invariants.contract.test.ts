import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEAL_ARCHETYPE_IDS,
  DEAL_LEVER_BOUNDS,
  evaluateDealEconomics,
  resolveCanvasLeverRange,
  type DealAnalyzeInput,
  type DealEvaluationResult,
} from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import {
  MAX_CANVAS_META_BYTES,
  serializeBoundedCanvasMeta,
} from '../../packages/dsh-deals-butler/src/engine/deal-canvas-core.ts'
import { DEFAULT_RULES } from '../../packages/dsh-deals-butler/src/engine/rules-core.ts'

function seeded(seed = 0x20261222) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function intBetween(rand: () => number, min: number, max: number): number {
  return min + Math.floor(rand() * (max - min + 1))
}

function makeSeedInput(archetypeId: (typeof DEAL_ARCHETYPE_IDS)[number], rand: () => number): DealAnalyzeInput {
  const base = {
    archetypeId,
    dealId: `INV-${archetypeId}`,
    title: `不变量种子-${archetypeId}`,
    customer: '测试集团',
    asOf: '2026-12-22',
    unknowns: [],
    evidence: [],
  }
  switch (archetypeId) {
    case 'fixed-delivery':
      return {
        ...base,
        fixedDelivery: {
          quoteInput: {
            quoteAmountCents: intBetween(rand, 50_000_000, 900_000_000),
            vatRateBps: 900,
            directCostCents: intBetween(rand, 5_000_000, 200_000_000),
            personDaysHundredths: intBetween(rand, 5_000, 80_000),
            dayRateCents: intBetween(rand, 100_000, 250_000),
            warrantyYears: intBetween(rand, 1, 3),
            warrantyRateBps: 150,
            avgFundedCents: intBetween(rand, 10_000_000, 300_000_000),
            annualCapitalRateBps: 600,
            fundingDays: intBetween(rand, 30, 180),
            surchargeRateBps: 1200,
            advanceRatioBps: intBetween(rand, 0, 5000),
            scopeDefined: rand() > 0.5,
            plannedDurationDays: intBetween(rand, 30, 240),
          },
          rules: DEFAULT_RULES.quote,
        },
      }
    case 'trade-epc':
      return {
        ...base,
        tradeEpc: {
          quoteAmountCents: intBetween(rand, 100_000_000, 2_000_000_000),
          vatRateBps: 1300,
          bomCostCents: intBetween(rand, 50_000_000, 1_500_000_000),
          bomVatRateBps: 1300,
          logisticsAndInstallCents: intBetween(rand, 1_000_000, 50_000_000),
          logisticsVatRateBps: 600,
          surchargeRateBps: 1200,
          rebateRateBps: intBetween(rand, 0, 500),
          rebateLocked: rand() > 0.5,
          customerAdvanceBps: intBetween(rand, 0, 4000),
          retentionBps: intBetween(rand, 0, 3000),
          upstreamPrepayBps: intBetween(rand, 0, 10000),
          supplierPayDays: intBetween(rand, 0, 60),
          customerPayDays: intBetween(rand, 30, 180),
          retentionExtraDays: intBetween(rand, 0, 90),
          annualCapitalRateBps: 600,
          floorNetMarginBps: 600,
          targetNetMarginBps: 1200,
          peakCashCapCents: 1_000_000_000,
        },
      }
    case 'recurring-saas':
      return {
        ...base,
        recurringSaas: {
          seats: intBetween(rand, 20, 500),
          listAnnualPriceCents: intBetween(rand, 100_000, 800_000),
          discountBps: intBetween(rand, 0, 3000),
          contractYears: intBetween(rand, 1, 3),
          renewalLocked: rand() > 0.5,
          onboardingFeeCents: intBetween(rand, 0, 20_000_000),
          onboardingCostCents: intBetween(rand, 1_000_000, 40_000_000),
          cacCents: intBetween(rand, 1_000_000, 30_000_000),
          variableCloudOpsBps: intBetween(rand, 500, 2500),
          vatRateBps: 600,
          surchargeRateBps: 1200,
          billingFrequency: (['annual', 'quarterly', 'monthly'] as const)[intBetween(rand, 0, 2)],
          annualCapitalRateBps: 600,
          maxPaybackMonthsTenths: 120,
          targetPaybackMonthsTenths: 80,
          floorMarginBps: 2000,
          targetMarginBps: 4000,
        },
      }
    case 'time-material':
      return {
        ...base,
        timeMaterial: {
          roles: [
            { role: '架构师', count: intBetween(rand, 1, 4), months: intBetween(rand, 2, 12), monthlyRateCents: 3_600_000, monthlyCostCents: 2_300_000 },
            { role: '开发', count: intBetween(rand, 2, 8), months: intBetween(rand, 2, 12), monthlyRateCents: 2_800_000, monthlyCostCents: 1_800_000 },
          ],
          scaleBps: intBetween(rand, 5000, 20000),
          discountBps: intBetween(rand, 0, 2000),
          idleRateBps: intBetween(rand, 0, 2000),
          billingCycleDays: intBetween(rand, 15, 120),
          vatRateBps: 600,
          surchargeRateBps: 1200,
          annualCapitalRateBps: 600,
          overtimeCappedFree: rand() > 0.5,
          floorMarginBps: 2000,
          targetMarginBps: 3000,
        },
      }
    case 'milestone-mfg':
      return {
        ...base,
        milestoneMfg: {
          orderQty: intBetween(rand, 200, 5000),
          unitPriceCents: intBetween(rand, 150_000, 400_000),
          unitMaterialProcessCostCents: intBetween(rand, 60_000, 120_000),
          scrapRateBps: intBetween(rand, 0, 800),
          nreCostCents: intBetween(rand, 10_000_000, 100_000_000),
          customerNreShareBps: intBetween(rand, 0, 10000),
          vatRateBps: 1300,
          surchargeRateBps: 1200,
          customerAdvanceBps: intBetween(rand, 0, 5000),
          prepayMaterialDays: intBetween(rand, 15, 90),
          annualCapitalRateBps: 600,
          moqBindingClause: rand() > 0.5,
          floorMarginBps: 1500,
          targetMarginBps: 2400,
        },
      }
    case 'composite':
      return {
        ...base,
        composite: {
          floorMarginBps: 1200,
          targetMarginBps: 2000,
          subPackages: [
            {
              id: 'hw',
              label: '硬件子包',
              lockedByContract: true,
              archetypeId: 'trade-epc',
              tradeEpc: makeSeedInput('trade-epc', rand).tradeEpc,
            },
            {
              id: 'svc',
              label: '驻场子包',
              lockedByContract: rand() > 0.5,
              archetypeId: 'time-material',
              timeMaterial: makeSeedInput('time-material', rand).timeMaterial,
            },
          ],
        },
      }
    case 'general-fallback':
      return {
        ...base,
        generalFallback: {
          grossRevenueCents: intBetween(rand, 50_000_000, 500_000_000),
          vatRateBps: 600,
          surchargeRateBps: 1200,
          knownCosts: [{ label: '基础成本', amountCents: intBetween(rand, 5_000_000, 100_000_000), verified: true }],
          knownFundingDays: intBetween(rand, 0, 90),
          annualCapitalRateBps: 600,
          floorMarginBps: 1000,
          targetMarginBps: 2000,
          hasCriticalCostUnknown: false,
        },
      }
  }
}

test('deal-economics invariants hold across all 7 archetypes for 50+ seeded + extreme inputs', () => {
  const rand = seeded()
  const samplesPerArchetype = 8 // 8 * 7 = 56 seeded runs (+ extremes below)
  for (const archetypeId of DEAL_ARCHETYPE_IDS) {
    for (let i = 0; i < samplesPerArchetype; i += 1) {
      const input = makeSeedInput(archetypeId, rand)
      const res = evaluateDealEconomics(input)
      assert.ok(res.peakCashOutCents >= 0n, `${archetypeId}[${i}]: peakCashOutCents must be >= 0`)
      assert.ok(res.cashflow.length >= 1, `${archetypeId}[${i}]: cashflow must be non-empty`)
      assert.ok(['能接', '有条件接', '不能接', '待核实'].includes(res.verdict))

      // Cashflow endpoint reconciles with netProfitCents across all 7 archetypes (BUG-247)
      const lastCf = res.cashflow[res.cashflow.length - 1]
      assert.equal(
        lastCf.cumulativeCents,
        res.netProfitCents,
        `${archetypeId}[${i}]: cashflow[last].cumulativeCents=${lastCf.cumulativeCents} !== netProfitCents=${res.netProfitCents}`,
      )

      // peakCashOutCents covers both cashflow trough and negative netProfitCents (BUG-247 / BUG-248)
      const minCf = res.cashflow.reduce((acc, m) => (m.cumulativeCents < acc ? m.cumulativeCents : acc), 0n)
      const minRequiredPeak = minCf < 0n ? -minCf : 0n
      assert.ok(
        res.peakCashOutCents >= minRequiredPeak,
        `${archetypeId}[${i}]: peakCashOut=${res.peakCashOutCents} < -min(cf)=${minRequiredPeak}`,
      )
      const negProfit = res.netProfitCents < 0n ? -res.netProfitCents : 0n
      assert.ok(
        res.peakCashOutCents >= negProfit,
        `${archetypeId}[${i}]: peakCashOut=${res.peakCashOutCents} < -netProfit=${negProfit}`,
      )

      // Breakdown conservation across all 6 leaf archetypes (composite breakdown lists sub-package profits) (BUG-249)
      if (archetypeId !== 'composite') {
        const sumBreakdown = res.breakdown.reduce((acc, item) => acc + item.amountCents, 0n)
        assert.equal(
          sumBreakdown,
          res.revExVatCents,
          `${archetypeId}[${i}]: sum(breakdown)=${sumBreakdown} !== revExVatCents=${res.revExVatCents}`,
        )
      }

      // Price monotonicity on leaf price archetypes.
      if (archetypeId === 'fixed-delivery' && input.fixedDelivery) {
        const raised = evaluateDealEconomics({
          ...input,
          fixedDelivery: {
            ...input.fixedDelivery,
            quoteInput: {
              ...input.fixedDelivery.quoteInput,
              quoteAmountCents: Math.round(input.fixedDelivery.quoteInput.quoteAmountCents * 1.1),
            },
          },
        })
        assert.ok(raised.netProfitCents >= res.netProfitCents, `fixed-delivery[${i}]: +10% price reduced profit`)
      } else if (archetypeId === 'trade-epc' && input.tradeEpc) {
        const raised = evaluateDealEconomics({
          ...input,
          tradeEpc: { ...input.tradeEpc, quoteAmountCents: Math.round(input.tradeEpc.quoteAmountCents * 1.1) },
        })
        assert.ok(raised.netProfitCents >= res.netProfitCents, `trade-epc[${i}]: +10% price reduced profit`)
      } else if (archetypeId === 'recurring-saas' && input.recurringSaas) {
        const raised = evaluateDealEconomics({
          ...input,
          recurringSaas: { ...input.recurringSaas, listAnnualPriceCents: Math.round(input.recurringSaas.listAnnualPriceCents * 1.1) },
        })
        assert.ok(raised.netProfitCents >= res.netProfitCents, `recurring-saas[${i}]: +10% price reduced profit`)
      } else if (archetypeId === 'milestone-mfg' && input.milestoneMfg) {
        const raised = evaluateDealEconomics({
          ...input,
          milestoneMfg: { ...input.milestoneMfg, unitPriceCents: Math.round(input.milestoneMfg.unitPriceCents * 1.1) },
        })
        assert.ok(raised.netProfitCents >= res.netProfitCents, `milestone-mfg[${i}]: +10% price reduced profit`)
      }
    }
  }
})

test('composite propagates financingCents across all 6 child archetypes (BUG-250)', () => {
  const baseFixed = {
    quoteInput: {
      quoteAmountCents: 100_000_000,
      vatRateBps: 900,
      directCostCents: 30_000_000,
      personDaysHundredths: 10_000,
      dayRateCents: 150_000,
      warrantyYears: 1,
      warrantyRateBps: 150,
      avgFundedCents: 40_000_000,
      annualCapitalRateBps: 600,
      fundingDays: 180,
      surchargeRateBps: 1200,
      advanceRatioBps: 1000,
      scopeDefined: true,
      plannedDurationDays: 90,
    },
    rules: DEFAULT_RULES.quote,
  }
  const baseTrade = {
    quoteAmountCents: 100_000_000,
    vatRateBps: 1300,
    bomCostCents: 60_000_000,
    bomVatRateBps: 1300,
    logisticsAndInstallCents: 2_000_000,
    logisticsVatRateBps: 600,
    surchargeRateBps: 1200,
    rebateRateBps: 300,
    rebateLocked: true,
    customerAdvanceBps: 0,
    retentionBps: 1000,
    upstreamPrepayBps: 10000,
    supplierPayDays: 0,
    customerPayDays: 180,
    retentionExtraDays: 60,
    annualCapitalRateBps: 600,
    floorNetMarginBps: 500,
    targetNetMarginBps: 1000,
    peakCashCapCents: 500_000_000,
  }
  const baseSaas = {
    seats: 50,
    listAnnualPriceCents: 200_000,
    discountBps: 0,
    contractYears: 2,
    renewalLocked: true,
    onboardingFeeCents: 0,
    onboardingCostCents: 20_000_000,
    cacCents: 10_000_000,
    variableCloudOpsBps: 1000,
    vatRateBps: 600,
    surchargeRateBps: 1200,
    billingFrequency: 'monthly' as const,
    annualCapitalRateBps: 600,
    maxPaybackMonthsTenths: 120,
    targetPaybackMonthsTenths: 80,
    floorMarginBps: 1000,
    targetMarginBps: 2000,
  }
  const baseTm = {
    roles: [{ role: '开发', count: 2, months: 6, monthlyRateCents: 3_000_000, monthlyCostCents: 2_000_000 }],
    scaleBps: 10000,
    discountBps: 0,
    idleRateBps: 0,
    billingCycleDays: 90,
    vatRateBps: 600,
    surchargeRateBps: 1200,
    annualCapitalRateBps: 600,
    overtimeCappedFree: false,
    floorMarginBps: 1000,
    targetMarginBps: 2000,
  }
  const baseMfg = {
    orderQty: 100,
    unitPriceCents: 200_000,
    unitMaterialProcessCostCents: 100_000,
    scrapRateBps: 0,
    nreCostCents: 5_000_000,
    customerNreShareBps: 0,
    vatRateBps: 1300,
    surchargeRateBps: 1200,
    customerAdvanceBps: 0,
    prepayMaterialDays: 90,
    annualCapitalRateBps: 600,
    moqBindingClause: true,
    floorMarginBps: 1000,
    targetMarginBps: 2000,
  }
  const baseGf = {
    grossRevenueCents: 50_000_000,
    vatRateBps: 600,
    surchargeRateBps: 1200,
    knownCosts: [{ label: '基础成本', amountCents: 15_000_000, verified: true }],
    knownFundingDays: 120,
    annualCapitalRateBps: 600,
    floorMarginBps: 1000,
    targetMarginBps: 2000,
    hasCriticalCostUnknown: false,
  }

  const res = evaluateDealEconomics({
    archetypeId: 'composite',
    dealId: 'COMP-FIN-ALL6',
    title: '6子包融资传播',
    customer: '测试集团',
    asOf: '2026-12-23',
    unknowns: [],
    evidence: [],
    composite: {
      floorMarginBps: 500,
      targetMarginBps: 1500,
      subPackages: [
        { id: 'fd', label: 'fixed', lockedByContract: true, archetypeId: 'fixed-delivery', fixedDelivery: baseFixed },
        { id: 'tr', label: 'trade', lockedByContract: true, archetypeId: 'trade-epc', tradeEpc: baseTrade },
        { id: 'ss', label: 'saas', lockedByContract: true, archetypeId: 'recurring-saas', recurringSaas: baseSaas },
        { id: 'tm', label: 'tm', lockedByContract: true, archetypeId: 'time-material', timeMaterial: baseTm },
        { id: 'mf', label: 'mfg', lockedByContract: true, archetypeId: 'milestone-mfg', milestoneMfg: baseMfg },
        { id: 'gf', label: 'gf', lockedByContract: true, archetypeId: 'general-fallback', generalFallback: baseGf },
      ],
    },
  })

  for (const sub of res.composite!.subPackages) {
    assert.ok(sub.financingCents > 0n, `composite child ${sub.archetypeId} financingCents must be > 0, got ${sub.financingCents}`)
  }
  const mfgStandalone = evaluateDealEconomics({
    archetypeId: 'milestone-mfg', dealId: 'MFG', title: 'm', customer: 'c', asOf: '2026-12-23',
    milestoneMfg: baseMfg, unknowns: [], evidence: [],
  })
  const gfStandalone = evaluateDealEconomics({
    archetypeId: 'general-fallback', dealId: 'GF', title: 'g', customer: 'c', asOf: '2026-12-23',
    generalFallback: baseGf, unknowns: [], evidence: [],
  })
  const mfgSub = res.composite!.subPackages.find((s) => s.id === 'mf')!
  const gfSub = res.composite!.subPackages.find((s) => s.id === 'gf')!
  assert.equal(mfgSub.financingCents, mfgStandalone.milestoneMfg!.totalFinancingCents)
  assert.equal(gfSub.financingCents, gfStandalone.generalFallback!.financingCents)
})

test('deal-economics invariants: MOQ invariance, scaleBps clamping, anti-self-deception, and 8KB canvas meta bound', () => {
  const rand = seeded(0xabcdef)
  // 1) milestone-mfg breakEvenQty is invariant to orderQty
  const mfg = makeSeedInput('milestone-mfg', rand)
  const q1 = evaluateDealEconomics(mfg, { orderQty: 200 })
  const q2 = evaluateDealEconomics(mfg, { orderQty: 1500 })
  const q3 = evaluateDealEconomics(mfg, { orderQty: 4000 })
  assert.ok(q1.milestoneMfg!.breakEvenQty !== null && q1.milestoneMfg!.breakEvenQty > 0n)
  assert.equal(q1.milestoneMfg!.breakEvenQty, q2.milestoneMfg!.breakEvenQty)
  assert.equal(q2.milestoneMfg!.breakEvenQty, q3.milestoneMfg!.breakEvenQty)

  // 2) time-material extreme scaleBps clamps deterministically and idempotently
  const tm = makeSeedInput('time-material', rand)
  const lo1 = evaluateDealEconomics(tm, { scaleBps: 1 })
  const lo2 = evaluateDealEconomics(tm, { scaleBps: 1 })
  const hi1 = evaluateDealEconomics(tm, { scaleBps: 999999 })
  const hi2 = evaluateDealEconomics(tm, { scaleBps: 999999 })
  assert.equal(lo1.netProfitCents, lo2.netProfitCents)
  assert.equal(hi1.netProfitCents, hi2.netProfitCents)

  // 3) general-fallback critical unknown prevents green 能接 verdict
  const fb = makeSeedInput('general-fallback', rand)
  const withUnknown = evaluateDealEconomics({
    ...fb,
    generalFallback: { ...fb.generalFallback!, hasCriticalCostUnknown: true },
    unknowns: [{ item: '隐性交付成本', reason: '未报价', needed: '补充报价', impactsEconomics: true }],
  })
  assert.notEqual(withUnknown.verdict, '能接')
  assert.equal(withUnknown.verdict, '待核实')

  // 4) Adversarial oversized unknowns/strings stay <= MAX_CANVAS_META_BYTES across all 7 archetypes
  const noisyUnknowns = Array.from({ length: 50 }, (_, idx) => ({
    item: `未知项-${idx}-${'长'.repeat(60)}`,
    reason: '原因'.repeat(100),
    needed: '补充材料'.repeat(80),
  }))
  for (const archetypeId of DEAL_ARCHETYPE_IDS) {
    const input = makeSeedInput(archetypeId, seeded(0x777))
    const oversized: DealAnalyzeInput = {
      ...input,
      title: '超长标题'.repeat(200),
      unknowns: noisyUnknowns,
    }
    const evaluated = evaluateDealEconomics(oversized)
    const meta = serializeBoundedCanvasMeta({
      callId: `call_${archetypeId}`,
      asOf: oversized.asOf,
      ledgerSignature: 'inv-sig-0000',
      dataDir: '/workspace/data',
      anchorType: 'none',
      anchorId: '',
      anchorLabel: oversized.title,
      input: oversized,
      evaluated,
      evidenceRouteCompatible: false,
    })
    assert.ok(
      Buffer.byteLength(JSON.stringify(meta), 'utf8') <= MAX_CANVAS_META_BYTES,
      `${archetypeId}: canvas meta exceeded ${MAX_CANVAS_META_BYTES} bytes`,
    )
  }
})

function assertFiveAccountingAxioms(label: string, res: DealEvaluationResult): void {
  // Axiom 1: Breakdown conservation (leaf -> revExVatCents; composite -> nominalProfitCents).
  const sumBreakdown = res.breakdown.reduce((acc, item) => acc + item.amountCents, 0n)
  if (res.archetypeId === 'composite') {
    assert.ok(res.composite, `${label}: composite summary missing`)
    assert.equal(sumBreakdown, res.composite.nominalProfitCents, `${label}: composite breakdown sum mismatch`)
  } else {
    assert.equal(sumBreakdown, res.revExVatCents, `${label}: breakdown sum=${sumBreakdown} !== revExVatCents=${res.revExVatCents}`)
  }

  // Axiom 2: Cashflow cumulative step-by-step & endpoint reconciliation.
  assert.ok(res.cashflow.length >= 1, `${label}: cashflow must be non-empty`)
  let running = 0n
  let minCum = 0n
  for (const pt of res.cashflow) {
    running += pt.deltaCents
    assert.equal(pt.cumulativeCents, running, `${label}: cashflow step ${pt.dayLabel} cumulative ${pt.cumulativeCents} !== running ${running}`)
    if (pt.cumulativeCents < minCum) minCum = pt.cumulativeCents
  }
  assert.equal(running, res.netProfitCents, `${label}: cashflow end=${running} !== netProfitCents=${res.netProfitCents}`)

  // Axiom 3: Peak cash trough coverage.
  assert.ok(res.peakCashOutCents >= 0n, `${label}: peakCashOutCents negative`)
  const minPeak = minCum < 0n ? -minCum : 0n
  assert.ok(res.peakCashOutCents >= minPeak, `${label}: peakCashOutCents=${res.peakCashOutCents} < -minCum=${minPeak}`)
  const negProfit = res.netProfitCents < 0n ? -res.netProfitCents : 0n
  assert.ok(res.peakCashOutCents >= negProfit, `${label}: peakCashOutCents=${res.peakCashOutCents} < -netProfit=${negProfit}`)

  // Axiom 4: Verdict-clause consistency & anti-self-deception.
  if (res.verdict === '能接') {
    assert.equal(res.clauses.length, 0, `${label}: 能接 must have 0 clauses`)
  }
  if (res.primaryMetric.uncertainUpperBoundOnly) {
    assert.ok(res.verdict === '待核实' || res.verdict === '不能接', `${label}: uncertain upper bound leaked ${res.verdict}`)
  }
}

function makeExtremeAdversarialInput(archetypeId: (typeof DEAL_ARCHETYPE_IDS)[number], rand: () => number): DealAnalyzeInput {
  const pick = <T>(xs: readonly T[]): T => xs[intBetween(rand, 0, xs.length - 1)]
  const base = {
    archetypeId,
    dealId: `PBT-${archetypeId}`,
    title: `极值PBT-${archetypeId}`,
    customer: '极端测试客户',
    asOf: '2026-12-23',
    unknowns: [],
    evidence: [],
  }
  switch (archetypeId) {
    case 'fixed-delivery':
      return {
        ...base,
        fixedDelivery: {
          quoteInput: {
            quoteAmountCents: pick([0, 1, 50_000_000, 1_000_000_000_000]),
            vatRateBps: pick([0, 600, 1300, 5000, 10000]),
            directCostCents: pick([0, 1, 10_000_000, 1_000_000_000_000]),
            personDaysHundredths: pick([0, 1, 50_000, 10_000_000]),
            dayRateCents: pick([0, 1, 200_000, 100_000_000]),
            warrantyYears: pick([0, 1, 5, 100]),
            warrantyRateBps: pick([0, 150, 5000, 10000]),
            avgFundedCents: pick([0, 1, 100_000_000, 1_000_000_000_000]),
            annualCapitalRateBps: pick([0, 600, 5000, 10000]),
            fundingDays: pick([0, 1, 180, 36500]),
            surchargeRateBps: pick([0, 1200, 10000]),
            advanceRatioBps: pick([0, 5000, 10000]),
            scopeDefined: pick([true, false, null]),
            plannedDurationDays: pick([0, 30, 3650]),
          },
          rules: DEFAULT_RULES.quote,
        },
      }
    case 'trade-epc': {
      const adv = pick([0, 2000, 5000, 10000])
      const ret = Math.min(10000 - adv, pick([0, 1000, 5000]))
      const floorNet = pick([-10000, 600, 5000])
      const targetNet = Math.max(floorNet, pick([600, 1500, 10000]))
      return {
        ...base,
        tradeEpc: {
          quoteAmountCents: pick([1, 1000, 100_000_000, 100_000_000_000_000]),
          vatRateBps: pick([0, 1300, 5000]),
          bomCostCents: pick([0, 1, 80_000_000, 100_000_000_000_000]),
          bomVatRateBps: pick([0, 1300, 5000]),
          logisticsAndInstallCents: pick([0, 1, 5_000_000, 100_000_000_000_000]),
          logisticsVatRateBps: pick([0, 600, 5000]),
          surchargeRateBps: pick([0, 1200, 3000]),
          rebateRateBps: pick([0, 400, 5000]),
          rebateLocked: pick([true, false]),
          customerAdvanceBps: adv,
          retentionBps: ret,
          upstreamPrepayBps: pick([0, 5000, 10000]),
          supplierPayDays: pick([0, 30, 730]),
          customerPayDays: pick([0, 60, 730]),
          retentionExtraDays: pick([0, 60, 730]),
          annualCapitalRateBps: pick([0, 600, 5000]),
          floorNetMarginBps: floorNet,
          targetNetMarginBps: targetNet,
          peakCashCapCents: pick([0, 50_000_000, 100_000_000_000_000]),
        },
      }
    }
    case 'recurring-saas': {
      const targetPb = pick([1, 80, 600])
      const maxPb = Math.max(targetPb, pick([1, 120, 600]))
      const floorM = pick([-10000, 1000, 5000])
      const targetM = Math.max(floorM, pick([1000, 3000, 10000]))
      return {
        ...base,
        recurringSaas: {
          seats: pick([1, 50, 10_000_000]),
          listAnnualPriceCents: pick([1, 200_000, 100_000_000_000_000]),
          discountBps: pick([0, 2000, 9500]),
          contractYears: pick([1, 3, 10]),
          renewalLocked: pick([true, false]),
          onboardingFeeCents: pick([0, 10_000_000, 100_000_000_000_000]),
          onboardingCostCents: pick([0, 20_000_000, 100_000_000_000_000]),
          cacCents: pick([0, 10_000_000, 100_000_000_000_000]),
          variableCloudOpsBps: pick([0, 1500, 9500]),
          vatRateBps: pick([0, 600, 5000]),
          surchargeRateBps: pick([0, 1200, 3000]),
          billingFrequency: pick(['annual', 'quarterly', 'monthly'] as const),
          annualCapitalRateBps: pick([0, 600, 5000]),
          maxPaybackMonthsTenths: maxPb,
          targetPaybackMonthsTenths: targetPb,
          floorMarginBps: floorM,
          targetMarginBps: targetM,
        },
      }
    }
    case 'time-material': {
      const floorM = pick([-10000, 1000, 5000])
      const targetM = Math.max(floorM, pick([1000, 2500, 10000]))
      return {
        ...base,
        timeMaterial: {
          roles: [
            { role: 'A', count: pick([1, 5, 10000]), months: pick([1, 6, 120]), monthlyRateCents: pick([1, 3_000_000, 100_000_000_000_000]), monthlyCostCents: pick([0, 2_000_000, 100_000_000_000_000]) },
            { role: 'B', count: pick([1, 3, 500]), months: pick([1, 12, 60]), monthlyRateCents: pick([1, 2_500_000, 100_000_000]), monthlyCostCents: pick([0, 1_500_000, 100_000_000]) },
          ],
          scaleBps: pick([1000, 10000, 50000]),
          discountBps: pick([0, 1500, 9500]),
          idleRateBps: pick([0, 1000, 5000]),
          billingCycleDays: pick([0, 60, 365]),
          vatRateBps: pick([0, 600, 5000]),
          surchargeRateBps: pick([0, 1200, 3000]),
          annualCapitalRateBps: pick([0, 600, 5000]),
          overtimeCappedFree: pick([true, false]),
          floorMarginBps: floorM,
          targetMarginBps: targetM,
        },
      }
    }
    case 'milestone-mfg': {
      const floorM = pick([-10000, 1000, 5000])
      const targetM = Math.max(floorM, pick([1000, 2500, 10000]))
      return {
        ...base,
        milestoneMfg: {
          orderQty: pick([1, 100, 100_000_000]),
          unitPriceCents: pick([1, 200_000, 100_000_000_000_000]),
          unitMaterialProcessCostCents: pick([0, 100_000, 100_000_000_000_000]),
          scrapRateBps: pick([0, 500, 9500]),
          nreCostCents: pick([0, 10_000_000, 100_000_000_000_000]),
          customerNreShareBps: pick([0, 5000, 10000]),
          vatRateBps: pick([0, 1300, 5000]),
          surchargeRateBps: pick([0, 1200, 3000]),
          customerAdvanceBps: pick([0, 3000, 10000]),
          prepayMaterialDays: pick([0, 60, 365]),
          annualCapitalRateBps: pick([0, 600, 5000]),
          moqBindingClause: pick([true, false]),
          floorMarginBps: floorM,
          targetMarginBps: targetM,
        },
      }
    }
    case 'composite': {
      const floorM = pick([-10000, 1000, 3000])
      const targetM = Math.max(floorM, pick([1000, 2000, 8000]))
      return {
        ...base,
        composite: {
          floorMarginBps: floorM,
          targetMarginBps: targetM,
          subPackages: [
            {
              id: 'p1',
              label: '子包1',
              lockedByContract: pick([true, false]),
              archetypeId: 'trade-epc',
              tradeEpc: makeExtremeAdversarialInput('trade-epc', rand).tradeEpc,
            },
            {
              id: 'p2',
              label: '子包2',
              lockedByContract: pick([true, false]),
              archetypeId: 'general-fallback',
              generalFallback: makeExtremeAdversarialInput('general-fallback', rand).generalFallback,
            },
          ],
        },
      }
    }
    case 'general-fallback': {
      const crit = pick([true, false])
      const fundDays = pick([null, 0, 60, 730])
      const floorM = pick([-10000, 1000, 5000])
      const targetM = Math.max(floorM, pick([1000, 2500, 10000]))
      return {
        ...base,
        unknowns: crit ? [{ item: '隐性成本', reason: '未知', needed: '补证', impactsEconomics: true }] : [],
        generalFallback: {
          grossRevenueCents: pick([1, 100_000_000, 100_000_000_000_000]),
          vatRateBps: pick([0, 600, 5000]),
          surchargeRateBps: pick([0, 1200, 3000]),
          knownCosts: pick([
            [],
            [{ label: '已知', amountCents: 100_000_000_000_000, verified: false }],
            [{ label: '已知', amountCents: 10_000_000, verified: true }],
          ]),
          knownFundingDays: fundDays,
          annualCapitalRateBps: pick([0, 600, 5000]),
          floorMarginBps: floorM,
          targetMarginBps: targetM,
          hasCriticalCostUnknown: crit,
        },
      }
    }
  }
}

test('extreme boundary & adversarial PBT across all 7 archetypes (5 universal accounting axioms)', () => {
  const rand = seeded(0x20261223)
  for (const archetypeId of DEAL_ARCHETYPE_IDS) {
    for (let i = 0; i < 25; i += 1) {
      const input = makeExtremeAdversarialInput(archetypeId, rand)
      const res1 = evaluateDealEconomics(input)
      const res2 = evaluateDealEconomics(input)
      // Axiom 5a: Idempotence
      assert.deepEqual(res1, res2, `${archetypeId}[${i}]: non-deterministic evaluation`)
      assertFiveAccountingAxioms(`${archetypeId}[${i}]`, res1)

      // Axiom 5b: Lever monotonicity checks on key levers
      if (archetypeId === 'trade-epc' && input.tradeEpc) {
        const t = input.tradeEpc
        // When midReceipt < netVat + surcharge, deferring customerPayDays also defers net tax outflow,
        // which can legitimately reduce financing cost; check monotonicity whenever midReceipt covers taxes.
        const outVat = (BigInt(t.quoteAmountCents) - (BigInt(t.quoteAmountCents) * 10000n) / BigInt(10000 + t.vatRateBps))
        const bomInVat = (BigInt(t.bomCostCents) - (BigInt(t.bomCostCents) * 10000n) / BigInt(10000 + t.bomVatRateBps))
        const logInVat = (BigInt(t.logisticsAndInstallCents) - (BigInt(t.logisticsAndInstallCents) * 10000n) / BigInt(10000 + (t.logisticsVatRateBps ?? 600)))
        const netVat = outVat > (bomInVat + logInVat) ? outVat - (bomInVat + logInVat) : 0n
        const surcharge = (netVat * BigInt(t.surchargeRateBps)) / 10000n
        const midReceipt = (BigInt(t.quoteAmountCents) * BigInt(10000 - t.customerAdvanceBps - t.retentionBps)) / 10000n
        const worse = evaluateDealEconomics({
          ...input,
          tradeEpc: { ...t, customerPayDays: Math.min(730, t.customerPayDays + 60) },
        })
        assertFiveAccountingAxioms(`trade-epc-worse[${i}]`, worse)
        if (midReceipt >= netVat + surcharge) {
          assert.ok(worse.netProfitCents <= res1.netProfitCents, `trade-epc[${i}]: longer customerPayDays increased profit`)
        }
      } else if (archetypeId === 'time-material' && input.timeMaterial) {
        const worse = evaluateDealEconomics({
          ...input,
          timeMaterial: { ...input.timeMaterial, idleRateBps: Math.min(5000, input.timeMaterial.idleRateBps + 500) },
        })
        assertFiveAccountingAxioms(`tm-worse[${i}]`, worse)
        assert.ok(worse.netProfitCents <= res1.netProfitCents, `time-material[${i}]: higher idleRateBps increased profit`)
      } else if (archetypeId === 'milestone-mfg' && input.milestoneMfg) {
        const worse = evaluateDealEconomics({
          ...input,
          milestoneMfg: { ...input.milestoneMfg, scrapRateBps: Math.min(9500, input.milestoneMfg.scrapRateBps + 500) },
        })
        assertFiveAccountingAxioms(`mfg-worse[${i}]`, worse)
        assert.ok(worse.netProfitCents <= res1.netProfitCents, `milestone-mfg[${i}]: higher scrapRateBps increased profit`)
      } else if (archetypeId === 'recurring-saas' && input.recurringSaas) {
        const s = input.recurringSaas
        const netContribPer10k = 10000 - s.variableCloudOpsBps - Math.ceil((s.vatRateBps * s.surchargeRateBps) / 10000)
        const worse = evaluateDealEconomics({
          ...input,
          recurringSaas: { ...s, discountBps: Math.min(9500, s.discountBps + 500) },
        })
        assertFiveAccountingAxioms(`saas-worse[${i}]`, worse)
        if (netContribPer10k > 0) {
          assert.ok(worse.netProfitCents <= res1.netProfitCents, `recurring-saas[${i}]: higher discountBps increased profit (${res1.netProfitCents} -> ${worse.netProfitCents}) input=${JSON.stringify(s)}`)
        }
      } else if (archetypeId === 'general-fallback' && input.generalFallback) {
        const stress = evaluateDealEconomics(input, { stressReserveCents: 10_000_000 })
        assertFiveAccountingAxioms(`gf-stress[${i}]`, stress)
        assert.ok(stress.netProfitCents <= res1.netProfitCents, `general-fallback[${i}]: stress reserve raised profit`)
      }
    }
  }

  // Verify resolveCanvasLeverRange stays within DEAL_LEVER_BOUNDS for extreme out-of-range hints.
  const boundsCheck = resolveCanvasLeverRange('time-material', 'scaleBps', { base: 10000, current: 999999 })
  assert.ok(boundsCheck.min >= DEAL_LEVER_BOUNDS.timeMaterial.scaleBps.min && boundsCheck.max <= DEAL_LEVER_BOUNDS.timeMaterial.scaleBps.max)
})
