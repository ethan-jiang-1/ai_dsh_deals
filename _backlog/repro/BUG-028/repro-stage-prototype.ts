/**
 * Repro: 未知阶段名 "constructor" 命中 Object.prototype，绕开「阶段不在规则中」校验；
 * probabilityBps 变成函数，进入缺口候选后 deals_overview 渲染抛错。
 * 从仓库根执行：node _backlog/repro/BUG-028/repro-stage-prototype.ts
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
const overviewMod = await import(pathToFileURL(join(root, 'packages/dsh-deals-butler/src/engine/overview.ts')).href)
const renderMod = await import(pathToFileURL(join(root, 'packages/dsh-deals-butler/src/tools/render.ts')).href)

const dir = await mkdtemp(join(tmpdir(), 'deals-stage-proto-'))
await mkdir(join(dir, '销售'), { recursive: true })
await writeFile(join(dir, '销售/目标.csv'), '季度,目标金额\n2026Q4,1000000\n')
await writeFile(join(dir, '销售/合同.csv'), '合同ID,签约日,合同金额\n')
await writeFile(join(dir, '销售/回款计划.csv'), '应回款日,应回款金额,已回款金额\n')
await writeFile(join(dir, '销售/商机表.csv'),
  '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\n'
  + 'OPP-1,怪阶段,甲,500000,constructor,2026-12-20,是,是\n'
  + 'OPP-2,正常,乙,10000,方案报价,2026-12-20,是,是\n')

try {
  const result = await overviewMod.runOverview(dir, { asOf: '2026-12-17' })
  const deal = (result.gapCoverage?.deals ?? []).find((d: any) => d.opportunityId === 'OPP-1')
  console.log('OPP-1 gap candidate?', Boolean(deal), 'probabilityBps type:', typeof deal?.probabilityBps)
  const unknownText = JSON.stringify(result.unknowns)
  console.log('unknowns mention stage error?', unknownText.includes('阶段不在规则中'))
  let renderThrew: string | null = null
  try {
    renderMod.renderOverview(result)
  } catch (error) {
    renderThrew = error instanceof Error ? error.message : String(error)
  }
  console.log('renderOverview threw:', renderThrew)
  if (deal && typeof deal.probabilityBps === 'function' && renderThrew !== null) {
    console.log('FAIL: unknown stage bypassed validation and crashed deals_overview rendering')
    process.exitCode = 1
  } else {
    console.log('PASS: no reproduction')
  }
} finally {
  await rm(dir, { recursive: true, force: true })
}
