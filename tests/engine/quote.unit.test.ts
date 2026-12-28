import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { computeQuoteCosts, runQuotes } from '../../packages/dsh-deals-butler/src/engine/quote.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const AS_OF = '2026-12-17'

test('cost model is exact for a simple quote', () => {
  const result = computeQuoteCosts({
    quoteAmountCents: 109000000,
    vatRateBps: 900,
    directCostCents: 10000000,
    personDaysHundredths: 1000,
    dayRateCents: 100000,
    warrantyYears: 0,
    warrantyRateBps: 100,
    avgFundedCents: 0,
    annualCapitalRateBps: 500,
    fundingDays: 0,
    surchargeRateBps: 1200,
    advanceRatioBps: 3000,
    scopeDefined: true,
    plannedDurationDays: 90,
  })
  assert.equal(result.revenueExVatCents, 100000000)
  assert.equal(result.laborCostCents, 1000000)
  assert.equal(result.taxSurchargeCents, 1080000)
  assert.equal(result.totalCostCents, 12080000)
  assert.equal(result.grossMarginBps, 8792)
})

test('M5 demo computes true margin, floor, target price, sensitivity, and must-negotiate terms', async () => {
  const result = await runQuotes(DEMO, { asOf: AS_OF })
  assert.equal(result.quotes.length, 1)
  const quote = result.quotes[0]
  assert.equal(quote.verdict, '不能接')
  assert.equal(quote.trueMarginBps, 886)
  assert.equal(quote.floorMarginBps, 1200)
  assert.equal(quote.targetMarginBps, 1800)
  assert.equal(quote.floorPriceCents, 913516565)
  assert.equal(quote.targetPriceCents, 985235235)
  assert.equal(computeQuoteCosts({ ...quote.inputs, quoteAmountCents: quote.floorPriceCents - 1 }).grossMarginBps, 1199)
  assert.equal(computeQuoteCosts({ ...quote.inputs, quoteAmountCents: quote.targetPriceCents - 1 }).grossMarginBps, 1799)
  assert.deepEqual(quote.costs.categories.map((item) => item.key), ['direct', 'labor', 'warranty', 'fundingAndTax'])
  assert.equal(quote.costs.totalCents, 735844062)
  assert.deepEqual(quote.sensitivity.map((item) => [item.key, item.marginBps, item.deltaBps]), [
    ['labor10', 618, -268],
    ['terms30', 855, -31],
    ['warranty1', 736, -150],
  ])
  assert.equal(quote.historyDeviation.flaggedCount, 2)
  assert.deepEqual(quote.historyDeviation.items.filter((item) => item.flagged).map((item) => item.key), ['personDays', 'durationDays'])
  assert.ok(quote.mustNegotiate.some((item) => item.key === 'scope'))
  assert.ok(quote.mustNegotiate.some((item) => item.key === 'warranty'))
  assert.ok(quote.mustNegotiate.some((item) => item.key === 'price'))
  assert.match(quote.mustNegotiateText, /^必须谈的条款：/)
  assert.match(quote.mustNegotiateText, /含税报价至少提到/)
})

test('a healthy quote can be accepted without negotiation terms', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-quote-healthy-'))
  const data = join(root, '生意管家')
  try {
    mkdirSync(join(data, '报价'), { recursive: true })
    writeFileSync(join(data, '报价/报价单.csv'), [
      '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期',
      'Q-1,健康报价,客户A,工程,15000000,9%,4000000,1000,1500,2,1%,0,5%,0,12%,30%,是,200,2026-12-08',
      '',
    ].join('\n'))
    const result = await runQuotes(data, { asOf: AS_OF })
    const quote = result.quotes[0]
    assert.equal(quote.verdict, '能接')
    assert.equal(quote.mustNegotiateText, '必须谈的条款：无（按当前条款和假设，已达到目标毛利）')
    assert.equal(quote.historyDeviation.available, false)
    assert.ok(quote.unknowns.some((item) => item.item === '历史同类项目偏差'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-363: quote rulesSource warning stays scoped to the fixed-delivery overlay', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-quote-scoped-warning-'))
  const data = join(root, '生意管家')
  try {
    cpSync(DEMO, data, { recursive: true })
    const fixedDir = join(data, '定制叠加', 'archetypes', '01-fixed-delivery')
    mkdirSync(fixedDir, { recursive: true })
    writeFileSync(
      join(fixedDir, 'economics.override.json'),
      JSON.stringify({ archetypeId: 'fixed-delivery', thresholds: { floorMarginBps: 1300 } }),
    )
    const tradeDir = join(data, '定制叠加', 'archetypes', '02-trade-epc')
    mkdirSync(tradeDir, { recursive: true })
    writeFileSync(join(tradeDir, 'economics.override.json'), '{bad json')

    const result = await runQuotes(data, { asOf: AS_OF })
    assert.equal(result.rulesSource.status, 'read', 'a valid fixed-delivery Layer1 overlay must not inherit trade-epc warnings')
    assert.match(String(result.rulesSource.file), /archetypes\/01-fixed-delivery/)
    assert.doesNotMatch(String(result.rulesSource.file), /02-trade-epc/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('history records parse actualMarginBps and optional extended columns without breaking runQuotes', async () => {
  const quoteMod = await import('../../packages/dsh-deals-butler/src/engine/quote.ts') as Record<string, unknown>
  assert.equal(typeof quoteMod.parseHistoryRecord, 'function', 'parseHistoryRecord must be exported')
  const parseHistoryRecord = quoteMod.parseHistoryRecord as (record: unknown) => Record<string, unknown>
  const parsed = parseHistoryRecord({
    rowNumber: 2,
    raw: {},
    fields: {
      id: 'HJ-1',
      projectType: '工程',
      personDays: '1600',
      dayRate: '2000',
      durationDays: '230',
      actualMargin: '18.5%',
      name: '示例历史项目',
      customer: '示例客户',
      contractAmount: '8000000',
      closedDate: '2026-08-01',
      actualCollectionDays: '120',
    },
  })
  assert.equal(parsed.actualMarginBps, 1850)
  assert.equal(parsed.name, '示例历史项目')
  assert.equal(parsed.customer, '示例客户')
  assert.equal(parsed.contractAmountCents, 800_000_000)
  assert.equal(parsed.closedDate, '2026-08-01')
  assert.equal(parsed.actualCollectionDays, 120)
})
