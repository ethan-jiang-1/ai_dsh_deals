// Hunt EMQ-07: when an existing CSV 信号.csv exists but cannot be read (bad
// headers) and L1 files exist, mergeL1Table replaces the table status with
// "read", so the unknown text claims "没有 CSV 信号表" instead of reporting the
// CSV read failure; the only trace is a generic skipped source entry.
// Exit 1 = defect reproduced.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const health = await import(pathToFileURL(join(repoRoot, 'packages/dsh-deals-butler/src/engine/health.ts')).href)

const dir = mkdtempSync(join(tmpdir(), 'emq-07-l1-merge-read-failure-'))
try {
  mkdirSync(join(dir, '销售'), { recursive: true })
  mkdirSync(join(dir, '原始资料/L1'), { recursive: true })
  writeFileSync(join(dir, '销售/商机表.csv'),
    '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\n'
    + 'O1,测试客户甲,客户甲,1000,线索,2026-12-30,是,是\n')
  // The CSV table exists but its header is invalid -> loadTable status error
  // with reason 缺少必需列：商机ID、日期、类型、来源文件、定位、原文摘录.
  writeFileSync(join(dir, '销售/信号.csv'), '垃圾表头\n1\n')
  // A valid L1 export produces at least one signal so l1Read=true.
  writeFileSync(join(dir, '原始资料/L1/2026-12-10-测试客户甲.md'),
    '---\nopportunityId: O1\nsource: meeting\ndate: 2026-12-10\n---\n竞品已进入二期。\n')

  const result = await health.runHealth(dir, { asOf: '2026-12-17' })
  const signalUnknowns = (result.unknowns ?? []).filter((u: any) => u.item === '信号表')
  const skippedSignal = (result.sources.skipped ?? []).find((s: any) => s.file === '销售/信号.csv')
  console.log(JSON.stringify({ signalUnknowns, skippedSignal }, null, 2))
  const claimsNoCsv = signalUnknowns.some((u: any) => String(u.reason).includes('没有 CSV 信号表'))
  const reportsHeaderFailure = signalUnknowns.some((u: any) => String(u.reason).includes('缺少必需列'))
  if (claimsNoCsv && !reportsHeaderFailure) {
    console.log('DEFECT EMQ-07: an existing CSV signal table that failed to load is described as "没有 CSV 信号表"; its real read-failure reason is missing from the unknowns (only a skipped source entry survives).')
    process.exit(1)
  }
  console.log('no defect')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
