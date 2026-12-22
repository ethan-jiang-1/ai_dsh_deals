/**
 * Round-2 candidate: L1 frontmatter date with YAML-quoted surrounding spaces is
 * accepted (parseIsoDate trims) but stored untrimmed. Health compares
 * `contact.date <= asOf` on the raw string, so a FUTURE contact (year 2099)
 * counts as an eligible latest substantive contact and turns the stagnation
 * risk into 「未见异常」 with a negative day count.
 *
 * Baseline: 5fef2c2. Read-only: all data is created in a mkdtemp directory.
 * Repro: node runtime/hunt2/engine-parsing/repro-l1-date-whitespace.ts   (exit 1)
 */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runHealth } from '../../../../packages/dsh-deals-butler/src/engine/health.ts'

const root = mkdtempSync(join(tmpdir(), 'hunt2-l1-date-ws-'))
try {
  mkdirSync(join(root, '销售'), { recursive: true })
  mkdirSync(join(root, '原始资料', 'L1'), { recursive: true })
  writeFileSync(join(root, '销售', '商机表.csv'),
    '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\nOPP-A,项目甲,客户甲,1000000,方案报价,2026-12-30,是,是\n')
  // `date: " 2099-01-01 "` is a plain YAML scalar with padding inside quotes.
  // DATA-CONTRACT: "日期严格用 YYYY-MM-DD"; a future contact must not be used as
  // the latest substantive contact for a 2026-12-17 asOf.
  writeFileSync(join(root, '原始资料', 'L1', '客户甲-沟通.md'), [
    '---', 'source: meeting', 'date: " 2099-01-01 "', 'opportunityId: OPP-A', '---', '# 沟通', '',
    '客户提到竞品已经进入。', '',
  ].join('\n'))

  const health = await runHealth(root, { asOf: '2026-12-17' })
  const opp = health.opportunities.find((o: any) => o.opportunityId === 'OPP-A')
  assert.ok(opp, 'OPP-A must exist in health.opportunities')
  const stagnation = opp.risks.find((r: any) => r.id === 'stagnation')
  assert.ok(stagnation, 'stagnation risk must exist')
  // The observable failure: future-dated contact counts as the latest substantive
  // contact; the stalled deal is shown as healthy (未见异常) with -26313 days.
  assert.equal(stagnation.state, '待核实',
    `future-dated L1 contact must not satisfy the asOf window; got state=${stagnation.state}, detail=${stagnation.detail}`)
} finally {
  rmSync(root, { recursive: true, force: true })
}
