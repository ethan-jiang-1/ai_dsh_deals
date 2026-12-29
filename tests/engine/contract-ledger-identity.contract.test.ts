import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { resolveQuoteOpportunityId } from '../../packages/dsh-deals-butler/src/engine/ledger/contract.ts'

const contractHeader = '合同ID,商机ID,客户,合同名称,签约日,合同金额'
const paymentHeader = '合同ID,应回款日,应回款金额,已回款金额'
async function snapshot(contracts: string[] | null, payments: string[] | null) {
  const root = mkdtempSync(join(tmpdir(), 'deals-ledger-identity-'))
  try {
    mkdirSync(join(root, '销售'))
    if (contracts !== null) writeFileSync(join(root, '销售/合同.csv'), [contractHeader, ...contracts].join('\n') + '\n')
    if (payments !== null) writeFileSync(join(root, '销售/回款计划.csv'), [paymentHeader, ...payments].join('\n') + '\n')
    return await buildHomeSnapshot(root, { asOf: '2026-12-18' })
  } finally { rmSync(root, { recursive: true, force: true }) }
}

test('缺合同表时独立可读回款仍可见，但在手合同回款汇总必须未知', async () => {
  const s = await snapshot(null, ['A,2026-12-01,500000,100000'])
  assert.equal(s.overview.collections.available, true)
  if (s.overview.collections.available) assert.equal(s.overview.collections.overdueCents, 40_000_000)
  assert.equal(s.dealBoard.cashSummary.receivedCents, null)
  assert.equal(s.dealBoard.cashSummary.scheduledOutstandingCents, null)
  assert.equal(s.dealBoard.cashSummary.overdueCents, null)
})

test('空合同ID 被两个出口跳过并降级已签置信度', async () => {
  const s = await snapshot([',,甲,无ID,2026-11-01,1000000', 'B,,乙,有效,2026-11-02,2000000'], [])
  assert.equal(s.overview.figures.signedCents, 200_000_000)
  assert.equal(s.dealBoard.cashSummary.quarterSignedCents, 200_000_000)
  assert.equal(s.overview.figures.confidence.signed, '推断')
  assert.ok(s.overview.unknowns.some(u => /缺少合同ID/.test(u.reason)))
})

test('无效首行仍占用合同ID，后续同ID行不可变成已签合同', async () => {
  const s = await snapshot(['A,,甲,合同,2026-13-45,1000000', 'A,,甲,合同,2026-11-01,1000000'], [])
  assert.equal(s.overview.figures.signedCents, 0)
  assert.equal(s.dealBoard.cashSummary.quarterSignedCents, 0)
  assert.ok(s.overview.unknowns.some(u => /重复合同ID/.test(u.reason)))
  assert.ok(s.dealBoard.unknowns.some(u => /重复合同ID/.test(u.reason)))
  assert.equal(s.dealBoard.deals.some(d => d.sourceId === 'A' || d.id === 'A'), false)
})

test('可读空表是零，跨季已签分桶守恒，回款保留全季度口径', async () => {
  const empty = await snapshot([], [])
  assert.equal(empty.dealBoard.cashSummary.receivedCents, 0)
  assert.equal(empty.dealBoard.cashSummary.quarterSignedCents, 0)
  const s = await snapshot(['A,,甲,前季,2026-08-01,10', 'B,,乙,本季,2026-11-01,20', 'C,,丙,未来,2027-01-01,30'], ['A,2026-08-01,10,5', 'B,2026-12-01,20,10'])
  const cash = s.dealBoard.cashSummary
  assert.equal(cash.quarterSignedCents, 2000)
  assert.equal(s.overview.figures.signedCents, 2000)
  assert.equal(cash.priorActiveContractsCents, 1000)
  assert.equal(cash.futureSignedContractsCents, 3000)
  assert.equal(cash.activeContractTotalCents, 6000)
  assert.equal(cash.receivedCents, 1500)
  assert.equal(s.overview.collections.available && s.overview.collections.receivedCents, 1000)
})

test('超安全整数的合同总额不会伪装成零', async () => {
  const s = await snapshot(['A,,甲,大额,2026-11-01,90071992547409.91', 'B,,乙,大额,2026-11-02,1'], [])
  assert.equal(s.overview.figures.signedCents, null)
  assert.equal(s.dealBoard.cashSummary.quarterSignedCents, null)
})

test('无效金额首行占用合同ID，并保留两个出口原有的不完整处理', async () => {
  const s = await snapshot(['A,,甲,合同,2026-11-01,错误', 'A,,甲,合同,2026-11-02,10'], [])
  assert.equal(s.overview.figures.signedCents, 0)
  assert.equal(s.overview.figures.confidence.signed, '推断')
  assert.equal(s.dealBoard.cashSummary.quarterSignedCents, null)
  assert.ok(s.overview.unknowns.some(u => /重复合同ID/.test(u.reason)))
  assert.ok(s.dealBoard.unknowns.some(u => /重复合同ID/.test(u.reason)))
})

test('缺回款表时即使合同可读，现金合计也保持未知', async () => {
  const s = await snapshot(['A,,甲,合同,2026-11-01,10'], null)
  assert.equal(s.dealBoard.cashSummary.receivedCents, null)
  assert.equal(s.dealBoard.cashSummary.scheduledOutstandingCents, null)
  assert.equal(s.dealBoard.cashSummary.overdueCents, null)
})

test('Wave 2 teeth: unknown explicit quote opportunityId resolves to null rather than dangling link', () => {
  const opps = [{ opportunityId: 'OPP-REAL', name: '智慧港口', customer: '岚山港务' }]
  assert.equal(
    resolveQuoteOpportunityId({ opportunityId: 'OPP-DOES-NOT-EXIST', project: '智慧港口', customer: '岚山港务' }, opps),
    null,
  )
  assert.equal(resolveQuoteOpportunityId({ opportunityId: 'OPP-REAL', project: '其他', customer: '其他' }, opps), 'OPP-REAL')
})
