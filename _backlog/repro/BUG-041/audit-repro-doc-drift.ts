/**
 * Read-only doc/skill drift repro for the audit-docs-skills hunt.
 * Exits 1 while any listed drift is present; exits 0 once docs/skills agree with code.
 */
import { existsSync, readFileSync, readdirSync, statSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

function findRepoRoot(start: string): string {
  let dir = start
  for (let i = 0; i < 12; i += 1) {
    if (existsSync(join(dir, 'tools', 'harness.ts'))) return dir
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  throw new Error('repo root not found')
}
const root = findRepoRoot(dirname(fileURLToPath(import.meta.url)))
const { runQuotes } = await import(pathToFileURL(join(root, 'packages/dsh-deals-butler/src/engine/quote.ts')).href)
const { runOverview } = await import(pathToFileURL(join(root, 'packages/dsh-deals-butler/src/engine/overview.ts')).href)
const { renderOverview } = await import(pathToFileURL(join(root, 'packages/dsh-deals-butler/src/tools/render.ts')).href)
const { TABLE_SPECS } = await import(pathToFileURL(join(root, 'packages/dsh-deals-butler/src/engine/table-specs.ts')).href)
const read = (p: string) => readFileSync(join(root, p), 'utf8')
let driftCount = 0
function check(name: string, drift: boolean, detail: string) {
  console.log(`${drift ? 'DRIFT' : 'ok'}    ${name} — ${detail}`)
  if (drift) driftCount += 1
}

const dc = read('docs/design/DATA-CONTRACT.md')
const arch = read('docs/design/ARCHITECTURE.md')
const ops = read('docs/operations/OPERATIONS.md')
const ver = read('docs/verification/VERIFICATION.md')
const map = read('docs/verification/CONTRACT-TEST-MAP.md')
const skill = read('packages/dsh-deals-butler/presets/deals/skills/deals-data-contract/SKILL.md')
const preset = read('packages/dsh-deals-butler/presets/deals.patch.yml')
const locales = read('packages/dsh-deals-butler/src/client/locales.ts')
const quoteSpec = (TABLE_SPECS as any).quotes

// AD-01: quote optional 商机ID is in TABLE_SPECS and the contract, but missing from
// the input-format table row and the model-facing data-contract skill.
const quoteRow = dc.split('\n').find((l) => l.startsWith('| `报价/报价单.csv`')) ?? ''
check('AD-01 DATA-CONTRACT 报价单行缺 商机ID', !quoteRow.includes('商机ID') && quoteSpec.optional.includes('oppId'),
  'table row 未列可选列 商机ID，而 DATA-CONTRACT#M1 与 table-specs.quotes.optional 均含 oppId')
check('AD-01 deals-data-contract skill 报价单行缺 商机ID', !(skill.split('\n').find((l) => l.includes('报价单.csv')) ?? '').includes('商机ID'),
  'skill L18 的完整字段清单没有 商机ID')

// AD-02: V2 optional inputs are absent from the data-contract skill.
check('AD-02 skill 缺 财务/应收对账', !skill.includes('应收对账'), 'grep returns no match in deals-data-contract/SKILL.md')
check('AD-02 skill 缺 原始资料/L1/来源状态.json', !skill.includes('来源状态'), 'grep returns no match in deals-data-contract/SKILL.md')

// AD-03: reconciliation is computed but absent from the model-visible overview render.
const tmp = mkdtempSync(join(tmpdir(), 'audit-doc-drift-'))
mkdirSync(join(tmp, '销售'), { recursive: true })
mkdirSync(join(tmp, '财务'), { recursive: true })
writeFileSync(join(tmp, '销售/目标.csv'), '季度,目标金额\n2026Q4,1000000\n')
writeFileSync(join(tmp, '销售/商机表.csv'), '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\nOPP-1,测试商机,客户A,100000,商务谈判,2026-12-30,是,是\n')
writeFileSync(join(tmp, '销售/合同.csv'), '合同ID,签约日,合同金额\nC-1,2026-11-01,100000\n')
writeFileSync(join(tmp, '销售/回款计划.csv'), '应回款日,应回款金额,已回款金额\n2026-12-01,50000,0\n')
writeFileSync(join(tmp, '财务/应收对账.csv'), '期间,来源系统,会计应收余额,备注\n2026Q4,金蝶云星空,2450000,对账差异\n')
const ov = await runOverview(tmp, { asOf: '2026-12-17' })
const ovText = renderOverview(ov)
check('AD-03 reconciliation 结构化有值但 render 无数字', ov.collections.reconciliation.items[0].accountingArCents === 245000000
  && !ovText.includes('2450000') && !ovText.includes('2,450,000') && !ovText.includes('金蝶'),
  'renderOverview 输出无 金蝶云星空/2450000；只有 sources 行出现文件名')

// AD-09: quoteId filter leaks all invalid quotes.
mkdirSync(join(tmp, '报价'), { recursive: true })
const qheader = '报价ID,项目,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天'
writeFileSync(join(tmp, '报价/报价单.csv'), `${qheader}\nQ-OK,好报价,软件,1000000,6%,500000,10,1000,1,1%,0,0%,0,0%,30%,是,30\nQ-BAD,坏报价,软件,1000000,150%,500000,10,1000,1,1%,0,0%,0,0%,30%,是,30\n`)
const q = await runQuotes(tmp, { asOf: '2026-12-17', quoteId: 'Q-OK' })
check('AD-09 quoteId=Q-OK 仍返回无关 Q-BAD', q.quotes.length === 1 && q.invalidQuotes.some((x: any) => x.quoteId === 'Q-BAD'),
  'deals_quote 参数描述「只评估指定的报价ID」；invalidQuotes 含 Q-BAD')
rmSync(tmp, { recursive: true, force: true })

// AD-04: ARCHITECTURE still says the panel has no in-session follow-up entry.
check('AD-04 ARCHITECTURE 仍称无会话内追问入口', arch.includes('面板仍没有会话内追问入口')
  && (locales.includes('sessionAskBtn') && locales.includes('sessionSandboxBtn')),
  'ARCHITECTURE L173 vs locales sessionAskBtn/sessionSandboxBtn 与 session-bridge.ts')

// AD-05: browser checklist says there is no open-original button.
check('AD-05 检查单称没有「打开原文」按钮', ver.includes('没有「打开原文」') && locales.includes("openOriginal: '打开原文'"),
  'VERIFICATION L142 vs locales L449 / evidence-workbench.ts L136')

// AD-06: validation-table counts/composition are stale.
const testCount = readdirSync(join(root, 'tests'), { recursive: true } as any)
  .filter((p: any) => String(p).endsWith('.test.ts'))
  .reduce((sum: number, p: any) => sum + (read(join('tests', String(p))).match(/^\s*test\(/gm)?.length ?? 0), 0)
const distCount = (function walk(dir: string): number {
  return readdirSync(dir).reduce((n, e) => {
    const abs = join(dir, e)
    return n + (statSync(abs).isDirectory() ? walk(abs) : 1)
  }, 0)
})(join(root, '_dist'))
check('AD-06 自动检查表 176 vs 实际测试声明数', ver.includes('176 项通过') && testCount === 209,
  `VERIFICATION L13 写 176 项；tests 下 test() 声明 ${testCount} 个`)
check('AD-06 自动检查表 39 staging 文件', ver.includes('39 个 staging 文件') && distCount === 46,
  `_dist 现有 ${distCount} 个文件`)
check('AD-06 check:full 组成漏 probe:v2/probe:overlay', ver.includes('`check` + `probe:harness` + `probe:page` + `probe:page:states` + `probe:schedule` + `probe:dist`')
  && !ver.split('`check` + `probe:harness` + `probe:page` + `probe:page:states` + `probe:schedule` + `probe:dist`')[1]?.split('\n')[0]?.includes('probe:v2'),
  'package.json check:runtime 含 probe:v2 与 probe:overlay')

// AD-07: page-states has four fixtures but docs promise two.
const pageStates = read('probes/page-states.ts')
const fixtures = (pageStates.match(/\n\s*fixture: '/g) ?? []).length
check('AD-07 page-states 文档两个 vs 代码四个', fixtures === 4 && ops.includes('固定跑 `missing-opportunities` 与 `empty-dir` 两个非 demo 页面状态'),
  `probes/page-states.ts fixture 项 ${fixtures} 个，OPERATIONS L120/ARCHITECTURE L210 只写两个；VERIFICATION L5 已写 4`)

// AD-08: VERIFICATION boundary contradicts probe:dist page probe.
const distSmoke = read('probes/dist-smoke.ts')
check('AD-08 交付边界称未在 staged 安装跑页面探针', ver.includes('没有在 staged 安装上跑页面/模型探针') && distSmoke.includes("probes/page-smoke.ts", 'no'),
  'VERIFICATION L106 vs probes/dist-smoke.ts L124 → page-smoke --url')
check('AD-08 同一文件顶部称 probe:dist 页面探针通过', ver.includes('TGZ clean-profile 安装 + Web 启动 + `--url` 真实页面探针通过'),
  'VERIFICATION L25')

// AD-10/11: contract-map claims not asserted by the linked tests.
const op05 = map.split('\n').find((l) => l.startsWith('| OP-05 |')) ?? ''
const lifecycle = read('tests/host/route-lifecycle.host.test.ts')
const clientModule = read('tests/client/client-module.test.ts')
check('AD-10 OP-05 宣称数据/快照不被删但证据未触及', op05.includes('数据目录与周快照不被删')
  && !lifecycle.includes('快照') && !lifecycle.includes('listSnapshots') && !lifecycle.includes('captureSnapshot')
  && !clientModule.includes('快照') && !clientModule.includes('listSnapshots') && !clientModule.includes('captureSnapshot'),
  '两个证据文件只测 route/slot 生命周期，无快照读写断言（仅有 snapshot 证据种类的文案列举）')
const op03 = map.split('\n').find((l) => l.startsWith('| OP-03 |')) ?? ''
const weekly = read('tests/checks/weekly-rhythm.test.ts')
check('AD-11 OP-03「仅在用户明确要求后创建」只有文案正则', op03.includes('仅在用户明确要求后创建')
  && /assert\.match\(skill, \/用户明确要求\//.test(weekly) && !/spy|mock.*schedule_create|user.*request/i.test(weekly),
  'weekly-rhythm.test.ts 只对 SKILL.md/OPERATIONS 做正则；无用户未请求时不创建的运行时断言')

// AD-12: compaction keys in ARCHITECTURE are not the DSH config keys used by the preset.
check('AD-12 ARCHITECTURE 写 head/tail，preset 用 headChars/tailChars', arch.includes('head 4096、tail 1024')
  && preset.includes('headChars: 4096') && preset.includes('tailChars: 1024'),
  'ARCHITECTURE L58 的键名不是 DSH compaction-tool-result-pruner 的 headChars/tailChars')

console.log(`\nAD doc-drift: ${driftCount} drift check(s) reproduced.`)
process.exit(driftCount === 0 ? 0 : 1)
