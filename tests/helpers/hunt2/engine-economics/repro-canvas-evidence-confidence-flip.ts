/**
 * Repro: 8 KiB 预算裁剪先丢 evidence，会把「唯一 verified 证据」也丢掉 → hydrate 后
 * 客户端重算 confidence 从 host 的 已证实 变成 推断（与宿主同一 tool result 相反）。
 * bug 存在时 exit 1。
 */
import { evaluateDealEconomics } from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { serializeBoundedCanvasMeta, hydrateCanvasInput } from '../../../../packages/dsh-deals-butler/src/engine/deal-canvas-core.ts'

const roles = Array.from({ length: 70 }, (_, i) => ({
  role: `顾问${i}`, count: 1, months: 12,
  monthlyRateCents: 3_000_000 + i, monthlyCostCents: 1_800_000 + i,
}))
const input: any = {
  archetypeId: 'time-material', dealId: 'TM-EVIDENCE-DROP', title: 'verified evidence 被预算裁掉',
  customer: '测试客户', asOf: '2026-12-21',
  timeMaterial: {
    roles, scaleBps: 10000, discountBps: 0, idleRateBps: 500, billingCycleDays: 30,
    vatRateBps: 600, surchargeRateBps: 1200, annualCapitalRateBps: 600,
    overtimeCappedFree: false, floorMarginBps: 1500, targetMarginBps: 2500,
  },
  unknowns: [],
  evidence: [{
    evidenceId: 'ev_verified_1', kind: 'document', file: '原始资料/说明.md', locator: '第 1 段',
    excerpt: '原文'.repeat(50), verified: true,
  }],
}
const host = evaluateDealEconomics(input)
const meta = serializeBoundedCanvasMeta({
  callId: 'call_evidence_drop', asOf: input.asOf, ledgerSignature: 'sig', dataDir: '/tmp/x',
  evidenceRouteCompatible: false, input, evaluated: host,
})
const bytes = Buffer.byteLength(JSON.stringify(meta), 'utf8')
console.log('meta bytes =', bytes, 'evidenceRefs =', meta.evidenceRefs.length, 'has input =', Boolean(meta.input), 'truncated =', JSON.stringify(meta.truncated))
console.log('host confidence =', host.confidence, 'meta.confidence =', meta.confidence)
if (!meta.input) {
  console.log('degraded summary-only path (input dropped) - not this repro'); process.exit(0)
}
const client = evaluateDealEconomics(hydrateCanvasInput(meta))
console.log('client(hydrate) confidence =', client.confidence, 'verdict =', client.verdict)

if (meta.evidenceRefs.length === 0 && meta.truncated?.evidence === 1 && host.confidence === '已证实' && client.confidence === '推断') {
  console.error('BUG: 8KiB 预算把唯一 verified 证据丢掉，hydrate 后客户端 confidence 已证实→推断')
  process.exit(1)
}
console.log('OK: hydrate 后 confidence 与 host 一致')
