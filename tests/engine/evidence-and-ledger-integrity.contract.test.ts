import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTable } from '../../packages/dsh-deals-butler/src/engine/ledger/context.ts'
import { runHealth } from '../../packages/dsh-deals-butler/src/engine/health.ts'
import { runOverview } from '../../packages/dsh-deals-butler/src/engine/overview.ts'
import { computeQuoteCosts, runQuotes } from '../../packages/dsh-deals-butler/src/engine/quote.ts'
import { listSnapshots } from '../../packages/dsh-deals-butler/src/engine/snapshot.ts'
import { renderHealth, renderOverview, renderQuotes } from '../../packages/dsh-deals-butler/src/tools/render.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const AS_OF = '2026-12-17'
const OPP_HEADER = '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注'
const INTERACTION_HEADER = '互动ID,商机ID,日期,类型,是否实质,参与角色,摘要,来源文件,定位,原文摘录'
const SIGNAL_HEADER = '信号ID,商机ID,日期,类型,内容,来源文件,定位,原文摘录'
const QUOTE_HEADER = '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期'
const HEALTHY_QUOTE = 'Q-GOOD,健康报价,客户A,工程,15000000,9%,4000000,1000,1500,2,1%,0,5%,0,12%,30%,是,200,2026-12-08'

function makeData(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'deals-hardening-'))
  const data = join(root, '生意管家')
  for (const [relative, content] of Object.entries(files)) {
    const target = join(data, relative)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, content)
  }
  return { root, data }
}

function baseFiles(opportunities: any, signals: any[] = [], interactions: any[] = []) {
  return {
    '销售/商机表.csv': `${OPP_HEADER}\n${opportunities.join('\n')}\n`,
    '销售/互动态.csv': `${INTERACTION_HEADER}\n${interactions.join('\n')}${interactions.length > 0 ? '\n' : ''}`,
    '销售/信号.csv': `${SIGNAL_HEADER}\n${signals.join('\n')}${signals.length > 0 ? '\n' : ''}`,
  }
}

test('malformed relevant signal rows downgrade competitor and promise risks instead of claiming no signal', async () => {
  const { root, data } = makeData(baseFiles(
    ['OPP-X,测试单,测试客户,张三,1000000,方案报价,2026-12-30,是,是,,,'],
    [
      'S1,OPP-X,not-a-date,竞品提及,友商出现,原始资料/valid.md,第 1 段,友商出现。',
      'S2,OPP-X,not-a-date,销售承诺,月底前给方案,原始资料/valid.md,第 1 段,月底前给方案。',
    ],
  ))
  try {
    const result = await runHealth(data, { asOf: AS_OF })
    const risks = result.opportunities[0].risks
    const competitor = risks.find((risk) => risk.id === 'competitor')
    const promise = risks.find((risk) => risk.id === 'promiseBubble')
    assert.equal(competitor!.state, '待核实')
    assert.match(competitor!.detail, /无法解析/)
    assert.equal(promise!.state, '待核实')
    assert.match(promise!.detail, /尚未解析清楚/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('decision-chain priority: a known missing side wins over an unknown side', async () => {
  const { root, data } = makeData(baseFiles([
    'OPP-F,缺拍板,客户A,张三,1000000,方案报价,2026-12-30,否,未知,,,',
    'OPP-U,都未知,客户B,张三,1000000,方案报价,2026-12-30,未知,未知,,,',
    'OPP-T,都见到,客户C,张三,1000000,方案报价,2026-12-30,是,是,,,',
  ]))
  try {
    const result = await runHealth(data, { asOf: AS_OF })
    const byId = new Map(result.opportunities.map((item) => [item.opportunityId, item]))
    const missing = byId.get('OPP-F')!.risks.find((risk) => risk.id === 'decisionChain')
    const unknown = byId.get('OPP-U')!.risks.find((risk) => risk.id === 'decisionChain')
    const clear = byId.get('OPP-T')!.risks.find((risk) => risk.id === 'decisionChain')
    assert.equal(missing!.state, '已发现')
    assert.match(missing!.detail, /拍板人/)
    assert.match(missing!.detail, /预算口字段未知/)
    assert.equal(unknown!.state, '待核实')
    assert.equal(clear!.state, '未见异常')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('evidence cannot point back to a contract table or a local snapshot', async () => {
  const { root, data } = makeData({
    ...baseFiles(
      ['OPP-X,测试单,测试客户,张三,1000000,方案报价,2026-12-30,是,是,,,'],
      [
        'S1,OPP-X,2026-11-20,竞品提及,友商出现,销售/信号.csv,第 2 行,友商出现。',
        'S2,OPP-X,2026-11-20,关键人失联,原对接人离职,快照/2026-12-10.json,第 1 行,"OPP-X"',
      ],
    ),
    '快照/2026-12-10.json': '{"format":1,"capturedAt":"2026-12-10","opportunities":{"OPP-X":{"amountCents":1000000,"stage":"方案报价"}}}\n',
  })
  try {
    const result = await runHealth(data, { asOf: AS_OF })
    const risks = result.opportunities[0].risks
    const competitor = risks.find((risk) => risk.id === 'competitor')
    const keyContact = risks.find((risk) => risk.id === 'keyContact')
    assert.equal(competitor!.state, '待核实')
    assert.match(competitor!.detail, /中间表或本地快照/)
    assert.equal(keyContact!.state, '待核实')
    assert.match(keyContact!.detail, /中间表或本地快照/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('valid document evidence adds bytes and sha256 to the source list', async () => {
  const { root, data } = makeData({
    ...baseFiles(
      ['OPP-X,测试单,测试客户,张三,1000000,方案报价,2026-12-30,是,是,,,'],
      ['S1,OPP-X,2026-11-20,竞品提及,友商出现,原始资料/valid.md,第 1 段,友商已经进入二期。'],
    ),
    '原始资料/valid.md': '友商已经进入二期。\n',
  })
  try {
    const result = await runHealth(data, { asOf: AS_OF })
    assert.equal(result.opportunities[0].risks.find((risk) => risk.id === 'competitor')!.state, '已发现')
    const source = result.sources.read.find((item) => item.file === '原始资料/valid.md')
    assert.ok(source, 'the valid evidence source should be listed')
    assert.equal(typeof source.bytes, 'number')
    assert.match(source.sha256 ?? '', /^[0-9a-f]{64}$/)
    assert.ok(result.evidenceChecks.some((item: any) => item.file === '原始资料/valid.md' && item.failed === 0))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('symlinked table files and evidence sources are rejected instead of escaping the data folder', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-hardening-symlink-'))
  const data = join(root, '生意管家')
  const outside = join(root, 'outside')
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    mkdirSync(join(data, '原始资料'), { recursive: true })
    mkdirSync(outside, { recursive: true })
    writeFileSync(join(outside, 'targets.csv'), '季度,目标金额\n2026Q4,1\n')
    writeFileSync(join(outside, 'valid.md'), '友商已经进入二期。\n')
    symlinkSync(join(outside, 'targets.csv'), join(data, '销售', '目标.csv'), 'file')
    symlinkSync(join(outside, 'valid.md'), join(data, '原始资料', 'link.md'), 'file')
    writeFileSync(join(data, '销售', '商机表.csv'), `${OPP_HEADER}\nOPP-X,测试单,测试客户,张三,1000000,方案报价,2026-12-30,是,是,,,\n`)
    writeFileSync(join(data, '销售', '互动态.csv'), `${INTERACTION_HEADER}\n`)
    writeFileSync(join(data, '销售', '信号.csv'), `${SIGNAL_HEADER}\nS1,OPP-X,2026-11-20,竞品提及,友商出现,原始资料/link.md,第 1 段,友商已经进入二期。\n`)

    const table = await loadTable(data, 'targets')
    assert.equal(table.status, 'error')
    assert.match(table.reason ?? '', /符号链接/)

    const health = await runHealth(data, { asOf: AS_OF })
    const competitor = health.opportunities[0].risks.find((risk) => risk.id === 'competitor')
    assert.equal(competitor!.state, '待核实')
    assert.match(competitor!.detail, /符号链接/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a symlinked snapshot directory is reported as outside the data folder', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-hardening-snapshot-symlink-'))
  const data = join(root, '生意管家')
  const outside = join(root, 'outside-snapshots')
  try {
    mkdirSync(data, { recursive: true })
    mkdirSync(outside, { recursive: true })
    writeFileSync(join(outside, '2026-12-10.json'), '{"capturedAt":"2026-12-10","opportunities":{}}\n')
    symlinkSync(outside, join(data, '快照'), 'dir')
    const result = await listSnapshots(data)
    assert.equal(result.snapshots.length, 0)
    assert.ok(result.skipped.some((item) => item.file === '快照' && /符号链接/.test(item.reason)))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('overview and quote outputs carry rulesSource/rulesWarnings and render them', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-hardening-rules-'))
  const data = join(root, '生意管家')
  cpSync(DEMO, data, { recursive: true })
  writeFileSync(join(data, '规则.json'), JSON.stringify({ risk: { stagnationDays: 0 }, unknownKey: 1 }))
  try {
    const overview = await runOverview(data, { asOf: AS_OF })
    const health = await runHealth(data, { asOf: AS_OF })
    const quotes = await runQuotes(data, { asOf: AS_OF })
    for (const result of [overview, health, quotes]) {
      assert.equal(result.rulesSource?.status, 'read')
      assert.ok(result.rulesWarnings.some((warning: any) => warning.includes('risk.stagnationDays')))
      assert.ok(result.rulesWarnings.some((warning: any) => warning.includes('unknownKey')))
    }
    for (const text of [renderOverview(overview), renderHealth(health), renderQuotes(quotes)]) {
      assert.match(text, /规则/)
      assert.match(text, /risk\.stagnationDays/)
      assert.match(text, /unknownKey/)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('duplicate opportunity IDs are deduped first-row-wins and reported by overview and health', async () => {
  const { root, data } = makeData({
    '销售/商机表.csv': `${OPP_HEADER}\nOPP-D,第一行,客户A,张三,1000000,商务谈判,2026-12-20,是,是,,,\nOPP-D,第二行,客户A,张三,2000000,商务谈判,2026-12-20,是,是,,,\n`,
    '销售/互动态.csv': `${INTERACTION_HEADER}\n`,
    '销售/信号.csv': `${SIGNAL_HEADER}\n`,
  })
  try {
    const overview = await runOverview(data, { asOf: AS_OF })
    assert.equal(overview.figures.highConfidenceCents, 100000000)
    assert.ok(overview.unknowns.some((item: any) => item.item === '商机表' && /重复/.test(item.reason)))

    const health = await runHealth(data, { asOf: AS_OF })
    assert.equal(health.opportunities.length, 1)
    assert.equal(health.opportunities[0].name, '第一行')
    assert.ok(health.unknowns.some((item) => item.item === '商机表' && /重复/.test(item.reason)))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('duplicate quote IDs are deduped first-row-wins and reported', async () => {
  const { root, data } = makeData({
    '报价/报价单.csv': `${QUOTE_HEADER}\n${HEALTHY_QUOTE}\nQ-GOOD,第二行,客户B,工程,20000000,9%,4000000,1000,1500,2,1%,0,5%,0,12%,30%,是,200,2026-12-08\n`,
  })
  try {
    const result = await runQuotes(data, { asOf: AS_OF })
    assert.equal(result.quotes.length, 1)
    assert.equal(result.quotes[0].project, '健康报价')
    assert.ok(result.unknowns.some((item) => item.item === '报价单' && /重复/.test(item.reason)))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('quote bounds isolate a bad row and a no-finite-solution quote still renders', async () => {
  const noSolution = 'Q-NOSOL,无解报价,客户C,工程,15000000,9%,4000000,1000,1500,100,100%,0,5%,0,12%,30%,是,200,2026-12-08'
  const outOfBounds = 'Q-BAD,越界报价,客户B,工程,999999999999999,9%,4000000,1000,1500,2,1%,0,5%,0,12%,30%,是,200,2026-12-08'
  const { root, data } = makeData({
    '报价/报价单.csv': `${QUOTE_HEADER}\n${HEALTHY_QUOTE}\n${noSolution}\n${outOfBounds}\n`,
  })
  try {
    const result = await runQuotes(data, { asOf: AS_OF })
    assert.equal(result.quotes.length, 2)
    assert.ok(result.invalidQuotes.some((item) => item.quoteId === 'Q-BAD' && /含税报价/.test(item.reason)))
    const noSolutionQuote = result.quotes.find((item) => item.quoteId === 'Q-NOSOL')
    assert.equal(noSolutionQuote!.floorPriceCents, null)
    assert.ok(noSolutionQuote!.unknowns.some((item) => item.item === '报价底线'))
    assert.equal(result.quotes.find((item) => item.quoteId === 'Q-GOOD')!.verdict, '能接')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('floor and target prices are the lowest integer cents that meet their margins', async () => {
  const result = await runQuotes(DEMO, { asOf: AS_OF })
  const quote = result.quotes[0]
  assert.ok(computeQuoteCosts({ ...quote.inputs, quoteAmountCents: quote.floorPriceCents! }).grossMarginBps! >= quote.floorMarginBps)
  assert.ok(computeQuoteCosts({ ...quote.inputs, quoteAmountCents: quote.floorPriceCents! - 1 }).grossMarginBps! < quote.floorMarginBps)
  assert.ok(computeQuoteCosts({ ...quote.inputs, quoteAmountCents: quote.targetPriceCents! }).grossMarginBps! >= quote.targetMarginBps)
  assert.ok(computeQuoteCosts({ ...quote.inputs, quoteAmountCents: quote.targetPriceCents! - 1 }).grossMarginBps! < quote.targetMarginBps)
})
