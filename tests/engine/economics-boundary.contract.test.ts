import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { KERNEL_ALERT_DEFAULTS, evaluateDealEconomics } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { runOverview } from '../../packages/dsh-deals-butler/src/engine/overview.ts'
import { renderOverview } from '../../packages/dsh-deals-butler/src/tools/render.ts'

const common = { dealId: 'D', title: 't', customer: 'c', asOf: '2026-12-22', unknowns: [], evidence: [] } as any

test('BUG-185: time-material equal-duration peakCashOut caps at total contract payroll', () => {
  const input: any = {
    archetypeId: 'time-material', dealId: 'TM-1', title: '1 个月驻场', customer: 'C', asOf: '2026-12-22',
    unknowns: [], evidence: [],
    timeMaterial: {
      roles: [{ role: 'dev', count: 1, months: 1, monthlyRateCents: 1_000_000, monthlyCostCents: 600_000 }],
      scaleBps: 10000, discountBps: 0, idleRateBps: 0, billingCycleDays: 365,
      vatRateBps: 600, surchargeRateBps: 1200, annualCapitalRateBps: 600,
      overtimeCappedFree: false, floorMarginBps: 1000, targetMarginBps: 1000,
    },
  }
  const r = evaluateDealEconomics(input)
  assert.equal(r.peakCashOutCents, 600_000n)
  assert.equal(r.timeMaterial!.financingCents, 36_000n)
  assert.equal(r.primaryMetric.valueBps, 3186n)
  assert.equal(r.verdict, '有条件接', 'clauses present -> 有条件接 (BUG-187)')
  const nonUniform = evaluateDealEconomics({
    ...input,
    timeMaterial: {
      ...input.timeMaterial,
      roles: [...input.timeMaterial.roles, { role: 'zero', count: 1, months: 2, monthlyRateCents: 1, monthlyCostCents: 0 }],
    },
  })
  assert.equal(r.peakCashOutCents, nonUniform.peakCashOutCents)
  assert.equal(r.timeMaterial!.financingCents, nonUniform.timeMaterial!.financingCents)
})

const saasInput: any = {
  ...common, archetypeId: 'recurring-saas',
  recurringSaas: {
    seats: 100, listAnnualPriceCents: 1_000_000, discountBps: 2500, contractYears: 1, renewalLocked: false,
    onboardingFeeCents: 0, onboardingCostCents: 0, cacCents: 0, variableCloudOpsBps: 1000,
    vatRateBps: 600, surchargeRateBps: 1200, billingFrequency: 'annual', annualCapitalRateBps: 600,
    maxPaybackMonthsTenths: 600, targetPaybackMonthsTenths: 600, floorMarginBps: 1000, targetMarginBps: 2000,
  },
}
test('BUG-186: recurring-saas downgrades 能接 to 有条件接 when clauses exist', () => {
  const r = evaluateDealEconomics(saasInput)
  assert.ok(r.clauses.length > 0)
  assert.equal(r.verdict, '有条件接')
})

const tmInput: any = {
  ...common, archetypeId: 'time-material',
  timeMaterial: {
    roles: [{ role: 'dev', count: 1, months: 12, monthlyRateCents: 3_000_000, monthlyCostCents: 2_000_000 }],
    scaleBps: 10000, discountBps: 0, idleRateBps: 0, billingCycleDays: 30,
    vatRateBps: 600, surchargeRateBps: 1200, annualCapitalRateBps: 600,
    overtimeCappedFree: false, floorMarginBps: 1000, targetMarginBps: 2000,
  },
}
test('BUG-187: time-material downgrades 能接 to 有条件接 when clauses exist', () => {
  const r = evaluateDealEconomics(tmInput)
  assert.ok(r.clauses.length > 0)
  assert.equal(r.verdict, '有条件接')
})

const mfgInput: any = {
  ...common, archetypeId: 'milestone-mfg',
  milestoneMfg: {
    orderQty: 1000, unitPriceCents: 500_000, unitMaterialProcessCostCents: 100_000,
    scrapRateBps: 500, nreCostCents: 0, customerNreShareBps: 0, vatRateBps: 1300,
    surchargeRateBps: 1200, customerAdvanceBps: 0, prepayMaterialDays: 0,
    annualCapitalRateBps: 0, moqBindingClause: true, floorMarginBps: 1000, targetMarginBps: 2000,
  },
}
test('BUG-188: milestone-mfg downgrades 能接 to 有条件接 when clauses exist', () => {
  const r = evaluateDealEconomics(mfgInput)
  assert.ok(r.clauses.length > 0)
  assert.equal(r.verdict, '有条件接')
})

const gfInput: any = {
  ...common, archetypeId: 'general-fallback',
  generalFallback: {
    grossRevenueCents: 100_000_000, vatRateBps: 600, surchargeRateBps: 1200,
    knownCosts: [{ label: 'c', amountCents: 20_000_000, verified: true }],
    knownFundingDays: 0, annualCapitalRateBps: 0, floorMarginBps: 1000,
    targetMarginBps: 2000, hasCriticalCostUnknown: false,
  },
}
test('BUG-189: general-fallback downgrades 能接 to 有条件接 when clauses exist', () => {
  const r = evaluateDealEconomics(gfInput)
  assert.ok(r.clauses.length > 0)
  assert.equal(r.verdict, '有条件接')
})

const quoteForComposite = { quoteAmountCents: 1_000_000, vatRateBps: 900, directCostCents: 500_000, personDaysHundredths: 0, dayRateCents: 0, warrantyYears: 0, warrantyRateBps: 0, avgFundedCents: 0, annualCapitalRateBps: 0, fundingDays: 0, surchargeRateBps: 0, advanceRatioBps: 3000, scopeDefined: true, plannedDurationDays: 10 }
const compositeInput: any = {
  ...common, archetypeId: 'composite',
  composite: {
    floorMarginBps: 1000, targetMarginBps: 2000,
    subPackages: [
      { id: 'a', label: 'a', lockedByContract: true, archetypeId: 'fixed-delivery', fixedDelivery: { quoteInput: quoteForComposite } },
      { id: 'b', label: 'b', lockedByContract: true, archetypeId: 'fixed-delivery', fixedDelivery: { quoteInput: quoteForComposite } },
    ],
  },
}
test('BUG-190: composite downgrades 能接 to 有条件接 when clauses exist', () => {
  const r = evaluateDealEconomics(compositeInput)
  assert.ok(r.clauses.length > 0)
  assert.equal(r.verdict, '有条件接')
})

const gfFundingNull: any = {
  ...common, archetypeId: 'general-fallback',
  generalFallback: {
    grossRevenueCents: 100_000_000, vatRateBps: 600, surchargeRateBps: 1200,
    knownCosts: [{ label: '已知成本', amountCents: 20_000_000, verified: true }],
    knownFundingDays: null, annualCapitalRateBps: 600, floorMarginBps: 1000,
    targetMarginBps: 2000, hasCriticalCostUnknown: false,
  },
}
test('BUG-191: general-fallback knownFundingDays=null stays 待核实 after fundingDays lever patch', () => {
  const base = evaluateDealEconomics(gfFundingNull)
  assert.equal(base.verdict, '待核实')
  const patched = evaluateDealEconomics(gfFundingNull, { fundingDays: 0 })
  assert.equal(patched.verdict, '待核实')
  assert.equal(patched.confidence, '缺失')
  assert.equal(patched.primaryMetric.uncertainUpperBoundOnly, true)
})

test('BUG-192: weekOverWeek reports stage change even when new stage is outside rules', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-weekly-stage-'))
  try {
    mkdirSync(join(root, '销售'), { recursive: true })
    mkdirSync(join(root, '快照'), { recursive: true })
    writeFileSync(join(root, '销售/目标.csv'), '季度,目标金额\n2026Q4,1000000\n')
    writeFileSync(join(root, '销售/合同.csv'), '合同ID,签约日,合同金额\n')
    writeFileSync(join(root, '销售/商机表.csv'),
      '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\n'
      + 'OPP-1,测试单,甲,5000,已暂停,2026-12-30,是,是\n')
    writeFileSync(join(root, '快照/2026-12-10.json'), JSON.stringify({
      format: 1, capturedAt: '2026-12-10',
      opportunities: { 'OPP-1': { amountCents: 500000, stage: '商务谈判' } },
    }))
    const r: any = await runOverview(root, { asOf: '2026-12-17' })
    const changes = r.weekOverWeek.changes
    assert.ok(Array.isArray(changes) && changes.length > 0, '阶段 商务谈判→已暂停 必须进入 weekOverWeek.changes')
    assert.equal(changes[0].fromStage, '商务谈判')
    assert.equal(changes[0].toStage, '已暂停')
    assert.ok(!renderOverview(r).includes('金额和阶段都没有变化'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-193: recurring-saas multi-year negative contribution peakCashOut covers full-term trough', () => {
  const input: any = {
    archetypeId: 'recurring-saas', dealId: 'SAAS-1', title: '2 年锁约高云成本', customer: 'C',
    asOf: '2026-12-22', unknowns: [], evidence: [],
    recurringSaas: {
      seats: 10, listAnnualPriceCents: 100_000, discountBps: 0, contractYears: 2, renewalLocked: true,
      onboardingFeeCents: 0, onboardingCostCents: 0, cacCents: 0, variableCloudOpsBps: 9500,
      vatRateBps: 5000, surchargeRateBps: 3000, billingFrequency: 'annual', annualCapitalRateBps: 600,
      maxPaybackMonthsTenths: 600, targetPaybackMonthsTenths: 600,
      floorMarginBps: -10000, targetMarginBps: -10000,
    },
  }
  const r = evaluateDealEconomics(input)
  const minCum = r.cashflow.reduce((a, m) => (m.cumulativeCents < a ? m.cumulativeCents : a), 0n)
  assert.equal(r.peakCashOutCents, -minCum)
})

test('BUG-194: composite with unlocked sub-packages keeps peakCashOut and cashflow on locked basis', () => {
  const input: any = {
    archetypeId: 'composite', dealId: 'C-1', title: 't', customer: 'C', asOf: '2026-12-22',
    unknowns: [], evidence: [],
    composite: {
      floorMarginBps: 1000, targetMarginBps: 2000,
      subPackages: [
        { id: 'locked', label: '锁约交付', lockedByContract: true, archetypeId: 'fixed-delivery', fixedDelivery: { quoteInput: quoteForComposite } },
        {
          id: 'open', label: '未锁通用包', lockedByContract: false, archetypeId: 'general-fallback',
          generalFallback: {
            grossRevenueCents: 100_000_000, vatRateBps: 0, surchargeRateBps: 0,
            knownCosts: [{ label: '成本', amountCents: 50_000_000, verified: true }],
            knownFundingDays: 0, annualCapitalRateBps: 0, floorMarginBps: 1000,
            targetMarginBps: 2000, hasCriticalCostUnknown: false,
          },
        },
      ],
    },
  }
  const r = evaluateDealEconomics(input)
  const minCum = r.cashflow.reduce((a, m) => (m.cumulativeCents < a ? m.cumulativeCents : a), 0n)
  assert.equal(r.peakCashOutCents, -minCum)
  assert.equal(r.peakCashOutCents, 200_000n)
})

test('BUG-208: milestone-mfg breakdown uses whole-order surcharge so sum equals revExVat', () => {
  const r = evaluateDealEconomics({
    archetypeId: 'milestone-mfg', dealId: 'MFG-208', title: 'mfg', customer: 'C', asOf: '2026-12-22',
    unknowns: [], evidence: [],
    milestoneMfg: {
      orderQty: 2, unitPriceCents: 100, unitMaterialProcessCostCents: 0, scrapRateBps: 0,
      nreCostCents: 0, customerNreShareBps: 0, vatRateBps: 1300, surchargeRateBps: 1200,
      customerAdvanceBps: 0, prepayMaterialDays: 0, annualCapitalRateBps: 0,
      moqBindingClause: true, floorMarginBps: 0, targetMarginBps: 0,
    },
  })
  const sum = r.breakdown.reduce((acc, item) => acc + item.amountCents, 0n)
  assert.equal(sum, r.revExVatCents)
})

test('Wave 2 teeth: trade-epc, recurring-saas, time-material, milestone-mfg equalities and composite anti-laundering', () => {
  const meta = { dealId: 'T-TEETH', title: 'teeth', customer: 'C', asOf: '2026-12-22', unknowns: [], evidence: [] }

  // 1) trade-epc floor net margin equality
  const tradeBase = {
    quoteAmountCents: 10_000_000, vatRateBps: 0, bomCostCents: 8_000_000, bomVatRateBps: 0,
    logisticsAndInstallCents: 0, surchargeRateBps: 0, rebateRateBps: 0, rebateLocked: true,
    customerAdvanceBps: 10_000, retentionBps: 0, upstreamPrepayBps: 0, supplierPayDays: 0,
    customerPayDays: 0, annualCapitalRateBps: 0, floorNetMarginBps: 2000, targetNetMarginBps: 2000,
    peakCashCapCents: 10_000_000,
  }
  const tradeEq = evaluateDealEconomics({ ...meta, archetypeId: 'trade-epc', tradeEpc: tradeBase })
  assert.equal(tradeEq.primaryMetric.valueBps, 2000n)
  assert.equal(tradeEq.verdict, '能接', 'netMarginBps === floorNetMarginBps must stay 能接')
  const tradeBelow = evaluateDealEconomics({ ...meta, archetypeId: 'trade-epc', tradeEpc: { ...tradeBase, floorNetMarginBps: 2001, targetNetMarginBps: 2001 } })
  assert.equal(tradeBelow.verdict, '不能接')

  // 2) all 4 alert threshold equalities (=== alert -> not triggered; alert + 1 -> triggered)
  const trapBase = { ...tradeBase, customerAdvanceBps: 0, upstreamPrepayBps: 10_000, peakCashCapCents: 20_000_000 }
  const trapEq = evaluateDealEconomics({
    ...meta, archetypeId: 'trade-epc',
    tradeEpc: { ...trapBase, customerPayDays: KERNEL_ALERT_DEFAULTS.cashTrapAlertDays },
  })
  assert.equal(trapEq.clauses.some((c) => c.key === 'trade.backToBackTerms'), false, 'cashTrapDays === alert must not trigger')
  const trapOver = evaluateDealEconomics({
    ...meta, archetypeId: 'trade-epc',
    tradeEpc: { ...trapBase, customerPayDays: KERNEL_ALERT_DEFAULTS.cashTrapAlertDays + 1 },
  })
  assert.equal(trapOver.clauses.some((c) => c.key === 'trade.backToBackTerms'), true, 'cashTrapDays === alert + 1 must trigger')

  // 3) recurring-saas max payback equality + floor margin equality + discount alert equality
  const saasBase = {
    seats: 12, listAnnualPriceCents: 1_000_000, discountBps: 0, contractYears: 2, renewalLocked: true,
    onboardingFeeCents: 0, onboardingCostCents: 0, cacCents: 12_000_000, variableCloudOpsBps: 0,
    vatRateBps: 0, surchargeRateBps: 0, billingFrequency: 'annual' as const, annualCapitalRateBps: 0,
    maxPaybackMonthsTenths: 120, targetPaybackMonthsTenths: 120, floorMarginBps: 0, targetMarginBps: 0,
  }
  const saasEq = evaluateDealEconomics({ ...meta, archetypeId: 'recurring-saas', recurringSaas: saasBase })
  assert.equal(saasEq.recurringSaas?.paybackTenths, 120n)
  assert.equal(saasEq.verdict, '有条件接', 'paybackTenths === maxPaybackMonthsTenths must NOT flip to 不能接 (onboardingFee keeps 有条件接)')
  const saasOver = evaluateDealEconomics({
    ...meta, archetypeId: 'recurring-saas',
    recurringSaas: { ...saasBase, maxPaybackMonthsTenths: 119, targetPaybackMonthsTenths: 119 },
  })
  assert.equal(saasOver.verdict, '不能接')
  const saasFloorEq = evaluateDealEconomics({
    ...meta, archetypeId: 'recurring-saas',
    recurringSaas: { ...saasBase, floorMarginBps: 5000, targetMarginBps: 5000 },
  })
  assert.equal(saasFloorEq.verdict, '有条件接', 'SaaS lockedMarginBps === floorMarginBps must NOT flip to 不能接')
  const saasFloorOver = evaluateDealEconomics({
    ...meta, archetypeId: 'recurring-saas',
    recurringSaas: { ...saasBase, floorMarginBps: 5001, targetMarginBps: 5001 },
  })
  assert.equal(saasFloorOver.verdict, '不能接')
  const saasDiscEq = evaluateDealEconomics({
    ...meta, archetypeId: 'recurring-saas',
    recurringSaas: { ...saasBase, cacCents: 0, discountBps: KERNEL_ALERT_DEFAULTS.discountAlertBps },
  })
  assert.equal(saasDiscEq.clauses.some((c) => c.key === 'saas.discountCap'), false)
  const saasDiscOver = evaluateDealEconomics({
    ...meta, archetypeId: 'recurring-saas',
    recurringSaas: { ...saasBase, cacCents: 0, discountBps: KERNEL_ALERT_DEFAULTS.discountAlertBps + 1 },
  })
  assert.equal(saasDiscOver.clauses.some((c) => c.key === 'saas.discountCap'), true)

  // time-material billing alert equality
  const tmBase = {
    roles: [{ role: 'dev', count: 1, months: 6, monthlyRateCents: 2_000_000, monthlyCostCents: 1_000_000 }],
    scaleBps: 10_000, discountBps: 0, idleRateBps: 0, billingCycleDays: KERNEL_ALERT_DEFAULTS.billingAlertDays,
    vatRateBps: 0, surchargeRateBps: 0, annualCapitalRateBps: 0, overtimeCappedFree: false,
    floorMarginBps: 0, targetMarginBps: 0,
  }
  const tmEq = evaluateDealEconomics({ ...meta, archetypeId: 'time-material', timeMaterial: tmBase })
  assert.equal(tmEq.clauses.find((c) => c.key === 'tm.monthlyTimesheet')?.severity, 'warn')
  const tmOver = evaluateDealEconomics({
    ...meta, archetypeId: 'time-material',
    timeMaterial: { ...tmBase, billingCycleDays: KERNEL_ALERT_DEFAULTS.billingAlertDays + 1 },
  })
  assert.equal(tmOver.clauses.find((c) => c.key === 'tm.monthlyTimesheet')?.severity, 'danger')

  // 4) milestone-mfg break-even qty equality + scrap alert equality
  const mfgBase = {
    orderQty: 10, unitPriceCents: 200_000, unitMaterialProcessCostCents: 100_000, scrapRateBps: 0,
    nreCostCents: 1_000_000, customerNreShareBps: 0, vatRateBps: 0, surchargeRateBps: 0,
    customerAdvanceBps: 10_000, prepayMaterialDays: 0, annualCapitalRateBps: 0,
    moqBindingClause: true, floorMarginBps: 0, targetMarginBps: 0,
  }
  const mfgEq = evaluateDealEconomics({ ...meta, archetypeId: 'milestone-mfg', milestoneMfg: mfgBase })
  assert.equal(mfgEq.milestoneMfg?.breakEvenQty, 10n)
  assert.equal(mfgEq.verdict, '有条件接', 'orderQty === breakEvenQty must NOT flip to 不能接 (unrecoveredNre keeps 有条件接)')
  const mfgBelow = evaluateDealEconomics({ ...meta, archetypeId: 'milestone-mfg', milestoneMfg: { ...mfgBase, orderQty: 9 } })
  assert.equal(mfgBelow.verdict, '不能接')
  const mfgScrapEq = evaluateDealEconomics({
    ...meta, archetypeId: 'milestone-mfg',
    milestoneMfg: { ...mfgBase, orderQty: 100, scrapRateBps: KERNEL_ALERT_DEFAULTS.scrapAlertBps },
  })
  assert.equal(mfgScrapEq.clauses.some((c) => c.key === 'mfg.yieldStandard'), false)
  const mfgScrapOver = evaluateDealEconomics({
    ...meta, archetypeId: 'milestone-mfg',
    milestoneMfg: { ...mfgBase, orderQty: 100, scrapRateBps: KERNEL_ALERT_DEFAULTS.scrapAlertBps + 1 },
  })
  assert.equal(mfgScrapOver.clauses.some((c) => c.key === 'mfg.yieldStandard'), true)

  // 5) composite locked child that is profitable yet 不能接 must NOT launder into 能接 when slaBoundary is disabled
  const compRes = evaluateDealEconomics({
    ...meta,
    archetypeId: 'composite',
    composite: {
      floorMarginBps: 1000,
      targetMarginBps: 2000,
      subPackages: [
        {
          id: 'ok-trade',
          label: '盈利贸易包',
          lockedByContract: true,
          archetypeId: 'trade-epc',
          tradeEpc: { ...tradeBase, quoteAmountCents: 100_000_000, bomCostCents: 20_000_000, peakCashCapCents: 100_000_000 },
        },
        {
          id: 'bad-saas',
          label: '盈利但回本超限SaaS包',
          lockedByContract: true,
          archetypeId: 'recurring-saas',
          recurringSaas: { ...saasBase, contractYears: 3, maxPaybackMonthsTenths: 100, targetPaybackMonthsTenths: 100 },
        },
      ],
    },
  }, {}, { disabledClauseIds: ['composite.slaBoundary', 'saas.onboardingFee'] })
  const subA = compRes.composite?.subPackages.find((s) => s.id === 'ok-trade')
  const subB = compRes.composite?.subPackages.find((s) => s.id === 'bad-saas')
  assert.equal(subA?.verdict, '能接')
  assert.equal(subB?.verdict, '不能接')
  assert.equal((subB?.profitCents ?? 0n) > 0n, true, 'subB must be profitable so lockedHasLossLeader does not mask lockedCannotAccept')
  assert.equal(compRes.clauses.length, 0, 'composite.slaBoundary disabled so verdict depends on lockedCannotAccept')
  assert.equal(compRes.verdict, '有条件接', 'locked 不能接 child must prevent composite from laundering into 能接')
})
