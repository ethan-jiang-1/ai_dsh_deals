/**
 * Repro: deals_analyze_deal fixed-delivery ignores the workspace 规则.json,
 * so the same quote gets opposite verdicts from deals_quote and deals_analyze_deal.
 * Defect present -> exit 1; fixed -> exit 0.
 */
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { runQuotes } from '../../../../packages/dsh-deals-butler/src/engine/quote.ts'
import { registerTools } from '../../../../packages/dsh-deals-butler/src/tools/tooling.ts'

const ws = mkdtempSync(join(tmpdir(), 'econ-rules-ignored-'))
const biz = join(ws, '生意管家')
mkdirSync(join(biz, '报价'), { recursive: true })
writeFileSync(join(biz, '规则.json'), JSON.stringify({ quote: { floorMarginBps: 5000, targetMarginBps: 6000 } }))
writeFileSync(join(biz, '报价/报价单.csv'), [
  '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期',
  'Q-1,测试项目,客户,工程,1000000,9%,500000,0,0,0,0,0,0,0,0,30%,是,10,2026-12-20',
].join('\n'))
writeFileSync(join(biz, '报价/历史项目.csv'), '项目ID,项目类型,人天数,人天单价,工期天,实际毛利率\n')

// deals_quote: reads 规则.json (floor 50%, target 60%).
const qr: any = await runQuotes(biz, { asOf: '2026-12-20' })
const q = qr.quotes[0]
console.log('deals_quote verdict =', q.verdict, 'margin =', q.trueMarginBps, 'floor =', q.floorMarginBps, 'target =', q.targetMarginBps)

// deals_analyze_deal: no rules argument -> DEFAULT_RULES.quote (floor 12%, target 18%).
const tools: any[] = []
const ctx: any = {
  tools: { register(t: any) { tools.push(t); return () => {} }, guard() { return () => {} } },
  workingDirectory: { async ensure() { return ws }, get() { return ws } },
}
registerTools(ctx, {})
const analyze = tools.find((t) => t.name === 'deals_analyze_deal')
const analyzed: any = await analyze.execute({
  asOf: '2026-12-20', dealId: 'Q-1', title: '测试项目', customer: '客户', archetypeId: 'fixed-delivery',
  fixedDelivery: { quoteInput: q.inputs }, unknowns: [], evidence: [],
} as any, { agent: {}, callId: 'call_repro_rules', signal: new AbortController().signal })
console.log('deals_analyze_deal verdict =', analyzed.verdict, 'marginBps =', analyzed.summary.primaryValueBps, 'floorVal =', analyzed.summary.floorVal, 'targetVal =', analyzed.summary.targetVal)
console.log('same quoteInput, same workspace 规则.json. clauses =', analyzed.clauses.length)

if (q.verdict === '不能接' && analyzed.verdict === '能接') {
  console.error('BUG: 同一工作区同一报价，deals_quote 用 规则.json(floor 5000) 判 不能接；deals_analyze_deal fixed-delivery 未读规则文件回退 DEFAULT_RULES(floor 1200) 判 能接')
  process.exit(1)
}
console.log('OK: fixed-delivery 与 deals_quote 使用同一规则口径')
