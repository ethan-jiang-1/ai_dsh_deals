// P1 candidate: an unattributable malformed 互动态 row (empty 商机ID) is reported in
// unknowns but never downgrades the stagnation risk. With one valid older substantive
// contact the engine still returns 已发现 / 未见异常 instead of 待核实.
// Run: node runtime/hunt2/engine-analysis/repro-stagnation-unattributed-interaction.ts
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runHealth } from '../../../../packages/dsh-deals-butler/src/engine/health.ts'

const root = mkdtempSync(join(tmpdir(), 'hunt2-stagnation-'))
try {
  const data = join(root, '生意管家')
  mkdirSync(join(data, '销售'), { recursive: true })
  mkdirSync(join(data, '原始资料'), { recursive: true })
  writeFileSync(join(data, '销售/商机表.csv'),
    '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\n'
    + 'OPP-1,单,甲,1000,方案报价,2026-12-30,是,是\n')
  writeFileSync(join(data, '销售/互动态.csv'),
    '商机ID,日期,是否实质,来源文件,定位,原文摘录\n'
    + 'OPP-1,2026-12-01,是,原始资料/a.md,第 1 段,hello\n'
    + ',2026-12-20,是,原始资料/a.md,第 1 段,hello\n')
  writeFileSync(join(data, '原始资料/a.md'), 'hello')

  const result: any = await runHealth(data, { asOf: '2026-12-25' })
  const opp = result.opportunities.find((o: any) => o.opportunityId === 'OPP-1')
  const stagnation = opp.risks.find((r: any) => r.id === 'stagnation')
  assert.ok(result.unknowns.some((u: any) => String(u.item) === '互动态' && /无法解析/.test(u.reason)),
    'the malformed unattributable interaction row must be reported')
  // DATA-CONTRACT.md:130 (异常隔离: 坏信号/互动行只影响相关风险并降为待核实) and
  // EVIDENCE.md:67 (互动态缺失/日期无效/未知「是否实质」→ 停滞判断降为待核实).
  // The empty-商机ID row could be a newer substantive contact for OPP-1; its date
  // (2026-12-20) is after the valid 2026-12-01 one, so 已发现 is unsupported.
  assert.notEqual(stagnation.state, '已发现',
    `stagnation=${stagnation.state} with detail ${JSON.stringify(stagnation.detail)}; ` +
    'an unattributable malformed interaction row (date 2026-12-20) could be a newer substantive contact')
  assert.notEqual(stagnation.state, '未见异常', 'stagnation must not conclude 未见异常 over an unknown interaction')
} finally {
  rmSync(root, { recursive: true, force: true })
}
