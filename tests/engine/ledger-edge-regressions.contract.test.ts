import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseCsv } from '../../packages/dsh-deals-butler/src/engine/csv.ts'
import { loadTable } from '../../packages/dsh-deals-butler/src/engine/ledger/context.ts'
import { parseIsoDate, parseQuarter, quarterOfDate } from '../../packages/dsh-deals-butler/src/engine/dates.ts'
import { tableEvidence } from '../../packages/dsh-deals-butler/src/engine/ledger/evidence.ts'
import { readOriginalEvidence } from '../../packages/dsh-deals-butler/src/engine/evidence-view.ts'
import { runHealth } from '../../packages/dsh-deals-butler/src/engine/health.ts'
import { loadL1Sources } from '../../packages/dsh-deals-butler/src/engine/l1.ts'
import { runOverview } from '../../packages/dsh-deals-butler/src/engine/overview.ts'
import { computeQuoteCosts, runQuotes } from '../../packages/dsh-deals-butler/src/engine/quote.ts'
import { captureSnapshot } from '../../packages/dsh-deals-butler/src/engine/snapshot.ts'
import { parseBoolean } from '../../packages/dsh-deals-butler/src/engine/values.ts'
import { buildXlsx, inlineRow, worksheetXml } from '../../tools/test/xlsx-builder.ts'

const OPP_HEADER = '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注'
const INTERACTION_HEADER = '互动ID,商机ID,日期,类型,是否实质,参与角色,摘要,来源文件,定位,原文摘录'
const SIGNAL_HEADER = '信号ID,商机ID,日期,类型,内容,来源文件,定位,原文摘录'
const QUOTE_HEADER = '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期'
const AS_OF = '2026-12-17'

function makeData(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'deals-bugfix-'))
  const data = join(root, '生意管家')
  for (const [relative, content] of Object.entries(files)) {
    const target = join(data, relative)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, content)
  }
  return { root, data }
}

function healthFiles(opportunities: string[], signals: string[] = [], interactions: string[] = []) {
  return {
    '销售/商机表.csv': `${OPP_HEADER}\n${opportunities.join('\n')}\n`,
    '销售/互动态.csv': `${INTERACTION_HEADER}\n${interactions.join('\n')}${interactions.length > 0 ? '\n' : ''}`,
    '销售/信号.csv': `${SIGNAL_HEADER}\n${signals.join('\n')}${signals.length > 0 ? '\n' : ''}`,
  }
}

test('BUG-002: malformed relevant signal rows downgrade risks even when a valid candidate exists', async () => {
  const { root, data } = makeData({
    ...healthFiles(
      ['OPP-X,测试单,测试客户,张三,1000000,方案报价,2026-12-30,是,是,,,'],
      [
        'S1,OPP-X,2026-11-20,竞品提及,友商出现,原始资料/valid.md,第 1 段,友商出现。',
        'S2,OPP-X,not-a-date,竞品提及,坏行,原始资料/valid.md,第 1 段,坏行。',
        'S3,OPP-X,2026-11-20,销售承诺,月底前给方案,原始资料/valid.md,第 1 段,月底前给方案。',
        'S4,OPP-X,2026-11-25,事实进展,方案已提交,原始资料/valid.md,第 1 段,方案已提交。',
        'S5,OPP-X,not-a-date,事实进展,坏事实行,原始资料/valid.md,第 1 段,坏事实行。',
      ],
    ),
    '原始资料/valid.md': '友商出现。\n月底前给方案。\n方案已提交。\n坏行。\n坏事实行。\n',
  })
  try {
    const result = await runHealth(data, { asOf: AS_OF })
    const risks = result.opportunities[0].risks
    assert.equal(risks.find((risk) => risk.id === 'competitor')!.state, '待核实')
    assert.equal(risks.find((risk) => risk.id === 'promiseBubble')!.state, '待核实')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-003: snapshot capture keeps the first duplicate opportunity and reports the duplicate', async () => {
  const { root, data } = makeData({
    '销售/商机表.csv': `${OPP_HEADER}\nOPP-1,原始行,客户A,张三,1000000,方案报价,2026-12-30,是,是,,,\nOPP-1,重复行,客户A,张三,9000000,商务谈判,2026-12-30,是,是,,,\n`,
  })
  try {
    const result = await captureSnapshot(data, '2026-12-17')
    assert.equal(result.status, 'written')
    assert.equal(result.count, 1)
    const raw = JSON.parse(readFileSync(join(data, '快照/2026-12-17.json'), 'utf8'))
    assert.deepEqual(raw.opportunities['OPP-1'], { amountCents: 100000000, stage: '方案报价' })
    assert.ok(result.skipped.some((item) => /重复/.test(item.reason)))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-004: unverified ellipsis excerpts do not become verified on original open', async () => {
  const { root, data } = makeData({ '原始资料/valid.md': '友商已经进入二期。\n' })
  try {
    const evidence = {
      kind: 'document',
      file: '原始资料/valid.md',
      locator: '第 1 段',
      excerpt: '友商已经进入二期…',
    }
    const unverified = await readOriginalEvidence(data, { ...evidence, verified: false })
    assert.equal(unverified.ok, true)
    assert.equal(unverified.kind, 'document')
    assert.equal(unverified.verified, false)
    assert.equal(unverified.highlight, undefined)
    const clipped = await readOriginalEvidence(data, { ...evidence, verified: true })
    assert.equal(clipped.ok, true)
    assert.equal(clipped.kind, 'document')
    assert.equal(clipped.verified, true)
    const highlight = clipped.highlight as { start: number; end: number } | undefined
    assert.ok(highlight && highlight.end > highlight.start)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-005: a zero-revenue quote does not claim target margin was reached', async () => {
  const { root, data } = makeData({
    '报价/报价单.csv': `${QUOTE_HEADER}\nQ-ZERO,零报价,客户A,工程,0,9%,0,0,0,0,0%,0,0%,0,0%,30%,是,0,2026-12-08\n`,
  })
  try {
    const result = await runQuotes(data, { asOf: '2026-12-18' })
    const quote = result.quotes[0]
    assert.equal(quote.verdict, '不能接')
    assert.equal(quote.trueMarginBps, null)
    assert.ok(quote.mustNegotiate.some((item) => item.key === 'price'))
    assert.doesNotMatch(quote.mustNegotiateText, /已达到目标毛利/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-006: non-contract boolean text stays unknown and does not create a risk', async () => {
  assert.equal(parseBoolean('yes'), null)
  assert.equal(parseBoolean('true'), null)
  assert.equal(parseBoolean('1'), null)
  assert.equal(parseBoolean('no'), null)
  const { root, data } = makeData(healthFiles(
    ['OPP-X,测试单,测试客户,张三,1000000,方案报价,2026-12-30,no,是,,,'],
    [],
    [],
  ))
  try {
    const result = await runHealth(data, { asOf: AS_OF })
    assert.equal(result.opportunities[0].risks.find((risk) => risk.id === 'decisionChain')!.state, '待核实')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-007: an unsupported cell in an ignored xlsx column does not reject the table', async () => {
  const { root, data } = makeData({})
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    const buffer = buildXlsx({
      sheets: [{
        name: '目标',
        xml: worksheetXml(
          inlineRow(1, ['季度', '目标金额', '辅助列'])
          + '<row r="2"><c r="A2" t="inlineStr"><is><t>2026Q4</t></is></c><c r="B2" t="inlineStr"><is><t>1000000</t></is></c><c r="C2" t="e"><v>#N/A</v></c></row>',
        ),
      }],
    })
    writeFileSync(join(data, '销售/目标.xlsx'), buffer)
    const table = await loadTable(data, 'targets')
    assert.equal(table.status, 'read')
    assert.equal(table.rows[0].fields.quarter, '2026Q4')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-008: single-sheet xlsx fallback reports and locates the real worksheet name', async () => {
  const { root, data } = makeData({})
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    const buffer = buildXlsx({
      sheets: [{ name: 'Sheet1', xml: worksheetXml(inlineRow(1, ['季度', '目标金额']) + inlineRow(2, ['2026Q4', '1000000'])) }],
    })
    writeFileSync(join(data, '销售/目标.xlsx'), buffer)
    const table = await loadTable(data, 'targets')
    assert.equal(table.status, 'read')
    assert.equal(table.sheet, 'Sheet1')
    assert.match(tableEvidence(table, table.rows[0], { columns: ['季度', '目标金额'] }).locator, /工作表「Sheet1」第 2 行/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-012: needsVerification lists every unverified deal instead of truncating at five', async () => {
  const opportunities = Array.from({ length: 6 }, (_, index) => `OPP-${index + 1},项目${index + 1},客户${index + 1},张三,1000000,方案报价,2026-12-30,未知,未知,,,`)
  const { root, data } = makeData(healthFiles(opportunities, [], []))
  try {
    const result = await runHealth(data, { asOf: AS_OF })
    assert.equal(result.unknownDealCount, 6)
    assert.equal(result.needsVerification.length, 6)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-013: an unreachable target price is not described as reachable at the floor price', async () => {
  const { root, data } = makeData({
    '报价/报价单.csv': `${QUOTE_HEADER}\nQ-T,目标价无解,客户,T,5000000,6%,1000000,1000,100000,1,85%,2000000,5%,60,10%,30%,是,30,2026-12-08\n`,
  })
  try {
    const result = await runQuotes(data, { asOf: AS_OF })
    const quote = result.quotes[0]
    assert.equal(quote.targetPriceCents, null)
    const priceTerm = quote.mustNegotiate.find((item) => item.key === 'price')
    assert.ok(priceTerm)
    assert.doesNotMatch(priceTerm.demand, /含税报价至少提到.*才能达到目标毛利/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-014: overview reports an unknown instead of crashing when an aggregate overflows', async () => {
  const { root, data } = makeData({
    '销售/目标.csv': '季度,目标金额\n2026Q4,0\n',
    '销售/商机表.csv': `${OPP_HEADER}\nOPP-A,A,客户A,张三,50000000000000,商务谈判,2026-12-30,是,是,,,\nOPP-B,B,客户B,张三,50000000000000,商务谈判,2026-12-30,是,是,,,\n`,
    '销售/合同.csv': '合同ID,签约日,合同金额\n',
    '销售/回款计划.csv': '应回款日,应回款金额,已回款金额\n',
  })
  try {
    const result = await runOverview(data, { asOf: AS_OF })
    assert.equal(result.figures.highConfidenceCents, null)
    assert.equal(result.figures.gapCents, null)
    assert.ok(result.unknowns.some((item: any) => item.item === '高置信在途' && /安全整数/.test(item.reason)))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-015: the price solver finds a finite floor price when the degenerate denominator is zero', async () => {
  const { root, data } = makeData({
    '报价/报价单.csv': `${QUOTE_HEADER}\nQ-FLOOR,边界报价,客户,T,100000000,0%,0,0,0,1,88%,0,0%,0,0%,30%,是,0,2026-12-08\n`,
  })
  try {
    const result = await runQuotes(data, { asOf: AS_OF })
    const quote = result.quotes[0]
    assert.ok(quote.floorPriceCents !== null)
    assert.ok(computeQuoteCosts({ ...quote.inputs, quoteAmountCents: quote.floorPriceCents }).grossMarginBps! >= quote.floorMarginBps)
    assert.ok(computeQuoteCosts({ ...quote.inputs, quoteAmountCents: quote.floorPriceCents - 1 }).grossMarginBps! < quote.floorMarginBps)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-016: heading lines do not become L1 paragraph text or trigger signals', async () => {
  const { root, data } = makeData({
    '销售/商机表.csv': `${OPP_HEADER}\nOPP-A,项目甲,客户甲,张三,1000000,方案报价,2026-12-30,是,是,,,\n`,
    '原始资料/L1/2026-12-10-客户甲-沟通.md': '# 竞品分析\n客户表示已经启动选型。\n',
  })
  try {
    const opportunities = await loadTable(data, 'opportunities')
    const l1 = await loadL1Sources(data, { opportunities })
    assert.equal(l1.signals.length, 0)
    assert.equal(l1.interactions[0].fields.excerpt, '客户表示已经启动选型。')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-017: evidence outside 原始资料 is not accepted as verified original material', async () => {
  const { root, data } = makeData({
    ...healthFiles(
      ['OPP-A,项目甲,客户甲,张三,1000000,方案报价,2026-12-30,是,是,,,'],
      ['S1,OPP-A,2026-11-20,竞品提及,友商出现,规则.json,第 1 段,竞品提及'],
    ),
    '规则.json': '{"note":"竞品提及"}\n',
  })
  try {
    const result = await runHealth(data, { asOf: AS_OF })
    assert.equal(result.opportunities[0].risks.find((risk) => risk.id === 'competitor')!.state, '待核实')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-018: the first heading after a preamble still attributes an L1 file', async () => {
  const { root, data } = makeData({
    '销售/商机表.csv': `${OPP_HEADER}\nOPP-A,项目甲,客户甲,张三,1000000,方案报价,2026-12-30,是,是,,,\n`,
    '原始资料/L1/2026-12-10-export.md': '会议导出（系统自动生成）\n\n# 客户甲沟通\n\n客户表示竞品已经出现。\n',
  })
  try {
    const opportunities = await loadTable(data, 'opportunities')
    const l1 = await loadL1Sources(data, { opportunities })
    assert.equal(l1.sources.read.length, 1)
    assert.equal(l1.interactions[0].fields.oppId, 'OPP-A')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-019: leading blank CSV records do not shift the header-relative row numbers', () => {
  const parsed = parseCsv('\n商机ID,商机名称\nOPP-A,项目甲\n')
  assert.deepEqual(parsed.headers, ['商机ID', '商机名称'])
  assert.equal(parsed.records[0].rowNumber, 2)
})

test('BUG-010: a missing opportunity table makes week-over-week unavailable instead of claiming no changes', async () => {
  const { root, data } = makeData({
    '销售/目标.csv': '季度,目标金额\n2026Q4,0\n',
    '销售/合同.csv': '合同ID,签约日,合同金额\n',
    '销售/回款计划.csv': '应回款日,应回款金额,已回款金额\n',
    '快照/2026-12-10.json': JSON.stringify({ format: 1, capturedAt: '2026-12-10', opportunities: {} }),
  })
  try {
    const result = await runOverview(data, { asOf: AS_OF })
    assert.equal(result.weekOverWeek.available, false)
    assert.match(result.weekOverWeek.reason ?? '', /商机表/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-011: a missing quote table names the unread file in the headline', async () => {
  const { root, data } = makeData({ '销售/目标.csv': '季度,目标金额\n2026Q4,0\n' })
  try {
    const result = await runQuotes(data, { asOf: AS_OF })
    assert.match(result.headline, /未读到/)
    assert.match(result.headline, /报价\/报价单\.csv/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-022: four-digit low years keep valid dates and quarters instead of turning into 500s', () => {
  assert.equal(parseIsoDate('0100-01-01') !== null, true)
  assert.equal(parseQuarter('0050Q4').label, '0050Q4')
  assert.equal(quarterOfDate('0100-01-01').label, '0100Q1')
})
