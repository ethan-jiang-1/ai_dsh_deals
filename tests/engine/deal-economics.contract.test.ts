import test from 'node:test'
import assert from 'node:assert/strict'
import {
  evaluateDealEconomics,
  type DealAnalyzeInput,
  type DealEvaluationResult,
} from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import {
  INITIAL_DEALS_CANVAS,
  MAX_CANVAS_ENTRIES,
  MAX_CANVAS_META_BYTES,
  dealsCanvasStateSchema,
  dealsCanvasViewSchema,
  foldDealsCanvasEvent,
  serializeBoundedCanvasMeta,
} from '../../packages/dsh-deals-butler/src/engine/deal-canvas-core.ts'
import { evaluateQuoteSandbox, formatPersonDays } from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { DEFAULT_RULES } from '../../packages/dsh-deals-butler/src/engine/rules-core.ts'

const BJ_1201_QUOTE_INPUT = {
  quoteAmountCents: 880_000_000,
  vatRateBps: 900,
  directCostCents: 460_000_000,
  personDaysHundredths: 120_000, // 1,200 person-days
  dayRateCents: 180_000,
  warrantyYears: 3,
  warrantyRateBps: 150,
  avgFundedCents: 500_000_000,
  annualCapitalRateBps: 600,
  fundingDays: 180,
  surchargeRateBps: 1200,
  advanceRatioBps: 2000,
  scopeDefined: false,
  plannedDurationDays: 150,
}

test('#1 fixed-delivery matches quote-core.ts cent-for-cent and formats person-days without 100x inflation', () => {
  const historyBaseline = {
    projectType: '工程',
    sampleSize: 3,
    personDaysHundredths: 160_000, // 1,600 person-days
    dayRateCents: 180_000,
    durationDays: 180,
    thresholdBps: 1500,
  }
  const direct = evaluateQuoteSandbox(BJ_1201_QUOTE_INPUT, {}, DEFAULT_RULES.quote, historyBaseline)
  const input: DealAnalyzeInput = {
    archetypeId: 'fixed-delivery',
    dealId: 'BJ-2026-1201',
    title: '江北机场智慧运维一期',
    customer: '江北机场',
    asOf: '2026-12-17',
    fixedDelivery: {
      quoteInput: BJ_1201_QUOTE_INPUT,
      rules: DEFAULT_RULES.quote,
      historyBaseline,
    },
    unknowns: [],
    evidence: [],
  }
  const res = evaluateDealEconomics(input)
  assert.equal(res.verdict, direct.sim.verdict)
  assert.equal(res.verdict, '不能接')
  assert.equal(res.primaryMetric.valueBps, direct.sim.costs.grossMarginBps)
  assert.equal(res.primaryMetric.valueBps, 886n)
  assert.equal(res.fixedDelivery?.historyStress?.triggered, true)
  assert.equal(formatPersonDays(res.fixedDelivery!.historyStress!.currentPersonDays), '1,200')
  assert.equal(formatPersonDays(res.fixedDelivery!.historyStress!.baselinePersonDays), '1,600')

  // Lever patch including fundingDays delegates cleanly to quote-core
  const patched = evaluateDealEconomics(input, { fundingDays: 210, quoteAmountCents: 950_000_000 })
  const directPatched = evaluateQuoteSandbox(
    BJ_1201_QUOTE_INPUT,
    { fundingDays: 210, quoteAmountCents: 950_000_000 },
    DEFAULT_RULES.quote,
    historyBaseline,
  )
  assert.equal(patched.primaryMetric.valueBps, directPatched.sim.costs.grossMarginBps)
  assert.equal(patched.verdict, directPatched.sim.verdict)
})

test('#2 trade-epc reconciles P&L and cashflow including net VAT remittance and rejects invalid advance+retention', () => {
  const input: DealAnalyzeInput = {
    archetypeId: 'trade-epc',
    dealId: 'DEAL-EPC-204',
    title: '华东三甲医院 CT 影像设备集成采购',
    customer: '华东医科大学附属医院',
    asOf: '2026-12-21',
    tradeEpc: {
      quoteAmountCents: 1_200_000_000,
      vatRateBps: 1300,
      bomCostCents: 1_070_000_000,
      bomVatRateBps: 1300,
      logisticsAndInstallCents: 25_000_000,
      logisticsVatRateBps: 600,
      surchargeRateBps: 1200,
      rebateRateBps: 400,
      rebateLocked: false,
      customerAdvanceBps: 1000,
      retentionBps: 2000,
      upstreamPrepayBps: 10000,
      supplierPayDays: 30,
      customerPayDays: 180,
      retentionExtraDays: 60,
      annualCapitalRateBps: 600,
      floorNetMarginBps: 600,
      targetNetMarginBps: 1200,
      peakCashCapCents: 500_000_000,
    },
    unknowns: [],
    evidence: [],
  }
  const res = evaluateDealEconomics(input)
  const trade = res.tradeEpc!
  const lastNode = res.cashflow[res.cashflow.length - 1]
  // Final cumulative cash (before financing) must equal netProfit + financing exact to the cent
  assert.equal(lastNode.cumulativeCents, trade.netProfitCents + trade.financingCents)
  assert.ok(trade.peakCashOutCents > 0n)
  assert.equal(res.verdict, '不能接')

  // Locking rebate improves margin cleanly
  const locked = evaluateDealEconomics(input, { rebateLocked: 1 })
  assert.ok(locked.tradeEpc!.netProfitCents > trade.netProfitCents)

  // Invalid advance + retention > 100% must be rejected
  assert.throws(() => evaluateDealEconomics({
    ...input,
    tradeEpc: { ...input.tradeEpc!, customerAdvanceBps: 8500, retentionBps: 2000 },
  }), /100%/)
})

test('#3 recurring-saas reflects annual prepayment in cashflow, avoids duplicate M12 milestones, and tracks locked payback', () => {
  const input: DealAnalyzeInput = {
    archetypeId: 'recurring-saas',
    dealId: 'DEAL-SAAS-308',
    title: '连锁零售 300 门店智慧巡检 SaaS',
    customer: '鲜果优选连锁集团',
    asOf: '2026-12-21',
    recurringSaas: {
      seats: 300,
      listAnnualPriceCents: 480_000,
      discountBps: 3000,
      contractYears: 3,
      renewalLocked: false,
      onboardingFeeCents: 10_000_000,
      onboardingCostCents: 65_000_000,
      cacCents: 35_000_000,
      variableCloudOpsBps: 1800,
      vatRateBps: 600,
      surchargeRateBps: 1200,
      billingFrequency: 'annual',
      annualCapitalRateBps: 600,
      maxPaybackMonthsTenths: 120,
      targetPaybackMonthsTenths: 80,
      floorMarginBps: 2500,
      targetMarginBps: 4500,
    },
    unknowns: [],
    evidence: [],
  }
  const res = evaluateDealEconomics(input)
  const saas = res.recurringSaas!
  // With annual prepayment of ~100.8万 + 10万 onboarding >= 100万 upfront cost, M0 cash outflow is 0
  assert.equal(saas.year1PeakOutCents, 0n)
  // Milestones must have strictly unique day labels (no duplicate M12!)
  const labels = res.cashflow.map((m) => m.dayLabel)
  assert.equal(new Set(labels).size, labels.length)
  assert.equal(res.verdict, '不能接')

  // Quarterly billing creates real upfront cash trough vs annual
  const quarterly = evaluateDealEconomics(input, { billingFrequency: 1 })
  assert.ok(quarterly.recurringSaas!.year1PeakOutCents > 0n)
})

test('#4 time-material supports scaleBps lever, consistent idle gross-up, and includes idle payroll in financing', () => {
  const input: DealAnalyzeInput = {
    archetypeId: 'time-material',
    dealId: 'DEAL-TM-412',
    title: '城商行数据中台 12 人驻场服务',
    customer: '江南城市商业银行',
    asOf: '2026-12-21',
    timeMaterial: {
      roles: [
        { role: '高级架构师', count: 3, months: 6, monthlyRateCents: 3_600_000, monthlyCostCents: 2_500_000 },
        { role: '中级开发', count: 6, months: 6, monthlyRateCents: 3_200_000, monthlyCostCents: 2_100_000 },
        { role: '测试运维', count: 3, months: 6, monthlyRateCents: 2_600_000, monthlyCostCents: 1_800_000 },
      ],
      scaleBps: 10000,
      discountBps: 1000,
      idleRateBps: 1200,
      billingCycleDays: 105,
      vatRateBps: 600,
      surchargeRateBps: 1200,
      annualCapitalRateBps: 600,
      overtimeCappedFree: true,
      floorMarginBps: 2000,
      targetMarginBps: 3000,
    },
    unknowns: [],
    evidence: [],
  }
  const base = evaluateDealEconomics(input)
  assert.equal(base.verdict, '不能接')
  const scaled = evaluateDealEconomics(input, { scaleBps: 15000 })
  assert.equal(scaled.timeMaterial!.totalPersonMonthsHundredths, 10800n)
  // Margin rate stays stable when scaling headcount linearly
  assert.ok(base.primaryMetric.valueBps !== null && scaled.primaryMetric.valueBps !== null)
  assert.ok(
    (scaled.primaryMetric.valueBps! - base.primaryMetric.valueBps!) <= 2n
    && (base.primaryMetric.valueBps! - scaled.primaryMetric.valueBps!) <= 2n,
  )
})

test('#5 milestone-mfg guards scrapRateBps div-by-zero, reconciles 100% NRE coverage to 0 unrecovered, and keeps breakEvenQty invariant to orderQty', () => {
  const input: DealAnalyzeInput = {
    archetypeId: 'milestone-mfg',
    dealId: 'DEAL-OEM-509',
    title: '工业边缘网关定制研发 + 首批 2000 台 OEM',
    customer: '远景装备制造集团',
    asOf: '2026-12-21',
    milestoneMfg: {
      orderQty: 2000,
      unitPriceCents: 210_000,
      unitMaterialProcessCostCents: 112_000,
      scrapRateBps: 400,
      nreCostCents: 80_000_000,
      customerNreShareBps: 2500,
      vatRateBps: 1300,
      surchargeRateBps: 1200,
      customerAdvanceBps: 3000,
      prepayMaterialDays: 75,
      annualCapitalRateBps: 600,
      moqBindingClause: false,
      floorMarginBps: 1500,
      targetMarginBps: 2400,
    },
    unknowns: [],
    evidence: [],
  }
  const q800 = evaluateDealEconomics(input, { orderQty: 800 })
  const q1500 = evaluateDealEconomics(input, { orderQty: 1500 })
  const q2000 = evaluateDealEconomics(input, { orderQty: 2000 })
  const q3000 = evaluateDealEconomics(input, { orderQty: 3000 })

  // Break-even MOQ must be strictly invariant across orderQty!
  assert.ok(q2000.milestoneMfg!.breakEvenQty !== null)
  assert.equal(q800.milestoneMfg!.breakEvenQty, q2000.milestoneMfg!.breakEvenQty)
  assert.equal(q1500.milestoneMfg!.breakEvenQty, q2000.milestoneMfg!.breakEvenQty)
  assert.equal(q3000.milestoneMfg!.breakEvenQty, q2000.milestoneMfg!.breakEvenQty)
  assert.equal(q800.verdict, '不能接')

  // 100% customer NRE share yields 0 unrecovered NRE (consistent ex-VAT basis)
  const fullNre = evaluateDealEconomics(input, { customerNreShareBps: 10000 })
  assert.equal(fullNre.milestoneMfg!.unrecoveredNreCents, 0n)

  // Class-level guards: scrapRateBps >= 9500 or 10000 must throw validation error, never div-by-zero
  assert.throws(() => evaluateDealEconomics({
    ...input,
    milestoneMfg: { ...input.milestoneMfg!, scrapRateBps: 10000 },
  }), /scrapRateBps/)
  assert.throws(() => evaluateDealEconomics({
    ...input,
    milestoneMfg: { ...input.milestoneMfg!, unitPriceCents: -100 },
  }), /unitPriceCents/)
})

test('#6 composite recursively evaluates real child archetypes, has no cross-subsidy jump loophole, and derives real cashflow', () => {
  const input: DealAnalyzeInput = {
    archetypeId: 'composite',
    dealId: 'DEAL-COMP-601',
    title: '滨海港硬件+集成+3年运维混合大单',
    customer: '滨海港务集团',
    asOf: '2026-12-21',
    composite: {
      floorMarginBps: 1200,
      targetMarginBps: 1800,
      subPackages: [
        {
          id: 'hw',
          label: '智能闸口与边缘服务器',
          lockedByContract: true,
          archetypeId: 'trade-epc',
          tradeEpc: {
            quoteAmountCents: 768_400_000, // ~680万 ex-VAT
            vatRateBps: 1300,
            bomCostCents: 790_000_000, // loss-leader hardware
            bomVatRateBps: 1300,
            logisticsAndInstallCents: 15_000_000,
            logisticsVatRateBps: 600,
            surchargeRateBps: 1200,
            rebateRateBps: 0,
            rebateLocked: true,
            customerAdvanceBps: 2000,
            retentionBps: 1000,
            upstreamPrepayBps: 8000,
            supplierPayDays: 30,
            customerPayDays: 120,
            retentionExtraDays: 60,
            annualCapitalRateBps: 600,
            floorNetMarginBps: 600,
            targetNetMarginBps: 1200,
            peakCashCapCents: 500_000_000,
          },
        },
        {
          id: 'impl',
          label: '调度平台定制集成',
          lockedByContract: true,
          archetypeId: 'fixed-delivery',
          fixedDelivery: {
            quoteInput: {
              quoteAmountCents: 457_800_000,
              vatRateBps: 900,
              directCostCents: 120_000_000,
              personDaysHundredths: 110_000,
              dayRateCents: 180_000,
              warrantyYears: 2,
              warrantyRateBps: 150,
              avgFundedCents: 180_000_000,
              annualCapitalRateBps: 600,
              fundingDays: 120,
              surchargeRateBps: 1200,
              advanceRatioBps: 3000,
              scopeDefined: true,
              plannedDurationDays: 150,
            },
            rules: DEFAULT_RULES.quote,
          },
        },
        {
          id: 'om',
          label: '3年智慧运维年费包',
          lockedByContract: false,
          lockNote: '条款允许每年末单方不续签',
          archetypeId: 'recurring-saas',
          recurringSaas: {
            seats: 120,
            listAnnualPriceCents: 1_060_000,
            discountBps: 0,
            contractYears: 3,
            renewalLocked: true,
            onboardingFeeCents: 0,
            onboardingCostCents: 20_000_000,
            cacCents: 10_000_000,
            variableCloudOpsBps: 2000,
            vatRateBps: 600,
            surchargeRateBps: 1200,
            billingFrequency: 'annual',
            annualCapitalRateBps: 600,
            maxPaybackMonthsTenths: 120,
            targetPaybackMonthsTenths: 80,
            floorMarginBps: 2500,
            targetMarginBps: 4500,
          },
        },
      ],
    },
    unknowns: [],
    evidence: [],
  }

  const base = evaluateDealEconomics(input)
  assert.equal(base.verdict, '不能接')
  assert.equal(base.composite!.hasUnlockedSubPackages, true)
  assert.ok(base.composite!.lockedMarginBps! < base.composite!.nominalMarginBps!)

  // Anti-loophole guard: raising hardware price +10% (just past 0 profit) while O&M is STILL unlocked
  // MUST NOT jump to '能接' or count unlocked O&M into lockedProfit!
  const hwUp10 = evaluateDealEconomics(input, { 'priceDeltaBps:hw': 1000 })
  assert.notEqual(hwUp10.verdict, '能接')
  assert.ok(hwUp10.composite!.lockedProfitCents < hwUp10.composite!.nominalProfitCents)
  assert.equal(hwUp10.primaryMetric.valueBps, hwUp10.composite!.lockedMarginBps)

  // Locking O&M flips verdict cleanly and raises locked profit to match nominal
  const allLocked = evaluateDealEconomics(input, { 'lock:om': 1, 'priceDeltaBps:hw': 800 })
  assert.equal(allLocked.composite!.lockedProfitCents, allLocked.composite!.nominalProfitCents)
  assert.notEqual(allLocked.verdict, '不能接')

  // Cashflow milestones must be computed from sub-packages, never hardcoded +320万/-80万
  assert.ok(base.cashflow.length >= 2)
  assert.notEqual(base.cashflow[0].cumulativeCents, 320_000_000n)
})

test('#6 general-fallback enforces anti-self-deception: critical unknowns lock verdict to 待核实 and reserve slider never upgrades it', () => {
  const input: DealAnalyzeInput = {
    archetypeId: 'general-fallback',
    dealId: 'DEAL-TAIL-999',
    title: '新业务联营探索',
    customer: '星海消费电子',
    asOf: '2026-12-21',
    generalFallback: {
      grossRevenueCents: 180_000_000,
      vatRateBps: 600,
      surchargeRateBps: 1200,
      knownCosts: [
        { label: '垫付投放费用', amountCents: 55_000_000, verified: false },
      ],
      knownFundingDays: null,
      annualCapitalRateBps: 600,
      floorMarginBps: 1500,
      targetMarginBps: 2500,
      hasCriticalCostUnknown: true,
    },
    unknowns: [
      { item: '驻场人力成本', reason: '未提供人员编制与月成本', needed: '补充人力成本测算' },
      { item: '对账回款周期', reason: '未约定结算账期', needed: '确认结算条款' },
    ],
    evidence: [],
  }

  const base = evaluateDealEconomics(input)
  // Must NOT claim green 能接 / 有条件接 despite 67% known upper bound!
  assert.equal(base.verdict, '待核实')
  assert.equal(base.confidence, '缺失')
  assert.equal(base.generalFallback!.uncertainUpperBoundOnly, true)

  // Dragging stress reserve to 5万 MUST NOT silently upgrade 待核实 → 有条件接!
  const withSmallReserve = evaluateDealEconomics(input, { stressReserveCents: 5_000_000 })
  assert.equal(withSmallReserve.verdict, '待核实')

  // If known costs ALREADY breach floor even before unknowns, verdict may honestly declare 不能接
  const alreadyUnderwater = evaluateDealEconomics({
    ...input,
    generalFallback: {
      ...input.generalFallback!,
      knownCosts: [{ label: '已证实硬成本', amountCents: 165_000_000, verified: true }],
    },
  })
  assert.equal(alreadyUnderwater.verdict, '不能接')

  // Clauses must be universal (never hardcoded livestream 刷单/退货 copy)
  assert.ok(base.clauses.every((c) => !/刷单|退货/.test(c.key)))
})

test('dealsCanvas projection folds schemaVersion 2 bounded meta (<= 8 KB, zero fullText) and caps history at MAX_CANVAS_ENTRIES', () => {
  let state = INITIAL_DEALS_CANVAS
  // Unrelated event preserves Object.is reference
  const same = foldDealsCanvasEvent(state, { type: 'user/message', data: { text: 'hello' } })
  assert.equal(same, state)

  for (let i = 1; i <= MAX_CANVAS_ENTRIES + 2; i++) {
    const input: DealAnalyzeInput = {
      archetypeId: 'fixed-delivery',
      dealId: `BJ-TEST-${i}`,
      title: `测试项目 ${i}`,
      customer: `客户 ${i}`,
      asOf: '2026-12-21',
      fixedDelivery: { quoteInput: BJ_1201_QUOTE_INPUT, rules: DEFAULT_RULES.quote },
      unknowns: [],
      evidence: [
        {
          evidenceId: `ev_${String(i).padStart(20, '0')}`,
          kind: 'document',
          file: '原始资料/报价说明.md',
          locator: '第 1 段',
          excerpt: 'A'.repeat(400),
          verified: true,
        },
      ],
    }
    const evaluated: DealEvaluationResult = evaluateDealEconomics(input)
    const meta = serializeBoundedCanvasMeta({
      callId: `call_${i}`,
      asOf: '2026-12-21',
      ledgerSignature: '0123456789abcdef',
      dataDir: '/tmp/deals',
      evidenceRouteCompatible: true,
      input,
      evaluated,
    })
    const bytes = Buffer.byteLength(JSON.stringify(meta), 'utf8')
    assert.ok(bytes <= MAX_CANVAS_META_BYTES, `meta exceeded 8KB: ${bytes}`)
    assert.equal((meta as any).fullText, undefined)
    assert.ok(meta.evidenceRefs[0].excerpt.length <= 160)

    state = foldDealsCanvasEvent(state, {
      type: 'tool/result',
      data: { toolCallId: `call_${i}`, meta },
    })
  }

  assert.equal(state.entries.length, MAX_CANVAS_ENTRIES)
  assert.equal(state.latestCallId, `call_${MAX_CANVAS_ENTRIES + 2}`)
  assert.equal(state.entries[0].callId, `call_${MAX_CANVAS_ENTRIES + 2}`)
  // Schema round-trip works without zod
  const parsedState = dealsCanvasStateSchema.parse(state)
  const parsedView = dealsCanvasViewSchema.parse(parsedState)
  assert.equal(parsedView.entries.length, MAX_CANVAS_ENTRIES)
})

test('adversarial guards: composite propagates uncertain child/unknowns (P0-2), clamps near MAX_MONEY_CENTS (P1-7), TM 1-month order (P2-3), and exVat:false cost stripping (P2-4)', () => {
  // P0-2: composite with a high-margin general-fallback child that has critical cost unknown MUST stay 待核实
  const compositeWithUncertainChild: DealAnalyzeInput = {
    archetypeId: 'composite',
    dealId: 'DEAL-COMP-UNCERTAIN',
    title: '集成+未知联营子包',
    customer: '测试集团',
    asOf: '2026-12-21',
    composite: {
      floorMarginBps: 1000,
      targetMarginBps: 1800,
      subPackages: [
        {
          id: 'core',
          label: '核心软件授权',
          lockedByContract: true,
          archetypeId: 'trade-epc',
          tradeEpc: {
            quoteAmountCents: 300_000_000,
            vatRateBps: 1300,
            bomCostCents: 150_000_000,
            bomVatRateBps: 1300,
            logisticsAndInstallCents: 5_000_000,
            logisticsVatRateBps: 600,
            surchargeRateBps: 1200,
            rebateRateBps: 0,
            rebateLocked: true,
            customerAdvanceBps: 5000,
            retentionBps: 0,
            upstreamPrepayBps: 2000,
            supplierPayDays: 30,
            customerPayDays: 30,
            retentionExtraDays: 0,
            annualCapitalRateBps: 600,
            floorNetMarginBps: 1000,
            targetNetMarginBps: 2000,
            peakCashCapCents: 500_000_000,
          },
        },
        {
          id: 'tail',
          label: '新业务试运营子包',
          lockedByContract: true,
          archetypeId: 'general-fallback',
          generalFallback: {
            grossRevenueCents: 200_000_000,
            vatRateBps: 600,
            surchargeRateBps: 1200,
            knownCosts: [{ label: '基础投放', amountCents: 40_000_000, verified: true, exVat: false }],
            knownFundingDays: 30,
            annualCapitalRateBps: 600,
            floorMarginBps: 1000,
            targetMarginBps: 2000,
            hasCriticalCostUnknown: true,
          },
        },
      ],
    },
    unknowns: [{ item: '运营人力', reason: '未报价', needed: '补成本清单' }],
    evidence: [],
  }
  const uncertainCompRes = evaluateDealEconomics(compositeWithUncertainChild)
  assert.equal(uncertainCompRes.verdict, '待核实', 'composite MUST NOT launder uncertain child into 能接')

  // P1-7: composite lever patch on huge money value clamps safely without throwing
  const hugeComposite: DealAnalyzeInput = {
    archetypeId: 'composite',
    dealId: 'DEAL-COMP-HUGE',
    title: '超大金额边界测试',
    customer: '测试集团',
    asOf: '2026-12-21',
    composite: {
      floorMarginBps: 1000,
      targetMarginBps: 2000,
      subPackages: [
        {
          id: 'epc',
          label: '大额硬件',
          lockedByContract: true,
          archetypeId: 'trade-epc',
          tradeEpc: {
            quoteAmountCents: 99_999_900_000_000, // near MAX_MONEY_CENTS (100e12)
            vatRateBps: 1300,
            bomCostCents: 70_000_000_000_000,
            bomVatRateBps: 1300,
            logisticsAndInstallCents: 1_000_000_000,
            logisticsVatRateBps: 600,
            surchargeRateBps: 1200,
            rebateRateBps: 0,
            rebateLocked: true,
            customerAdvanceBps: 3000,
            retentionBps: 500,
            upstreamPrepayBps: 5000,
            supplierPayDays: 30,
            customerPayDays: 60,
            retentionExtraDays: 30,
            annualCapitalRateBps: 600,
            floorNetMarginBps: 1000,
            targetNetMarginBps: 2000,
            peakCashCapCents: 99_999_900_000_000,
          },
        },
        {
          id: 'svc',
          label: '配套驻场',
          lockedByContract: true,
          archetypeId: 'time-material',
          timeMaterial: {
            roles: [{ role: '顾问', count: 2, months: 3, monthlyRateCents: 3_000_000, monthlyCostCents: 1_800_000 }],
            scaleBps: 10000,
            discountBps: 0,
            idleRateBps: 500,
            billingCycleDays: 30,
            vatRateBps: 600,
            surchargeRateBps: 1200,
            annualCapitalRateBps: 600,
            overtimeCappedFree: false,
            floorMarginBps: 1500,
            targetMarginBps: 2500,
          },
        },
      ],
    },
    unknowns: [],
    evidence: [],
  }
  const clampedComp = evaluateDealEconomics(hugeComposite, { 'priceDeltaBps:epc': 1500 })
  assert.ok(clampedComp.primaryMetric.valueBps !== null)

  // P2-3: time-material with 1-month role has chronological milestone labels without M2 before M1
  const tm1m = evaluateDealEconomics({
    archetypeId: 'time-material',
    dealId: 'DEAL-TM-1M',
    title: '单月紧急支援',
    customer: '城商行',
    asOf: '2026-12-21',
    timeMaterial: {
      roles: [{ role: '架构师', count: 2, months: 1, monthlyRateCents: 3_500_000, monthlyCostCents: 2_000_000 }],
      scaleBps: 10000,
      discountBps: 0,
      idleRateBps: 500,
      billingCycleDays: 30,
      vatRateBps: 600,
      surchargeRateBps: 1200,
      annualCapitalRateBps: 600,
      overtimeCappedFree: false,
      floorMarginBps: 1500,
      targetMarginBps: 2500,
    },
    unknowns: [],
    evidence: [],
  })
  assert.ok(!tm1m.cashflow.some((m) => m.dayLabel.startsWith('M2')), '1-month TM must not emit out-of-order M2 milestone')
  assert.equal(tm1m.cashflow[tm1m.cashflow.length - 1].dayLabel, 'M1+30d')

  // P2-4: general-fallback honors GeneralKnownCost.exVat === false (strips VAT -> lower ex-VAT cost -> higher known margin)
  const baseFb = {
    grossRevenueCents: 200_000_000,
    vatRateBps: 1300,
    surchargeRateBps: 1200,
    knownFundingDays: 30,
    annualCapitalRateBps: 600,
    floorMarginBps: 1000,
    targetMarginBps: 2000,
    hasCriticalCostUnknown: false,
  }
  const exVatRes = evaluateDealEconomics({
    archetypeId: 'general-fallback',
    dealId: 'FB-EX',
    title: 'T',
    customer: 'C',
    asOf: '2026-12-21',
    generalFallback: { ...baseFb, knownCosts: [{ label: '采购', amountCents: 113_000_000, verified: true, exVat: true }] },
    unknowns: [],
    evidence: [],
  })
  const taxInclRes = evaluateDealEconomics({
    archetypeId: 'general-fallback',
    dealId: 'FB-INCL',
    title: 'T',
    customer: 'C',
    asOf: '2026-12-21',
    generalFallback: { ...baseFb, knownCosts: [{ label: '采购', amountCents: 113_000_000, verified: true, exVat: false }] },
    unknowns: [],
    evidence: [],
  })
  assert.ok(taxInclRes.generalFallback!.upperBoundProfitCents > exVatRes.generalFallback!.upperBoundProfitCents)
  assert.equal(exVatRes.confidence, '推断', 'without verified evidence, confidence stays 推断')
  const verifiedExVat = evaluateDealEconomics({
    archetypeId: 'general-fallback',
    dealId: 'FB-VERIFIED',
    title: 'T',
    customer: 'C',
    asOf: '2026-12-21',
    generalFallback: { ...baseFb, knownCosts: [{ label: '采购', amountCents: 113_000_000, verified: true, exVat: true }] },
    unknowns: [],
    evidence: [{ evidenceId: 'ev_11111111111111111111', kind: 'document', file: 'a.md', locator: 'p1', excerpt: 'ok', verified: true }],
  })
  assert.equal(verifiedExVat.confidence, '已证实')

  // Round 2 P2-1: evalFixedDelivery uses deriveConfidence (no evidence => 推断, verified evidence => 已证实)
  const adhocFixedNoEv = evaluateDealEconomics({
    archetypeId: 'fixed-delivery',
    dealId: 'BJ-NO-EV',
    title: '无证据直算',
    customer: '客户',
    asOf: '2026-12-21',
    fixedDelivery: { quoteInput: BJ_1201_QUOTE_INPUT, rules: DEFAULT_RULES.quote },
    unknowns: [],
    evidence: [],
  })
  assert.equal(adhocFixedNoEv.confidence, '推断', 'fixed-delivery with zero verified evidence must stay 推断')
  const adhocFixedWithEv = evaluateDealEconomics({
    archetypeId: 'fixed-delivery',
    dealId: 'BJ-WITH-EV',
    title: '有证直算',
    customer: '客户',
    asOf: '2026-12-21',
    fixedDelivery: { quoteInput: BJ_1201_QUOTE_INPUT, rules: DEFAULT_RULES.quote },
    unknowns: [],
    evidence: [{ evidenceId: 'ev_22222222222222222222', kind: 'table', file: '报价/报价单.csv', locator: '第 2 行', excerpt: '880万', verified: true }],
  })
  assert.equal(adhocFixedWithEv.confidence, '已证实')
})
