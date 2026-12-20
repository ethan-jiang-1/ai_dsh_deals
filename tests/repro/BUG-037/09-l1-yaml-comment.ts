// Standard YAML frontmatter allows inline comments. parseFrontmatter treats
// "email # 来源" as the whole source value, fails normalizeSourceKind, and skips
// the L1 file entirely. DATA-CONTRACT shows frontmatter as YAML and does not
// document a no-comment subset.
import { rmSync } from 'node:fs'
import { finish, loadRepo, tempData, writeDataFile } from '../repro-helpers.ts'

const { loadTable } = await loadRepo('packages/dsh-deals-butler/src/engine/data.ts')
const { loadL1Sources } = await loadRepo('packages/dsh-deals-butler/src/engine/l1.ts')

const header = '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注'
const row = 'OPP-A,项目甲,客户甲,张三,1000000,方案报价,2026-12-30,是,是,,,'
const root = tempData('hunt-09-')
try {
  writeDataFile(root, '销售/商机表.csv', `${header}\n${row}\n`)
  writeDataFile(root, '原始资料/L1/2026-12-01-客户甲-邮件.md', [
    '---',
    'source: email # 来源类型',
    'date: 2026-12-01',
    'opportunityId: OPP-A',
    'substantive: true',
    '---',
    '# 跟进',
    '',
    '客户提到竞品已经进入。',
    '',
  ].join('\n'))
  const opportunities = await loadTable(root, 'opportunities')
  const l1 = await loadL1Sources(root, { opportunities })
  console.log(`read=${l1.sources.read.length} skipped=${JSON.stringify(l1.sources.skipped)} signals=${l1.signals.length}`)
  const ok = l1.sources.read.length === 1
  finish(ok, `expected YAML inline comment to parse as source email, got skipped=${JSON.stringify(l1.sources.skipped)}`)
} finally {
  rmSync(root, { recursive: true, force: true })
}
