// L1 says it scans every .md/.markdown/.txt under 原始资料/L1 and puts L1 files
// into the read/skipped lists. walk() silently drops names starting with "." or
// "~" without adding a skip record, so a valid evidence file vanishes.
import { rmSync } from 'node:fs'
import { finish, loadRepo, tempData, writeDataFile } from '../repro-helpers.ts'

const { loadTable } = await loadRepo('packages/dsh-deals-butler/src/engine/data.ts')
const { loadL1Sources } = await loadRepo('packages/dsh-deals-butler/src/engine/l1.ts')

const header = '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注'
const row = 'OPP-A,项目甲,客户甲,张三,1000000,方案报价,2026-12-30,是,是,,,'
const root = tempData('hunt-07-')
try {
  writeDataFile(root, '销售/商机表.csv', `${header}\n${row}\n`)
  writeDataFile(root, '原始资料/L1/.2026-12-01-客户甲-沟通.md', '# 沟通\n\n客户提到竞品已经进入。\n')
  const opportunities = await loadTable(root, 'opportunities')
  const l1 = await loadL1Sources(root, { opportunities })
  const all = [...l1.sources.read, ...l1.sources.skipped].map((item: any) => item.file)
  console.log(`read=${JSON.stringify(l1.sources.read.map((x: any) => x.file))} skipped=${JSON.stringify(l1.sources.skipped)}`)
  const ok = all.some((file: string) => file.includes('.2026-12-01-客户甲-沟通.md'))
  finish(ok, 'expected the .md file under 原始资料/L1 to be read or listed as skipped, got neither')
} finally {
  rmSync(root, { recursive: true, force: true })
}
