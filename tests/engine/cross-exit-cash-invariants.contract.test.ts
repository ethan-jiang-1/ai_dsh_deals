/**
 * 跨出口现金口径不变量（2026-12-27 hunt：BUG-521..523）。
 *
 * 同一份快照里 `overview` 与 `dealBoard` 对同一事实必须给同一口径：
 * 缺表/坏行只能降级为 null + unknown，不得把可读回款计划或缺失字段算成 0。
 * BUG-523 按用户口径 B：overview 继续计入空/未匹配合同ID 的合法回款行；
 * dealBoard 只计已关联合同，但存在未关联行时现金合计必须为 null。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'

const AS_OF = '2026-12-18'
const CONTRACT_HEADER = '合同ID,商机ID,客户,合同名称,签约日,合同金额'
const RECEIVABLE_HEADER = '合同ID,应回款日,应回款金额,已回款金额'
const OPPORTUNITY_HEADER = '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注'
const TARGET_HEADER = '季度,目标金额'

function writeCsv(root: string, relativePath: string, lines: readonly string[]): void {
  const file = join(root, relativePath)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${lines.join('\n')}\n`, 'utf8')
}

async function withTempRoot(prefix: string, fn: (root: string) => Promise<void>): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), prefix))
  try {
    await fn(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

// 正向对照：表都在、ID 正常时两出口已经同口径（修复不得一刀切 null）。
test('有 合同.csv 时 overview 与 dealBoard 的已回/未回/逾期同口径（BUG-521..523 正向对照）', async () => {
  await withTempRoot('deals-cash-invariants-control-', async (root) => {
    writeCsv(root, '销售/合同.csv', [CONTRACT_HEADER, 'HT-1,,甲,合同A,2026-11-01,1000000'])
    writeCsv(root, '销售/回款计划.csv', [RECEIVABLE_HEADER, 'HT-1,2026-12-10,100000,0'])

    const snapshot = await buildHomeSnapshot(root, { asOf: AS_OF })
    const collections = snapshot.overview.collections
    if (!collections.available) assert.fail('正向对照 fixture：销售/回款计划.csv 可读时 overview.collections 应可用')
    const cash = snapshot.dealBoard.cashSummary
    assert.equal(cash.receivedCents, collections.receivedCents)
    assert.equal(cash.scheduledOutstandingCents, collections.outstandingCents)
    assert.equal(cash.overdueCents, collections.overdueCents)
  })
})

test('缺 合同.csv 但回款计划可读：dealBoard 现金合计必须为 null，不得伪造成 0', async () => {
  await withTempRoot('deals-known-bug-521-', async (root) => {
    writeCsv(root, '销售/回款计划.csv', [
      RECEIVABLE_HEADER,
      'HT-1,2026-12-01,500000,100000',
      'HT-1,2026-12-20,300000,0',
    ])
    writeCsv(root, '销售/商机表.csv', [
      OPPORTUNITY_HEADER,
      'OPP-1,测试项目,客户A,张三,1000000,方案报价,2026-12-30,是,是,,,',
    ])

    const snapshot = await buildHomeSnapshot(root, { asOf: AS_OF })
    assert.equal(
      snapshot.dealBoard.tableAvailability.contracts,
      false,
      'fixture: 没有 销售/合同.csv 时 tableAvailability.contracts 应为 false',
    )
    const collections = snapshot.overview.collections
    if (!collections.available) assert.fail('fixture: 销售/回款计划.csv 可读时 overview.collections 应可用')
    assert.equal(collections.overdueCents, 40_000_000, 'fixture: overview 仍应看到 40 万逾期')

    const cash = snapshot.dealBoard.cashSummary
    assert.equal(
      cash.receivedCents,
      null,
      `BUG-521: 缺 合同.csv 时 dealBoard.cashSummary.receivedCents 必须为 null（不得把可读回款计划伪造成 0），实际 ${String(cash.receivedCents)}`,
    )
    assert.equal(
      cash.scheduledOutstandingCents,
      null,
      `BUG-521: 缺 合同.csv 时 dealBoard.cashSummary.scheduledOutstandingCents 必须为 null，实际 ${String(cash.scheduledOutstandingCents)}`,
    )
    assert.equal(
      cash.overdueCents,
      null,
      `BUG-521: 缺 合同.csv 时 dealBoard.cashSummary.overdueCents 必须为 null，实际 ${String(cash.overdueCents)}`,
    )
    // 跨出口不变量：overview 已报正数逾期，dealBoard 不得说 0（只能 null 或同口径正数）。
    assert.ok(
      cash.overdueCents === null || cash.overdueCents > 0,
      'BUG-521: overview 报出正数逾期时 dealBoard.overdueCents 不得为 0',
    )
  })
})

test('合同ID 为空的行：overview 与 dealBoard 已签数必须同口径并记「缺少合同ID」unknown', async () => {
  await withTempRoot('deals-known-bug-522-blank-', async (root) => {
    writeCsv(root, '销售/合同.csv', [
      CONTRACT_HEADER,
      ',,甲,无ID合同,2026-11-01,1000000',
      'HT-2,,乙,正常合同,2026-11-02,2000000',
    ])
    writeCsv(root, '销售/目标.csv', [TARGET_HEADER, '2026Q4,5000000'])

    const snapshot = await buildHomeSnapshot(root, { asOf: AS_OF })
    const overviewSigned = snapshot.overview.figures.signedCents
    const boardSigned = snapshot.dealBoard.cashSummary.quarterSignedCents
    assert.equal(
      overviewSigned,
      boardSigned,
      `BUG-522: 空合同ID 时 overview 与 dealBoard 的已签数必须同口径（overview=${String(overviewSigned)}，dealBoard=${String(boardSigned)}）`,
    )
    assert.ok(
      snapshot.overview.unknowns.some((u) => /缺少合同ID/.test(u.reason)),
      `BUG-522: 空合同ID 的合同行必须在 overview.unknowns 留下「缺少合同ID」记录，实际：${JSON.stringify(snapshot.overview.unknowns.map((u) => u.reason))}`,
    )
  })
})

test('重复合同ID 且首行签约日无效：首行胜出后两出口已签数必须一致并记「重复合同ID」unknown', async () => {
  await withTempRoot('deals-known-bug-522-duplicate-', async (root) => {
    writeCsv(root, '销售/合同.csv', [
      CONTRACT_HEADER,
      'HT-1,,甲,重复合同,2026-13-45,1000000',
      'HT-1,,甲,重复合同,2026-11-01,1000000',
    ])
    writeCsv(root, '销售/目标.csv', [TARGET_HEADER, '2026Q4,5000000'])

    const snapshot = await buildHomeSnapshot(root, { asOf: AS_OF })
    const overviewSigned = snapshot.overview.figures.signedCents
    const boardSigned = snapshot.dealBoard.cashSummary.quarterSignedCents
    assert.equal(
      overviewSigned,
      boardSigned,
      `BUG-522: 重复合同ID 且首行签约日无效时 overview 与 dealBoard 的已签数必须同口径（overview=${String(overviewSigned)}，dealBoard=${String(boardSigned)}）`,
    )
    assert.ok(
      snapshot.overview.unknowns.some((u) => /重复合同ID/.test(u.reason)),
      `BUG-522: 重复合同ID 必须在 overview.unknowns 留下记录，实际：${JSON.stringify(snapshot.overview.unknowns.map((u) => u.reason))}`,
    )
  })
})

test('BUG-523: 回款计划合同ID为空时 overview 仍计入，dealBoard 现金合计必须为 null', async () => {
  await withTempRoot('deals-known-bug-523-', async (root) => {
    writeCsv(root, '销售/合同.csv', [CONTRACT_HEADER, 'HT-1,,甲,合同A,2026-11-01,1000000'])
    writeCsv(root, '销售/回款计划.csv', [
      RECEIVABLE_HEADER,
      ',2026-12-01,500000,100000',
      'HT-1,2026-12-10,100000,0',
    ])

    const snapshot = await buildHomeSnapshot(root, { asOf: AS_OF })
    const collections = snapshot.overview.collections
    if (!collections.available) assert.fail('fixture: 销售/回款计划.csv 可读时 overview.collections 应可用')
    assert.equal(collections.items.length, 2, 'fixture: 空合同ID 的回款行是合法行，overview 应计入两行')
    assert.equal(collections.dueCents, 60_000_000, 'fixture: overview 本季应回 60 万')
    assert.equal(collections.receivedCents, 10_000_000, 'fixture: overview 已回 10 万')
    assert.equal(collections.outstandingCents, 50_000_000, 'fixture: overview 未回 50 万')

    const cash = snapshot.dealBoard.cashSummary
    assert.equal(
      cash.receivedCents,
      null,
      `BUG-523: 空合同ID 回款行未关联时 dealBoard.receivedCents 必须为 null，不得把丢掉的金额呈现为确定数，实际 ${String(cash.receivedCents)}`,
    )
    assert.equal(
      cash.scheduledOutstandingCents,
      null,
      `BUG-523: 空合同ID 回款行未关联时 dealBoard.scheduledOutstandingCents 必须为 null，实际 ${String(cash.scheduledOutstandingCents)}`,
    )
    assert.equal(
      cash.overdueCents,
      null,
      `BUG-523: 空合同ID 回款行未关联时 dealBoard.overdueCents 必须为 null，实际 ${String(cash.overdueCents)}`,
    )
    assert.equal(
      cash.unscheduledCents,
      null,
      `BUG-523: 空合同ID 回款行未关联时 dealBoard.unscheduledCents 必须为 null，实际 ${String(cash.unscheduledCents)}`,
    )
    assert.ok(
      snapshot.dealBoard.unknowns.some((u) => /空合同ID/.test(`${u.item} ${u.reason}`)),
      `BUG-523: 空合同ID 必须在 dealBoard.unknowns 留下记录，实际：${JSON.stringify(snapshot.dealBoard.unknowns.map((u) => u.reason))}`,
    )
  })
})

test('BUG-523: 未匹配的非空合同ID 同样把 dealBoard 现金合计降为 null', async () => {
  await withTempRoot('deals-known-bug-523-ghost-', async (root) => {
    writeCsv(root, '销售/合同.csv', [CONTRACT_HEADER, 'HT-1,,甲,合同A,2026-11-01,1000000'])
    writeCsv(root, '销售/回款计划.csv', [
      RECEIVABLE_HEADER,
      'HT-GHOST,2026-12-01,500000,100000',
      'HT-1,2026-12-10,100000,0',
    ])

    const snapshot = await buildHomeSnapshot(root, { asOf: AS_OF })
    const cash = snapshot.dealBoard.cashSummary
    assert.equal(cash.receivedCents, null, `BUG-523: 未匹配合同ID 时 receivedCents 必须为 null，实际 ${String(cash.receivedCents)}`)
    assert.equal(cash.scheduledOutstandingCents, null, `BUG-523: 未匹配合同ID 时 scheduledOutstandingCents 必须为 null，实际 ${String(cash.scheduledOutstandingCents)}`)
    assert.equal(cash.overdueCents, null, `BUG-523: 未匹配合同ID 时 overdueCents 必须为 null，实际 ${String(cash.overdueCents)}`)
    assert.equal(cash.unscheduledCents, null, `BUG-523: 未匹配合同ID 时 unscheduledCents 必须为 null，实际 ${String(cash.unscheduledCents)}`)
    assert.ok(
      snapshot.dealBoard.unknowns.some((u) => /HT-GHOST/.test(`${u.item} ${u.reason}`)),
      'BUG-523: 未匹配合同ID 必须保留 unknown',
    )
  })
})
