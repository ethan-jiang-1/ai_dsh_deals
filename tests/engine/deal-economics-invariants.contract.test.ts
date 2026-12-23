import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEAL_ARCHETYPE_IDS,
  evaluateDealEconomics,
  type DealAnalyzeInput,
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
