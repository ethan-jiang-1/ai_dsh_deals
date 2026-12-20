/**
 * Candidate 04 (P2) — deals_overview's model-visible text drops structured
 * collections.items[] (合同ID、关联客户、逾期天数、未回金额、证据) and the
 * optional 财务/应收对账 reconciliation from output; only aggregate totals are
 * rendered. The model sees no contract/customer/overdue-days fact and cannot
 * answer "哪笔回款逾期/逾期几天" despite both fields being in the tool result.
 * Same for the optional AR reconciliation it silently reads.
 *
 * Contract anchors:
 *   docs/design/DATA-CONTRACT.md:182 (collections.items[] with 合同 ID、关联客户、
 *     逾期天数、未回金额、证据) and :183 (collections.reconciliation)
 *   docs/design/EVIDENCE.md:88 (工具结果是模型可见的文本，包含数字、风险、出处与未知；
 *     src/tools/render.ts 保证推导所需字段进入结果文本)
 * Root cause: packages/dsh-deals-butler/src/tools/render.ts:99-101 (renderOverview
 *   prints only the 回款 aggregate line) and the absence of a reconciliation line;
 *   values exist at overview.ts:90-140 (items) and :343-346 (reconciliation).
 *
 * Exit 1 == reproduced.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildHomeSnapshot } from '/Users/bowhead/ai_dsh_deals/packages/dsh-deals-butler/src/engine/home.ts'
import { renderOverview } from '/Users/bowhead/ai_dsh_deals/packages/dsh-deals-butler/src/tools/render.ts'
import { DEMO, REPO } from './lib.ts'

let failures = 0
const snap = await buildHomeSnapshot(DEMO, { asOf: '2026-12-17' })
const text = renderOverview(snap.overview)
const items = snap.overview.collections.items ?? []
const overdue = items.find((item: any) => item.overdue === true)
console.log('collections.items count =', items.length, 'overdue item =', overdue && JSON.stringify({
  contractId: overdue.contractId, customer: overdue.customer, overdueDays: overdue.overdueDays,
  outstandingCents: overdue.outstandingCents, evidenceFile: overdue.evidence?.[0]?.file,
}))
console.log('renderOverview 回款 line(s):')
console.log(text.split('\n').filter((line) => line.includes('回款')).join('\n'))
console.log('text includes contractId?', overdue ? text.includes(overdue.contractId) : null)
console.log('text includes customer?', overdue ? text.includes(String(overdue.customer)) : null)
console.log('text includes overdueDays phrase?', overdue ? text.includes(`逾期 ${overdue.overdueDays} 天`) : null)

if (items.length > 0 && overdue && !text.includes(overdue.contractId) && !text.includes(String(overdue.customer))) {
  failures++
  console.log('  FAIL: collections.items per-contract details (contractId/customer/overdueDays/outstanding) missing from model-visible text')
}

// Optional accounting reconciliation: the tool result reads it but the text omits it entirely.
const root = mkdtempSync(join(REPO, 'runtime/hunt/tools-host-evidence/ws-recon-'))
try {
  const data = join(root, '生意管家')
  cpSync(DEMO, data, { recursive: true })
  mkdirSync(join(data, '财务'), { recursive: true })
  writeFileSync(join(data, '财务/应收对账.csv'), '期间,来源系统,会计应收余额,备注\n2026Q4,金蝶云星空,2450000,含跨期未核销\n')
  const withRecon = await buildHomeSnapshot(data, { asOf: '2026-12-17' })
  const recon = withRecon.overview.collections.reconciliation
  const reconText = renderOverview(withRecon.overview)
  console.log('\nreconciliation.available =', recon?.available, 'accountingArCents =', recon?.items?.[0]?.accountingArCents, 'sourceSystem =', recon?.items?.[0]?.sourceSystem)
  console.log('reconciliation text includes 金蝶云星空?', reconText.includes('金蝶云星空'), '| includes 2450000?', reconText.includes('2450000'), '| includes 245000000?', reconText.includes('245000000'))
  console.log('  (reconciliation omission is already tracked as BUG-041 and is NOT part of this candidate)')
  // Do not count the reconciliation omission here: BUG-041 already owns that fact.
} finally {
  rmSync(root, { recursive: true, force: true })
}

if (failures > 0) {
  console.error('\nREPRO: renderOverview omits collections.items details and reconciliation from the model-visible text.')
  process.exitCode = 1
} else {
  console.log('\nOK: overview text carries the receivable item details.')
}
