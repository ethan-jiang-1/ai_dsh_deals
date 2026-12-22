/**
 * Repro: deals_analyze_deal 的结果没有合同要求的 evidenceChecks
 * （按文件聚合的 checks / verified / failed / reasons）与 sources（bytes / sha256）。
 *
 * 合同：docs/design/EVIDENCE.md:35「成功或失败都按文件聚合为 checks / verified /
 * failed / reasons，写进分析结果的 evidenceChecks」；:92「输入文件的字节数、行数与
 * sha256 会进入 sources / evidenceChecks」。同一份 checker 的 summaries()/sourceEntries()
 * 在 deals_health 里已写入 evidenceChecks（health.ts:472），analyze 创建了同一个
 * createEvidenceChecker(root) 却从不调用 summaries()/sourceEntries()。
 *
 * Run: node runtime/hunt2/tools-followup/repro-001-analyze-evidence-checks.ts
 * exit 1 = bug 存在（基线 HEAD 5fef2c2 / 2195516）。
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

const health = tools.find((tool) => tool.name === 'deals_health')
const analyze = tools.find((tool) => tool.name === 'deals_analyze_deal')

const healthValue = await health.execute({ asOf: '2026-12-21' }, { agent: {}, callId: 'c_health', signal: new AbortController().signal })
assert.ok(Array.isArray(healthValue.evidenceChecks) && healthValue.evidenceChecks.length > 0,
  'precondition: sibling deals_health returns the contract evidenceChecks aggregate')

const args = {
  asOf: '2026-12-21',
  dealId: 'HUNT2-EVIDENCE-CHECKS',
  title: 'evidenceChecks 缺失',
  customer: '测试',
  archetypeId: 'general-fallback',
  generalFallback: {
    grossRevenueCents: 200_000_000, vatRateBps: 600, surchargeRateBps: 1200,
    knownCosts: [{ label: '基础成本', amountCents: 50_000_000, verified: true }],
    knownFundingDays: 30, annualCapitalRateBps: 600,
    floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: false,
  },
  evidence: [
    { file: '原始资料/2026-12-12-江北机场-标前沟通.md', locator: '第 1 段', excerpt: '江北机场' },
    { file: '原始资料/2026-12-12-江北机场-标前沟通.md', locator: '第 2 段', excerpt: '这条摘录不存在' },
  ],
  unknowns: [],
}
const value = await analyze.execute(args, { agent: {}, callId: 'c_analyze', signal: new AbortController().signal })

// 每条 evidence 的 verified/reason 在结果里（局部），但按文件的聚合与原文指纹不在。
assert.equal(value.evidence.length, 2)
assert.equal(value.evidence[0].verified, true)
assert.equal(value.evidence[1].verified, false)

assert.ok(
  Array.isArray(value.evidenceChecks),
  `deals_analyze_deal 结果缺 evidenceChecks：一条成功、一条失败已逐条核对，但没有合同要求的按文件聚合`
  + `（checks/verified/failed/reasons）。keys=${Object.keys(value).join(',')}`,
)
const row = value.evidenceChecks.find((item: any) => item.file === '原始资料/2026-12-12-江北机场-标前沟通.md')
assert.ok(row, 'evidenceChecks 缺少被校验的文件行')
assert.equal(row.checks, 2)
assert.equal(row.verified, 1)
assert.equal(row.failed, 1)
assert.deepEqual(row.reasons, ['原文摘录在当前原文文件中找不到'])
assert.ok(Array.isArray(value.sources?.read), '结果缺 sources.read（bytes/sha256 的原文指纹）')
assert.ok(JSON.stringify(value.sources).includes('sha256'), 'sources 缺 sha256')

console.log('ok: deals_analyze_deal returns contract evidenceChecks and source hashes')
