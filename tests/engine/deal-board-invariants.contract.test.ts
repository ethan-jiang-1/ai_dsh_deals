import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { buildDealBoard } from '../../packages/dsh-deals-butler/src/engine/deal-board.ts'
import { MISSING_EXPECTED_CLOSE_ERROR } from '../../packages/dsh-deals-butler/src/engine/records.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const QUOTE_HEADER = '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期'
const OPP_HEADER = '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注'
const CONTRACT_HEADER = '合同ID,商机ID,客户,合同名称,签约日,合同金额'
const REC_HEADER = '合同ID,应回款日,应回款金额,已回款金额'
const HISTORY_HEADER = '项目ID,项目类型,人天数,人天单价,工期天,实际毛利率,项目名称,客户,合同金额,结案日期,实际回款天数'

function makeQuoteRow(id: string, project: string, customer: string, amountYuan: string, quoteDate = '2026-12-08'): string {
  return `${id},${project},${customer},工程,${amountYuan},9%,2000000,600,1500,2,1%,1000000,6%,90,12%,30%,是,120,${quoteDate}`
}

function withTempWorkspace(prefix: string, fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  return fn(dir).finally(() => rmSync(dir, { recursive: true, force: true }))
}

function writeCsv(dir: string, relDir: string, file: string, lines: readonly string[]): void {
  mkdirSync(join(dir, relDir), { recursive: true })
  writeFileSync(join(dir, relDir, file), `${lines.join('\n')}\n`, 'utf8')
}

test('BUG-427: signed opportunity quotes and contract-matched quotes attach to contract without double-counting negotiating', async () => {
  await withTempWorkspace('deals-bug427-', async (dir) => {
    writeCsv(dir, '销售', '合同.csv', [
      CONTRACT_HEADER,
      'HT-1,OPP-W1,甲,已签项目,2026-11-01,5000000',
      'HT-2,,丁,仅合同项目,2026-11-15,3000000',
    ])
    writeCsv(dir, '销售', '商机表.csv', [
      OPP_HEADER,
      'OPP-W1,已签项目,甲,张三,5000000,已签约,2026-11-01,是,是,,,',
    ])
    writeCsv(dir, '报价', '报价单.csv', [
      QUOTE_HEADER,
      // Linked to won opp OPP-W1 which already has HT-1
      makeQuoteRow('BJ-W1', '已签项目', '甲', '5000000', '2026-10-20'),
      // No opp row, matches HT-2 by (customer, project)
      makeQuoteRow('BJ-W2', '仅合同项目', '丁', '3000000', '2026-11-10'),
      // Same project name as HT-1, different customer -> must remain negotiating orphan
      makeQuoteRow('BJ-DIFF-CUST', '已签项目', '乙', '2000000', '2026-12-01'),
      // True orphan quote -> must remain negotiating orphan
      makeQuoteRow('BJ-ORPHAN', '新项目丙', '丙', '4000000', '2026-12-05'),
    ])

    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-16', demo: false })
    const board = snap.dealBoard
    const negotiatingIds = board.deals.filter((d: { stage: string }) => d.stage === 'negotiating').map((d: { id: string }) => d.id).sort()
    assert.deepEqual(negotiatingIds, ['BJ-DIFF-CUST', 'BJ-ORPHAN'])
    assert.equal(board.cashSummary.negotiatingCount, 2)
    assert.equal(board.cashSummary.negotiatingTotalCents, 600_000_000)

    const ht1 = board.deals.find((d: { id: string }) => d.id === 'HT-1')
    assert.ok(ht1)
    assert.equal(ht1.stage, 'active')
    assert.equal(ht1.amountCents, 500_000_000)
    assert.equal(
      ht1.evidences.some((e: { file: string; excerpt: string }) => e.file.includes('报价单.csv') && e.excerpt.includes('BJ-W1')),
      true,
      'quote linked to signed opp must attach evidence to HT-1',
    )

    const ht2 = board.deals.find((d: { id: string }) => d.id === 'HT-2')
    assert.ok(ht2)
    assert.equal(
      ht2.evidences.some((e: { file: string; excerpt: string }) => e.file.includes('报价单.csv') && e.excerpt.includes('BJ-W2')),
      true,
      'orphan quote matching signed contract by (customer, project) must attach evidence to HT-2',
    )

    const orphan = board.deals.find((d: { id: string }) => d.id === 'BJ-ORPHAN')
    assert.ok(orphan)
    assert.equal(orphan.stageCode, 'quote-draft')
  })

  // P1-2: quote.opportunityId matches signed contract even when opp row is absent and quote project name differs from contract name
  await withTempWorkspace('deals-bug427-oppid-', async (dir) => {
    writeCsv(dir, '销售', '合同.csv', [
      CONTRACT_HEADER,
      'HT-RENAMED,OPP-GONE,甲公司,最终签署合同名,2026-11-20,6000000',
    ])
    const board = await buildDealBoard(dir, {
      asOf: '2026-12-18',
      quotes: {
        quotesTableRead: true,
        quotes: [
          {
            quoteId: 'BJ-DRAFT-NAME',
            opportunityId: 'OPP-GONE',
            project: '早期草稿方案名',
            customer: '甲公司简称',
            inputs: { quoteAmountCents: 600_000_000 },
            evidence: [{ kind: 'table', file: '报价/报价单.csv', locator: '第2行', excerpt: 'BJ-DRAFT-NAME 早期草稿方案名', verified: true }],
          },
          {
            quoteId: 'BJ-UNRELATED',
            opportunityId: 'OPP-STILL-OPEN',
            project: '独立新项目',
            customer: '乙公司',
            inputs: { quoteAmountCents: 200_000_000 },
            evidence: [{ kind: 'table', file: '报价/报价单.csv', locator: '第3行', excerpt: 'BJ-UNRELATED 独立新项目', verified: true }],
          },
        ],
      },
    })
    assert.deepEqual(
      board.deals.filter((d) => d.stage === 'negotiating').map((d) => d.id),
      ['BJ-UNRELATED'],
    )
    assert.equal(board.cashSummary.negotiatingTotalCents, 200_000_000)
    const contract = board.deals.find((d) => d.id === 'HT-RENAMED')
    assert.ok(contract)
    assert.equal(
      contract.evidences.some((e) => e.file.includes('报价单.csv') && e.excerpt.includes('BJ-DRAFT-NAME')),
      true,
      'quote matched via explicit quote.opportunityId must attach evidence to HT-RENAMED',
    )
  })
})

test('BUG-428: negative receivable amounts are rejected with unknowns while zero and positive milestones remain valid', async () => {
  await withTempWorkspace('deals-bug428-', async (dir) => {
    writeCsv(dir, '销售', '合同.csv', [
      CONTRACT_HEADER,
      'HT-1,,甲,负已收合同,2026-11-01,1000000',
      'HT-FUT,,乙,负应收合同,2026-11-01,4000000',
      'HT-BOTH,,丙,双负合同,2026-11-01,2000000',
      'HT-ZERO,,丁,零元里程碑合同,2026-11-01,1000000',
      'HT-OK,,戊,正常合同,2026-11-01,1000000',
    ])
    writeCsv(dir, '销售', '回款计划.csv', [
      REC_HEADER,
      'HT-1,2026-12-01,500000,-200000',
      'HT-FUT,2026-12-25,-100000,0',
      'HT-BOTH,2026-12-20,-50000,-10000',
      'HT-ZERO,2026-12-20,0,0',
      'HT-OK,2026-12-20,500000,500000',
    ])

    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    const board = snap.dealBoard

    const ht1 = board.deals.find((d: { id: string }) => d.id === 'HT-1')
    assert.equal(ht1.receivedCents, 0)
    assert.equal(ht1.scheduledOutstandingCents, 0)
    assert.equal(ht1.payments.length, 0)
    assert.equal(ht1.unscheduledCents, 100_000_000)

    const htFut = board.deals.find((d: { id: string }) => d.id === 'HT-FUT')
    assert.equal(htFut.unscheduledCents, 400_000_000, 'negative dueAmount must not inflate unscheduledCents above contract amount')
    assert.equal(htFut.payments.length, 0)

    const htBoth = board.deals.find((d: { id: string }) => d.id === 'HT-BOTH')
    assert.equal(htBoth.payments.length, 0)

    const htZero = board.deals.find((d: { id: string }) => d.id === 'HT-ZERO')
    assert.equal(htZero.payments.length, 1, 'zero-yuan milestone must remain valid')
    assert.equal(htZero.payments[0].dueCents, 0)
    assert.equal(htZero.payments[0].receivedCents, 0)

    const htOk = board.deals.find((d: { id: string }) => d.id === 'HT-OK')
    assert.equal(htOk.payments.length, 1)
    assert.equal(htOk.receivedCents, 50_000_000)
    assert.equal(htOk.scheduledOutstandingCents, 0)

    assert.ok(board.unknowns.some((u: { item: string; reason: string }) => u.item.includes('第 2 行') && u.reason.includes('HT-1') && /负/.test(u.reason)))
    assert.ok(board.unknowns.some((u: { item: string; reason: string }) => u.item.includes('第 3 行') && u.reason.includes('HT-FUT') && /负/.test(u.reason)))
    assert.ok(board.unknowns.some((u: { item: string; reason: string }) => u.item.includes('第 4 行') && u.reason.includes('HT-BOTH') && /负/.test(u.reason)))
    assert.equal(board.unknowns.some((u: { item: string; reason: string }) => u.item.includes('第 5 行') || u.reason.includes('HT-ZERO')), false)
    assert.equal(board.unknowns.some((u: { item: string; reason: string }) => u.item.includes('第 6 行') || u.reason.includes('HT-OK')), false)
  })
})

test('BUG-429: multiple quotes linked to one opportunity never double-count negotiatingTotalCents or negotiatingCount', async () => {
  await withTempWorkspace('deals-bug429-', async (dir) => {
    writeCsv(dir, '销售', '商机表.csv', [
      OPP_HEADER,
      'OPP-MULTI,双报价商机测试,某集团,张三,6000000,方案报价,2026-12-28,是,是,,,',
    ])
    writeCsv(dir, '报价', '报价单.csv', [
      QUOTE_HEADER,
      makeQuoteRow('BJ-M1', '双报价商机测试', '某集团', '5800000', '2026-12-01'),
      makeQuoteRow('BJ-M2', '双报价商机测试', '某集团', '5200000', '2026-12-05'),
      makeQuoteRow('BJ-M3', '双报价商机测试', '某集团', '4900000', '2026-12-08'),
      makeQuoteRow('BJ-TRUE-ORPHAN', '独立报价项目', '他公司', '2000000', '2026-12-09'),
    ])

    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    const board = snap.dealBoard
    const negotiating = board.deals.filter((d: { stage: string }) => d.stage === 'negotiating')
    assert.deepEqual(negotiating.map((d: { id: string }) => d.id).sort(), ['BJ-TRUE-ORPHAN', 'OPP-MULTI'])
    assert.equal(board.cashSummary.negotiatingCount, 2)
    assert.equal(board.cashSummary.negotiatingTotalCents, 800_000_000)

    const multi = negotiating.find((d: { id: string }) => d.id === 'OPP-MULTI')
    assert.ok(multi)
    assert.equal(multi.quoteId, 'BJ-M1')
    assert.deepEqual(multi.alternateQuoteIds, ['BJ-M2', 'BJ-M3'])
    for (const qid of ['BJ-M1', 'BJ-M2', 'BJ-M3']) {
      assert.equal(
        multi.evidences.some((e: { file: string; excerpt: string }) => e.file.includes('报价单.csv') && e.excerpt.includes(qid)),
        true,
        `evidence for ${qid} must remain attached to OPP-MULTI`,
      )
    }
  })
})

test('BUG-430: future-dated contracts (including exact quarter endMs boundary) conserve activeContractTotalCents and degrade to null when missing or overflowed', async () => {
  await withTempWorkspace('deals-bug430-', async (dir) => {
    writeCsv(dir, '销售', '合同.csv', [
      CONTRACT_HEADER,
      'HT-PRIOR,,甲,往季合同,2026-09-30,2000000',
      'HT-Q4,,乙,本季首日合同,2026-10-01,1000000',
      'HT-BOUNDARY,,丙,下季首日合同,2027-01-01,1500000',
      'HT-FUTURE-01,,丁,未来季合同,2027-02-10,4000000',
    ])
    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    const cash = snap.dealBoard.cashSummary
    assert.equal(cash.priorActiveContractsCents, 200_000_000)
    assert.equal(cash.quarterSignedCents, 100_000_000)
    assert.equal(cash.futureSignedContractsCents, 550_000_000)
    assert.equal(cash.activeContractTotalCents, 850_000_000)
    assert.equal(
      cash.quarterSignedCents + cash.priorActiveContractsCents + cash.futureSignedContractsCents,
      cash.activeContractTotalCents,
    )
    assert.ok(snap.dealBoard.unknowns.some((u: { item: string; reason: string }) => u.item.includes('HT-BOUNDARY') && /未来|晚于/.test(u.reason)))
    assert.ok(snap.dealBoard.unknowns.some((u: { item: string; reason: string }) => u.item.includes('HT-FUTURE-01') && /未来|晚于/.test(u.reason)))
  })

  // Missing contracts table -> null (never coerce to 0)
  await withTempWorkspace('deals-bug430-miss-', async (dir) => {
    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    assert.equal(snap.dealBoard.cashSummary.futureSignedContractsCents, null)
  })

  // Overflow in future bucket -> null
  await withTempWorkspace('deals-bug430-ovf-', async (dir) => {
    writeCsv(dir, '销售', '合同.csv', [
      CONTRACT_HEADER,
      'HT-FUTURE-BIG,,甲,巨额未来合同,2027-03-01,99999999999999999',
    ])
    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    assert.equal(snap.dealBoard.cashSummary.futureSignedContractsCents, null)
    assert.equal(snap.dealBoard.cashSummary.activeContractTotalCents, null)
  })

  // Demo snapshot -> 0 future contracts, conserved, no bogus future warning
  const demoSnap = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  const dc = demoSnap.dealBoard.cashSummary
  assert.equal(dc.futureSignedContractsCents, 0)
  assert.equal(dc.quarterSignedCents + dc.priorActiveContractsCents + dc.futureSignedContractsCents, dc.activeContractTotalCents)
  assert.equal(demoSnap.dealBoard.unknowns.some((u: { reason: string }) => /未来签约|晚于当前季度/.test(u.reason)), false)
})

test('BUG-431: won opportunity without contract row exposes missingContractRecord, won-pending-contract stageCode, and activeContractCount', async () => {
  await withTempWorkspace('deals-bug431-', async (dir) => {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, '规则.json'), JSON.stringify({
      stageProbabilitiesBps: { 已赢单: 10000 },
    }), 'utf8')
    writeCsv(dir, '销售', '合同.csv', [
      CONTRACT_HEADER,
      'HT-1,,甲,已录合同,2026-11-01,1000000',
    ])
    writeCsv(dir, '销售', '回款计划.csv', [
      REC_HEADER,
      'HT-1,2026-12-10,500000,500000',
    ])
    writeCsv(dir, '销售', '商机表.csv', [
      OPP_HEADER,
      'OPP-WON-NO-HT,待录合同赢单,乙,张三,1500000,已赢单,2026-12-15,是,是,,,',
    ])
    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    const won = snap.dealBoard.deals.find((d: { id: string }) => d.id === 'OPP-WON-NO-HT')
    assert.ok(won)
    assert.equal(won.stage, 'active')
    assert.equal(won.stageCode, 'won-pending-contract')
    assert.equal(won.missingContractRecord, true)
    assert.equal(won.receivedCents, null)
    assert.equal(snap.dealBoard.cashSummary.activeCount, 2)
    assert.equal(snap.dealBoard.cashSummary.activeContractCount, 1)
    assert.equal(snap.dealBoard.cashSummary.activeContractTotalCents, 100_000_000)

    const ht1 = snap.dealBoard.deals.find((d: { id: string }) => d.id === 'HT-1')
    assert.equal(ht1.stageCode, 'active-pending')
    assert.equal(ht1.missingContractRecord, undefined)
  })

  await withTempWorkspace('deals-bug431-none-', async (dir) => {
    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    assert.equal(snap.dealBoard.cashSummary.activeContractCount, null)
  })

  await withTempWorkspace('deals-bug431-opponly-', async (dir) => {
    writeCsv(dir, '销售', '商机表.csv', [
      OPP_HEADER,
      'OPP-W,无合同表赢单,丙,李四,800000,已签约,2026-12-15,是,是,,,',
    ])
    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    assert.equal(snap.dealBoard.cashSummary.activeCount, 1)
    assert.equal(snap.dealBoard.cashSummary.activeContractCount, 0)
  })
})

test('BUG-432: overpaid milestone clamps outstandingCents to 0 with explicit unknowns warning while exact payment does not warn', async () => {
  await withTempWorkspace('deals-bug432-', async (dir) => {
    writeCsv(dir, '销售', '合同.csv', [
      CONTRACT_HEADER,
      'HT-OVERPAY,,甲,超付合同,2026-11-01,1000000',
      'HT-EXACT,,乙,刚好结清合同,2026-11-01,1000000',
    ])
    writeCsv(dir, '销售', '回款计划.csv', [
      REC_HEADER,
      'HT-OVERPAY,2026-12-10,500000,600000',
      'HT-EXACT,2026-12-10,500000,500000',
    ])
    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    const overpay = snap.dealBoard.deals.find((d: { id: string }) => d.id === 'HT-OVERPAY')
    assert.deepEqual(overpay.payments[0], {
      contractId: 'HT-OVERPAY',
      dueDate: '2026-12-10',
      dueCents: 50_000_000,
      receivedCents: 60_000_000,
      outstandingCents: 0,
      overdueDays: 0,
    })
    assert.ok(
      snap.dealBoard.unknowns.some((u: { reason: string }) =>
        u.reason.includes('HT-OVERPAY') && u.reason.includes('2026-12-10') && u.reason.includes('超付') && u.reason.includes('100000')),
      'overpayment must emit warning containing contractId, dueDate, and delta',
    )
    assert.equal(
      snap.dealBoard.unknowns.some((u: { reason: string }) => u.reason.includes('HT-EXACT')),
      false,
      'exact payment (received === due) must not emit overpayment warning',
    )
  })
})

test('BUG-433: duplicate contract/history IDs warn with row numbers and all emitted deal IDs are globally unique with sourceId preserved', async () => {
  await withTempWorkspace('deals-bug433-', async (dir) => {
    writeCsv(dir, '销售', '合同.csv', [
      CONTRACT_HEADER,
      'HT-DUP,,甲,重复合同首行,2026-11-01,1000000',
      'HT-DUP,,甲,重复合同次行,2026-11-02,9000000',
      'SHARED-1,,乙,跨表碰撞合同,2026-11-01,2000000',
    ])
    writeCsv(dir, '销售', '回款计划.csv', [
      REC_HEADER,
      'SHARED-1,2026-12-01,1000000,0',
      'SHARED-1,2026-12-28,500000,0',
    ])
    writeCsv(dir, '销售', '商机表.csv', [
      OPP_HEADER,
      'SHARED-1,跨表碰撞商机,乙,张三,3000000,方案报价,2026-12-25,是,是,,,',
    ])
    writeCsv(dir, '报价', '历史项目.csv', [
      HISTORY_HEADER,
      'HJ-1,工程,100,1000,30,15%,历史首行,丙,100000,2026-06-01,30',
      'HJ-1,工程,200,1000,60,20%,历史次行,丁,200000,2026-07-01,45',
    ])

    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    const board = snap.dealBoard
    const ids = board.deals.map((d: { id: string }) => d.id)
    assert.equal(new Set(ids).size, ids.length, `deal IDs must be globally unique: ${ids.join(', ')}`)

    // Duplicate contract ID warning with row number
    assert.ok(board.unknowns.some((u: { item: string; reason: string }) => u.reason.includes('HT-DUP') && u.reason.includes('第 3 行')))
    // Duplicate history ID warning with row number
    assert.ok(board.unknowns.some((u: { item: string; reason: string }) => u.reason.includes('HJ-1') && u.reason.includes('第 3 行')))

    const sharedDeals = board.deals.filter((d: { sourceId?: string }) => d.sourceId === 'SHARED-1')
    assert.equal(sharedDeals.length, 2)
    assert.notEqual(sharedDeals[0].id, sharedDeals[1].id)
    const sharedContract = sharedDeals.find((d: { stage: string }) => d.stage === 'active')
    assert.ok(sharedContract)

    // calmLead.urgentFocus must reference the disambiguated unique deal.id!
    const urgent = board.calmLead.urgentFocus.find((f: { kind: string }) => f.kind === 'overdue')
    assert.ok(urgent)
    assert.equal(urgent.dealId, sharedContract.id)
    assert.ok(board.deals.some((d: { id: string }) => d.id === urgent.dealId))

    // P1-4: cashTimeline[].contractId and contractIds must also resolve to the disambiguated active contract deal.id
    assert.ok(board.cashTimeline.length >= 3, 'expected overdue, upcoming, and unscheduled timeline entries')
    const overdueEntry = board.cashTimeline.find((t: { kind: string }) => t.kind === 'overdue')
    const upcomingEntry = board.cashTimeline.find((t: { kind: string }) => t.kind === 'upcoming')
    const unscheduledEntry = board.cashTimeline.find((t: { kind: string }) => t.kind === 'unscheduled')
    assert.ok(overdueEntry && upcomingEntry && unscheduledEntry)
    assert.equal(overdueEntry.contractId, sharedContract.id)
    assert.deepEqual(overdueEntry.contractIds, [sharedContract.id])
    assert.equal(upcomingEntry.contractId, sharedContract.id)
    assert.deepEqual(upcomingEntry.contractIds, [sharedContract.id])
    assert.deepEqual(unscheduledEntry.contractIds, ['HT-DUP', sharedContract.id].sort())
    assert.equal(unscheduledEntry.contractId, unscheduledEntry.contractIds[0])
    for (const item of board.cashTimeline) {
      assert.ok(board.deals.some((d: { id: string; stage: string }) => d.id === item.contractId && d.stage === 'active'))
      for (const cid of item.contractIds) {
        assert.ok(board.deals.some((d: { id: string; stage: string }) => d.id === cid && d.stage === 'active'))
      }
    }

    const hjDeals = board.deals.filter((d: { sourceId?: string }) => d.sourceId === 'HJ-1')
    assert.equal(hjDeals.length, 2)
    assert.notEqual(hjDeals[0].id, hjDeals[1].id)

    // Non-colliding IDs remain untouched
    const htDup = board.deals.find((d: { sourceId?: string }) => d.sourceId === 'HT-DUP')
    assert.equal(htDup.id, 'HT-DUP')
  })
})

test('BUG-434: same-contract same-day receivable milestones produce globally unique cashTimeline IDs including row numbers', async () => {
  await withTempWorkspace('deals-bug434-', async (dir) => {
    writeCsv(dir, '销售', '合同.csv', [
      CONTRACT_HEADER,
      'HT-1,,甲,同日多笔合同,2026-11-01,1000000',
    ])
    writeCsv(dir, '销售', '回款计划.csv', [
      REC_HEADER,
      'HT-1,2026-12-01,200000,0',
      'HT-1,2026-12-01,300000,0',
      'HT-1,2026-12-28,100000,0',
      'HT-1,2026-12-28,100000,0',
    ])
    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    const ids = snap.dealBoard.cashTimeline.map((t: { id: string }) => t.id)
    assert.equal(new Set(ids).size, ids.length, `timeline IDs must be unique: ${ids.join(', ')}`)
    assert.ok(ids.includes('ov-HT-1-2026-12-01-r2'))
    assert.ok(ids.includes('ov-HT-1-2026-12-01-r3'))
    assert.ok(ids.includes('up-HT-1-2026-12-28-r4'))
    assert.ok(ids.includes('up-HT-1-2026-12-28-r5'))
  })
})

test('BUG-435: DealBoardItem exposes structured stageCode and DealBoardUrgentFocus exposes name, disambiguationTag, and signedMonth while keeping label', async () => {
  const validCodes = new Set([
    'overdue',
    'unscheduled',
    'active-pending',
    'won-pending-contract',
    'closed',
    'lost',
    'quote-draft',
    'opp-stage',
  ])
  const demoSnap = await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })
  for (const deal of demoSnap.dealBoard.deals) {
    assert.ok(validCodes.has(deal.stageCode), `unexpected stageCode ${String(deal.stageCode)} for ${deal.id}`)
  }
  assert.equal(demoSnap.dealBoard.deals.find((d: { id: string }) => d.id === 'HT-2026-047').stageCode, 'overdue')
  assert.equal(demoSnap.dealBoard.deals.find((d: { id: string }) => d.id === 'HT-2026-039').stageCode, 'unscheduled')
  assert.equal(demoSnap.dealBoard.deals.find((d: { id: string }) => d.id === 'OPP-1101').stageCode, 'opp-stage')
  assert.equal(demoSnap.dealBoard.deals.find((d: { id: string }) => d.id === 'HJ-2025-03').stageCode, 'closed')

  await withTempWorkspace('deals-bug435-', async (dir) => {
    cpSync(DEMO, dir, { recursive: true })
    // Make Q3 signed-prior contract HT-2026-039 overdue so it enters calmLead.urgentFocus with disambiguationTag='signed-prior'
    writeCsv(dir, '销售', '回款计划.csv', [
      REC_HEADER,
      'HT-2026-039,2026-12-01,200000,0',
    ])
    const board = await buildDealBoard(dir, { asOf: '2026-12-18' })
    const focus = board.calmLead.urgentFocus.find((f) => f.dealId === 'HT-2026-039')
    assert.ok(focus)
    assert.equal(focus.name, '青禾食品产线数字化一期')
    assert.equal(focus.disambiguationTag, 'signed-prior')
    assert.equal(focus.signedMonth, '2026-09')
    assert.equal(focus.label, '青禾食品产线数字化一期（2026-09 签约）')
  })
})

test('BUG-437: dealBoard keeps mapped opportunities missing expectedClose with expectedDate null while rejecting invalid dates and other blocking errors', async () => {
  assert.equal(MISSING_EXPECTED_CLOSE_ERROR, '预计签约日不是有效的 YYYY-MM-DD 日期')
  await withTempWorkspace('deals-bug437-', async (dir) => {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, '数据源映射.json'), JSON.stringify({
      schemaVersion: 1,
      unit: 'wan',
      amountMultiplierToCents: 1_000_000,
      stageMap: { 方案评审中: '方案报价' },
      fields: {
        id: { sourceColumn: '项目编号' },
        name: { sourceColumn: '单子叫啥' },
        customer: { sourceColumn: '客户名称' },
        amount: { sourceColumn: '预估金额' },
        stage: { sourceColumn: '阶段' },
        budgetSeen: { sourceColumn: null, missingPolicy: 'degrade-to-unknown' },
        decisionMakerSeen: { sourceColumn: null, missingPolicy: 'degrade-to-unknown' },
      },
    }, null, 2), 'utf8')
    writeCsv(dir, '销售', '商机表.csv', [
      '项目编号,单子叫啥,客户名称,预估金额,阶段',
      'OPP-X1,异构项目一,客户A,120,方案评审中',
      'OPP-X2,异构项目二,客户B,85.5,商务谈判',
      'OPP-X3,异构项目三,客户C,50,需求确认',
    ])

    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    assert.equal(snap.health.opportunities.length, 3)
    const xDeals = snap.dealBoard.deals.filter((d: { sourceId?: string }) => String(d.sourceId ?? '').startsWith('OPP-X'))
    assert.equal(xDeals.length, 3)
    const x1 = xDeals.find((d: { id: string }) => d.id === 'OPP-X1')
    assert.equal(x1.expectedDate, null)
    assert.equal(x1.amountCents, 120_000_000)
    const x2 = xDeals.find((d: { id: string }) => d.id === 'OPP-X2')
    assert.equal(x2.amountCents, 85_500_000)
    assert.ok(snap.dealBoard.unknowns.some((u: { item: string; reason: string }) => u.item.includes('OPP-X1') && /预计签约日/.test(u.reason)))
  })

  // Standard CSV: empty expectedClose kept, malformed non-empty date & bad stage still dropped
  await withTempWorkspace('deals-bug437-std-', async (dir) => {
    writeCsv(dir, '销售', '商机表.csv', [
      OPP_HEADER,
      'OPP-EMPTY-DATE,空日期商机,客户A,张三,1000000,方案报价,,是,是,,,',
      'OPP-BAD-DATE,坏日期商机,客户B,张三,1000000,方案报价,2026-13-45,是,是,,,',
      'OPP-BAD-STAGE,坏阶段商机,客户C,张三,1000000,不存在阶段,,是,是,,,',
    ])
    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-18', demo: false })
    const ids = snap.dealBoard.deals.map((d: { id: string }) => d.id)
    assert.deepEqual(ids, ['OPP-EMPTY-DATE'])
    assert.equal(snap.dealBoard.deals[0].expectedDate, null)
    assert.ok(snap.dealBoard.unknowns.some((u: { item: string; reason: string }) => u.item.includes('OPP-BAD-DATE') && /跳过/.test(u.reason)))
    assert.ok(snap.dealBoard.unknowns.some((u: { item: string; reason: string }) => u.item.includes('OPP-BAD-STAGE') && /跳过/.test(u.reason)))
  })
})
