// Hunt EMQ-06: weeklyChanges compares stage for rows that parseOpportunityRecord
// marked with errors. A row whose 阶段 is empty (an unknown field, already
// reported as a parse error) is emitted as a definite stage change to "".
// Exit 1 = defect reproduced.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const overview = await import(pathToFileURL(join(repoRoot, 'packages/dsh-deals-butler/src/engine/overview.ts')).href)

const dir = mkdtempSync(join(tmpdir(), 'emq-06-weekly-unknown-stage-'))
try {
  mkdirSync(join(dir, '销售'), { recursive: true })
  mkdirSync(join(dir, '快照'), { recursive: true })
  writeFileSync(join(dir, '销售/目标.csv'), '季度,目标金额\n2026Q4,1000000\n')
  // Amount is identical to the snapshot; only 阶段 is blank (missing -> unknown).
  writeFileSync(join(dir, '销售/商机表.csv'),
    '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\n'
    + 'O1,阶段缺失单,客户甲,1000,,2026-11-01,是,是\n')
  writeFileSync(join(dir, '快照/2026-12-10.json'), JSON.stringify({
    format: 1,
    capturedAt: '2026-12-10',
    opportunities: { O1: { amountCents: 100000, stage: '商务谈判' } },
  }))

  const result = await overview.runOverview(dir, { asOf: '2026-12-17' })
  const stageChange = (result.weekOverWeek?.changes ?? []).find((c: any) => c.field === '阶段')
  console.log(JSON.stringify({
    weekOverWeek: { available: result.weekOverWeek.available, changes: result.weekOverWeek.changes.map((c: any) => c.field === '阶段' ? { opportunityId: c.opportunityId, field: c.field, fromStage: c.fromStage, toStage: c.toStage } : { field: c.field }) },
    unknownRow: result.unknowns.find((u: any) => u.item === '在途商机'),
  }, null, 2))
  if (stageChange !== undefined && stageChange.toStage === '') {
    console.log('DEFECT EMQ-06: a row whose 阶段 is missing (parse error / unknown) is reported as a concluded weekly stage change to an empty string.')
    process.exit(1)
  }
  console.log('no defect')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
