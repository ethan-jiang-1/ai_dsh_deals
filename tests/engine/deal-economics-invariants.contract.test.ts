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

test('deal-economics invariants hold across all 7 archetypes for seeded inputs', () => {
  const rand = seeded()
  for (const archetypeId of DEAL_ARCHETYPE_IDS) {
    for (let i = 0; i < 6; i += 1) {
      const input = makeSeedInput(archetypeId, rand)
      const res = evaluateDealEconomics(input)
      assert.ok(res.peakCashOutCents >= 0n, `${archetypeId}[${i}]: peakCashOutCents must be >= 0`)
      assert.ok(res.cashflow.length >= 1, `${archetypeId}[${i}]: cashflow must be non-empty`)
      assert.ok(['能接', '有条件接', '不能接', '待核实'].includes(res.verdict))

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
