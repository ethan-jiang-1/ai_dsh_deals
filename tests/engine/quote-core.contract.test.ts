import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { computeQuote, computeQuoteCosts, runQuotes } from '../../packages/dsh-deals-butler/src/engine/quote.ts'
import { roundedDiv } from '../../packages/dsh-deals-butler/src/engine/money.ts'
import { DEFAULT_RULES as NODE_DEFAULT_RULES, mergeRules as nodeMergeRules } from '../../packages/dsh-deals-butler/src/engine/rules.ts'
import { moduleSpecifiers } from '../../checks/lib/module-specifiers.ts'
import {
  SANDBOX_INPUT_BOUNDS,
  INPUT_BOUNDS,
  computeQuoteCostsBig,
  evaluateQuoteSandbox,
  evaluateSingleQuote,
  formatBpsBig,
  formatCentsBig,
  parseMoneyYuanToCents,
  parsePercentInputToBps,
  parsePersonDaysInputToHundredths,
  parseStrictInt,
  parseWanInputToCents,
  roundedDivBig,
  type QuoteCalcInput,
  type QuoteRules,
} from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { DEFAULT_RULES as CORE_DEFAULT_RULES, RULES_FILE, mergeRules as coreMergeRules } from '../../packages/dsh-deals-butler/src/engine/rules-core.ts'

const QUOTE_CORE_FILE = fileURLToPath(new URL('../../packages/dsh-deals-butler/src/engine/quote-core.ts', import.meta.url))
const RULES_CORE_FILE = fileURLToPath(new URL('../../packages/dsh-deals-butler/src/engine/rules-core.ts', import.meta.url))

const RULES: QuoteRules = {
  floorMarginBps: CORE_DEFAULT_RULES.quote.floorMarginBps,
  targetMarginBps: CORE_DEFAULT_RULES.quote.targetMarginBps,
  maxStandardWarrantyYears: CORE_DEFAULT_RULES.quote.maxStandardWarrantyYears,
  minAdvanceRatioBps: CORE_DEFAULT_RULES.quote.minAdvanceRatioBps,
  fundingDaysAlert: CORE_DEFAULT_RULES.quote.fundingDaysAlert,
}

const BASE: QuoteCalcInput = {
  quoteAmountCents: 880_000_000,
  vatRateBps: 900,
  directCostCents: 460_000_000,
  personDaysHundredths: 120_000,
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

function makeFakeParsedQuote(input: QuoteCalcInput) {
  return {
    quoteId: 'CORE-DIFF',
    project: '单源核对样本',
    customer: '测试客户',
    projectType: '工程',
    values: { ...input, quoteDate: '2026-12-18' },
    record: { rowNumber: 2, fields: {}, raw: {} },
  }
}

function makeEngineContext() {
  return {
    rules: structuredClone(CORE_DEFAULT_RULES),
    history: { status: 'missing', file: '报价/历史项目.csv', reason: 'test' },
    historyRows: [],
    asOf: '2026-12-18',
    quotesTable: { status: 'read', file: '报价/报价单.csv', headers: [] },
  }
}

test('quote-core.ts and rules-core.ts stay completely free of Node built-ins and external packages', () => {
  for (const file of [QUOTE_CORE_FILE, RULES_CORE_FILE]) {
    const specs = moduleSpecifiers(readFileSync(file, 'utf8'))
    for (const spec of specs) {
      assert.equal(spec.startsWith('.'), true, `${file} must not import non-relative module: ${spec}`)
    }
  }
  assert.equal(RULES_FILE, '规则.json')
  assert.deepEqual(NODE_DEFAULT_RULES, CORE_DEFAULT_RULES)
  assert.equal(nodeMergeRules, coreMergeRules)
  assert.deepEqual(SANDBOX_INPUT_BOUNDS, INPUT_BOUNDS)
})

test('negative margins and half-away-from-zero rounding match engine/money.ts symmetrically', () => {
  for (const [n, d] of [
    [-1n, 2n],
    [-3n, 2n],
    [-5n, 2n],
    [1n, 2n],
    [3n, 2n],
    [-7n, 4n],
    [-10n, 4n],
    [-11n, 4n],
    [10n, -4n],
    [-10n, -4n],
  ] as const) {
    assert.equal(roundedDivBig(n, d), roundedDiv(n, d), `roundedDiv mismatch for ${n}/${d}`)
  }
  assert.equal(formatCentsBig(-123456n, true), '-¥1,234.56')
  assert.equal(formatCentsBig(-5n, true), '-¥0.05')
  assert.equal(formatCentsBig(null, true), '—')
  assert.equal(formatBpsBig(-345n), '-3.45%')
  assert.equal(formatBpsBig(null), '—')
})

const DIFF_CASES: { name: string; patch: Partial<QuoteCalcInput> }[] = [
  { name: '原报价基准 BJ-2026-1201', patch: {} },
  { name: '刚好压至底线价', patch: { quoteAmountCents: 913_516_565 } },
  { name: '底线价减 1 分', patch: { quoteAmountCents: 913_516_564 } },
  { name: '刚好压至目标价', patch: { quoteAmountCents: 985_235_235 } },
  { name: '目标价减 1 分', patch: { quoteAmountCents: 985_235_234 } },
  { name: '实施人天提至历史中位数 1600 天', patch: { personDaysHundredths: 160_000 } },
  { name: '质保压至 2 年', patch: { warrantyYears: 2 } },
  { name: '质保压至 1 年', patch: { warrantyYears: 1 } },
  { name: '质保 0 年', patch: { warrantyYears: 0 } },
  { name: '垫资压至 120 天', patch: { fundingDays: 120 } },
  { name: '垫资 0 天', patch: { fundingDays: 0 } },
  { name: '垫资 450 天', patch: { fundingDays: 450 } },
  { name: '垫资 1095 天', patch: { fundingDays: 1095 } },
  { name: '首付提至 30%', patch: { advanceRatioBps: 3000 } },
  { name: '首付 100% + 范围明确 + 高价能接', patch: { quoteAmountCents: 1_100_000_000, warrantyYears: 2, fundingDays: 90, advanceRatioBps: 10000, scopeDefined: true } },
  { name: '0 人天边界', patch: { personDaysHundredths: 0 } },
  { name: '小数人天 1234.56 天', patch: { personDaysHundredths: 123_456 } },
  { name: '深度负毛利', patch: { quoteAmountCents: 200_000_000 } },
  { name: '极低报价触发负毛利半入边界', patch: { quoteAmountCents: 100_001, directCostCents: 150_000 } },
  { name: '超高人天 5000 天', patch: { personDaysHundredths: 500_000 } },
  { name: '质保 18 年 × 5% 分母 < 0', patch: { warrantyYears: 18, warrantyRateBps: 500 } },
  { name: '质保 15 年 × 6% 双无解', patch: { warrantyYears: 15, warrantyRateBps: 600 } },
  { name: '质保 55 年 × 1.5% 目标无有限解', patch: { warrantyYears: 55, warrantyRateBps: 150 } },
  { name: '高质保 58 年 × 1.5% 双无有限解', patch: { warrantyYears: 58, warrantyRateBps: 150 } },
  { name: '分母接近 0 正数边界', patch: { warrantyYears: 1, warrantyRateBps: 8100, vatRateBps: 900, surchargeRateBps: 1200 } },
  { name: '零增值税 + 零附加税 + 零垫资', patch: { vatRateBps: 0, surchargeRateBps: 0, avgFundedCents: 0, fundingDays: 0 } },
  { name: '分母恰好为 0 渐近扫', patch: { warrantyYears: 1, warrantyRateBps: 8200, vatRateBps: 0, surchargeRateBps: 0 } },
  { name: '含税报价 = 1 分钱', patch: { quoteAmountCents: 1 } },
]

test('28+ diverse and extreme quote cases match quote.ts to the fen with 1-fen optimality', () => {
  const ctx = makeEngineContext()
  for (const tc of DIFF_CASES) {
    const input: QuoteCalcInput = { ...BASE, ...tc.patch }
    const coreCosts = computeQuoteCostsBig(input)
    const engCosts = computeQuoteCosts(input)
    assert.equal(coreCosts.revenueExVatCents, BigInt(engCosts.revenueExVatCents), `${tc.name} revenue`)
    assert.equal(coreCosts.vatCents, BigInt(engCosts.vatCents), `${tc.name} vat`)
    assert.equal(coreCosts.laborCostCents, BigInt(engCosts.laborCostCents), `${tc.name} labor`)
    assert.equal(coreCosts.warrantyCostCents, BigInt(engCosts.warrantyCostCents), `${tc.name} warranty`)
    assert.equal(coreCosts.financingCostCents, BigInt(engCosts.financingCostCents), `${tc.name} financing`)
    assert.equal(coreCosts.taxSurchargeCents, BigInt(engCosts.taxSurchargeCents), `${tc.name} surcharge`)
    assert.equal(coreCosts.totalCostCents, BigInt(engCosts.totalCostCents), `${tc.name} total`)
    assert.equal(coreCosts.grossProfitCents, BigInt(engCosts.grossProfitCents), `${tc.name} profit`)
    assert.equal(
      coreCosts.grossMarginBps,
      engCosts.grossMarginBps === null ? null : BigInt(engCosts.grossMarginBps),
      `${tc.name} margin`,
    )
    const coreEval = evaluateSingleQuote(input, RULES)
    const engEval = computeQuote(makeFakeParsedQuote(input), ctx)
    assert.equal(coreEval.floor.priceCents, engEval.floorPriceCents === null ? null : BigInt(engEval.floorPriceCents), `${tc.name} floor`)
    assert.equal(coreEval.target.priceCents, engEval.targetPriceCents === null ? null : BigInt(engEval.targetPriceCents), `${tc.name} target`)
    assert.equal(coreEval.verdict, engEval.verdict, `${tc.name} verdict`)
    assert.deepEqual(coreEval.mustNegotiate.map((i) => i.key), engEval.mustNegotiate.map((i: any) => i.key), `${tc.name} terms`)
    for (const [price, bps] of [
      [coreEval.floor.priceCents, RULES.floorMarginBps],
      [coreEval.target.priceCents, RULES.targetMarginBps],
    ] as const) {
      if (price !== null && price > 0n) {
        const at = computeQuoteCosts({ ...input, quoteAmountCents: Number(price) }).grossMarginBps
        const below = computeQuoteCosts({ ...input, quoteAmountCents: Number(price - 1n) }).grossMarginBps
        assert.ok(at !== null && at >= bps, `${tc.name}: price ${price} margin ${at} < ${bps}`)
        assert.ok(below === null || below < bps, `${tc.name}: price - 1 ${price - 1n} margin ${below} >= ${bps}`)
      }
    }
  }
})

test('input parsers reject invalid formats, 7-decimal wan, and use pure BigInt yuan parsing', () => {
  assert.deepEqual(parseWanInputToCents('913.516565'), { ok: true, value: 913_516_565 })
  assert.equal(parseWanInputToCents('913.5165651').ok, false)
  assert.equal(parseWanInputToCents('-10').ok, false)
  assert.deepEqual(parseWanInputToCents('0'), { ok: true, value: 0 })
  assert.deepEqual(parseWanInputToCents('0.005'), { ok: true, value: 5000 })
  assert.equal(SANDBOX_INPUT_BOUNDS.quoteAmountYuanMin, 0)
  assert.equal(SANDBOX_INPUT_BOUNDS.quoteAmountWanMin, 0)
  assert.equal(parseWanInputToCents('1e5').ok, false)
  assert.equal(parseWanInputToCents('abc').ok, false)
  assert.equal(parseWanInputToCents('10元').ok, false)
  assert.equal(parseWanInputToCents('10万0').ok, false)
  assert.equal(parseMoneyYuanToCents('-0.05'), -5)
  assert.equal(parseMoneyYuanToCents('¥12.345'), 1235)
  assert.equal(parseMoneyYuanToCents('1,750,000.5'), 175_000_050)
  assert.equal(parseMoneyYuanToCents(''), 0)
  assert.throws(() => parseMoneyYuanToCents('abc'))
  assert.throws(() => parseMoneyYuanToCents('999999999999999999999'))
  assert.equal(parseStrictInt('1.5', 1, 100, '人天').ok, false)
  assert.equal(parseStrictInt('-3', 0, 20, '质保').ok, false)
  assert.equal(parsePercentInputToBps('30.5').ok, true)
  assert.equal(parsePercentInputToBps('101').ok, false)

  // BUG-492 companion: remaining quote-core sandbox parsers must not silently
  // concatenate malformed groupings or internal whitespace.
  assert.equal(parsePersonDaysInputToHundredths('1 2').ok, false)
  assert.equal(parsePersonDaysInputToHundredths('1,2').ok, false)
  assert.equal(parsePersonDaysInputToHundredths('12,34').ok, false)
  assert.equal(parseWanInputToCents('1,2').ok, false)
  assert.equal(parseStrictInt('1 2', 0, 100, 'x').ok, false)
  assert.throws(() => parseMoneyYuanToCents('1,2'))
  assert.equal(parsePersonDaysInputToHundredths('1,200.25').ok, true)
})

test('CSV quote bounds and interactive sandbox bounds accept the same wide legal range', async () => {
  assert.equal(SANDBOX_INPUT_BOUNDS.personDaysMin, 0)
  assert.equal(SANDBOX_INPUT_BOUNDS.warrantyYearsMax, 100)
  assert.equal(SANDBOX_INPUT_BOUNDS.fundingDaysMax, 36500)
  assert.equal(SANDBOX_INPUT_BOUNDS.quoteAmountWanMax, 1_000_000)

  const dir = mkdtempSync(join(tmpdir(), 'deals-quote-bounds-'))
  try {
    mkdirSync(join(dir, '报价'), { recursive: true })
    writeFileSync(
      join(dir, '报价/报价单.csv'),
      [
        '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期',
        'Q-WIDE,极限表行,甲,工程,10000000,9%,4000000,0,1800,85,1%,1000000,6%,5000,12%,20%,是,200,2026-12-18',
      ].join('\n'),
    )
    const result = await runQuotes(dir, { asOf: '2026-12-18' })
    assert.equal(result.invalidQuotes.length, 0)
    assert.equal(result.quotes.length, 1)
    assert.equal(result.quotes[0].inputs.personDaysHundredths, 0)
    assert.equal(result.quotes[0].inputs.warrantyYears, 85)
    assert.equal(result.quotes[0].inputs.fundingDays, 5000)
    // 85 * 1% + 12% floor = 97% -> finite floor exists; 85 * 1% + 18% target = 103% -> no finite target.
    assert.ok(result.quotes[0].floorPriceCents !== null && result.quotes[0].floorPriceCents > 0)
    assert.equal(result.quotes[0].targetPriceCents, null)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('sandbox history stress guard fires when person-days drop below threshold vs baseline', () => {
  const baseline = {
    projectType: '工程',
    sampleSize: 3,
    personDaysHundredths: 160_000,
    dayRateCents: 200_000,
    durationDays: 230,
    thresholdBps: 1500,
  }
  const evalSim = evaluateQuoteSandbox(BASE, { quoteAmountCents: 940_000_000, warrantyYears: 2, fundingDays: 120 }, RULES, baseline)
  assert.equal(evalSim.isModified, true)
  assert.ok(evalSim.historyStress?.triggered)
  assert.ok(evalSim.historyStress!.stressMarginBps! < evalSim.sim.costs.grossMarginBps!)

  const noStress = evaluateQuoteSandbox(BASE, { personDaysHundredths: 160_000 }, RULES, baseline)
  assert.equal(noStress.historyStress, null)
})

test('sandbox history stress refuses a baseline whose sampleSize is below minHistoricalSamples', () => {
  const baseline = {
    projectType: '工程',
    sampleSize: 1,
    personDaysHundredths: 160_000,
    dayRateCents: 200_000,
    durationDays: 230,
    thresholdBps: 1500,
  }
  const below = evaluateQuoteSandbox(BASE, { quoteAmountCents: 940_000_000, warrantyYears: 2, fundingDays: 120 }, RULES, baseline)
  assert.equal(below.historyStress, null, 'sampleSize=1 < minHistoricalSamples=2 must not fire history stress')

  const atMin = evaluateQuoteSandbox(
    BASE,
    { quoteAmountCents: 940_000_000, warrantyYears: 2, fundingDays: 120 },
    RULES,
    { ...baseline, sampleSize: 2 },
  )
  assert.equal(atMin.historyStress?.triggered, true, 'sampleSize=2 meets the default minimum and may fire')
})

test('sandbox history stress uses company historyDeviationThresholdBps rather than payload thresholdBps', () => {
  const baseline = {
    projectType: '工程',
    sampleSize: 3,
    personDaysHundredths: 160_000,
    dayRateCents: 200_000,
    durationDays: 230,
    thresholdBps: 9000,
  }
  const rules = {
    ...RULES,
    minHistoricalSamples: 2,
    historyDeviationThresholdBps: 1500,
  }
  const evalSim = evaluateQuoteSandbox(BASE, { quoteAmountCents: 940_000_000, warrantyYears: 2, fundingDays: 120 }, rules, baseline)
  assert.equal(evalSim.historyStress?.triggered, true, 'payload 9000bps must not override company 1500bps')

  const raisedMin = evaluateQuoteSandbox(
    BASE,
    { quoteAmountCents: 940_000_000, warrantyYears: 2, fundingDays: 120 },
    { ...rules, minHistoricalSamples: 3 },
    { ...baseline, sampleSize: 2 },
  )
  assert.equal(raisedMin.historyStress, null, 'company minHistoricalSamples=3 must reject sampleSize=2')
})
