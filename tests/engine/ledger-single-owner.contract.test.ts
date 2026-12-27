import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { buildDealBoard } from '../../packages/dsh-deals-butler/src/engine/deal-board.ts'
import { runOverview } from '../../packages/dsh-deals-butler/src/engine/overview.ts'
import { summarizeContractRecords, summarizeReceivableRecords } from '../../packages/dsh-deals-butler/src/engine/records.ts'

function writeTable(dir: string, rel: string, content: string): void {
  const full = join(dir, rel)
  mkdirSync(join(full, '..'), { recursive: true })
  writeFileSync(full, content, 'utf8')
}

function withDataDir(files: Record<string, string>, fn: (dir: string) => Promise<void> | void): Promise<void> | void {
  const dir = mkdtempSync(join(tmpdir(), 'deals-single-owner-'))
  try {
    for (const [rel, content] of Object.entries(files)) writeTable(dir, rel, content)
    const res = fn(dir)
    if (res && typeof (res as Promise<void>).then === 'function') {
      return (res as Promise<void>).finally(() => rmSync(dir, { recursive: true, force: true }))
    }
    rmSync(dir, { recursive: true, force: true })
    return res
  } catch (err) {
    rmSync(dir, { recursive: true, force: true })
    throw err
  }
}

test('summarizeContractRecords and summarizeReceivableRecords enforce identical identity, overpayment, and quarter invariants across overview and dealBoard', async () => {
  const files = {
    '销售/目标.csv': '季度,目标金额\n2026Q4,1000000\n',
    '销售/商机表.csv': '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注\n',
    '销售/合同.csv': [
      '合同ID,商机ID,客户,合同名称,签约日,合同金额',
      ',OPP-0,空ID客户,空ID合同,2026-10-10,50000',
      'C-DUP,OPP-1,重复客户,重复合同,bad-date,10000',
      'C-DUP,OPP-1,重复客户,重复合同,2026-10-15,99999',
      'C-Q4,OPP-2,本季客户,本季合同,2026-11-01,200000',
      'C-Q3,OPP-3,上季客户,上季合同,2026-08-01,300000',
    ].join('\n'),
    '销售/回款计划.csv': [
      '合同ID,应回款日,应回款金额,已回款金额',
      'C-Q4,2026-11-10,100000,120000',
      'C-Q3,2026-09-10,50000,20000',
      ',2026-11-15,10000,0',
    ].join('\n'),
  }
  await withDataDir(files, async (dir) => {
    const overview = await runOverview(dir, { asOf: '2026-12-20', quarter: '2026Q4' })
    const board = await buildDealBoard(dir, { asOf: '2026-12-20', quarter: '2026Q4', overview })
    assert.equal(overview.figures.signedCents, 20000000)
    assert.equal(board.cashSummary.quarterSignedCents, overview.figures.signedCents)
    assert.equal(board.cashSummary.priorActiveContractsCents, 30000000)
    assert.equal(overview.collections.available, true)
    assert.equal(overview.collections.outstandingCents, 1000000)
    assert.equal(overview.collections.overdueCents, 1000000)
    assert.ok(overview.unknowns.some((u) => u.reason.includes('C-DUP')), 'overview must flag duplicate C-DUP')
    assert.ok(board.unknowns.some((u) => u.reason.includes('C-DUP')), 'dealBoard must flag duplicate C-DUP')
    assert.ok(overview.unknowns.some((u) => u.reason.includes('超付')), 'overview must warn about overpayment via shared owner')
  })

  assert.equal(typeof summarizeContractRecords, 'function')
  assert.equal(typeof summarizeReceivableRecords, 'function')
})

test('missing 合同.csv with readable 回款计划.csv surfaces unmatched contract warnings in both overview and dealBoard', async () => {
  await withDataDir(
    {
      '销售/目标.csv': '季度,目标金额\n2026Q4,500000\n',
      '销售/商机表.csv': '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注\n',
      '销售/回款计划.csv': '合同ID,应回款日,应回款金额,已回款金额\nC-ORPHAN,2026-11-10,10000,0\n',
    },
    async (dir) => {
      const overview = await runOverview(dir, { asOf: '2026-12-20', quarter: '2026Q4' })
      const board = await buildDealBoard(dir, { asOf: '2026-12-20', quarter: '2026Q4', overview })
      assert.equal(overview.figures.signedCents, null)
      assert.equal(board.cashSummary.scheduledOutstandingCents, null)
      assert.ok(overview.unknowns.some((u) => u.reason.includes('C-ORPHAN')), 'overview must flag unmatched receivable when 合同.csv is missing')
      assert.ok(board.unknowns.some((u) => u.reason.includes('C-ORPHAN') || u.reason.includes('未匹配')), 'dealBoard must stay fail-closed when 合同.csv is missing')
    },
  )
})
