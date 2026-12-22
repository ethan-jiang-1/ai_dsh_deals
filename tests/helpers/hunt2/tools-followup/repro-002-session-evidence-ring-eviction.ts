/**
 * Repro: 会话级 evidence 的 512 条 ring 满后，早先 deals_analyze_deal 的
 * verified 证据芯片（evidenceRouteCompatible=true）点开 /deals-butler/evidence
 * 返回 404 EVIDENCE_NOT_FOUND —— 文案还说「数据可能已变化，请重新读取」。
 *
 * BUG-095 的修法是有界进程内 session-evidence registry（512 ring，无文档说明），
 * 但会话日志里的 chip 永远留着；长会话里第 513 条证据之后的旧 chip 全部失效。
 * 同样的丢失也发生在进程重启（registry 仅进程内）。
 *
 * Run: node runtime/hunt2/tools-followup/repro-002-session-evidence-ring-eviction.ts
 * exit 1 = bug 存在（基线 HEAD 5fef2c2 / 2195516）。
 */
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { apply, EVIDENCE_PATH } from '../../../../packages/dsh-deals-butler/src/host/index.ts'

const REPO = fileURLToPath(new URL('../../../../', import.meta.url))
const DEMO = `${REPO}/deals-workspace/生意管家`

const tools: any[] = []
registerTools({
  tools: { register(tool: any) { tools.push(tool) }, guard() { return () => {} } },
  workingDirectory: { get: () => REPO, ensure: async () => REPO },
} as any, { dataDir: DEMO })
const analyze = tools.find((tool) => tool.name === 'deals_analyze_deal')

const baseArgs = {
  asOf: '2026-12-21', dealId: 'HUNT2-RING-EVICT', title: '512 ring 淘汰', customer: '测试',
  archetypeId: 'general-fallback',
  generalFallback: {
    grossRevenueCents: 200_000_000, vatRateBps: 600, surchargeRateBps: 1200,
    knownCosts: [{ label: '基础成本', amountCents: 50_000_000, verified: true }],
    knownFundingDays: 30, annualCapitalRateBps: 600,
    floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: false,
  },
  unknowns: [],
}

let firstId = ''
let firstMeta: any
for (let i = 0; i < 513; i++) {
  const args = {
    ...baseArgs,
    evidence: [{
      file: '原始资料/2026-12-12-江北机场-标前沟通.md',
      locator: `hunt2-ring-loc-${i}`,
      excerpt: '江北机场',
    }],
  }
  const value = await analyze.execute(args, { agent: {}, callId: `call_ring_${i}`, signal: new AbortController().signal })
  assert.equal(value.evidence[0].verified, true, 'precondition: every evidence excerpt is verified')
  if (i === 0) {
    firstId = value.evidence[0].evidenceId
    firstMeta = analyze.output.presentationMeta(args, value)
    assert.equal(firstMeta.evidenceRouteCompatible, true, 'precondition: the chip was clickable when created')
    assert.ok(firstMeta.evidenceRefs.some((ref: any) => ref.evidenceId === firstId))
  }
}

const routes = new Map<string, any>()
apply({
  effect(fn: any) { fn() },
  webServer: { register(route: any) { routes.set(route.path, route); return () => {} } },
} as any, { dataDir: DEMO })
const response = await routes.get(EVIDENCE_PATH).resource(
  new Request(`http://localhost${EVIDENCE_PATH}?id=${firstId}&asOf=2026-12-21`),
  { principal: { kind: 'owner' } },
)
const body = await response.json()
assert.equal(
  response.status,
  200,
  `第 1 条 analyze 证据（当时 evidenceRouteCompatible=true）在 512 条 ring 淘汰后点开得到 `
  + `${response.status} ${body.code}: ${body.message}`,
)
console.log('ok: session evidence stays resolvable after 512 further analyze calls')
