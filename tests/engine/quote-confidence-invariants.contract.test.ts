/**
 * 报价研判置信度与历史基线门槛（2026-12-27 hunt：BUG-531..532）。
 *
 * - BUG-531：fixed-delivery 省略 scopeDefined 必须与显式 null 同义
 *   （confidence 降为推断，并在 deals_analyze_deal 的 unknowns 记「范围边界」）。
 * - BUG-532：deals_analyze_deal 的 historyBaseline 必须按 规则.json 的
 *   minHistoricalSamples / historyDeviationThresholdBps 拒绝样本不足或 caller 自证的基线。
 *
 * BUG-531 / BUG-532 守卫断言修复后的合同期望。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  evaluateDealEconomics,
  type DealAnalyzeInput,
} from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import type { QuoteCalcInput } from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { loadLayer0ExampleDeals } from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'

const WORKSPACE = fileURLToPath(new URL('../../deals-workspace/', import.meta.url))
const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

// 「healthy quote」：scopeDefined=true 时 能接/已证实；显式 null 时 有条件接/推断。
// scopeDefined 故意不在对象字面量里：quoteInput schema 的 required 也不含它（省略是合法输入）。
const HEALTHY_QUOTE = {
  quoteAmountCents: 1_500_000_000,
  vatRateBps: 900,
  directCostCents: 400_000_000,
  personDaysHundredths: 100_000,
  dayRateCents: 150_000,
  warrantyYears: 2,
  warrantyRateBps: 100,
  avgFundedCents: 0,
  annualCapitalRateBps: 500,
  fundingDays: 0,
  surchargeRateBps: 1200,
  advanceRatioBps: 3000,
  plannedDurationDays: 200,
}

function fixedInput(quoteInput: QuoteCalcInput): DealAnalyzeInput {
  return {
    archetypeId: 'fixed-delivery',
    dealId: 'FD-531',
    title: 'scopeDefined omitted',
    customer: 'C',
    asOf: '2026-12-27',
    fixedDelivery: { quoteInput },
    unknowns: [],
    evidence: [{
      evidenceId: 'ev1',
      kind: 'document',
      file: '原始资料/a.md',
      locator: '第 1 段',
      excerpt: 'x',
      verified: true,
    }],
  }
}

async function withTempRoot(prefix: string, fn: (root: string) => Promise<void>): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), prefix))
  try {
    await fn(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function mockAnalyzeTool(dataDir: string): any {
  const tools: any[] = []
  const ctx: any = {
    tools: {
      register(tool: any) {
        tools.push(tool)
        return () => {}
      },
      guard() {
        return () => {}
      },
    },
    workingDirectory: {
      async ensure() {
        return WORKSPACE
      },
      get() {
        return WORKSPACE
      },
    },
  }
  registerTools(ctx, { dataDir })
  const analyze = tools.find((tool) => tool.name === 'deals_analyze_deal')
  assert.ok(analyze, 'deals_analyze_deal 必须注册')
  return analyze
}

function execAnalyze(analyze: any, args: Record<string, unknown>): Promise<any> {
  return analyze.execute(args, { agent: {}, callId: 'kb-quote-confidence', signal: new AbortController().signal })
}

// 正向对照：省略不是唯一的合法形态；true 仍然 已证实，显式 null 仍然 推断。
test('fixed-delivery scopeDefined=true 与显式 null 的置信度对照（BUG-531 正向对照）', () => {
  const withTrue = evaluateDealEconomics(fixedInput({ ...HEALTHY_QUOTE, scopeDefined: true }))
  assert.equal(withTrue.verdict, '能接')
  assert.equal(withTrue.confidence, '已证实')
  const withNull = evaluateDealEconomics(fixedInput({ ...HEALTHY_QUOTE, scopeDefined: null }))
  assert.equal(withNull.verdict, '有条件接')
  assert.equal(withNull.confidence, '推断')
  assert.ok(withNull.clauses.some((clause) => clause.key === 'fixed.scope'))
})

test('fixed-delivery 省略 scopeDefined 与 null 同义且置信度降级', () => {
  const withTrue = evaluateDealEconomics(fixedInput({ ...HEALTHY_QUOTE, scopeDefined: true }))
  const withNull = evaluateDealEconomics(fixedInput({ ...HEALTHY_QUOTE, scopeDefined: null }))
  const omitted = evaluateDealEconomics(fixedInput(HEALTHY_QUOTE as unknown as QuoteCalcInput))

  assert.equal(withTrue.verdict, '能接', 'fixture: scopeDefined=true 的健康报价应为 能接')
  assert.equal(withTrue.confidence, '已证实', 'fixture: scopeDefined=true 的健康报价应为 已证实')
  assert.equal(withNull.verdict, '有条件接', 'fixture: scopeDefined=null 时应有 fixed.scope 条款')
  assert.equal(withNull.confidence, '推断', 'fixture: scopeDefined=null 时置信度应为 推断')
  assert.equal(omitted.verdict, withNull.verdict, 'fixture: 省略 scopeDefined 的 verdict 已与 null 同口径')
  assert.deepEqual(
    omitted.clauses.map((clause) => clause.key),
    withNull.clauses.map((clause) => clause.key),
    'fixture: 省略 scopeDefined 的 clauses 已与 null 同口径',
  )
  assert.equal(
    omitted.confidence,
    withNull.confidence,
    `BUG-531: fixed-delivery 省略 scopeDefined 的 confidence 必须与显式 null 一致（omitted=${omitted.confidence}, null=${withNull.confidence}）`,
  )
})

test('deals_analyze_deal 省略 scopeDefined 时报告范围未知并降级', async () => {
  await withTempRoot('deals-known-bug-531-tool-', async (root) => {
    const dataDir = join(root, '生意管家')
    cpSync(DEMO, dataDir, { recursive: true })
    const analyze = mockAnalyzeTool(dataDir)

    const sample = loadLayer0ExampleDeals('fixed-delivery')[0]!.sampleDeal as any
    const quoteInput = structuredClone(sample.fixedDelivery.quoteInput)
    const { scopeDefined: _omitted, ...omittedQuoteInput } = quoteInput
    const baseArgs = {
      asOf: '2026-12-27',
      dealId: 'SCOPE-531',
      title: 'scopeDefined omitted',
      customer: '江北机场',
      archetypeId: 'fixed-delivery',
      unknowns: [],
      evidence: [{ file: '原始资料/2026-12-12-江北机场-标前沟通.md', locator: '第 1 段', excerpt: '技术评标材料已完成。' }],
    }

    const omitted = await execAnalyze(analyze, { ...baseArgs, fixedDelivery: { quoteInput: omittedQuoteInput } })
    const explicitNull = await execAnalyze(analyze, {
      ...baseArgs,
      dealId: 'SCOPE-531-NULL',
      fixedDelivery: { quoteInput: { ...quoteInput, scopeDefined: null } },
    })

    assert.equal(omitted.evidence[0]?.verified, true, 'fixture: 证据原文校验应通过')
    assert.equal(explicitNull.confidence, '推断', 'fixture: scopeDefined=null 时 confidence 应为 推断')
    assert.ok(
      explicitNull.unknowns.some((unknown: any) => unknown.item === '范围边界'),
      'fixture: scopeDefined=null 时应给出范围边界 unknown',
    )
    assert.ok(
      omitted.unknowns.some((unknown: any) => /范围边界/.test(`${unknown.item} ${unknown.reason}`)),
      `BUG-531: deals_analyze_deal 省略 scopeDefined 时必须给出「范围边界」unknown，实际 unknowns=${JSON.stringify(omitted.unknowns)}`,
    )
    assert.equal(
      omitted.confidence,
      explicitNull.confidence,
      `BUG-531: deals_analyze_deal 省略 scopeDefined 的 confidence 必须与显式 null 一致（omitted=${omitted.confidence}, null=${explicitNull.confidence}）`,
    )
  })
})

test('deals_analyze_deal historyBaseline 必须按 规则.json 的 minHistoricalSamples 拒绝样本不足的基线', async () => {
  await withTempRoot('deals-known-bug-532-', async (root) => {
    const dataDir = join(root, '生意管家')
    cpSync(DEMO, dataDir, { recursive: true })
    const analyze = mockAnalyzeTool(dataDir)

    const sample = loadLayer0ExampleDeals('fixed-delivery')[0]!.sampleDeal as any
    const quoteInput = structuredClone(sample.fixedDelivery.quoteInput)
    const baseArgs = {
      asOf: '2026-12-27',
      dealId: 'HS-532',
      title: 'history sample size',
      customer: '',
      archetypeId: 'fixed-delivery',
      unknowns: [],
      evidence: [],
    }
    const argsWith = (sampleSize: number, thresholdBps = 1500) => ({
      ...baseArgs,
      fixedDelivery: {
        quoteInput,
        historyBaseline: {
          projectType: '工程',
          sampleSize,
          personDaysHundredths: 160000,
          dayRateCents: 180000,
          durationDays: 150,
          thresholdBps,
        },
      },
    })

    // 正向对照：sampleSize=2 达到 minHistoricalSamples=2，历史人天压力仍应触发。
    const atMin = await execAnalyze(analyze, argsWith(2))
    assert.ok(atMin.historyNote, 'fixture: sampleSize=2 达到 minHistoricalSamples=2 时应触发历史人天压力提醒')

    for (const sampleSize of [1, 0]) {
      const below = await execAnalyze(analyze, argsWith(sampleSize))
      assert.equal(
        below.historyNote,
        undefined,
        `BUG-532: sampleSize=${sampleSize} 低于 minHistoricalSamples=2 时不得触发历史人天压力，实际 historyNote=${JSON.stringify(below.historyNote)}`,
      )
      assert.ok(
        below.unknowns.some((unknown: any) => /历史|样本/.test(`${unknown.item} ${unknown.reason}`)),
        `BUG-532: sampleSize=${sampleSize} 的 historyBaseline 被拒绝时必须写入 unknown，实际 unknowns=${JSON.stringify(below.unknowns)}`,
      )
    }

    // 阈值来自 规则.json（historyDeviationThresholdBps=1500），不得被 payload 的 thresholdBps 自证关闭。
    const payloadThreshold = await execAnalyze(analyze, argsWith(2, 9000))
    assert.ok(
      payloadThreshold.historyNote,
      'BUG-532: 历史压力阈值必须来自 规则.json（1500bps），不得被 payload thresholdBps=9000 自证关闭',
    )

    // 规则.json 的 minHistoricalSamples 改成 3 后，sampleSize=2 必须被拒绝。
    const rulesPath = join(dataDir, '规则.json')
    const rules = JSON.parse(readFileSync(rulesPath, 'utf8'))
    rules.quote.minHistoricalSamples = 3
    writeFileSync(rulesPath, JSON.stringify(rules, null, 2), 'utf8')
    const ruleMinThree = await execAnalyze(analyze, argsWith(2))
    assert.equal(
      ruleMinThree.historyNote,
      undefined,
      'BUG-532: 规则.json minHistoricalSamples=3 时 sampleSize=2 不得触发历史人天压力',
    )
  })
})
