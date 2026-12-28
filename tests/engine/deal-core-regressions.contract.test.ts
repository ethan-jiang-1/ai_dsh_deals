import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runOverview } from '../../packages/dsh-deals-butler/src/engine/overview.ts'
import { runHealth } from '../../packages/dsh-deals-butler/src/engine/health.ts'
import { runQuotes } from '../../packages/dsh-deals-butler/src/engine/quote.ts'
import { captureSnapshot, listSnapshots } from '../../packages/dsh-deals-butler/src/engine/snapshot.ts'
import { computeQuoteCostsBig, evaluateSingleQuote, solvePriceAtMarginBig } from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { renderOverview, renderQuotes } from '../../packages/dsh-deals-butler/src/tools/render.ts'

const OPP_HEADER = '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口'
const QUOTE_HEADER = '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期'

function tempData(prefix: string, files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), prefix))
  const dir = join(root, '生意管家')
  for (const [rel, content] of Object.entries(files)) {
    const target = join(dir, rel)
    mkdirSync(join(target, '..'), { recursive: true })
    writeFileSync(target, content)
  }
  return root
}
function cleanup(root: string) { rmSync(root, { recursive: true, force: true }) }

function minimalOverview(opps: string) {
  return tempData('deals-hunt-028-', {
    '销售/目标.csv': '季度,目标金额\n2026Q4,1000000\n',
    '销售/合同.csv': '合同ID,签约日,合同金额\n',
    '销售/回款计划.csv': '应回款日,应回款金额,已回款金额\n',
    '销售/商机表.csv': OPP_HEADER + '\n' + opps + '\n',
  })
}

test('BUG-028 unknown stage equal to an Object.prototype key is reported as an error, not used as a probability', async () => {
  const root = minimalOverview('OPP-1,怪阶段,甲,500000,constructor,2026-12-20,是,是,,\nOPP-2,正常,乙,10000,方案报价,2026-12-20,是,是,,')
  try {
    const result = await runOverview(join(root, '生意管家'), { asOf: '2026-12-17' })
    assert.equal(result.gapCoverage.deals.some((d: any) => d.opportunityId === 'OPP-1'), false)
    assert.match(JSON.stringify(result.unknowns), /阶段不在规则中/)
    assert.doesNotThrow(() => renderOverview(result))
  } finally { cleanup(root) }
})

test('BUG-054 weekly comparison does not report a missing stage as a definite blank-stage change', async () => {
  const root = tempData('deals-hunt-054-', {
    '销售/目标.csv': '季度,目标金额\n2026Q4,1000000\n',
    '销售/商机表.csv': OPP_HEADER + '\nO1,阶段缺失单,客户甲,1000,,2026-11-01,是,是,,',
    '快照/2026-12-10.json': JSON.stringify({ format: 1, capturedAt: '2026-12-10', opportunities: { O1: { amountCents: 100000, stage: '商务谈判' } } }),
  })
  try {
    const result = await runOverview(join(root, '生意管家'), { asOf: '2026-12-17' })
    assert.equal(result.weekOverWeek.changes.some((c: any) => c.field === '阶段' && c.toStage === ''), false)
  } finally { cleanup(root) }
})

test('BUG-038 a snapshot capturedAt with surrounding whitespace is not treated as a baseline from the future', async () => {
  const root = minimalOverview('O1,单,甲,1000,线索,2026-11-01,是,是,,')
  try {
    mkdirSync(join(root, '生意管家', '快照'), { recursive: true })
    writeFileSync(join(root, '生意管家', '快照/2026-12-30.json'), JSON.stringify({ format: 1, capturedAt: ' 2026-12-30 ', opportunities: { O1: { amountCents: 1000, stage: '线索' } } }))
    const listed = await listSnapshots(join(root, '生意管家'))
    assert.equal(listed.snapshots[0].capturedAt, '2026-12-30')
    const result = await runOverview(join(root, '生意管家'), { asOf: '2026-12-17' })
    assert.equal(result.weekOverWeek.available, false)
  } finally { cleanup(root) }
})

test('BUG-029 pipeline inflation overflow becomes an unknown instead of aborting all of deals_health', async () => {
  const root = tempData('deals-hunt-029-', {
    '销售/商机表.csv': OPP_HEADER + '\nOPP-1,大单,甲,90071992547409.91,商务谈判,2027-01-01,是,是,,',
    '销售/互动态.csv': '商机ID,日期,类型,是否实质,参与角色,摘要,来源文件,定位,原文摘录\nOPP-1,2026-12-01,会议,是,,,,原始资料/a.md,第 1 段,hello\n',
    '销售/信号.csv': '商机ID,日期,类型,来源文件,定位,原文摘录\n',
    '原始资料/a.md': 'hello\n',
    '快照/2026-12-01.json': JSON.stringify({ format: 1, capturedAt: '2026-12-01', opportunities: { 'OPP-1': { amountCents: 1, stage: '商务谈判' } } }),
  })
  try {
    const result = await runHealth(join(root, '生意管家'), { asOf: '2026-12-17' })
    const risk = result.opportunities[0].risks.find((r: any) => r.id === 'pipelineInflation')
    assert.ok(risk)
    assert.equal(risk!.state, '待核实')
    assert.match(risk!.detail, /安全整数/)
  } finally { cleanup(root) }
})

test('BUG-056 a weekly delta outside the safe integer range stays unavailable and is explained', async () => {
  const root = minimalOverview('O1,大额单,客户甲,90071992547409.91,线索,2026-11-01,是,是,,')
  try {
    mkdirSync(join(root, '生意管家', '快照'), { recursive: true })
    writeFileSync(join(root, '生意管家', '快照/2026-12-10.json'), JSON.stringify({ format: 1, capturedAt: '2026-12-10', opportunities: { O1: { amountCents: -2, stage: '线索' } } }))
    const result = await runOverview(join(root, '生意管家'), { asOf: '2026-12-17' })
    const change = result.weekOverWeek.changes.find((c: { field: string }) => c.field === '金额')!
    assert.ok(change)
    assert.equal(change.deltaCents, null)
    assert.equal(change.fromCents, -2)
    assert.equal(change.toCents, 9007199254740991)
    assert.match(JSON.stringify(result.unknowns), /安全整数/)
  } finally { cleanup(root) }
})

test('BUG-057 an overflowing quote margin reports overflow instead of claiming zero revenue', async () => {
  const root = tempData('deals-hunt-057-', {
    '报价/报价单.csv': QUOTE_HEADER + '\nQ-BIG,大成本小收入,客户甲,工程,0.01,0%,10000000000,0,0,0,0%,0,0%,0,0%,50%,是,100,2026-12-18\n',
  })
  try {
    const result = await runQuotes(join(root, '生意管家'), { asOf: '2026-12-17' })
    const q = result.quotes[0]
    assert.equal(q.trueMarginBps, null)
    assert.equal(q.costs.revenueExVatCents, 1)
    assert.equal(q.unknowns.some((u: any) => /不含税收入为 0/.test(u.reason)), false)
    assert.equal(q.unknowns.some((u: any) => /安全整数/.test(u.reason)), true)
    assert.doesNotThrow(() => renderQuotes(result))
  } finally { cleanup(root) }
})

function quoteInput(overrides: any = {}) {
  return {
    quoteAmountCents: 880_000_000, vatRateBps: 900, directCostCents: 460_000_000, personDaysHundredths: 120_000,
    dayRateCents: 180_000, warrantyYears: 3, warrantyRateBps: 150, avgFundedCents: 500_000_000,
    annualCapitalRateBps: 600, fundingDays: 180, surchargeRateBps: 1200, advanceRatioBps: 3000,
    scopeDefined: true, plannedDurationDays: 200, ...overrides,
  }
}
const QUOTE_RULES = { floorMarginBps: 1200, targetMarginBps: 1800, maxStandardWarrantyYears: 2, minAdvanceRatioBps: 3000, fundingDaysAlert: 120 }

test('BUG-027 solver denominator-zero branch finds a finite solution above 1,000,000 cents', () => {
  const input = quoteInput({ quoteAmountCents: 5_000_000, vatRateBps: 0, directCostCents: 5000, personDaysHundredths: 0, dayRateCents: 0, warrantyYears: 2, warrantyRateBps: 4400, avgFundedCents: 0, annualCapitalRateBps: 0, fundingDays: 0, surchargeRateBps: 0 })
  const costs = computeQuoteCostsBig(input)
  const fixed = BigInt(input.directCostCents) + costs.laborCostCents + costs.financingCostCents
  const solved = solvePriceAtMarginBig(input, 1200, fixed)
  assert.notEqual(solved.priceCents, null)
  const p = Number(solved.priceCents)
  assert.equal(computeQuoteCostsBig({ ...input, quoteAmountCents: p }).grossMarginBps, 1200n)
  assert.equal((computeQuoteCostsBig({ ...input, quoteAmountCents: p - 1 }).grossMarginBps ?? -1n) < 1200n, true)
})

test('BUG-051 target price is the lowest qualifying integer-cent price under rounded margin', () => {
  const input = quoteInput({ quoteAmountCents: 76_515_850, vatRateBps: 1300, directCostCents: 50_000_000, personDaysHundredths: 10_000, dayRateCents: 50_000, warrantyYears: 0, warrantyRateBps: 1500, avgFundedCents: 1000, annualCapitalRateBps: 300, fundingDays: 0, surchargeRateBps: 600, scopeDefined: true, plannedDurationDays: 100 })
  const evaluated = evaluateSingleQuote(input, QUOTE_RULES)
  assert.equal(evaluated.target.priceCents, 76515850n)
  assert.equal(evaluated.verdict, '能接')
})

test('BUG-052 solver finds a finite price when the analytic warranty/tax denominator is zero or negative but rounding reaches the margin', () => {
  const a = quoteInput({ quoteAmountCents: 5, vatRateBps: 900, directCostCents: 0, personDaysHundredths: 0, dayRateCents: 0, warrantyYears: 1, warrantyRateBps: 8800, avgFundedCents: 0, annualCapitalRateBps: 0, fundingDays: 0, surchargeRateBps: 1 })
  const ea = evaluateSingleQuote(a, QUOTE_RULES)
  assert.notEqual(ea.floor.priceCents, null)
  const b = quoteInput({ quoteAmountCents: 1000, vatRateBps: 0, directCostCents: 1, personDaysHundredths: 0, dayRateCents: 0, warrantyYears: 1, warrantyRateBps: 8800, avgFundedCents: 0, annualCapitalRateBps: 0, fundingDays: 0, surchargeRateBps: 0 })
  const eb = evaluateSingleQuote(b, QUOTE_RULES)
  assert.notEqual(eb.floor.priceCents, null)
  const p = Number(eb.floor.priceCents)
  assert.equal((computeQuoteCostsBig({ ...b, quoteAmountCents: p }).grossMarginBps ?? -1n) >= 1200n, true)
})

test('BUG-047 an explicit quoteId does not return invalid quotes from other quote ids', async () => {
  const root = tempData('deals-hunt-047-', {
    '报价/报价单.csv': QUOTE_HEADER + '\n' + [
      'Q-OK,正常,客户甲,工程,15000000,9%,4000000,1000,1500,2,1%,0,5%,0,12%,30%,是,200,2026-12-08',
      'Q-BAD,坏报价,客户乙,工程,15000000,999%,4000000,1000,1500,2,1%,0,5%,0,12%,30%,是,200,2026-12-08',
    ].join('\n') + '\n',
  })
  try {
    const result = await runQuotes(join(root, '生意管家'), { asOf: '2026-12-17', quoteId: 'Q-OK' })
    assert.equal(result.quotes.length, 1)
    assert.equal(result.invalidQuotes.some((q: any) => q.quoteId === 'Q-BAD'), false)
  } finally { cleanup(root) }
})

test('BUG-053 a present but malformed optional reconciliation table is reported, not treated as missing', async () => {
  const root = tempData('deals-hunt-053-', {
    '销售/目标.csv': '季度,目标金额\n2026Q4,1000000\n',
    '销售/合同.csv': '合同ID,签约日,合同金额\n',
    '销售/回款计划.csv': '应回款日,应回款金额,已回款金额\n',
    '销售/商机表.csv': OPP_HEADER + '\nO1,单,甲,1000,线索,2026-11-01,是,是,,',
    '财务/应收对账.csv': '期间,来源系统\n2026Q4,金蝶云星空\n',
  })
  try {
    const result = await runOverview(join(root, '生意管家'), { asOf: '2026-12-17' })
    assert.equal(result.sources.skipped.some((s: any) => String(s.file).startsWith('财务/应收对账')), true)
    assert.match(JSON.stringify(result.unknowns), /财务应收对账/)
  } finally { cleanup(root) }
})

test('BUG-055 a broken CSV signal table keeps its failure reason when L1 is merged in', async () => {
  const root = tempData('deals-hunt-055-', {
    '销售/商机表.csv': OPP_HEADER + '\nOPP-A,项目甲,客户甲,1000000,方案报价,2026-12-30,是,是,,',
    '销售/互动态.csv': '商机ID,日期,类型,是否实质,参与角色,摘要,来源文件,定位,原文摘录\n',
    '销售/信号.csv': '商机ID,日期\n',
    '原始资料/L1/2026-12-01-客户甲-沟通.md': '# 沟通\n\n客户提到竞品已经进入。\n',
  })
  try {
    const result = await runHealth(join(root, '生意管家'), { asOf: '2026-12-17' })
    const text = JSON.stringify(result.unknowns)
    assert.match(text, /CSV 信号表读取失败/)
    assert.doesNotMatch(text, /没有 CSV 信号表/)
  } finally { cleanup(root) }
})

test('BUG-072 deals_snapshot exists branch reports the existing snapshot count and surfaces a corrupt file', async () => {
  const root = tempData('deals-hunt-072-', {
    '销售/商机表.csv': OPP_HEADER + '\nO1,单甲,甲,1000,线索,2026-11-01,是,是,,\nO2,单乙,乙,2000,线索,2026-11-01,是,是,,',
  })
  try {
    const dir = join(root, '生意管家')
    mkdirSync(join(dir, '快照'), { recursive: true })
    writeFileSync(join(dir, '快照/2026-12-17.json'), JSON.stringify({ format: 1, capturedAt: '2026-12-17', opportunities: { O1: { amountCents: 100000, stage: '线索' } } }))
    const found = await captureSnapshot(dir, '2026-12-17')
    assert.equal(found.status, 'exists')
    assert.equal(found.count, 1)
    writeFileSync(join(dir, '快照/2026-12-17.json'), '{broken')
    const corrupt = await captureSnapshot(dir, '2026-12-17')
    assert.equal(corrupt.status, 'exists')
    assert.equal(corrupt.count, null)
    assert.match(corrupt.existingError ?? '', /JSON|解析/)
  } finally { cleanup(root) }
})

test('BUG-075 an opportunity id equal to __proto__ is kept in the written snapshot', async () => {
  const root = tempData('deals-hunt-075-', {
    '销售/商机表.csv': OPP_HEADER + '\nOPP-1,正常,甲,1000,线索,2026-11-01,是,是,,\n__proto__,原型ID,乙,2000,线索,2026-11-01,是,是,,',
  })
  try {
    const dir = join(root, '生意管家')
    const written = await captureSnapshot(dir, '2026-12-18')
    assert.equal(written.status, 'written')
    assert.equal(written.count, 2)
    const parsed = JSON.parse(readFileSync(join(dir, '快照/2026-12-18.json'), 'utf8'))
    assert.equal(Object.hasOwn(parsed.opportunities, '__proto__'), true)
    assert.equal(Object.keys(parsed.opportunities).length, 2)
  } finally { cleanup(root) }
})

test('BUG-041 deals_overview model-visible text contains collections.reconciliation and its evidence', async () => {
  const root = tempData('deals-hunt-041-', {
    '销售/目标.csv': '季度,目标金额\n2026Q4,1000000\n',
    '销售/合同.csv': '合同ID,签约日,合同金额\n',
    '销售/回款计划.csv': '应回款日,应回款金额,已回款金额\n',
    '销售/商机表.csv': OPP_HEADER + '\nO1,单,甲,1000,线索,2026-11-01,是,是,,',
    '财务/应收对账.csv': '期间,来源系统,会计应收余额,备注\n2026Q4,金蝶云星空,2450000,对账差异\n',
  })
  try {
    const result = await runOverview(join(root, '生意管家'), { asOf: '2026-12-17' })
    const text = renderOverview(result)
    assert.match(text, /金蝶云星空/)
    assert.match(text, /2,450,000/)
  } finally { cleanup(root) }
})

test('BUG-074 deals_overview model-visible text contains per-item receivable details', async () => {
  const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
  const result = await runOverview(DEMO, { asOf: '2026-12-17' })
  const text = renderOverview(result)
  const item = result.collections.items.find((x: any) => x.contractId === 'HT-2026-047')
  assert.ok(item)
  assert.match(text, /HT-2026-047/)
  assert.match(text, /宁海化工/)
  assert.match(text, /逾期 2 天/)
})
