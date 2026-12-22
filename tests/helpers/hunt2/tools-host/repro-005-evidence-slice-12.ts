/**
 * Repro: deals_analyze_deal 把传进来的 evidence 数组静默截断到前 12 条
 * （rawEvidence.slice(0, 12)），第 13 条起既不校验也不出现在结果里、unknowns 也不提。
 *
 * 工具 description / DATA-CONTRACT 说「原文摘录自动做工作区校验」，schema 的 evidence
 * 数组没有 maxItems；模型一次带 13 条摘录时，第 13 条没有任何「已丢弃/未校验」记录。
 *
 * Run: node runtime/hunt2/tools-host/repro-005-evidence-slice-12.ts
 * exit 1 = bug 存在（基线 HEAD 5fef2c2）。
 */
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../../../packages/dsh-deals-butler/src/tools/tooling.ts'

const REPO = fileURLToPath(new URL('../../../../', import.meta.url))
const DEMO = `${REPO}/deals-workspace/生意管家`

const tools: any[] = []
registerTools({
  tools: { register(tool: any) { tools.push(tool) }, guard() { return () => {} } },
  workingDirectory: { get: () => REPO, ensure: async () => REPO },
} as any, { dataDir: DEMO })
const analyze = tools.find((tool) => tool.name === 'deals_analyze_deal')

const evidence = Array.from({ length: 13 }, (_, i) => ({
  file: '原始资料/2026-12-12-江北机场-标前沟通.md',
  locator: `第 ${i + 1} 段`,
  excerpt: '江北机场',
}))
const args = {
  asOf: '2026-12-21', dealId: 'HUNT2-EVIDENCE-13', title: '13 条证据截断', customer: '测试',
  archetypeId: 'general-fallback',
  generalFallback: {
    grossRevenueCents: 200_000_000, vatRateBps: 600, surchargeRateBps: 1200,
    knownCosts: [{ label: '基础成本', amountCents: 50_000_000, verified: true }],
    knownFundingDays: 30, annualCapitalRateBps: 600,
    floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: false,
  },
  evidence,
  unknowns: [],
}
const value = await analyze.execute(args, { agent: {}, callId: 'call_hunt2_13', signal: new AbortController().signal })

assert.equal(value.evidence.length, 13, `输入 13 条证据，结果只回 ${value.evidence.length} 条（第 13 条被静默丢弃，无 unknowns/truncated 记录）`)
assert.ok(
  value.evidence.every((item: any) => item.verified === true),
  'precondition: 每条证据摘录都真实存在且 verified=true',
)
console.log('ok: all 13 supplied evidence items are checked and returned')
