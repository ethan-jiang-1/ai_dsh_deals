import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import {
  foldDealsMatterEvent,
  INITIAL_DEALS_MATTER,
  previewPastedQuote,
} from '../../packages/dsh-deals-butler/src/engine/session-matter-core.ts'
import { SANDBOX_INPUT_BOUNDS } from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { runHealth } from '../../packages/dsh-deals-butler/src/engine/health.ts'
import { runOverview } from '../../packages/dsh-deals-butler/src/engine/overview.ts'
import { renderOverview } from '../../packages/dsh-deals-butler/src/tools/render.ts'
import { computeLedgerSignature } from '../../packages/dsh-deals-butler/src/engine/ledger-signature.ts'
import { loadTable } from '../../packages/dsh-deals-butler/src/engine/data.ts'
import { captureSnapshot } from '../../packages/dsh-deals-butler/src/engine/snapshot.ts'
import { DAY_MS, parseIsoDate, todayIso } from '../../packages/dsh-deals-butler/src/engine/dates.ts'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

function iso(ms: number) { return new Date(ms).toISOString().slice(0, 10) }

test('BUG-140: previewPastedQuote 使用 quote-core 合法域，30 年/5000 天不再被静默截断', async () => {
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-17' })
  const q = snap.quotes.quotes[0]
  q.inputs.quoteAmountCents = 1_330_000_000
  const legal: any = previewPastedQuote('质保 30 年、垫资 5000 天', snap, q.quoteId)
  assert.ok(legal)
  assert.equal(legal.simWarrantyYears, 30)
  assert.equal(legal.simFundingDays, 5000)
  const clamped: any = previewPastedQuote('质保 999 年、垫资 99999 天', snap, q.quoteId)
  assert.ok(clamped)
  assert.equal(clamped.simWarrantyYears, SANDBOX_INPUT_BOUNDS.warrantyYearsMax)
  assert.equal(clamped.simFundingDays, SANDBOX_INPUT_BOUNDS.fundingDaysMax)
})

test('BUG-141: 无法归属的坏互动态行让停滞风险降为待核实，无坏行仍按旧接触判已发现', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug141-'))
  try {
    mkdirSync(join(root, '销售'), { recursive: true })
    mkdirSync(join(root, '原始资料'), { recursive: true })
    writeFileSync(join(root, '销售/商机表.csv'),
      '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\n'
      + 'OPP-1,单,甲,1000,方案报价,2026-12-30,是,是\n')
    writeFileSync(join(root, '销售/互动态.csv'),
      '商机ID,日期,是否实质,来源文件,定位,原文摘录\n'
      + 'OPP-1,2026-12-01,是,原始资料/a.md,第 1 段,hello\n')
    writeFileSync(join(root, '原始资料/a.md'), 'hello')
    const clean: any = await runHealth(root, { asOf: '2026-12-25' })
    assert.equal(clean.opportunities[0].risks.find((r: any) => r.id === 'stagnation').state, '已发现')

    writeFileSync(join(root, '销售/互动态.csv'),
      '商机ID,日期,是否实质,来源文件,定位,原文摘录\n'
      + 'OPP-1,2026-12-01,是,原始资料/a.md,第 1 段,hello\n'
      + ',bad-date,是,原始资料/a.md,第 1 段,hello\n')
    const degraded: any = await runHealth(root, { asOf: '2026-12-25' })
    assert.equal(degraded.opportunities[0].risks.find((r: any) => r.id === 'stagnation').state, '待核实')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-142: deals_scan asOf aligns its L1 caps window with deals_health', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug142-'))
  try {
    const data = join(root, '生意管家')
    mkdirSync(join(data, '销售'), { recursive: true })
    mkdirSync(join(data, '原始资料', 'L1'), { recursive: true })
    const todayMs = parseIsoDate(todayIso())!
    const healthAsOf = iso(todayMs - 4 * DAY_MS)
    const docDate = iso(todayMs - 32 * DAY_MS)
    writeFileSync(join(data, '销售/商机表.csv'),
      'deal_code,deal_title,account_name,amount_wan,deal_stage,预计签约日\n'
      + 'OPP-701,港口调度升级,华东客户,500,商务谈判,2026-12-29\n')
    writeFileSync(join(data, '原始资料/L1', `${docDate}-华东客户-会议.md`), '# 华东客户沟通\n\n客户提到友商已给出比价方案。\n')
    writeFileSync(join(data, '数据源映射.json'), JSON.stringify({
      schemaVersion: 1, unit: 'wan',
      fields: {
        id: { sourceColumn: 'deal_code' }, name: { sourceColumn: 'deal_title' },
        customer: { sourceColumn: 'account_name' }, amount: { sourceColumn: 'amount_wan' },
        stage: { sourceColumn: 'deal_stage' }, budgetSeen: { sourceColumn: null },
        decisionMakerSeen: { sourceColumn: null },
      },
      l1Caps: { maxDays: 30 },
    }))
    const health: any = await runHealth(data, { asOf: healthAsOf })
    assert.ok(health.sources.read.some((s: any) => s.origin === 'l1' && s.file.includes(docDate)))
    const tools = new Map<string, any>()
    registerTools({
      tools: { register(t: any) { tools.set(t.name, t); return () => {} }, guard() { return () => {} } },
      workingDirectory: { async ensure() { return root }, get() { return root } },
    } as any, {})
    const scan: any = await tools.get('deals_scan').execute({ asOf: healthAsOf }, { agent: {}, callId: 'bug142', signal: new AbortController().signal })
    assert.equal(scan.l1.read, 1)
    assert.ok(scan.filesRead.some((f: any) => String(f.file).includes(docDate)))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-161: 基线快照与当前商机零交集时不宣称没有变化，有交集且无变化仍说没有变化', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug161-'))
  try {
    mkdirSync(join(root, '销售'), { recursive: true })
    mkdirSync(join(root, '快照'), { recursive: true })
    writeFileSync(join(root, '销售/目标.csv'), '季度,目标金额\n2026Q4,1000000\n')
    writeFileSync(join(root, '销售/合同.csv'), '合同ID,签约日,合同金额\n')
    writeFileSync(join(root, '销售/商机表.csv'),
      '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\n'
      + 'OPP-1,测试单,甲,5000,方案报价,2026-12-20,是,是\n')
    writeFileSync(join(root, '快照/2026-12-10.json'), JSON.stringify({
      format: 1, capturedAt: '2026-12-10',
      opportunities: { 'OPP-OTHER': { amountCents: 500000, stage: '方案报价' } },
    }))
    const disjoint: any = await runOverview(root, { asOf: '2026-12-17' })
    assert.equal(disjoint.weekOverWeek.comparedCount, 0)
    assert.doesNotMatch(renderOverview(disjoint), /金额和阶段都没有变化/)

    writeFileSync(join(root, '快照/2026-12-10.json'), JSON.stringify({
      format: 1, capturedAt: '2026-12-10',
      opportunities: { 'OPP-1': { amountCents: 500000, stage: '方案报价' } },
    }))
    const result: any = await runOverview(root, { asOf: '2026-12-17' })
    assert.equal(result.weekOverWeek.available, true)
    assert.equal(result.weekOverWeek.comparedCount, 1)
    assert.equal(result.weekOverWeek.changes.length, 0)
    assert.match(renderOverview(result), /金额和阶段都没有变化/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-162: schemaVersion 2 deal-canvas anchorType=none 折为 deal，quote 锚点仍为 quote', () => {
  const meta = (anchorType: string) => ({
    schemaVersion: 2, kind: 'deal-canvas', anchorType,
    anchorId: anchorType === 'quote' ? 'Q-1' : '', anchorLabel: '', title: 't',
    asOf: '2026-12-18', ledgerSignature: 'sig', verdict: '待核实', confidence: '推断', evidenceRouteCompatible: true,
  })
  const none = foldDealsMatterEvent(INITIAL_DEALS_MATTER, { type: 'tool/result', data: { meta: meta('none') } })
  assert.equal(none.matterKind, 'deal')
  const quote = foldDealsMatterEvent(INITIAL_DEALS_MATTER, { type: 'tool/result', data: { meta: meta('quote') } })
  assert.equal(quote.matterKind, 'quote')
})

test('BUG-163: 数据目录内符号链接表的内容改动改变 ledgerSignature，目录外链接仍忽略', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug163-'))
  try {
    const data = join(root, '生意管家')
    mkdirSync(join(data, '销售'), { recursive: true })
    mkdirSync(join(data, '原始资料'), { recursive: true })
    const real = join(data, '原始资料/真实商机表.csv')
    const header = '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\n'
    writeFileSync(real, header + 'OPP-1,单,甲,1000,方案报价,2026-12-30,是,是\n')
    symlinkSync('../原始资料/真实商机表.csv', join(data, '销售/商机表.csv'))
    const t1: any = await loadTable(data, 'opportunities')
    assert.equal(t1.status, 'read')
    const s1 = computeLedgerSignature(data, { asOf: '2026-12-18', quarter: '2026Q4' })
    writeFileSync(real, header + 'OPP-1,单,甲,999999,方案报价,2026-12-30,是,是\n')
    const s2 = computeLedgerSignature(data, { asOf: '2026-12-18', quarter: '2026Q4' })
    assert.notEqual(s2, s1)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-170: ledgerSignature 的 quarter 规范为 asOf 季度，显式 quarter 不再误报漂移', () => {
  const base = computeLedgerSignature(DEMO, { asOf: '2026-12-18', quarter: '2026Q4' })
  assert.equal(computeLedgerSignature(DEMO, { asOf: '2026-12-18', quarter: '2026Q1' }), base)
  assert.notEqual(
    computeLedgerSignature(DEMO, { asOf: 'not-a-date', quarter: '2026Q1' }),
    computeLedgerSignature(DEMO, { asOf: 'not-a-date', quarter: '2026Q4' }),
  )
})

test('BUG-171: 合法 >2MiB 表同尺寸改额（mtime 保留）仍改变 ledgerSignature', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug171-'))
  try {
    const data = join(root, '生意管家')
    mkdirSync(join(data, '销售'), { recursive: true })
    const header = '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注\n'
    const pad = '甲'.repeat(300)
    let body = ''
    for (let i = 0; i < 3000; i += 1) body += `OPP-${i},${pad}${i},客户,张三,1000000,方案报价,2026-12-30,是,是,,,\n`
    const file = join(data, '销售/商机表.csv')
    writeFileSync(file, header + body)
    assert.ok(statSync(file).size > 2 * 1024 * 1024)
    const sig1 = computeLedgerSignature(data, { asOf: '2026-12-18', quarter: '2026Q4' })
    const st = statSync(file)
    const body2 = body.replace('OPP-0,' + pad + '0,客户,张三,1000000,', 'OPP-0,' + pad + '0,客户,张三,9000000,')
    writeFileSync(file, header + body2)
    utimesSync(file, st.atimeMs / 1000, st.mtimeMs / 1000)
    const t: any = await loadTable(data, 'opportunities')
    assert.equal(t.rows[0].fields.amount, '9000000')
    const sig2 = computeLedgerSignature(data, { asOf: '2026-12-18', quarter: '2026Q4' })
    assert.notEqual(sig2, sig1)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-172: 首页报价警报人天徽标方向与偏差符号一致', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug172-'))
  try {
    const data = join(root, '生意管家')
    cpSync(DEMO, data, { recursive: true })
    const quoteFile = join(data, '报价/报价单.csv')
    const lines = readFileSync(quoteFile, 'utf8').split('\n')
    const cols = lines[1].split(',')
    cols[7] = '800'
    lines[1] = cols.join(',')
    writeFileSync(quoteFile, lines.join('\n'))
    const snap: any = await buildHomeSnapshot(data, { asOf: '2026-12-18' })
    const q = snap.quotes.quotes[0]
    const pd = q.historyDeviation.items.find((i: any) => i.key === 'personDays')
    assert.ok(pd.flagged && pd.deviationBps < 0)
    const alert = (snap.crossBrief.priorityAlerts ?? []).find((a: any) => a.id === 'quote-breach')
    assert.ok((alert?.linkedBadges ?? []).some((badge: string) => badge.includes('人天偏低')))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-173: ledgerSignature 覆盖 快照/*.json 新增/改动', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug173-'))
  try {
    const data = join(root, '生意管家')
    cpSync(DEMO, data, { recursive: true })
    rmSync(join(data, '快照'), { recursive: true, force: true })
    const sig1 = computeLedgerSignature(data, { asOf: '2026-12-18', quarter: '2026Q4' })
    const cap: any = await captureSnapshot(data, '2026-12-11')
    assert.equal(cap.status, 'written')
    const sig2 = computeLedgerSignature(data, { asOf: '2026-12-18', quarter: '2026Q4' })
    assert.notEqual(sig2, sig1)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-174: 两份同 capturedAt 的快照报 unknown，不静默按文件名取最后一份', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug174-'))
  try {
    const data = join(root, '生意管家')
    mkdirSync(join(data, '销售'), { recursive: true })
    mkdirSync(join(data, '快照'), { recursive: true })
    writeFileSync(join(data, '销售/目标.csv'), '季度,目标金额\n2026Q4,10000000\n')
    writeFileSync(join(data, '销售/合同.csv'), '合同ID,签约日,合同金额\n')
    writeFileSync(join(data, '销售/回款计划.csv'), '合同ID,应回款日,应回款金额,已回款金额\n')
    writeFileSync(join(data, '销售/商机表.csv'), [
      '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注',
      'OPP-1,测试单,客户A,张三,5000000,方案报价,2026-12-30,是,是,,,',
    ].join('\n'))
    const mk = (amount: number) => JSON.stringify({ format: 1, capturedAt: '2026-12-10', opportunities: { 'OPP-1': { amountCents: amount, stage: '方案报价' } } })
    writeFileSync(join(data, '快照/a.json'), mk(1000000))
    writeFileSync(join(data, '快照/z.json'), mk(5000000))
    const snap: any = await buildHomeSnapshot(data, { asOf: '2026-12-18' })
    assert.ok(snap.overview.unknowns.some((u: any) => /快照|capturedAt|基线/.test(u.item + u.reason)))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
