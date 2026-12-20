/**
 * Repro: Pipeline 虚高涨幅 bps 计算在合法大额金额上超出安全整数并抛错，
 * 使整个 deals_health（以及首页 health 快照）失败。
 * 从仓库根执行：node _backlog/repro/BUG-029/repro-pipeline-overflow.ts
 * exit 1 = 缺陷复现。
 */
import { existsSync } from 'node:fs'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

function repoRoot(start: string): string {
  let dir = start
  for (let i = 0; i < 12; i += 1) {
    if (existsSync(join(dir, 'tools', 'harness.ts'))) return dir
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  throw new Error('repo root not found')
}
const root = repoRoot(dirname(fileURLToPath(import.meta.url)))
const healthMod = await import(pathToFileURL(join(root, 'packages/dsh-deals-butler/src/engine/health.ts')).href)

const dir = await mkdtemp(join(tmpdir(), 'deals-pipeline-overflow-'))
await mkdir(join(dir, '销售'), { recursive: true })
await mkdir(join(dir, '快照'), { recursive: true })
await mkdir(join(dir, '原始资料'), { recursive: true })
await writeFile(join(dir, '销售/商机表.csv'),
  '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\n'
  + 'OPP-1,大单,甲,"90071992547409.91",商务谈判,2027-01-01,是,是\n')
await writeFile(join(dir, '销售/互动态.csv'),
  '商机ID,日期,是否实质,来源文件,定位,原文摘录\nOPP-1,2026-12-01,是,原始资料/a.md,第 1 段,hello\n')
await writeFile(join(dir, '销售/信号.csv'), '商机ID,日期,类型,来源文件,定位,原文摘录\n')
await writeFile(join(dir, '原始资料/a.md'), 'hello\n')
await writeFile(join(dir, '快照/2026-12-01.json'), JSON.stringify({
  format: 1, capturedAt: '2026-12-01',
  opportunities: { 'OPP-1': { amountCents: 1, stage: '商务谈判' } },
}))

try {
  const result = await healthMod.runHealth(dir, { asOf: '2026-12-17' })
  console.log('runHealth unexpectedly succeeded; flaggedDealCount =', result.flaggedDealCount)
  console.log('PASS: no reproduction')
} catch (error) {
  console.log('runHealth threw:', error instanceof Error ? error.message : String(error))
  console.log('FAIL: a legal row aborted all deals_health calculation instead of reporting unknown/null')
  process.exitCode = 1
} finally {
  await rm(dir, { recursive: true, force: true })
}
