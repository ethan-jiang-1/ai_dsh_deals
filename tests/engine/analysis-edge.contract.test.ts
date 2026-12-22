import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expectReproFixed } from '../helpers/hunt2/repro-runner.ts'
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

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

test('BUG-140: previewPastedQuote 使用 quote-core 合法域，30 年/5000 天不再被静默截断', async () => {
  expectReproFixed('engine-analysis/repro-preview-warranty-clamp.ts')
  const snap: any = await buildHomeSnapshot(DEMO, { asOf: '2026-12-17' })
  const q = snap.quotes.quotes[0]
  q.inputs.quoteAmountCents = 1_330_000_000
  const preview: any = previewPastedQuote('质保 999 年、垫资 99999 天', snap, q.quoteId)
  assert.ok(preview)
  assert.equal(preview.simWarrantyYears, SANDBOX_INPUT_BOUNDS.warrantyYearsMax)
  assert.equal(preview.simFundingDays, SANDBOX_INPUT_BOUNDS.fundingDaysMax)
})

test('BUG-141: 无法归属的坏互动态行让停滞风险降为待核实，无坏行仍按旧接触判已发现', async () => {
  expectReproFixed('engine-analysis/repro-stagnation-unattributed-interaction.ts')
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
    const result: any = await runHealth(root, { asOf: '2026-12-25' })
    const opp = result.opportunities.find((o: any) => o.opportunityId === 'OPP-1')
    const stagnation = opp.risks.find((r: any) => r.id === 'stagnation')
    assert.equal(stagnation.state, '已发现')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-142: deals_scan asOf aligns its L1 caps window with deals_health', () =>
  expectReproFixed('engine-analysis/repro-scan-l1caps-asof.ts'))

test('BUG-161: 基线快照与当前商机零交集时不宣称没有变化，有交集且无变化仍说没有变化', async () => {
  expectReproFixed('engine-analysis/repro-weekly-no-overlap-no-change.ts')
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
  expectReproFixed('engine-analysis/repro-v2-anchor-none-matter-kind.ts')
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

test('BUG-163: 数据目录内符号链接表的内容改动改变 ledgerSignature，目录外链接仍忽略', () => {
  expectReproFixed('engine-analysis/repro-ledger-symlink-blind.ts')
})

test('BUG-170: ledgerSignature 的 quarter 规范为 asOf 季度，显式 quarter 不再误报漂移', () => {
  expectReproFixed('analysis-followup/repro-a-quarter-signature-drift.ts')
  const base = computeLedgerSignature(DEMO, { asOf: '2026-12-18', quarter: '2026Q4' })
  assert.equal(computeLedgerSignature(DEMO, { asOf: '2026-12-18', quarter: '2026Q1' }), base)
  assert.notEqual(
    computeLedgerSignature(DEMO, { asOf: 'not-a-date', quarter: '2026Q1' }),
    computeLedgerSignature(DEMO, { asOf: 'not-a-date', quarter: '2026Q4' }),
  )
})

test('BUG-171: 合法 >2MiB 表同尺寸改额（mtime 保留）仍改变 ledgerSignature', () => {
  expectReproFixed('analysis-followup/repro-b-signature-large-file-mtime.ts')
})

test('BUG-172: 首页报价警报人天徽标方向与偏差符号一致', async () => {
  expectReproFixed('analysis-followup/repro-c-positive-personday-badge.ts')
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

test('BUG-173: ledgerSignature 覆盖 快照/*.json 新增/改动', () => {
  expectReproFixed('analysis-followup/repro-d-signature-snapshot-blind.ts')
})

test('BUG-174: 两份同 capturedAt 的快照报 unknown，不静默按文件名取最后一份', () => {
  expectReproFixed('analysis-followup/repro-e-duplicate-snapshot-tie.ts')
})
