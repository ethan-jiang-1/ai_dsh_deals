import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot, findEvidenceById } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { readOriginalEvidence } from '../../packages/dsh-deals-butler/src/engine/evidence-view.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

function tempDir(prefix = 'deals-board-'): string {
  return mkdtempSync(join(tmpdir(), prefix))
}

test('dealBoard demo snapshot builds 14 cross-quarter deals with exact BigInt cash reconciliation and disambiguation', async () => {
  const snapshot = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  assert.ok(snapshot.dealBoard, 'snapshot.dealBoard must be present')
  const board = snapshot.dealBoard

  assert.equal(board.deals.length, 14)
  const byStage = {
    exploring: board.deals.filter((d: { stage: string }) => d.stage === 'exploring'),
    negotiating: board.deals.filter((d: { stage: string }) => d.stage === 'negotiating'),
    active: board.deals.filter((d: { stage: string }) => d.stage === 'active'),
    past: board.deals.filter((d: { stage: string }) => d.stage === 'past'),
  }
  assert.equal(byStage.exploring.length, 2)
  assert.deepEqual(byStage.exploring.map((d: { id: string }) => d.id).sort(), ['OPP-1103', 'OPP-1106'])
  assert.equal(byStage.negotiating.length, 5)
  assert.deepEqual(byStage.negotiating.map((d: { id: string }) => d.id).sort(), ['OPP-1101', 'OPP-1102', 'OPP-1104', 'OPP-1105', 'OPP-1107'])
  assert.equal(byStage.active.length, 3)
  assert.equal(byStage.active[0].id, 'HT-2026-047', 'overdue contract must sort first in active')
  assert.ok(byStage.active.some((d: { id: string }) => d.id === 'HT-2026-039'), 'Q3 signed contract must remain visible')
  assert.equal(byStage.past.length, 4)

  // Exact integer-cent cash reconciliation
  assert.equal(board.cashSummary.receivedCents, 340_000_000)
  assert.equal(board.cashSummary.scheduledOutstandingCents, 490_000_000)
  assert.equal(board.cashSummary.overdueCents, 75_000_000)
  assert.equal(board.cashSummary.unscheduledCents, 840_000_000)
  assert.equal(board.cashSummary.activeContractTotalCents, 1_670_000_000)
  assert.equal(board.cashSummary.quarterSignedCents, 1_150_000_000)
  assert.equal(board.cashSummary.priorActiveContractsCents, 520_000_000)

  // Cross-quarter cash timeline
  const overdueItem = board.cashTimeline.find((i) => i.kind === 'overdue')
  assert.ok(overdueItem)
  assert.equal(overdueItem.dueDate, '2026-12-15')
  assert.equal(overdueItem.amountCents, 75_000_000)
  assert.equal(overdueItem.overdueDays, 3)
  assert.equal(overdueItem.contractId, 'HT-2026-047')

  const q4Upcoming = board.cashTimeline.find((i) => i.dueDate === '2026-12-31')
  assert.ok(q4Upcoming)
  assert.equal(q4Upcoming.amountCents, 240_000_000)

  const q1Upcoming = board.cashTimeline.find((i) => i.dueDate === '2027-01-15')
  assert.ok(q1Upcoming, 'cross-quarter 2027-01-15 payment must appear in cashTimeline')
  assert.equal(q1Upcoming.amountCents, 175_000_000)
  assert.equal(q1Upcoming.contractId, 'HT-2026-047')

  const unscheduled = board.cashTimeline.find((i) => i.kind === 'unscheduled')
  assert.ok(unscheduled)
  assert.equal(unscheduled.amountCents, 840_000_000)
  assert.deepEqual([...unscheduled.contractIds].sort(), ['HT-2026-039', 'HT-2026-041'])
  assert.equal(unscheduled.contractId, unscheduled.contractIds[0], 'unscheduled contractId must match sorted contractIds[0]')

  // Merged quote + opportunity
  const jb = byStage.negotiating.find((d) => d.id === 'OPP-1101')
  assert.ok(jb)
  assert.equal(jb.quoteId, 'BJ-2026-1201')
  assert.equal(jb.quoteAmountCents, 880_000_000)
  assert.equal(jb.quoteSummary?.trueMarginBps, 886)
  assert.equal(jb.quoteSummary?.verdict, '不能接')
  assert.equal(jb.archetypeId, 'fixed-delivery')
  assert.equal(jb.hasV2Workflow, true)
  assert.ok(jb.evidences.length > 0)
  for (const ev of jb.evidences) {
    assert.match(String(ev.evidenceId ?? ''), /^ev_[0-9a-f]{20}$/)
    assert.ok(findEvidenceById(snapshot, ev.evidenceId), `evidenceId ${ev.evidenceId} must resolve via findEvidenceById`)
  }

  // Name disambiguation
  const qhOpp = byStage.negotiating.find((d) => d.id === 'OPP-1107')!
  const qhContract = byStage.active.find((d) => d.id === 'HT-2026-039')!
  assert.equal(qhOpp.name, '青禾食品产线数字化一期')
  assert.equal(qhContract.name, '青禾食品产线数字化一期')
  assert.notEqual(qhOpp.displayName, qhContract.displayName)
  assert.equal(qhOpp.disambiguationTag, 'add-on')
  assert.equal(qhContract.disambiguationTag, 'signed-prior')

  // Calm lead
  assert.equal(board.calmLead.runningCount, 10)
  assert.ok(board.calmLead.urgentFocus.length >= 2)
  assert.equal(board.calmLead.urgentFocus[0].dealId, 'HT-2026-047')
  assert.equal(board.calmLead.urgentFocus[1].dealId, 'OPP-1101')

  // Backward compatibility
  assert.equal(snapshot.overview.figures.signedCents, 1_150_000_000)
  assert.equal(snapshot.quotes.quotes[0].quoteId, 'BJ-2026-1201')
  assert.equal(snapshot.health.opportunities.length, 7)

  // Past deals parse actualMarginBps from legacy 6-col history CSV
  const hj = byStage.past.find((d: { id: string }) => d.id === 'HJ-2025-03')
  assert.ok(hj)
  assert.equal(hj.pastMeta?.actualMarginBps, 1850)
  assert.equal(byStage.past.find((d: { id: string }) => d.id === 'HJ-2026-05')?.pastMeta?.actualMarginBps, 2200)
})

test('dealBoard supports extended optional history columns without breaking runQuotes', async () => {
  const dir = tempDir()
  try {
    cpSync(DEMO, dir, { recursive: true })
    writeFileSync(join(dir, '报价', '历史项目.csv'), [
      '项目ID,项目类型,人天数,人天单价,工期天,实际毛利率,项目名称,客户,合同金额,结案日期,实际回款天数',
      'HJ-2026-09,工程,1500,2000,200,19.5%,东海港口一期,东海港口,7600000,2026-08-15,95',
    ].join('\n'), 'utf8')
    const snapshot = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    const hj = snapshot.dealBoard.deals.find((d: { id: string }) => d.id === 'HJ-2026-09')
    assert.ok(hj)
    assert.equal(hj.name, '东海港口一期')
    assert.equal(hj.customer, '东海港口')
    assert.equal(hj.amountCents, 760_000_000)
    assert.equal(hj.pastMeta?.actualMarginBps, 1950)
    assert.equal(hj.pastMeta?.closedDate, '2026-08-15')
    assert.equal(hj.pastMeta?.actualCollectionDays, 95)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('dealBoard degrades gracefully for partial tables without coercing missing totals to zero', async () => {
  const dirContracts = tempDir('deals-board-c-')
  const dirOpps = tempDir('deals-board-o-')
  try {
    mkdirSync(join(dirContracts, '销售'), { recursive: true })
    writeFileSync(join(dirContracts, '销售', '合同.csv'), [
      '合同ID,商机ID,客户,合同名称,签约日,合同金额',
      'HT-1,,甲公司,甲一期,2026-09-01,2000000',
    ].join('\n'), 'utf8')
    const snapC = await buildHomeSnapshot(dirContracts, { asOf: '2026-12-18', demo: false })
    assert.equal(snapC.dealBoard.tableAvailability.contracts, true)
    assert.equal(snapC.dealBoard.tableAvailability.opportunities, false)
    assert.equal(snapC.dealBoard.cashSummary.negotiatingTotalCents, null)
    assert.equal(snapC.dealBoard.cashSummary.exploringTotalCents, null)
    assert.equal(snapC.dealBoard.cashSummary.scheduledOutstandingCents, null)
    assert.equal(snapC.dealBoard.cashSummary.activeContractTotalCents, 200_000_000)
    assert.equal(snapC.dealBoard.deals.filter((d: { stage: string }) => d.stage === 'active').length, 1)

    mkdirSync(join(dirOpps, '销售'), { recursive: true })
    writeFileSync(join(dirOpps, '销售', '商机表.csv'), [
      '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注',
      'OPP-1,乙项目,乙公司,张三,1000000,方案报价,2026-12-28,是,是,,,',
    ].join('\n'), 'utf8')
    const snapO = await buildHomeSnapshot(dirOpps, { asOf: '2026-12-18', demo: false })
    assert.equal(snapO.dealBoard.tableAvailability.contracts, false)
    assert.equal(snapO.dealBoard.tableAvailability.opportunities, true)
    assert.equal(snapO.dealBoard.cashSummary.activeContractTotalCents, null)
    assert.equal(snapO.dealBoard.cashSummary.receivedCents, null)
    assert.equal(snapO.dealBoard.cashSummary.negotiatingTotalCents, 100_000_000)
  } finally {
    rmSync(dirContracts, { recursive: true, force: true })
    rmSync(dirOpps, { recursive: true, force: true })
  }
})

test('dealBoard clamps over-scheduled receivables to 0, flags overflow as null, puts lost deals in past, and handles future asOf', async () => {
  const dir = tempDir('deals-board-edge-')
  try {
    cpSync(DEMO, dir, { recursive: true })
    writeFileSync(join(dir, '销售', '合同.csv'), [
      '合同ID,商机ID,客户,合同名称,签约日,合同金额',
      'HT-OVER,,超排客户,超排合同,2026-11-01,1000000',
      'HT-BIG,,巨额客户,巨额合同,2026-11-01,99999999999999999',
    ].join('\n'), 'utf8')
    writeFileSync(join(dir, '销售', '回款计划.csv'), [
      '合同ID,应回款日,应回款金额,已回款金额',
      'HT-OVER,2026-12-25,1500000,0',
      'HT-OVER,BAD-DATE,500000,0',
    ].join('\n'), 'utf8')
    const oppCsv = readFileSync(join(dir, '销售', '商机表.csv'), 'utf8')
    writeFileSync(join(dir, '销售', '商机表.csv'), `${oppCsv.trimEnd()}\nOPP-LOST,丢单测试,某厂,李四,500000,丢单,2026-12-01,否,否,,,\n`, 'utf8')

    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    const over = snap.dealBoard.deals.find((d: { id: string }) => d.id === 'HT-OVER')
    assert.ok(over)
    assert.equal(over.unscheduledCents, 0, 'over-scheduled contract must clamp unscheduledCents to 0')
    assert.equal(over.payments[0].overdueDays, 0, 'future dueDate must yield overdueDays=0')
    assert.ok(snap.dealBoard.unknowns.some((u: { reason: string }) => /超过|超排|overflow|超出/.test(u.reason)))

    const lost = snap.dealBoard.deals.find((d: { id: string }) => d.id === 'OPP-LOST')
    assert.ok(lost)
    assert.equal(lost.stage, 'past')
    assert.equal(lost.pastMeta?.pastKind, 'lost')

    assert.equal(snap.dealBoard.cashSummary.activeContractTotalCents, null, 'BigInt overflow must degrade to null, never wrap or throw')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('dealBoard attaches verified L1 contract communication evidence and serves original via readOriginalEvidence', async () => {
  const dir = tempDir('deals-board-l1c-')
  try {
    cpSync(DEMO, dir, { recursive: true })
    mkdirSync(join(dir, '原始资料', 'L1'), { recursive: true })
    writeFileSync(join(dir, '原始资料', 'L1', '2026-12-16-宁海化工-催款沟通.md'), [
      '---',
      'date: 2026-12-16',
      'source: email',
      'contractId: HT-2026-047',
      '---',
      '# 宁海化工尾款沟通',
      '',
      '对方财务回复验收单已入账，预计下周安排打款 75 万元。',
    ].join('\n'), 'utf8')
    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    const nh = snap.dealBoard.deals.find((d: { id: string }) => d.id === 'HT-2026-047')
    assert.ok(nh)
    const docEv = nh.evidences.find((e: { kind: string; file: string }) => e.kind === 'document' && e.file.includes('宁海化工-催款沟通'))
    assert.ok(docEv, 'L1 contract doc must attach to HT-2026-047')
    assert.equal(docEv.verified, true)
    assert.ok(findEvidenceById(snap, docEv.evidenceId))
    const orig = await readOriginalEvidence(dir, { ...docEv })
    assert.equal(orig.ok, true)
    assert.equal(orig.kind, 'document')
    assert.match(String(orig.text ?? ''), /验收单已入账/)
    const healthSkipped = (snap.health?.sources?.skipped ?? []).some((s: { file?: string }) => String(s.file ?? '').includes('宁海化工-催款沟通'))
    assert.equal(healthSkipped, false, 'health.sources.skipped must not reject valid contractId L1 docs')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('dealBoard adversarial guards: secondary/won/errored quotes preserved, orphan receivables warned, sorted unscheduled id, and dual-match L1 contract filename', async () => {
  const dir = tempDir('deals-board-adv-')
  try {
    cpSync(DEMO, dir, { recursive: true })
    const quotesCsv = readFileSync(join(dir, '报价', '报价单.csv'), 'utf8').trimEnd()
    writeFileSync(join(dir, '报价', '报价单.csv'), [
      quotesCsv,
      'BJ-2026-1202,江北机场智慧运维一期,江北机场,工程,9100000,9%,4600000,1200,1800,3,1.5%,5000000,6%,180,12%,20%,否,150,2026-12-09',
    ].join('\n'), 'utf8')
    const recCsv = readFileSync(join(dir, '销售', '回款计划.csv'), 'utf8').trimEnd()
    writeFileSync(join(dir, '销售', '回款计划.csv'), [
      recCsv,
      'HT-GHOST,2026-12-01,1000000,500000',
    ].join('\n'), 'utf8')
    mkdirSync(join(dir, '原始资料', 'L1'), { recursive: true })
    writeFileSync(join(dir, '原始资料', 'L1', '2026-12-16-青禾食品-HT-2026-039-催款.md'), [
      '---',
      'date: 2026-12-16',
      'source: email',
      '---',
      '# 青禾合同催款',
      '',
      '确认 HT-2026-039 尾款开票进展。',
    ].join('\n'), 'utf8')

    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    const opp1101 = snap.dealBoard.deals.find((d: { id: string }) => d.id === 'OPP-1101')
    assert.ok(opp1101)
    assert.equal(opp1101.quoteId, 'BJ-2026-1201', 'primary quote must be present')
    assert.deepEqual(opp1101.alternateQuoteIds, ['BJ-2026-1202'], 'secondary quote for same opp must be preserved on alternateQuoteIds')
    assert.equal(snap.dealBoard.deals.some((d: { id: string }) => d.id === 'BJ-2026-1202'), false, 'secondary quote must NOT emit duplicate negotiating deal (BUG-429)')
    assert.equal(
      opp1101.evidences.some((e: { file: string; excerpt: string }) => e.file.includes('报价单.csv') && e.excerpt.includes('BJ-2026-1202')),
      true,
      'secondary quote evidence must remain attached to OPP-1101',
    )

    const ghostWarned = snap.dealBoard.unknowns.some((u: { source?: string; reason?: string }) =>
      String(u.source ?? '').includes('HT-GHOST') || String(u.reason ?? '').includes('HT-GHOST'))
    assert.equal(ghostWarned, true, 'orphan receivable HT-GHOST must emit an unknown warning')
    assert.equal(snap.dealBoard.cashSummary.receivedCents, null, 'orphan receivable must degrade dealBoard receivedCents to null')
    assert.equal(snap.dealBoard.cashSummary.scheduledOutstandingCents, null, 'orphan receivable must degrade dealBoard scheduledOutstandingCents to null')
    assert.equal(snap.dealBoard.cashSummary.overdueCents, null, 'orphan receivable must degrade dealBoard overdueCents to null')
    assert.equal(snap.dealBoard.cashSummary.unscheduledCents, null, 'orphan receivable must degrade dealBoard unscheduledCents to null')

    const qhContract = snap.dealBoard.deals.find((d: { id: string }) => d.id === 'HT-2026-039')
    assert.ok(qhContract)
    assert.equal(
      qhContract.evidences.some((e: { kind: string; file: string }) => e.kind === 'document' && e.file.includes('HT-2026-039-催款')),
      true,
      'filename carrying explicit contract ID HT-2026-039 must map to contract even when customer name matches open opp',
    )
    const negotiatingCardSum = snap.dealBoard.deals
      .filter((d: { stage: string }) => d.stage === 'negotiating')
      .reduce((acc: bigint, d: { amountCents: number | null }) => acc + BigInt(d.amountCents ?? 0), 0n)
    assert.equal(Number(negotiatingCardSum), snap.dealBoard.cashSummary.negotiatingTotalCents)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
