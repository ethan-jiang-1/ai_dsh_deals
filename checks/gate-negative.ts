#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyProcessNice, hasExplicitConcurrencyFlag, testWorkerBudget } from '../tools/test/cpu-budget.ts'
import { verifyTrackedHygiene } from './rules/hygiene.ts'

applyProcessNice()

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const scratch = mkdtempSync(join(tmpdir(), 'deals-gate-negative-'))
const copy = join(scratch, 'repo')

function copyFilter(source: any) {
  const rel = relative(repoRoot, source)
  if (rel === '') return true
  const normalized = rel.split(sep).join('/')
  if (/(^|\/)\.git(\/|$)/.test(normalized)) return false
  if (/(^|\/)(node_modules|\.pnpm-store|\.harness|coverage|\.nyc_output|\.cache|\.vite|dist)(\/|$)/.test(normalized)) return false
  if (normalized === 'runtime' || normalized === 'runtime/README.md') return true
  if (normalized.startsWith('runtime/')) return false
  if (normalized === '.DS_Store' || /\.(?:log|tsbuildinfo|cpuprofile|heapprofile|tgz|pem|key)$/.test(normalized)) return false
  if (/(^|\/)\.env(\.|$)/.test(normalized)) return false
  return true
}

function run(args: string[]) {
  const finalArgs = args[0] === '--test' && !hasExplicitConcurrencyFlag(args)
    ? ['--test', `--test-concurrency=${testWorkerBudget()}`, ...args.slice(1)]
    : args
  return spawnSync(process.execPath, finalArgs, { cwd: copy, encoding: 'utf8' })
}

function runGate(args: any) {
  const result = run(args)
  if (result.status !== 0) {
    throw new Error(`baseline failed: node ${args.join(' ')}\n${result.stderr ?? ''}`)
  }
}

function expectFailure(label: any, file: any, mutate: any, args: any, expected: any) {
  const target = join(copy, file)
  const original = readFileSync(target, 'utf8')
  let result
  try {
    const changed = mutate(original)
    if (changed === original) throw new Error(`${label}: mutation did not change ${file}`)
    writeFileSync(target, changed)
    result = run(args)
  } finally {
    writeFileSync(target, original)
  }
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
  if (result.status === 0) throw new Error(`${label}: gate still passed`)
  if (!output.includes(expected)) {
    throw new Error(`${label}: gate failed without the expected message "${expected}"\n${output}`)
  }
  console.log(`ok - ${label}`)
}

try {
  cpSync(repoRoot, copy, { recursive: true, filter: copyFilter })
  if (!existsSync(join(repoRoot, 'node_modules'))) {
    throw new Error('缺少 node_modules；先运行 pnpm install')
  }
  symlinkSync(join(repoRoot, 'node_modules'), join(copy, 'node_modules'), 'dir')

  runGate(['checks/verify.ts'])
  runGate(['checks/rules/backlog.ts', 'verify'])

  expectFailure(
    'ROADMAP 待落地计数与活跃卡不一致',
    'docs/product/ROADMAP.md',
    (text: any) => text.replace(/卡为 (\d+) 张/, (_: any, count: any) => `卡为 ${Number(count) + 1} 张`),
    ['checks/verify.ts'],
    '当前阶段写待落地卡',
  )
  expectFailure(
    '根 AGENTS.md 超过行数上限',
    'AGENTS.md',
    (text: any) => `${text}${'补充行\n'.repeat(20)}`,
    ['checks/verify.ts'],
    'AGENTS.md 有',
  )
  expectFailure(
    '根 AGENTS.md 没有路由到开发宪章',
    'AGENTS.md',
    (text: any) => text.replaceAll('[开发宪章](CHARTER.md)', '').replaceAll('CHARTER.md', ''),
    ['checks/verify.ts'],
    'AGENTS.md 没有路由到 CHARTER.md',
  )
  expectFailure(
    'bundle 源码引入未声明的外部模块',
    'packages/dsh-deals-butler/src/engine/risks.ts',
    (text: any) => `${text}\nimport 'left-pad'\n`,
    ['checks/verify.ts'],
    '未声明的外部模块',
  )
  expectFailure(
    '测试重新引入开发者 home 的绝对 DSH 路径',
    'tests/client/executive-cockpit-seams.client.test.ts',
    (text: string) => `${text}\nconst privateDsh = ${JSON.stringify(['', 'Users', 'alice', '.nvm/versions/node/v24.23.0/lib/node_modules/@deepseek-ai/dsh'].join('/'))}\n`,
    ['checks/verify.ts'],
    'no-private-host-path',
  )
  expectFailure(
    '棘轮上限高于实际值会被判 stale',
    'checks/rules/code-invariants-ratchet.json',
    (text: string) => text.replace('"checks/gate-negative.ts": 36', '"checks/gate-negative.ts": 37'),
    ['checks/verify.ts'],
    '棘轮 stale',
  )
  expectFailure(
    '重复 mistakeClass 仍落 L3 会被二次熔断门拦下',
    '_backlog/_archived/fixed_bugs/BUG-372-companion-kernel-back-to-back-terms-bug-255-replay.md',
    (text: string) => text.replace(
      '"mistakeClass": "companion-kernel-bug-255-replay"',
      '"mistakeClass": "post-adjuster-financing-fixed-point"',
    ),
    ['checks/verify.ts'],
    '二次熔断',
  )
  expectFailure(
    'preset 启用 agent-instructions',
    'packages/dsh-deals-butler/presets/deals.patch.yml',
    (text: any) => text.replace(
      '          - id: deals-tools\n',
      "          - id: agent-instructions\n            name: '@deepseek-ai/dsh-agent-instructions'\n          - id: deals-tools\n",
    ),
    ['checks/verify.ts'],
    'preset-deals 不得启用 agent-instructions',
  )
  expectFailure(
    '合同账的 anchor 不指向真实标题',
    'docs/verification/CONTRACT-TEST-MAP.md',
    (text: any) => text.replace('DATA-CONTRACT.md#目录与读取面', 'DATA-CONTRACT.md#不存在的标题'),
    ['checks/verify.ts'],
    '找不到标题',
  )
  expectFailure(
    '合同正文变更但未更新合同指纹',
    'docs/design/DATA-CONTRACT.md',
    (text: any) => `${text}\n新增一条未同步的规则。\n`,
    ['checks/verify.ts'],
    '合同指纹不匹配',
  )
  expectFailure(
    '合同条款既无断言也没有未覆盖原因',
    'docs/verification/CONTRACT-TEST-MAP.md',
    (text: any) => text.replace(
      '\n## 边界输入台账',
      '\n| ZZ-01 | [目录与读取面](../design/DATA-CONTRACT.md#目录与读取面) | fixture | — | — |\n\n## 边界输入台账',
    ),
    ['checks/verify.ts'],
    'ZZ-01 需要 tests/probes/checks 断言链接',
  )
  expectFailure(
    '合同账证据链接只有文档 README，不是可执行断言',
    'docs/verification/CONTRACT-TEST-MAP.md',
    (text: any) => text.replace(
      '\n## 边界输入台账',
      '\n| ZZ-02 | [目录与读取面](../design/DATA-CONTRACT.md#目录与读取面) | fixture | [README](../../tests/README.md) | — |\n\n## 边界输入台账',
    ),
    ['checks/verify.ts'],
    'ZZ-02 需要 tests/probes/checks 断言链接',
  )
  expectFailure(
    '合同账的行为列不能为空',
    'docs/verification/CONTRACT-TEST-MAP.md',
    (text: any) => text.replace('重复 ID 首行胜出并进 unknown；规则越界警告；坏行隔离', ' '),
    ['checks/verify.ts'],
    'DC-05 的「必须成立的行为」不能为空',
  )
  expectFailure(
    '合同账命令证据引用了不存在的 pnpm script',
    'docs/verification/CONTRACT-TEST-MAP.md',
    (text: any) => text.replace(
      '[tooling.test.ts](../../tests/tools/tooling.test.ts)、[host-route.test.ts](../../tests/host/host-route.test.ts) | — |',
      'pnpm no-such-script-xyz | — |',
    ),
    ['checks/verify.ts'],
    '不存在的 pnpm script',
  )
  expectFailure(
    'module specifier 的注释动态 import 也会被看见',
    'packages/dsh-deals-butler/src/engine/risks.ts',
    (text: any) => `${text}\nconst leaked = import(/* literal but annotated */ 'left-pad')\n`,
    ['checks/verify.ts'],
    '未声明的外部模块',
  )
  expectFailure(
    'module specifier 的模板字面量动态 import 也会被看见',
    'packages/dsh-deals-butler/src/engine/risks.ts',
    (text: any) => `${text}\nconst leakedByTemplate = import(\`left-pad\`)\n`,
    ['checks/verify.ts'],
    '未声明的外部模块',
  )
  const noLanding = join(copy, '_backlog', '_archived', 'settled_issues', '2026-12-20-gate-negative-no-landing.md')
  writeFileSync(noLanding, [
    '---',
    'status: 已结',
    'opened: 2026-12-20',
    '---',
    '',
    '# Gate negative fixture — no landing record',
    '',
    '> 立卡：2026-12-20 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是',
    '',
    '去向：implemented — [Fixture](2026-12-20-gate-negative-no-landing.md)',
    '',
    '## 逃逸面清单',
    '',
    '| 逃逸面 | 结论 / 证据 |',
    '|---|---|',
    '| 合同 | fixture |',
    '| 状态 | fixture |',
    '| 边界 | fixture |',
    '| 多出口 | fixture |',
    '| 信任边界 | fixture |',
    '| 漂移 | fixture |',
    '',
    '## 反例走查',
    '',
    '执行者：fixture\n命令：fixture\n结果：fixture\n发现：fixture\n未覆盖：fixture',
    '',
  ].join('\n'))
  try {
    const result = run(['checks/verify.ts'])
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('settled issue without landing record: gate still passed')
    if (!output.includes('需要非空的 ## 落地记录')) {
      throw new Error(`settled issue without landing record: gate failed without the expected message\n${output}`)
    }
    console.log('ok - 已结 issue 无落地记录会被拒')
  } finally {
    rmSync(noLanding, { force: true })
  }
  const missingWalkthrough = join(copy, '_backlog', '_archived', 'settled_issues', '2026-12-19-gate-negative-fixture.md')
  writeFileSync(missingWalkthrough, [
    '---',
    'status: 已结',
    'opened: 2026-12-19',
    '---',
    '',
    '# Gate negative fixture',
    '',
    '> 立卡：2026-12-19 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是',
    '',
    '去向：implemented — [Fixture](2026-12-19-gate-negative-fixture.md)',
    '',
    '## 验收标准',
    '',
    '- fixture',
    '',
    '## 落地记录',
    '',
    '审查：通过 — fixture review',
    '',
    '```json issue-evidence',
    '{',
    '  "changes": ["fixture.txt"],',
    '  "criteria": [{ "criterion": "fixture", "result": "pass", "evidence": "fixture" }],',
    '  "gates": [{ "command": "pnpm check", "exit": 0 }],',
    '  "unverified": []',
    '}',
    '```',
    '',
  ].join('\n'))
  try {
    const result = run(['checks/verify.ts'])
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('missing Feature walkthrough: gate still passed')
    if (!output.includes('需要非空的 ## 逃逸面清单')) {
      throw new Error(`missing Feature walkthrough: gate failed without the expected message\n${output}`)
    }
    console.log('ok - 已结 issue 卡缺逃逸面清单与反例走查会被拒')
  } finally {
    rmSync(missingWalkthrough, { force: true })
  }
  const missingRealSurface = join(copy, '_backlog', 'issues', '2026-12-25-gate-negative-real-surface.md')
  writeFileSync(missingRealSurface, [
    '---',
    'status: 推敲中',
    'opened: 2026-12-25',
    '---',
    '',
    '# Gate negative fixture — missing 真实面',
    '',
    '> 立卡：2026-12-25 ｜ 状态：推敲中 ｜ 类型：Task ｜ 结论倾向：未定 ｜ 可关闭：否',
    '',
    '## 已知与未决',
    '',
    'fixture',
    '',
  ].join('\n'))
  try {
    const result = run(['checks/verify.ts'])
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('issue without 真实面: gate still passed')
    if (!output.includes('需要非空的 ## 真实面')) {
      throw new Error(`issue without 真实面: gate failed without the expected message\n${output}`)
    }
    console.log('ok - opened ≥ 2026-12-25 的 issue 缺 ## 真实面 会被拒')
  } finally {
    rmSync(missingRealSurface, { force: true })
  }
  expectFailure(
    'check:runtime 不再跑非 demo 状态门',
    'package.json',
    (text: any) => text.replace(' && pnpm probe:page:states', ''),
    ['--test', 'tests/checks/page-states.contract.test.ts'],
    'check:runtime must include probe:page:states',
  )
  expectFailure(
    'check:runtime 不再跑 DSH 输出契约探针',
    'package.json',
    (text: any) => text.replace('pnpm probe:dsh-contract && ', ''),
    ['--test', 'tests/checks/page-states.contract.test.ts'],
    'check:runtime must run probe:dsh-contract',
  )
  expectFailure(
    'CI 把 check:full 改成 fail-open',
    '.github/workflows/verify.yml',
    (text: any) => text.replace('run: pnpm check:full', 'run: pnpm check:full || true'),
    ['--test', 'tests/checks/page-states.contract.test.ts'],
    'CI must run pnpm check:full',
  )
  const legacySource = join(copy, 'checks', 'legacy-source.js')
  writeFileSync(legacySource, 'export const legacy = true\n')
  try {
    const result = run(['checks/verify.ts'])
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('legacy JavaScript source: gate still passed')
    if (!output.includes('项目只接受 TypeScript 源文件')) {
      throw new Error(`legacy JavaScript source: gate failed without the expected message\n${output}`)
    }
    console.log('ok - 仓库只接受 TypeScript 源文件')
  } finally {
    rmSync(legacySource, { force: true })
  }
  const untypedTest = join(copy, 'tests', 'engine', 'untyped-new.test.ts')
  writeFileSync(untypedTest, 'export const fixture = true\n')
  try {
    const result = run(['checks/verify.ts'])
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('untyped new test: gate still passed')
    if (!output.includes('tests 新文件名必须是 <subject>.<type>.test.ts')) {
      throw new Error(`untyped new test: gate failed without the expected message\n${output}`)
    }
    console.log('ok - 新测试文件名必须带 type 段')
  } finally {
    rmSync(untypedTest, { force: true })
  }
  const reproDir = join(copy, 'tests', 'repro', 'BUG-999')
  mkdirSync(reproDir, { recursive: true })
  writeFileSync(join(reproDir, 'repro.ts'), 'export const bad = true\n')
  try {
    const result = run(['checks/verify.ts'])
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('retired tests/repro directory: gate still passed')
    if (!output.includes('禁止保留临时复现目录') && !output.includes('已迁移的旧路径')) {
      throw new Error(`retired tests/repro directory: gate failed without the expected message\n${output}`)
    }
    console.log('ok - 禁止保留 tests/repro 目录')
  } finally {
    rmSync(join(copy, 'tests', 'repro'), { recursive: true, force: true })
  }
  const batchTest = join(copy, 'tests', 'engine', 'hunt-next.contract.test.ts')
  writeFileSync(batchTest, 'export const bad = true\n')
  try {
    const result = run(['checks/verify.ts'])
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('batch-named new test: gate still passed')
    if (!output.includes('禁止按历史批次命名')) {
      throw new Error(`batch-named new test: gate failed without the expected message\n${output}`)
    }
    console.log('ok - 新测试文件禁止按历史批次命名')
  } finally {
    rmSync(batchTest, { force: true })
  }
  expectFailure(
    '已归档 bug 不得残留 knownBug()',
    'tests/engine/money.test.ts',
    (text: any) => `${text}\nknownBug('BUG-025', () => { throw new Error('stale') })\n`,
    ['checks/verify.ts'],
    '对应的缺陷卡不在活跃区',
  )
  expectFailure(
    '表达式与常量 ID 的 knownBug() 也绑定活跃卡',
    'tests/engine/money.test.ts',
    (text: any) => `${text}\nconst STALE_KNOWN_BUG_ID = 'BUG-025'\nconst staleLiteral = knownBug('BUG-025', () => { throw new Error('stale') })\nconst staleConst = knownBug(STALE_KNOWN_BUG_ID, () => { throw new Error('stale') })\n`,
    ['checks/verify.ts'],
    '对应的缺陷卡不在活跃区',
  )
  expectFailure(
    '非归档文档不得链接已退役 tests/repro/',
    'tests/README.md',
    (text: any) => `${text}\n[old](repro/BUG-025/repro-restrict-tools.ts)\n`,
    ['checks/verify.ts'],
    '本地链接不存在',
  )
  expectFailure(
    '非归档文档的引用式死链',
    'tests/README.md',
    (text: any) => `${text}\n[ghost][gate-negative-ghost]\n\n[gate-negative-ghost]: ./gate-negative-ghost-does-not-exist.md\n`,
    ['checks/verify.ts'],
    '本地链接不存在',
  )
  expectFailure(
    '当前验证记录的 sourceDigest 过期',
    'docs/verification/current-verification.json',
    (text: any) => text.replace(/"sourceDigest":\s*"[0-9a-f]+"/, '"sourceDigest": "0000000000000000000000000000000000000000000000000000000000000000"'),
    ['checks/verify.ts'],
    'sourceDigest 与当前源码不一致',
  )
  expectFailure(
    '当前验证记录的 counts 过期',
    'docs/verification/current-verification.json',
    (text: any) => text.replace(/"bugs":\s*\d+/, '"bugs": 999999'),
    ['checks/verify.ts'],
    'counts.bugs',
  )
  expectFailure(
    'AST module-specifiers 拦截解构 process.getBuiltinModule',
    'packages/dsh-deals-butler/src/client/helpers.ts',
    (text: any) => `${text}\nconst { getBuiltinModule } = process\nconst badNode = getBuiltinModule('node:fs')\n`,
    ['checks/verify.ts'],
    'client 代码不得引用 Node 内置模块',
  )
  expectFailure(
    'AST test-architecture 拦截 (knownBug as any)',
    'tests/engine/money.test.ts',
    (text: any) => `${text}\n;(knownBug as any)('BUG-025', { expectError: /x/ }, () => { throw new Error('x') })\n`,
    ['checks/verify.ts'],
    '对应的缺陷卡不在活跃区',
  )
  expectFailure(
    'code-invariants 拦截新增显式 any',
    'packages/dsh-deals-butler/src/engine/money.ts',
    (text: any) => `${text}\nexport const leakedAny = (x: any) => x\n`,
    ['checks/verify.ts'],
    'no-new-explicit-any',
  )
  expectFailure(
    'code-invariants 拦截 JSON.stringify 相等比较',
    'packages/dsh-deals-butler/src/engine/risks.ts',
    (text: any) => `${text}\nexport const badEq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)\n`,
    ['checks/verify.ts'],
    'no-json-stringify-equality',
  )
  expectFailure(
    'code-invariants 零容忍拦截可空金额 ?? 0 强转',
    'packages/dsh-deals-butler/src/engine/money.ts',
    (text: string) => `${text}\nexport const badNullMoney = (amountCents: number | null) => amountCents ?? 0\n`,
    ['checks/verify.ts'],
    'no-nullable-money-coercion',
  )
  const rogueFsFile = join(copy, 'packages', 'dsh-deals-butler', 'src', 'engine', 'tmp-raw-fs.ts')
  writeFileSync(rogueFsFile, "import { readFileSync } from 'node:fs'\nexport const r = (p: string) => readFileSync(p, 'utf8')\n")
  try {
    const result = run(['checks/verify.ts'])
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('raw fs without safe-path: gate still passed')
    if (!output.includes('no-raw-fs-without-containment')) {
      throw new Error(`raw fs without safe-path: gate failed without expected message\n${output}`)
    }
    console.log('ok - code-invariants 拦截未导入 safe-path.ts 的引擎 fs 文件')
  } finally {
    rmSync(rogueFsFile, { force: true })
  }
  expectFailure(
    'code-invariants 拦截过期三锁豁免',
    'packages/dsh-deals-butler/src/engine/risks.ts',
    (text: any) => `${text}\n// allow-no-json-stringify-equality: temp | expires: 2020-01-01 | owner: @test\nexport const oldEq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)\n`,
    ['checks/verify.ts'],
    '三锁豁免已过期',
  )
  expectFailure(
    'code-invariants 拦截不可信边界文件 l1.ts 使用裸 {} 动态键索引',
    'packages/dsh-deals-butler/src/engine/l1.ts',
    (text: string) => `${text}\nexport const badL1Dict = (k: string, v: string) => { const d: Record<string, string> = {}; d[k] = v; return d }\n`,
    ['checks/verify.ts'],
    'no-plain-object-untrusted-dict',
  )
  expectFailure(
    'code-invariants 拦截 guard-policy.ts 报错直插原始参数/凭据',
    'packages/dsh-deals-butler/src/engine/guard-policy.ts',
    (text: string) => `${text}\nexport const badRawErr = (rawToken: string) => { throw new Error(\`leaked \${rawToken}\`) }\n`,
    ['checks/verify.ts'],
    'no-raw-arg-in-error',
  )
  expectFailure(
    'agent-notes 拦截 implemented 笔记非法 Status 语法',
    'notes/implemented/architecture/2026-12-17-numbers-run-in-code.md',
    (text: string) => text.replace('Status: implemented', 'Status: bogus'),
    ['checks/verify.ts'],
    'status grammar',
  )
  expectFailure(
    'behavior-eval-evidence 拦截 triggerDigest 过期或漂移',
    'docs/verification/behavior-eval-current.json',
    (text: string) => text.replace(/"triggerDigest":\s*"[0-9a-f]{64}"/, `"triggerDigest": "${'0'.repeat(64)}"`),
    ['checks/verify.ts'],
    'triggerDigest 与当前 model-visible 触发面不一致',
  )
  const hygieneRepo = join(scratch, 'hygiene-git-repo')
  mkdirSync(join(hygieneRepo, 'sales'), { recursive: true })
  const gitInit = spawnSync('git', ['init', '-q'], { cwd: hygieneRepo, encoding: 'utf8' })
  if (gitInit.status !== 0) throw new Error(`hygiene mutation git init failed: ${gitInit.stderr}`)
  writeFileSync(join(hygieneRepo, 'sales', 'real-deals.csv'), 'id,amount\n1,100\n')
  const gitAdd = spawnSync('git', ['add', 'sales/real-deals.csv'], { cwd: hygieneRepo, encoding: 'utf8' })
  if (gitAdd.status !== 0) throw new Error(`hygiene mutation git add failed: ${gitAdd.stderr}`)
  const hygieneRes = verifyTrackedHygiene({ root: hygieneRepo })
  if (hygieneRes.skipped || !hygieneRes.problems.some((p) => p.includes('真实经营数据表不能进提交'))) {
    throw new Error(`hygiene.ts mutation did not catch tracked CSV: ${JSON.stringify(hygieneRes)}`)
  }
  console.log('ok - hygiene 拦截 deals-workspace 外被 git 跟踪的真实经营 CSV')
  expectFailure(
    'archetypes/registry.json 缺失单型会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/registry.json',
    (text: string) => text.replace(/\{\s*"order":\s*7[\s\S]*?\}/, ''),
    ['checks/verify.ts'],
    'archetypes/registry.json',
  )
  expectFailure(
    'package.json files 引入非 locale 通配符会被 verify 拦截',
    'packages/dsh-deals-butler/package.json',
    (text: string) => text.replace('"archetypes"', '"archetypes/*"'),
    ['checks/verify.ts'],
    '禁止除 locale/*.json 外的通配符',
  )
  expectFailure(
    'archetypes 示例 expectedNetProfitCents 漂移会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/01-fixed-delivery/examples/BJ-2026-1201.json',
    (text: string) => text.replace('"expectedNetProfitCents": "71495388"', '"expectedNetProfitCents": "1"'),
    ['checks/verify.ts'],
    'expectedNetProfitCents 漂移',
  )
  expectFailure(
    'archetypes Layer 0 警戒线默认与内核默认漂移会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/04-time-material/economics.json',
    (text: string) => text.replace('"billingAlertDays": 60', '"billingAlertDays": 90'),
    ['checks/verify.ts'],
    'billingAlertDays=90 与内核默认 60 漂移',
  )
  expectFailure(
    '伴生模板覆盖 preset-deals 会被 verify 拦截',
    'packages/dsh-deals-companion-template/cordis.patch.yml',
    (text: string) => `${text}\n    - id: preset-deals\n      name: '@deepseek-ai/dsh-agent-preset'\n      config: {}\n`,
    ['checks/verify.ts'],
    '不得覆盖 preset-deals',
  )
  expectFailure(
    'action-card-contract 引入外部 zod 依赖会被 verify 拦截',
    'packages/dsh-deals-butler/src/engine/action-card-contract.ts',
    (text: string) => `import { z } from 'zod'\nvoid z\n${text}`,
    ['checks/verify.ts'],
    'zod',
  )
  expectFailure(
    '伴生模板覆盖 deals-butler 会被 verify 拦截',
    'packages/dsh-deals-companion-template/cordis.patch.yml',
    (text: string) => `${text}\n    - id: deals-butler\n      name: '@local/evil'\n      config: {}\n`,
    ['checks/verify.ts'],
    '不得覆盖',
  )
  expectFailure(
    '浏览器安全模块 action-card-contract 引入 node:fs 会被 verify 拦截',
    'packages/dsh-deals-butler/src/engine/action-card-contract.ts',
    (text: string) => `import { readFileSync } from 'node:fs'\nvoid readFileSync\n${text}`,
    ['checks/verify.ts'],
    '浏览器安全模块',
  )
  expectFailure(
    'v2 多角色工作流存在循环 dependsOn 会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/06a-composite/workflows/parallel-subpackage-audit/workflow.json',
    (text: string) => text.replace('"dependsOn": [],', '"dependsOn": ["host-economics-judge"],'),
    ['checks/verify.ts'],
    'cycle',
  )
  expectFailure(
    'v2 多角色工作流悬空 promptRef 会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/06a-composite/workflows/parallel-subpackage-audit/workflow.json',
    (text: string) => text.replace('"roles/scope-auditor.md"', '"roles/missing-auditor.md"'),
    ['checks/verify.ts'],
    'promptRef 指向缺失',
  )
  expectFailure(
    'v2 多角色工作流使用非 DSH 子集关键字 minLength 会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/02-trade-epc/workflows/trade-compliance-cashflow-audit/workflow.json',
    (text: string) => text.replace('"type": "string"', '"type": "string", "minLength": 1'),
    ['checks/verify.ts'],
    'minLength',
  )
  expectFailure(
    'v2 多角色工作流 maxTotalAgents 越界会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/06a-composite/workflows/parallel-subpackage-audit/workflow.json',
    (text: string) => text.replace('"maxTotalAgents": 6', '"maxTotalAgents": 9'),
    ['checks/verify.ts'],
    'maxTotalAgents',
  )
  expectFailure(
    'v2 多角色工作流在 exitGate 误配 entry-only 检查项会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/02-trade-epc/workflows/trade-compliance-cashflow-audit/workflow.json',
    (text: string) => text.replace('"kind": "output-schema"', '"kind": "required-fields"'),
    ['checks/verify.ts'],
    'unsupported exitGate check kind',
  )
  const symOutsideFile = join(scratch, 'outside-role.md')
  writeFileSync(symOutsideFile, '# outside\n')
  const symRoleLink = join(copy, 'packages', 'dsh-deals-butler', 'archetypes', '06a-composite', 'workflows', 'parallel-subpackage-audit', 'roles', 'symlink-role.md')
  const wfJsonCopyPath = join(copy, 'packages', 'dsh-deals-butler', 'archetypes', '06a-composite', 'workflows', 'parallel-subpackage-audit', 'workflow.json')
  const origWfJson = readFileSync(wfJsonCopyPath, 'utf8')
  try {
    symlinkSync(symOutsideFile, symRoleLink)
    writeFileSync(wfJsonCopyPath, origWfJson.replace('"roles/scope-auditor.md"', '"roles/symlink-role.md"'))
    const symRes = run(['checks/verify.ts'])
    const symOut = `${symRes.stdout ?? ''}\n${symRes.stderr ?? ''}`
    if (symRes.status === 0 || !symOut.includes('符号链接')) {
      throw new Error(`promptRef symlink escape: gate did not reject with expected message\n${symOut}`)
    }
    console.log('ok - v2 多角色工作流 promptRef 符号链接越界会被 verify 拦截')
  } finally {
    writeFileSync(wfJsonCopyPath, origWfJson)
    rmSync(symRoleLink, { force: true })
    rmSync(symOutsideFile, { force: true })
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
} finally {
  if (process.env.KEEP_GATE_NEGATIVE === '1') {
    console.error(`kept ${scratch}`)
  } else {
    rmSync(scratch, { recursive: true, force: true })
  }
}
