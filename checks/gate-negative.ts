#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyProcessNice, hasExplicitConcurrencyFlag, testWorkerBudget } from '../tools/test/cpu-budget.ts'
import { compileCacheEnv } from '../tools/test/compile-cache.ts'
import { verifyTrackedHygiene } from './rules/hygiene.ts'
import { VERIFY_RULE_IDS, runVerify, type VerifyRuleId } from './verify.ts'
import { verifyBacklog } from './rules/backlog.ts'
import { verifyClientContracts } from './rules/client-contracts.ts'
import { verifyCodeInvariants } from './rules/code-invariants.ts'

applyProcessNice()

const startedAtMs = Date.now()
let passedCount = 0

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const scratch = mkdtempSync(join(tmpdir(), 'deals-gate-negative-'))
const copy = join(scratch, 'repo')
const gateChildEnv: NodeJS.ProcessEnv = {
  ...process.env,
  ...compileCacheEnv({ ephemeralDir: join(scratch, 'compile-cache') }),
}

function copyFilter(source: string): boolean {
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
  return spawnSync(process.execPath, finalArgs, { cwd: copy, env: gateChildEnv, encoding: 'utf8' })
}

function runGate(args: string[]): void {
  const result = run(args)
  if (result.status !== 0) {
    throw new Error(`baseline failed: node ${args.join(' ')}\n${result.stderr ?? ''}`)
  }
}

const ARCHETYPE_DYNAMIC_ENGINE_FILES: ReadonlySet<string> = new Set([
  'packages/dsh-deals-butler/src/engine/policy/index.ts',
  'packages/dsh-deals-butler/src/engine/policy/loader.ts',
  'packages/dsh-deals-butler/src/engine/policy/lib/blueprint-fs.ts',
  'packages/dsh-deals-butler/src/engine/deal-economics-core.ts',
  'packages/dsh-deals-butler/src/engine/rules-core.ts',
  'packages/dsh-deals-butler/src/engine/action-card-contract.ts',
])

function formatProblemsResult(problems: readonly string[], stdout = ''): { status: number; stdout: string; stderr: string } {
  return {
    status: problems.length > 0 ? 1 : 0,
    stdout: problems.length === 0 ? stdout : '',
    stderr: problems.map((p) => `✗ ${p}`).join('\n'),
  }
}

function inferVerifyRules(expected: string): readonly VerifyRuleId[] | undefined {
  if (expected.includes('no-private-host-path')) return ['private-paths']
  if (expected.includes('棘轮') || expected.includes('零容忍规则禁止') || expected.includes('no-new-explicit-any') || expected.includes('no-json-stringify-equality') || expected.includes('no-nullable-money-coercion') || expected.includes('no-raw-fs-without-containment') || expected.includes('no-float-money-math') || expected.includes('三锁豁免已过期') || expected.includes('no-plain-object-untrusted-dict') || expected.includes('no-raw-arg-in-error')) return ['code-invariants']
  if (expected.includes('no-circular-imports') || expected.includes('layer-direction-boundary') || expected.includes('no-star-reexport-barrel') || expected.includes('client-transitive-browser-safety') || expected.includes('tools-no-probe-import') || expected.includes('package-src-containment') || expected.includes('tests-folder-is-private') || expected.includes('deep-module-') || expected.includes('ai-first-file-length-budget') || expected.includes('export-width-ratchet') || expected.includes('duplicate-domain-reexport')) return ['module-boundaries']
  if (expected.includes('对应的缺陷卡不在活跃区') || expected.includes('no-raw-sleep-in-probes') || expected.includes('禁止按历史批次命名') || expected.includes('禁止保留临时复现目录') || expected.includes('tests-explicit-any-ratchet') || expected.includes('client-hooks-ratchet')) return ['test-architecture']
  if (expected.includes('二次熔断') || expected.includes('需要非空的 ##') || expected.includes('mistake-classes.json') || expected.includes('禁止写 `审查：跳过`')) return ['backlog']
  if (expected.includes('status grammar')) return ['agent-notes']
  if (expected.includes('triggerDigest 与当前 model-visible') || expected.includes('status 必须是 verified') || expected.includes('14 天过期制')) return ['behavior-eval-evidence']
  if (expected.includes('no-client-chinese-reverse-translator') || expected.includes('no-conditional-hook-call') || expected.includes('no-unknown-icon-name') || expected.includes('no-unlabeled-icon-button')) return ['client-contracts']
  if (expected.includes('sourceDigest 与当前源码不一致') || expected.includes('counts.xfail') || expected.includes('provenance')) return ['verification-current']
  if (expected.includes('找不到标题') || expected.includes('断言链接') || expected.includes('「必须成立的行为」不能为空') || expected.includes('不存在的 pnpm script')) return ['contract-map']
  if (expected.includes('archetypes/registry.json') || expected.includes('expectedNetProfitCents 漂移') || expected.includes('billingAlertDays=90 与内核默认 60 漂移') || expected.includes('promptRef 指向缺失') || expected.includes('unsupported exitGate check kind') || expected === 'cycle' || expected === 'minLength' || expected === 'maxTotalAgents') return ['archetypes']
  if (expected.includes('AGENTS.md') || expected.includes('本地链接不存在') || expected.includes('RULE-ENFORCER-MAP') || expected.includes('缺少 code-invariants 规则') || expected.includes('缺少 client-contracts 规则') || expected.includes('引用了已搬迁的旧扁平路径')) return ['docs-and-links']
  if (expected.includes('未声明的外部模块') || expected.includes('client 代码不得引用') || expected.includes('preset-deals 不得启用') || expected.includes('禁止除 locale/*.json 外的通配符') || expected.includes('不得覆盖') || expected.includes('zod') || expected.includes('浏览器安全模块') || expected.includes('考场词') || expected.includes('SUBAGENT_PERSONA_PREFIX')) return ['bundle']
  if (expected.includes('项目只接受 TypeScript 源文件') || expected.includes('tests 新文件名必须是') || expected.includes('未经人工批准的新增目录')) return ['repo-layout']
  return undefined
}

function scopedVerifyRules(expected: string, file: string): readonly VerifyRuleId[] | undefined {
  const inferred = inferVerifyRules(expected)
  if (inferred === undefined) return undefined
  return file.startsWith('packages/dsh-deals-butler/archetypes/') && !inferred.includes('archetypes')
    ? ['archetypes', ...inferred]
    : inferred
}

async function runInProcess(args: readonly string[], expected?: string, file = ''): Promise<{ status: number | null; stdout: string; stderr: string }> {
  if (args.length === 1 && args[0] === 'checks/verify.ts') {
    const only = expected ? scopedVerifyRules(expected, file) : undefined
    const singleFileScope = only?.length === 1
      && (only[0] === 'code-invariants' || only[0] === 'client-contracts')
      && /\.tsx?$/.test(file)
      && !file.endsWith('/styles.ts')
      ? { files: [file] }
      : {}
    const res = await runVerify(copy, only ? { only, ...singleFileScope } : {})
    return formatProblemsResult(res.problems, res.summaryLine)
  }
  if (args.length === 1 && args[0] === 'checks/rules/code-invariants.ts') {
    const filter = file ? { files: [file] } : {}
    return formatProblemsResult(verifyCodeInvariants(copy, filter).problems)
  }
  if (args.length === 1 && args[0] === 'checks/rules/client-contracts.ts') {
    const filter = file ? { files: [file] } : {}
    return formatProblemsResult(verifyClientContracts(copy, filter).problems)
  }
  if (args.length === 2 && args[0] === 'checks/rules/backlog.ts' && args[1] === 'verify') {
    return formatProblemsResult(verifyBacklog({ root: copy }).problems)
  }
  return run([...args])
}

function recordOk(label: string): void {
  passedCount += 1
  console.log(`ok - ${label}`)
}

async function expectFailure(
  label: string,
  file: string,
  mutate: (text: string) => string,
  args: string[],
  expected: string,
): Promise<void> {
  const target = join(copy, file)
  const original = readFileSync(target, 'utf8')
  const normalizedFile = String(file).replaceAll('\\', '/')
  const scopedRules = Array.isArray(args) && args.length === 1 && args[0] === 'checks/verify.ts'
    ? scopedVerifyRules(String(expected), normalizedFile)
    : undefined
  const mustSpawn = Array.isArray(args)
    && args.length === 1
    && args[0] === 'checks/verify.ts'
    && (scopedRules === undefined || scopedRules.includes('archetypes'))
    && (ARCHETYPE_DYNAMIC_ENGINE_FILES.has(normalizedFile)
      || normalizedFile.startsWith('packages/dsh-deals-butler/src/engine/policy/')
      || normalizedFile.startsWith('packages/dsh-deals-butler/src/engine/workflow/')
      || normalizedFile.startsWith('packages/dsh-deals-butler/archetypes/'))
  let result
  try {
    const changed = mutate(original)
    if (changed === original) throw new Error(`${label}: mutation did not change ${file}`)
    writeFileSync(target, changed)
    if (mustSpawn) {
      if (scopedRules === undefined) throw new Error(`mustSpawn mutation has no scoped verify rule mapping: ${label}`)
      result = run([...args, `--only=${scopedRules.join(',')}`])
    } else {
      result = await runInProcess(args, String(expected), normalizedFile)
    }
  } finally {
    writeFileSync(target, original)
  }
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
  if (result.status === 0) throw new Error(`${label}: gate still passed`)
  if (!output.includes(expected)) {
    throw new Error(`${label}: gate failed without the expected message "${expected}"\n${output}`)
  }
  recordOk(label)
}

try {
  cpSync(repoRoot, copy, { recursive: true, filter: copyFilter })
  if (!existsSync(join(repoRoot, 'node_modules'))) {
    throw new Error('缺少 node_modules；先运行 pnpm install')
  }
  symlinkSync(join(repoRoot, 'node_modules'), join(copy, 'node_modules'), 'dir')

  const baselineOnly = VERIFY_RULE_IDS.filter((id) => id !== 'verification-current').join(',')
  runGate(['checks/verify.ts', `--only=${baselineOnly}`])

  await expectFailure(
    '根 AGENTS.md 没有路由到开发宪章',
    'AGENTS.md',
    (text: string) => text.replaceAll('[开发宪章](CHARTER.md)', '').replaceAll('CHARTER.md', ''),
    ['checks/verify.ts'],
    'AGENTS.md 没有路由到 CHARTER.md',
  )
  await expectFailure(
    'bundle 源码引入未声明的外部模块',
    'packages/dsh-deals-butler/src/engine/risks.ts',
    (text: string) => `${text}\nimport 'left-pad'\n`,
    ['checks/verify.ts'],
    '未声明的外部模块',
  )
  await expectFailure(
    '测试重新引入开发者 home 的绝对 DSH 路径',
    'tests/client/executive-cockpit-seams.client.test.ts',
    (text: string) => `${text}\nconst privateDsh = ${JSON.stringify(['', 'Users', 'alice', '.nvm/versions/node/v24.23.0/lib/node_modules/@deepseek-ai/dsh'].join('/'))}\n`,
    ['checks/verify.ts'],
    'no-private-host-path',
  )
  await expectFailure(
    '非包工具链引入显式 any 会被零容忍 no-new-explicit-any 拦截',
    'checks/rules/hygiene.ts',
    (text: string) => `${text}\nexport const _negExplicitAny = (v: any) => v\n`,
    ['checks/verify.ts'],
    'no-new-explicit-any',
  )
  await expectFailure(
    '重复 mistakeClass 仍落 L3 会被二次熔断门拦下',
    '_backlog/_archived/fixed_bugs/BUG-372-companion-kernel-back-to-back-terms-bug-255-replay.md',
    (text: string) => text.replace(
      '"mistakeClass": "companion-kernel-bug-255-replay"',
      '"mistakeClass": "post-adjuster-financing-fixed-point"',
    ),
    ['checks/verify.ts'],
    '二次熔断',
  )
  await expectFailure(
    'preset 启用 agent-instructions',
    'packages/dsh-deals-butler/presets/deals.patch.yml',
    (text: string) => text.replace(
      '          - id: deals-tools\n',
      "          - id: agent-instructions\n            name: '@deepseek-ai/dsh-agent-instructions'\n          - id: deals-tools\n",
    ),
    ['checks/verify.ts'],
    'preset-deals 不得启用 agent-instructions',
  )
  await expectFailure(
    '合同账的 anchor 不指向真实标题',
    'docs/verification/CONTRACT-TEST-MAP.md',
    (text: string) => text.replace('DATA-CONTRACT.md#目录与读取面', 'DATA-CONTRACT.md#不存在的标题'),
    ['checks/verify.ts'],
    '找不到标题',
  )
  await expectFailure(
    '合同条款既无断言也没有未覆盖原因',
    'docs/verification/CONTRACT-TEST-MAP.md',
    (text: string) => text.replace(
      '\n## 边界输入台账',
      '\n| ZZ-01 | [目录与读取面](../design/DATA-CONTRACT.md#目录与读取面) | fixture | — | — |\n\n## 边界输入台账',
    ),
    ['checks/verify.ts'],
    'ZZ-01 需要 tests/probes/checks 断言链接',
  )
  await expectFailure(
    '合同账证据链接只有文档 README，不是可执行断言',
    'docs/verification/CONTRACT-TEST-MAP.md',
    (text: string) => text.replace(
      '\n## 边界输入台账',
      '\n| ZZ-02 | [目录与读取面](../design/DATA-CONTRACT.md#目录与读取面) | fixture | [README](../../tests/README.md) | — |\n\n## 边界输入台账',
    ),
    ['checks/verify.ts'],
    'ZZ-02 需要 tests/probes/checks 断言链接',
  )
  await expectFailure(
    '合同账的行为列不能为空',
    'docs/verification/CONTRACT-TEST-MAP.md',
    (text: string) => text.replace('重复 ID 首行胜出并进 unknown；规则越界警告；坏行隔离', ' '),
    ['checks/verify.ts'],
    'DC-05 的「必须成立的行为」不能为空',
  )
  await expectFailure(
    '合同账命令证据引用了不存在的 pnpm script',
    'docs/verification/CONTRACT-TEST-MAP.md',
    (text: string) => text.replace(
      '[tooling.tooling.test.ts](../../tests/tools/tooling.tooling.test.ts)、[host-route.host.test.ts](../../tests/host/host-route.host.test.ts) | — |',
      'pnpm no-such-script-xyz | — |',
    ),
    ['checks/verify.ts'],
    '不存在的 pnpm script',
  )
  await expectFailure(
    'module specifier 的注释动态 import 也会被看见',
    'packages/dsh-deals-butler/src/engine/risks.ts',
    (text: string) => `${text}\nconst leaked = import(/* literal but annotated */ 'left-pad')\n`,
    ['checks/verify.ts'],
    '未声明的外部模块',
  )
  await expectFailure(
    'module specifier 的模板字面量动态 import 也会被看见',
    'packages/dsh-deals-butler/src/engine/risks.ts',
    (text: string) => `${text}\nconst leakedByTemplate = import(\`left-pad\`)\n`,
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
    const result = await runInProcess(['checks/verify.ts'], '需要非空的 ## 落地记录')
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('settled issue without landing record: gate still passed')
    if (!output.includes('需要非空的 ## 落地记录')) {
      throw new Error(`settled issue without landing record: gate failed without the expected message\n${output}`)
    }
    recordOk('已结 issue 无落地记录会被拒')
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
    const result = await runInProcess(['checks/verify.ts'], '需要非空的 ## 逃逸面清单')
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('missing Feature walkthrough: gate still passed')
    if (!output.includes('需要非空的 ## 逃逸面清单')) {
      throw new Error(`missing Feature walkthrough: gate failed without the expected message\n${output}`)
    }
    recordOk('已结 issue 卡缺逃逸面清单与反例走查会被拒')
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
    const result = await runInProcess(['checks/verify.ts'], '需要非空的 ## 真实面')
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('issue without 真实面: gate still passed')
    if (!output.includes('需要非空的 ## 真实面')) {
      throw new Error(`issue without 真实面: gate failed without the expected message\n${output}`)
    }
    recordOk('opened ≥ 2026-12-25 的 issue 缺 ## 真实面 会被拒')
  } finally {
    rmSync(missingRealSurface, { force: true })
  }
  await expectFailure(
    'check:runtime 不再跑非 demo 状态门',
    'package.json',
    (text: string) => text.replace(' && node probes/browser/page-states.ts && node probes/browser/v2-page-e2e.ts', ' && node probes/browser/v2-page-e2e.ts'),
    ['--test', 'tests/checks/page-states.contract.test.ts'],
    'check:runtime must run probe:page:states',
  )
  await expectFailure(
    'check:runtime 不再跑 DSH 输出契约探针',
    'package.json',
    (text: string) => text.replace('node probes/dsh/dsh-contract-smoke.ts && ', ''),
    ['--test', 'tests/checks/page-states.contract.test.ts'],
    'check:runtime must run probe:dsh-contract',
  )
  await expectFailure(
    'CI 把 check:full 改成 fail-open',
    '.github/workflows/verify.yml',
    (text: string) => text.replace('run: pnpm check:full', 'run: pnpm check:full || true'),
    ['--test', 'tests/checks/page-states.contract.test.ts'],
    'CI must run pnpm check:full',
  )
  const legacySource = join(copy, 'checks', 'legacy-source.js')
  writeFileSync(legacySource, 'export const legacy = true\n')
  try {
    const result = await runInProcess(['checks/verify.ts'], '项目只接受 TypeScript 源文件')
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('legacy JavaScript source: gate still passed')
    if (!output.includes('项目只接受 TypeScript 源文件')) {
      throw new Error(`legacy JavaScript source: gate failed without the expected message\n${output}`)
    }
    recordOk('仓库只接受 TypeScript 源文件')
  } finally {
    rmSync(legacySource, { force: true })
  }
  const untypedTest = join(copy, 'tests', 'engine', 'untyped-new.test.ts')
  writeFileSync(untypedTest, 'export const fixture = true\n')
  try {
    const result = await runInProcess(['checks/verify.ts'], 'tests 新文件名必须是')
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('untyped new test: gate still passed')
    if (!output.includes('tests 新文件名必须是 <subject>.<type>.test.ts')) {
      throw new Error(`untyped new test: gate failed without the expected message\n${output}`)
    }
    recordOk('新测试文件名必须带 type 段')
  } finally {
    rmSync(untypedTest, { force: true })
  }
  const reproDir = join(copy, 'tests', 'repro', 'BUG-999')
  mkdirSync(reproDir, { recursive: true })
  writeFileSync(join(reproDir, 'repro.ts'), 'export const bad = true\n')
  try {
    const result = await runInProcess(['checks/verify.ts'], '禁止保留临时复现目录')
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('retired tests/repro directory: gate still passed')
    if (!output.includes('禁止保留临时复现目录') && !output.includes('已迁移的旧路径')) {
      throw new Error(`retired tests/repro directory: gate failed without the expected message\n${output}`)
    }
    recordOk('禁止保留 tests/repro 目录')
  } finally {
    rmSync(join(copy, 'tests', 'repro'), { recursive: true, force: true })
  }
  const batchTest = join(copy, 'tests', 'engine', 'hunt-next.contract.test.ts')
  writeFileSync(batchTest, 'export const bad = true\n')
  try {
    const result = await runInProcess(['checks/verify.ts'], '禁止按历史批次命名')
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('batch-named new test: gate still passed')
    if (!output.includes('禁止按历史批次命名')) {
      throw new Error(`batch-named new test: gate failed without the expected message\n${output}`)
    }
    recordOk('新测试文件禁止按历史批次命名')
  } finally {
    rmSync(batchTest, { force: true })
  }
  await expectFailure(
    '已归档 bug 不得残留 knownBug()',
    'tests/engine/money.unit.test.ts',
    (text: string) => `${text}\nknownBug('BUG-025', () => { throw new Error('stale') })\n`,
    ['checks/verify.ts'],
    '对应的缺陷卡不在活跃区',
  )
  await expectFailure(
    '表达式与常量 ID 的 knownBug() 也绑定活跃卡',
    'tests/engine/money.unit.test.ts',
    (text: string) => `${text}\nconst STALE_KNOWN_BUG_ID = 'BUG-025'\nconst staleLiteral = knownBug('BUG-025', () => { throw new Error('stale') })\nconst staleConst = knownBug(STALE_KNOWN_BUG_ID, () => { throw new Error('stale') })\n`,
    ['checks/verify.ts'],
    '对应的缺陷卡不在活跃区',
  )
  await expectFailure(
    '非归档文档不得链接已退役 tests/repro/',
    'tests/README.md',
    (text: string) => `${text}\n[old](repro/BUG-025/repro-restrict-tools.ts)\n`,
    ['checks/verify.ts'],
    '本地链接不存在',
  )
  await expectFailure(
    '非归档文档的引用式死链',
    'tests/README.md',
    (text: string) => `${text}\n[ghost][gate-negative-ghost]\n\n[gate-negative-ghost]: ./gate-negative-ghost-does-not-exist.md\n`,
    ['checks/verify.ts'],
    '本地链接不存在',
  )
  await expectFailure(
    '当前验证记录的 sourceDigest 过期',
    'docs/verification/current-verification.json',
    (text: string) => text.replace(/"sourceDigest":\s*"[0-9a-f]+"/, '"sourceDigest": "0000000000000000000000000000000000000000000000000000000000000000"'),
    ['checks/verify.ts'],
    'sourceDigest 与当前源码不一致',
  )
  await expectFailure(
    '当前验证记录缺少 provenance 机器回执',
    'docs/verification/current-verification.json',
    (text: string) => {
      const record = JSON.parse(text) as Record<string, unknown>
      delete record.provenance
      return `${JSON.stringify(record, null, 2)}\n`
    },
    ['checks/verify.ts'],
    '缺少 provenance 机器回执',
  )
  await expectFailure(
    '当前验证记录的 counts 过期',
    'docs/verification/current-verification.json',
    (text: string) => text.replace(/"xfail":\s*\d+/, '"xfail": 99'),
    ['checks/verify.ts'],
    'counts.xfail',
  )
  await expectFailure(
    'AST module-specifiers 拦截解构 process.getBuiltinModule',
    'packages/dsh-deals-butler/src/client/helpers.ts',
    (text: string) => `${text}\nconst { getBuiltinModule } = process\nconst badNode = getBuiltinModule('node:fs')\n`,
    ['checks/verify.ts'],
    'client 代码不得引用 Node 内置模块',
  )
  await expectFailure(
    'AST test-architecture 拦截 (knownBug as any)',
    'tests/engine/money.unit.test.ts',
    (text: string) => `${text}\n;(knownBug as any)('BUG-025', { expectError: /x/ }, () => { throw new Error('x') })\n`,
    ['checks/verify.ts'],
    '对应的缺陷卡不在活跃区',
  )
  await expectFailure(
    'code-invariants 拦截新增显式 any',
    'packages/dsh-deals-butler/src/engine/money.ts',
    (text: string) => `${text}\nexport const leakedAny = (x: any) => x\n`,
    ['checks/verify.ts'],
    'no-new-explicit-any',
  )
  await expectFailure(
    'code-invariants 拦截 JSON.stringify 相等比较',
    'packages/dsh-deals-butler/src/engine/risks.ts',
    (text: string) => `${text}\nexport const badEq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)\n`,
    ['checks/verify.ts'],
    'no-json-stringify-equality',
  )
  await expectFailure(
    'code-invariants 零容忍拦截可空金额 ?? 0 强转',
    'packages/dsh-deals-butler/src/engine/money.ts',
    (text: string) => `${text}\nexport const badNullMoney = (amountCents: number | null) => amountCents ?? 0\n`,
    ['checks/verify.ts'],
    'no-nullable-money-coercion',
  )
  const rogueFsFile = join(copy, 'packages', 'dsh-deals-butler', 'src', 'engine', 'tmp-raw-fs.ts')
  writeFileSync(rogueFsFile, "import { readFileSync } from 'node:fs'\nexport const r = (p: string) => readFileSync(p, 'utf8')\n")
  try {
    const result = await runInProcess(['checks/verify.ts'], 'no-raw-fs-without-containment')
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('raw fs without safe-path: gate still passed')
    if (!output.includes('no-raw-fs-without-containment')) {
      throw new Error(`raw fs without safe-path: gate failed without expected message\n${output}`)
    }
    recordOk('code-invariants 拦截未导入 safe-path.ts 的引擎 fs 文件')
  } finally {
    rmSync(rogueFsFile, { force: true })
  }
  await expectFailure(
    'code-invariants 硬拒零容忍规则内联 allow 豁免（含未来到期日）',
    'packages/dsh-deals-butler/src/engine/risks.ts',
    (text: string) => `${text}\n// allow-no-json-stringify-equality: temp | expires: 2027-01-31 | owner: @test\nexport const oldEq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)\n`,
    ['checks/verify.ts'],
    '零容忍规则禁止使用内联 allow 豁免',
  )
  await expectFailure(
    'code-invariants 硬拒 no-raw-fs-without-containment 内联 allow 豁免',
    'packages/dsh-deals-butler/src/engine/risks.ts',
    (text: string) => `import { readFileSync } from 'node:fs'\n${text}\n// allow-no-raw-fs-without-containment: temp | expires: 2027-01-31 | owner: @test\nexport const _negZtFs = (p: string) => readFileSync(p, 'utf8')\n`,
    ['checks/verify.ts'],
    '零容忍规则禁止使用内联 allow 豁免',
  )
  await expectFailure(
    'code-invariants 拦截 fs 别名 const r = readFileSync 绕过 containment',
    'packages/dsh-deals-butler/src/engine/policy/lib/blueprint-fs.ts',
    (text: string) => `${text}\nimport { readFileSync as _negFsSrc } from 'node:fs'\nexport function _negAliasBypass(p: string) { const _r = _negFsSrc; return _r(p, 'utf8') }\n`,
    ['checks/verify.ts'],
    'no-raw-fs-without-containment',
  )
  await expectFailure(
    'code-invariants 拦截属性金额除法 row.amountCents / row.totalDays',
    'packages/dsh-deals-butler/src/engine/quote-core.ts',
    (text: string) => `${text}\nexport const _negPropDiv = (row: { amountCents: number; totalDays: number }) => row.amountCents / row.totalDays\n`,
    ['checks/verify.ts'],
    'no-float-money-math',
  )
  await expectFailure(
    'code-invariants 拦截不可信边界文件 l1.ts 使用裸 {} 动态键索引',
    'packages/dsh-deals-butler/src/engine/l1.ts',
    (text: string) => `${text}\nexport const badL1Dict = (k: string, v: string) => { const d: Record<string, string> = {}; d[k] = v; return d }\n`,
    ['checks/verify.ts'],
    'no-plain-object-untrusted-dict',
  )
  await expectFailure(
    'code-invariants 拦截 guard-policy.ts 报错直插原始参数/凭据',
    'packages/dsh-deals-butler/src/engine/guard-policy.ts',
    (text: string) => `${text}\nexport const badRawErr = (rawToken: string) => { throw new Error(\`leaked \${rawToken}\`) }\n`,
    ['checks/verify.ts'],
    'no-raw-arg-in-error',
  )
  await expectFailure(
    'agent-notes 拦截 implemented 笔记非法 Status 语法',
    'notes/implemented/architecture/2026-12-17-numbers-run-in-code.md',
    (text: string) => text.replace('Status: implemented', 'Status: bogus'),
    ['checks/verify.ts'],
    'status grammar',
  )
  await expectFailure(
    'behavior-eval-evidence 拦截 verified 记录的 triggerDigest 过期或漂移',
    'docs/verification/behavior-eval-current.json',
    () => JSON.stringify({
      schema: 1,
      status: 'verified',
      verifiedAt: '2026-12-29',
      triggerDigest: '0'.repeat(64),
      report: 'docs/verification/behavior-eval-current.json',
      rawTranscriptAudit: 'fixture audit',
    }),
    ['checks/verify.ts'],
    'triggerDigest 与当前 model-visible 触发面不一致',
  )
  await expectFailure(
    'behavior-eval-evidence 拦截非法 status 值',
    'docs/verification/behavior-eval-current.json',
    (text: string) => text.replace(/"status":\s*"[^"]+"/, '"status": "bogus"'),
    ['checks/verify.ts'],
    'status 必须是 verified',
  )
  await expectFailure(
    'behavior-eval-evidence 拦截 BEHAVIOR-EVAL-PROTOCOL.md 残留 14 天过期制口径',
    'docs/verification/BEHAVIOR-EVAL-PROTOCOL.md',
    (text: string) => `${text}\n沿用 14 天过期制。\n`,
    ['checks/verify.ts'],
    '14 天过期制',
  )
  await expectFailure(
    'client-contracts 拦截非 locale 客户端文件中的中文反查翻译器',
    'packages/dsh-deals-butler/src/client/deal-canvas-view.ts',
    (text: string) => `${text}\nexport const _negZhReverse = (verdict: string) => verdict === '不能接'\n`,
    ['checks/verify.ts'],
    'no-client-chinese-reverse-translator',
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
  recordOk('hygiene 拦截 deals-workspace 外被 git 跟踪的真实经营 CSV')
  await expectFailure(
    'archetypes/registry.json 缺失单型会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/registry.json',
    (text: string) => text.replace(/\{\s*"order":\s*7[\s\S]*?\}/, ''),
    ['checks/verify.ts'],
    'archetypes/registry.json',
  )
  await expectFailure(
    'package.json files 引入非 locale 通配符会被 verify 拦截',
    'packages/dsh-deals-butler/package.json',
    (text: string) => text.replace('"archetypes"', '"archetypes/*"'),
    ['checks/verify.ts'],
    '禁止除 locale/*.json 外的通配符',
  )
  await expectFailure(
    'archetypes 示例 expectedNetProfitCents 漂移会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/01-fixed-delivery/examples/BJ-2026-1201.json',
    (text: string) => text.replace('"expectedNetProfitCents": "71495388"', '"expectedNetProfitCents": "1"'),
    ['checks/verify.ts'],
    'expectedNetProfitCents 漂移',
  )
  await expectFailure(
    'archetypes Layer 0 警戒线默认与内核默认漂移会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/04-time-material/economics.json',
    (text: string) => text.replace('"billingAlertDays": 60', '"billingAlertDays": 90'),
    ['checks/verify.ts'],
    'billingAlertDays=90 与内核默认 60 漂移',
  )
  await expectFailure(
    '伴生模板覆盖 preset-deals 会被 verify 拦截',
    'packages/dsh-deals-companion-template/cordis.patch.yml',
    (text: string) => `${text}\n    - id: preset-deals\n      name: '@deepseek-ai/dsh-agent-preset'\n      config: {}\n`,
    ['checks/verify.ts'],
    '不得覆盖 preset-deals',
  )
  await expectFailure(
    'action-card-contract 引入外部 zod 依赖会被 verify 拦截',
    'packages/dsh-deals-butler/src/engine/action-card-contract.ts',
    (text: string) => `import { z } from 'zod'\nvoid z\n${text}`,
    ['checks/verify.ts'],
    'zod',
  )
  await expectFailure(
    '伴生模板覆盖 deals-butler 会被 verify 拦截',
    'packages/dsh-deals-companion-template/cordis.patch.yml',
    (text: string) => `${text}\n    - id: deals-butler\n      name: '@local/evil'\n      config: {}\n`,
    ['checks/verify.ts'],
    '不得覆盖',
  )
  await expectFailure(
    '浏览器安全模块 action-card-contract 引入 node:fs 会被 verify 拦截',
    'packages/dsh-deals-butler/src/engine/action-card-contract.ts',
    (text: string) => `import { readFileSync } from 'node:fs'\nvoid readFileSync\n${text}`,
    ['checks/verify.ts'],
    '浏览器安全模块',
  )
  await expectFailure(
    'v2 多角色工作流存在循环 dependsOn 会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/06a-composite/workflows/parallel-subpackage-audit/workflow.json',
    (text: string) => text.replace('"dependsOn": [],', '"dependsOn": ["host-economics-verdict"],'),
    ['checks/verify.ts'],
    'cycle',
  )
  await expectFailure(
    'v2 多角色工作流悬空 promptRef 会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/06a-composite/workflows/parallel-subpackage-audit/workflow.json',
    (text: string) => text.replace('"roles/scope-auditor.md"', '"roles/missing-auditor.md"'),
    ['checks/verify.ts'],
    'promptRef 指向缺失',
  )
  await expectFailure(
    'v2 多角色工作流使用非 DSH 子集关键字 minLength 会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/02-trade-epc/workflows/trade-compliance-cashflow-audit/workflow.json',
    (text: string) => text.replace('"type": "string"', '"type": "string", "minLength": 1'),
    ['checks/verify.ts'],
    'minLength',
  )
  await expectFailure(
    'v2 多角色工作流 maxTotalAgents 越界会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/06a-composite/workflows/parallel-subpackage-audit/workflow.json',
    (text: string) => text.replace('"maxTotalAgents": 6', '"maxTotalAgents": 9'),
    ['checks/verify.ts'],
    'maxTotalAgents',
  )
  await expectFailure(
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
    const symRes = await runInProcess(['checks/verify.ts'])
    const symOut = `${symRes.stdout ?? ''}\n${symRes.stderr ?? ''}`
    if (symRes.status === 0 || !symOut.includes('符号链接')) {
      throw new Error(`promptRef symlink escape: gate did not reject with expected message\n${symOut}`)
    }
    recordOk('v2 多角色工作流 promptRef 符号链接越界会被 verify 拦截')
  } finally {
    writeFileSync(wfJsonCopyPath, origWfJson)
    rmSync(symRoleLink, { force: true })
    rmSync(symOutsideFile, { force: true })
  }

  // Wave 6: 11 new negative mutation cases covering Waves 3-5 L2 AST & governance gates.
  await expectFailure(
    'no-ts-suppression 拦截 @ts-ignore 注释',
    'packages/dsh-deals-butler/src/engine/dates.ts',
    (text: string) => `// @ts-ignore\n${text}`,
    ['checks/rules/code-invariants.ts'],
    'no-ts-suppression',
  )
  await expectFailure(
    'no-double-cast-unknown 拦截 companion-template 的 as unknown as',
    'packages/dsh-deals-companion-template/src/index.ts',
    (text: string) => `${text}\nexport const _negDoubleCast = 'x' as unknown as number\n`,
    ['checks/rules/code-invariants.ts'],
    'no-double-cast-unknown',
  )
  await expectFailure(
    'no-float-money-math 拦截浮点金额乘法',
    'packages/dsh-deals-butler/src/engine/quote-core.ts',
    (text: string) => `${text}\nexport const _negFloatMoney = (amountCents: number) => amountCents * 0.13\n`,
    ['checks/rules/code-invariants.ts'],
    'no-float-money-math',
  )
  await expectFailure(
    'no-raw-escape-keydown 拦截客户端裸 Escape 监听',
    'packages/dsh-deals-butler/src/client/cockpit-dock.ts',
    (text: string) => `${text}\nexport const _negEsc = () => window.addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'Escape') void 0 })\n`,
    ['checks/rules/code-invariants.ts'],
    'no-raw-escape-keydown',
  )
  await expectFailure(
    'no-silent-catch-in-host-tools 拦截 Host 空 catch',
    'packages/dsh-deals-butler/src/host/index.ts',
    (text: string) => `${text}\nexport function _negSilentCatch() { try { return 1 } catch {} }\n`,
    ['checks/rules/code-invariants.ts'],
    'no-silent-catch-in-host-tools',
  )
  await expectFailure(
    'no-nullable-money-coercion 拦截 Number(amountCents ?? 0)',
    'packages/dsh-deals-butler/src/engine/home.ts',
    (text: string) => `${text}\nexport const _negNullMoney = (amountCents: number | null) => Number(amountCents ?? 0)\n`,
    ['checks/rules/code-invariants.ts'],
    'no-nullable-money-coercion',
  )
  await expectFailure(
    'per-function no-raw-fs-without-containment 拦截同文件旁路函数直调 readFileSync',
    'packages/dsh-deals-butler/src/engine/policy/lib/blueprint-fs.ts',
    (text: string) => `${text}\nimport { readFileSync as _negRawRead } from 'node:fs'\nexport function _negBypassFs(p: string) { return _negRawRead(p, 'utf8') }\n`,
    ['checks/rules/code-invariants.ts'],
    'no-raw-fs-without-containment',
  )
  const reintroducedRatchet = join(copy, 'checks', 'rules', 'code-invariants-ratchet.json')
  writeFileSync(reintroducedRatchet, JSON.stringify({
    schema: 2,
    rules: {
      'no-new-explicit-any': {
        'checks/rules/hygiene.ts': {
          max: 1,
          reason: 'reintroduced legacy ratchet',
          expires: '2099-01-01',
          owner: '@deals-owner',
        },
      },
    },
  }))
  try {
    const ratchetRes = await runInProcess(['checks/rules/code-invariants.ts'])
    const ratchetOut = `${ratchetRes.stdout ?? ''}\n${ratchetRes.stderr ?? ''}`
    if (ratchetRes.status === 0 || !ratchetOut.includes('零容忍规则禁止保留非空棘轮条目')) {
      throw new Error(`reintroduced ratchet: gate did not reject with expected message\n${ratchetOut}`)
    }
    recordOk('重新引入非空 no-new-explicit-any 棘轮条目会被 code-invariants.ts 拦截')
  } finally {
    rmSync(reintroducedRatchet, { force: true })
  }
  const negBugPath = join(copy, '_backlog', 'bugs', 'BUG-999-neg-taxonomy.md')
  writeFileSync(
    negBugPath,
    [
      '---',
      'status: 修复落地',
      'severity: P1',
      'opened: 2026-12-27',
      'source: gate',
      '---',
      '',
      '# BUG-999：非闭集 mistakeClass 负例',
      '',
      '> 严重级别：P1｜发现：2026-12-27｜状态：修复落地',
      '',
      '去向：none',
      '',
      '## 复现',
      'node checks/rules/backlog.ts verify',
      '',
      '## 根因',
      'test',
      '',
      '## 修法',
      'test',
      '',
      '## 牵出的失败类',
      'test',
      '',
      '## 修复判据',
      'test',
      '',
      '授权：test',
      '',
      '## 修复落地',
      '审查：通过 — test',
      '',
      '```json fix-evidence',
      JSON.stringify({
        changes: ['checks/rules/backlog.ts'],
        red: { command: 'node --test x', exit: 1 },
        green: { command: 'node --test x', exit: 0 },
        guard: { path: 'checks/rules/backlog.ts' },
        mistakeClass: 'invented-non-canonical-class',
        leverageLayer: 'L1',
      }),
      '```',
      '',
    ].join('\n'),
  )
  try {
    const bugRes = await runInProcess(['checks/rules/backlog.ts', 'verify'])
    const bugOut = `${bugRes.stdout ?? ''}\n${bugRes.stderr ?? ''}`
    if (bugRes.status === 0 || !bugOut.includes('mistake-classes.json')) {
      throw new Error(`non-canonical mistakeClass: gate did not reject with expected message\n${bugOut}`)
    }
    recordOk('非闭集 mistakeClass 新活跃缺陷卡会被 backlog.ts 拦截')
  } finally {
    rmSync(negBugPath, { force: true })
  }
  await expectFailure(
    'archetypes 考场词 judge 会被 verify 拦截',
    'packages/dsh-deals-butler/archetypes/01-fixed-delivery/SKILL.md',
    (text: string) => `${text}\n请由 judge 复核。\n`,
    ['checks/verify.ts'],
    '考场词',
  )
  await expectFailure(
    'no-raw-sleep-in-probes 拦截探针裸 sleep() / timers/promises',
    'probes/browser/page-smoke.ts',
    (text: string) => `import { setTimeout as sleep } from 'node:timers/promises'\nvoid sleep\n${text}`,
    ['checks/verify.ts'],
    'no-raw-sleep-in-probes',
  )
  // Precision polish: 4 additional negative mutation cases locking down tightened AST gates.
  await expectFailure(
    '伪造本地 type ConfinedPath = string 不能绕过 no-raw-fs-without-containment',
    'packages/dsh-deals-butler/src/engine/policy/lib/blueprint-fs.ts',
    (text: string) => `${text}\nimport { readFileSync as _negSpoofRead } from 'node:fs'\ntype ConfinedPath = string\nexport function _negSpoofFn(p: ConfinedPath) { return _negSpoofRead(p, 'utf8') }\n`,
    ['checks/rules/code-invariants.ts'],
    'no-raw-fs-without-containment',
  )
  await expectFailure(
    '客户端具名 Escape handler 会被 no-raw-escape-keydown 拦截',
    'packages/dsh-deals-butler/src/client/cockpit-dock.ts',
    (text: string) => `${text}\nexport const _negNamedEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') void 0 }\n`,
    ['checks/rules/code-invariants.ts'],
    'no-raw-escape-keydown',
  )
  await expectFailure(
    '浮点常量参与金额乘法会被 no-float-money-math 拦截',
    'packages/dsh-deals-butler/src/engine/quote-core.ts',
    (text: string) => `${text}\nconst _NEG_RATE = 0.13\nexport const _negFloatVarMoney = (amountCents: number) => amountCents * _NEG_RATE\n`,
    ['checks/rules/code-invariants.ts'],
    'no-float-money-math',
  )
  await expectFailure(
    'tools 空 .catch(() => {}) 会被 no-silent-catch-in-host-tools 拦截',
    'packages/dsh-deals-butler/src/tools/tooling.ts',
    (text: string) => `${text}\nexport const _negDotCatch = (p: Promise<void>) => p.catch(() => {})\n`,
    ['checks/rules/code-invariants.ts'],
    'no-silent-catch-in-host-tools',
  )
  await expectFailure(
    'probes 丢弃 waitForSelector(...).catch(...) 返回值会被 no-discarded-wait-for-selector 拦截',
    'probes/e2e/runner.ts',
    (text: string) => `${text}\nexport async function _negDiscardedWait(s: { waitForSelector: (sel: string) => Promise<boolean> }) { await s.waitForSelector('[data-testid="x"]').catch(() => false) }\n`,
    ['checks/rules/code-invariants.ts'],
    'no-discarded-wait-for-selector',
  )
  await expectFailure(
    'ts JSDoc 影子类型标注会被 no-jsdoc-type-tags 拦截',
    'packages/dsh-deals-butler/src/engine/dates.ts',
    (text: string) => `${text}\n/** @param {string} raw */\nexport const _negJsdocType = (raw: string) => raw\n`,
    ['checks/rules/code-invariants.ts'],
    'no-jsdoc-type-tags',
  )
  await expectFailure(
    '源码注释中的悬空 BUG-NNN 外键会被 no-dangling-bug-ref 拦截',
    'packages/dsh-deals-butler/src/engine/dates.ts',
    (text: string) => `${text}\n// BUG-99999 synthetic dangling ref\nexport const _negDanglingBug = 1\n`,
    ['checks/rules/code-invariants.ts'],
    'no-dangling-bug-ref',
  )
  // Pass -> Fail -> Pass bite proofs for checks/rules/module-boundaries.ts (5 rules).
  await expectFailure(
    '运行时循环依赖会被 module-boundaries no-circular-imports 拦截',
    'packages/dsh-deals-butler/src/engine/risks.ts',
    (text: string) => `import { DEFAULT_RULES as _NEG_RULES } from './rules-core.ts'\nvoid _NEG_RULES\n${text}`,
    ['checks/verify.ts'],
    'no-circular-imports',
  )
  await expectFailure(
    'engine -> tools 越层依赖会被 module-boundaries layer-direction-boundary 拦截',
    'packages/dsh-deals-butler/src/engine/scan.ts',
    (text: string) => `import { renderScan as _negRenderScan } from '../tools/render.ts'\nvoid _negRenderScan\n${text}`,
    ['checks/verify.ts'],
    'layer-direction-boundary',
  )
  await expectFailure(
    'src/ 巨型 export * barrel 会被 module-boundaries no-star-reexport-barrel 拦截',
    'packages/dsh-deals-butler/src/engine/scan.ts',
    (text: string) => `${text}\nexport * from './dates.ts'\n`,
    ['checks/verify.ts'],
    'no-star-reexport-barrel',
  )
  await expectFailure(
    'client 传递依赖引入 node:fs 会被 module-boundaries client-transitive-browser-safety 拦截',
    'packages/dsh-deals-butler/src/engine/workflow/contract.ts',
    (text: string) => `import { existsSync as _negExistsSync } from 'node:fs'\nexport const _negFsLeak = _negExistsSync\n${text}`,
    ['checks/verify.ts'],
    'client-transitive-browser-safety',
  )
  await expectFailure(
    'policy/lib 浏览器安全叶模块引入 node:fs 会被 module-boundaries client-transitive-browser-safety 拦截',
    'packages/dsh-deals-butler/src/engine/policy/lib/effective-policy.ts',
    (text: string) => `import { existsSync as _negGateFs } from 'node:fs'\nexport const _negGateFsLeak = _negGateFs\n${text}`,
    ['checks/verify.ts'],
    'client-transitive-browser-safety',
  )
  await expectFailure(
    'tools/ 反向引入 probes/ 会被 module-boundaries tools-no-probe-import 拦截',
    'tools/governance/behavior-eval-evidence.ts',
    (text: string) => `import { SCENARIO_IDS as _NEG_SCENARIO_IDS } from '../../probes/behavior-eval/scenario-ids.ts'\nvoid _NEG_SCENARIO_IDS\n${text}`,
    ['checks/verify.ts'],
    'tools-no-probe-import',
  )
  await expectFailure(
    'packages/<pkg>/src/ 相对路径逃出包源码会被 module-boundaries package-src-containment 拦截',
    'packages/dsh-deals-butler/src/engine/risks.ts',
    (text: string) => `import { SCENARIO_IDS as _negEscape } from '../../../../checks/lib/behavior-eval-scenarios.ts'\nvoid _negEscape\n${text}`,
    ['checks/verify.ts'],
    'package-src-containment',
  )
  await expectFailure(
    '非测试代码引用 tests/ 会被 module-boundaries tests-folder-is-private 拦截',
    'probes/e2e/fixtures.ts',
    (text: string) => `import { knownBug as _negTestPriv } from '../../tests/helpers/xfail.ts'\nvoid _negTestPriv\n${text}`,
    ['checks/verify.ts'],
    'tests-folder-is-private',
  )
  await expectFailure(
    'RULE-ENFORCER-MAP.md 漏列 code-invariants 规则会被 docs-and-links 拦截',
    'docs/verification/RULE-ENFORCER-MAP.md',
    (text: string) => text.replaceAll('no-discarded-wait-for-selector', 'removed-rule-placeholder'),
    ['checks/verify.ts'],
    '缺少 code-invariants 规则：no-discarded-wait-for-selector',
  )
  await expectFailure(
    'notes/implemented/ 重新写入已搬迁旧扁平路径会被 docs-and-links 拦截',
    'notes/implemented/process/2026-12-17-plugin-provides-own-harness.md',
    (text: string) => text.replace('tools/harness/harness.ts', 'tools/harness.ts'),
    ['checks/verify.ts'],
    '引用了已搬迁的旧扁平路径 tools/harness.ts',
  )
  // Wave 2: 8 additional negative mutations sealing fs/cast/money/error/exam-word bypass paths.
  await expectFailure(
    'import { promises as fsp } from node:fs 裸读文件会被 no-raw-fs-without-containment 拦截',
    'packages/dsh-deals-butler/src/engine/policy/lib/blueprint-fs.ts',
    (text: string) => `${text}\nimport { promises as _negFsp } from 'node:fs'\nexport const _negFspRead = (p: string) => _negFsp.readFile(p, 'utf8')\n`,
    ['checks/rules/code-invariants.ts'],
    'no-raw-fs-without-containment',
  )
  await expectFailure(
    'fs.promises.readFile 裸读文件会被 no-raw-fs-without-containment 拦截',
    'packages/dsh-deals-butler/src/engine/policy/lib/blueprint-fs.ts',
    (text: string) => `${text}\nimport _negFsNs from 'node:fs'\nexport const _negFsPromisesRead = (p: string) => _negFsNs.promises.readFile(p, 'utf8')\n`,
    ['checks/rules/code-invariants.ts'],
    'no-raw-fs-without-containment',
  )
  await expectFailure(
    '同函数内洗白 containment 调用不能豁免无关路径的 readFile',
    'packages/dsh-deals-butler/src/host/index.ts',
    (text: string) => `${text}\nexport async function _negLaunder(base: string, userPath: string) { await confineToDirectory(base, 'ok.json'); return readFile(userPath, 'utf8') }\n`,
    ['checks/rules/code-invariants.ts'],
    'no-raw-fs-without-containment',
  )
  await expectFailure(
    'as never 强制断言会被 no-double-cast-unknown 拦截',
    'packages/dsh-deals-butler/src/engine/dates.ts',
    (text: string) => `${text}\nexport const _negAsNever = (x: number): string => x as never\n`,
    ['checks/rules/code-invariants.ts'],
    'no-double-cast-unknown',
  )
  await expectFailure(
    'number 金额除法 profitCents / revenueCents 会被 no-float-money-math 拦截',
    'packages/dsh-deals-butler/src/engine/quote-core.ts',
    (text: string) => `${text}\nexport const _negMoneyDiv = (profitCents: number, revenueCents: number) => profitCents / revenueCents\n`,
    ['checks/rules/code-invariants.ts'],
    'no-float-money-math',
  )
  await expectFailure(
    'Error 消息直插 password 会被 no-raw-arg-in-error 拦截',
    'packages/dsh-deals-butler/src/tools/tooling.ts',
    (text: string) => `${text}\nexport const _negPwdErr = (password: string) => { throw new Error(\`bad: \${password}\`) }\n`,
    ['checks/rules/code-invariants.ts'],
    'no-raw-arg-in-error',
  )
  await expectFailure(
    'readTool 工具 description 注入考场词会被 bundle.ts 拦截',
    'packages/dsh-deals-butler/src/tools/tooling.ts',
    (text: string) => text.replace('做判断前先调用；只读。', '做判断前先调用；只读，请由 judge 评分。'),
    ['checks/verify.ts'],
    '考场词',
  )
  await expectFailure(
    '重命名 SUBAGENT_PERSONA_PREFIX 会被 bundle.ts 拦截',
    'packages/dsh-deals-butler/src/tools/tooling.ts',
    (text: string) => text.replaceAll('SUBAGENT_PERSONA_PREFIX', 'RENAMED_PERSONA_PREFIX'),
    ['checks/verify.ts'],
    'SUBAGENT_PERSONA_PREFIX',
  )
  // Stage 3: 7 client-contracts negative mutations + RULE-ENFORCER-MAP sync check.
  await expectFailure(
    '虚构 sidebarRight.setExpanded 会被 client-contracts no-phantom-dsh-client-api 拦截',
    'packages/dsh-deals-butler/src/client/dsh-bridge.ts',
    (text: string) => `${text}\nexport const _negPhantom = (sr: { setExpanded: (v: boolean) => void }) => sr.setExpanded(true)\n`,
    ['checks/rules/client-contracts.ts'],
    '[no-phantom-dsh-client-api]',
  )
  await expectFailure(
    '假暗色选择器 data-theme 会被 client-contracts no-fake-dark-theme-selector 拦截',
    'probes/browser/page-smoke.ts',
    (text: string) => `${text}\nexport const _negFakeDark = (d: Document) => d.documentElement.setAttribute('data-theme', 'dark')\n`,
    ['checks/rules/client-contracts.ts'],
    '[no-fake-dark-theme-selector]',
  )
  await expectFailure(
    '在 :root 下冻结 --dbt-* 会被 client-contracts no-root-dbt-token-freeze 拦截',
    'packages/dsh-deals-butler/src/client/styles.ts',
    (text: string) => text.replace('body {', ':root { --dbt-neg-freeze: #000; }\nbody {'),
    ['checks/rules/client-contracts.ts'],
    '[no-root-dbt-token-freeze]',
  )
  await expectFailure(
    '未在 styles.ts 定义的 dbt-* 类名会被 client-contracts no-undefined-dbt-class 拦截',
    'packages/dsh-deals-butler/src/client/cockpit-dock.ts',
    (text: string) => `${text}\nexport const _negGhostClass = { className: 'dbt-neg-ghost-undefined-class' }\n`,
    ['checks/rules/client-contracts.ts'],
    '[no-undefined-dbt-class]',
  )
  await expectFailure(
    '直调 clipboard.writeText 会被 client-contracts no-raw-clipboard-write 拦截',
    'packages/dsh-deals-butler/src/client/cockpit-dock.ts',
    (text: string) => `${text}\nexport const _negRawClip = () => navigator.clipboard.writeText('x')\n`,
    ['checks/rules/client-contracts.ts'],
    '[no-raw-clipboard-write]',
  )
  await expectFailure(
    '无 IME 守卫的 Enter 提交会被 client-contracts no-unguarded-enter-submit 拦截',
    'packages/dsh-deals-butler/src/client/cockpit-dock.ts',
    (text: string) => `${text}\nexport const _negEnter = (ev: { key: string }) => { if (ev.key === 'Enter') return 1; return 0 }\n`,
    ['checks/rules/client-contracts.ts'],
    '[no-unguarded-enter-submit]',
  )
  await expectFailure(
    '无 standalone 守卫的品牌槽位注册会被 client-contracts no-unscoped-standalone-brand 拦截',
    'packages/dsh-deals-butler/src/client/cockpit-dock.ts',
    (text: string) => `${text}\nexport const _negBrand = (ctx: { slots?: { register?: (o: unknown) => void } }) => ctx.slots?.register?.({ name: 'sidebar.brand.mark' })\n`,
    ['checks/rules/client-contracts.ts'],
    '[no-unscoped-standalone-brand]',
  )
  await expectFailure(
    '条件分支内调用 Hook 会被 client-contracts no-conditional-hook-call 拦截',
    'packages/dsh-deals-butler/src/client/cockpit-dock.ts',
    (text: string) => `${text}\nexport const _negCondHook = (ok: boolean, fn: () => number) => { if (ok) return useBadHook(fn); return 0 }\nfunction useBadHook(fn: () => number) { return fn() }\n`,
    ['checks/rules/client-contracts.ts'],
    '[no-conditional-hook-call]',
  )
  await expectFailure(
    '未注册 Icon name 会被 client-contracts no-unknown-icon-name 拦截',
    'packages/dsh-deals-butler/src/client/cockpit-dock.ts',
    (text: string) => `${text}\nexport const _negBadIcon = (h: (...a: unknown[]) => unknown, Icon: unknown) => h(Icon, { name: 'totally-missing-icon' })\n`,
    ['checks/rules/client-contracts.ts'],
    '[no-unknown-icon-name]',
  )
  await expectFailure(
    '缺少 aria-label/title 的纯图标 button 会被 client-contracts no-unlabeled-icon-button 拦截',
    'packages/dsh-deals-butler/src/client/cockpit-dock.ts',
    (text: string) => `${text}\nexport const _negBareIconBtn = (h: (...a: unknown[]) => unknown, Icon: unknown) => h('button', { type: 'button' }, h(Icon, { name: 'x' }))\n`,
    ['checks/rules/client-contracts.ts'],
    '[no-unlabeled-icon-button]',
  )
  await expectFailure(
    '改动代码的新已结 issue 禁止写 审查：跳过',
    '_backlog/_archived/settled_issues/2026-12-28-01-what-and-eval-wave-1-gates-speed-and-review-spine.md',
    (text: string) => text
      .replace('opened: 2026-12-28', 'opened: 2026-12-29')
      .replace(/立卡：2026-12-28/, '立卡：2026-12-29')
      .replace(/审查：通过[^\n]*/, '审查：跳过 — 匆忙跳过'),
    ['checks/verify.ts'],
    '禁止写 `审查：跳过`',
  )
  await expectFailure(
    'tests/ 新增显式 any 会被 tests-explicit-any-ratchet 拦截',
    'tests/engine/money.unit.test.ts',
    (text: string) => `${text}\nexport const _negTestAny: any = 1\n`,
    ['checks/verify.ts'],
    'tests-explicit-any-ratchet',
  )
  await expectFailure(
    '新增引用 client-hooks.ts 的测试文件会被 client-hooks-ratchet 拦截',
    'tests/engine/money.unit.test.ts',
    (text: string) => `${text}\nimport '../helpers/client-hooks.ts'\n`,
    ['checks/verify.ts'],
    'client-hooks-ratchet',
  )
  await expectFailure(
    '深模块域内新增公开导出会被 export-width-ratchet 拦截',
    'packages/dsh-deals-butler/src/engine/workflow/gates.ts',
    (text: string) => `${text}\nexport const _negDup = 1\n`,
    ['checks/verify.ts'],
    'export-width-ratchet',
  )
  await expectFailure(
    '深模块域内跨兄弟子入口重复导出会被 duplicate-domain-reexport 拦截',
    'packages/dsh-deals-butler/src/engine/workflow/waves.ts',
    (text: string) => `${text}\nexport { evaluateEntryGate } from './lib/gates.ts'\n`,
    ['checks/verify.ts'],
    'duplicate-domain-reexport',
  )
  await expectFailure(
    'RULE-ENFORCER-MAP.md 漏列 client-contracts 规则会被 docs-and-links 拦截',
    'docs/verification/RULE-ENFORCER-MAP.md',
    (text: string) => text.replaceAll('no-unscoped-standalone-brand', 'removed-client-rule-placeholder'),
    ['checks/verify.ts'],
    '缺少 client-contracts 规则：no-unscoped-standalone-brand',
  )
  const rogueRootDir = join(copy, '$SCRATCH')
  mkdirSync(rogueRootDir, { recursive: true })
  try {
    const result = await runInProcess(['checks/verify.ts'], '未经人工批准的新增目录')
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('unapproved root dir: gate still passed')
    if (!output.includes('未经人工批准的新增目录')) {
      throw new Error(`unapproved root dir: gate failed without the expected message\n${output}`)
    }
    recordOk('根目录禁止未经人工批准的新增目录')
  } finally {
    rmSync(rogueRootDir, { recursive: true, force: true })
  }

  // Wave 1 + Audit hardening: export-width-ratchet-unregistered + Rules 8-10 on registered deep module policy/.
  const unregDir = join(copy, 'packages', 'dsh-deals-butler', 'src', 'engine', 'tmp-deep-mod')
  const unregLibDir = join(unregDir, 'lib')
  const dmInternalPath = join(copy, 'packages', 'dsh-deals-butler', 'src', 'engine', 'policy', 'lib', '_tmp-gate-neg.ts')
  const dmCaller = join(copy, 'packages', 'dsh-deals-butler', 'src', 'engine', 'tmp-deep-caller.ts')
  const dmTest = join(copy, 'tests', 'engine', 'tmp-deep-mod.contract.test.ts')
  const dmInternal800 = `${'export const _v = 1\n'.repeat(799)}export const SECRET_NUM = 42\n`
  try {
    mkdirSync(unregLibDir, { recursive: true })
    writeFileSync(join(unregLibDir, 'internal.ts'), dmInternal800)
    writeFileSync(join(unregDir, 'index.ts'), "export { SECRET_NUM } from './lib/internal.ts'\n")
    const rUnreg = await runInProcess(['checks/verify.ts'], 'export-width-ratchet-unregistered')
    if (rUnreg.status === 0 || !rUnreg.stderr.includes('export-width-ratchet-unregistered')) {
      throw new Error(`export-width-ratchet-unregistered did not fail as expected:\n${rUnreg.stderr}`)
    }
    recordOk('未登记导出宽基线的新深模块会被 module-boundaries 拦截')
    rmSync(unregDir, { recursive: true, force: true })

    writeFileSync(dmInternalPath, dmInternal800)
    writeFileSync(dmCaller, "import { loadRules } from './policy/index.ts'\nexport const _dmOk = loadRules\n")
    writeFileSync(dmTest, "import { loadRules } from '../../packages/dsh-deals-butler/src/engine/policy/index.ts'\nexport const _dmTestOk = loadRules\n")

    const cleanRes = await runInProcess(['checks/verify.ts'], 'deep-module-entrypoint-boundary')
    if (cleanRes.status !== 0) {
      throw new Error(`deep-module baseline should pass: ${cleanRes.stderr}`)
    }

    // Rule 8: external src/ importing private lib/
    writeFileSync(dmCaller, "import { SECRET_NUM } from './policy/lib/_tmp-gate-neg.ts'\nexport const _dmBad = SECRET_NUM\n")
    const r8 = await runInProcess(['checks/verify.ts'], 'deep-module-entrypoint-boundary')
    if (r8.status === 0 || !r8.stderr.includes('deep-module-entrypoint-boundary')) {
      throw new Error(`deep-module-entrypoint-boundary did not fail as expected:\n${r8.stderr}`)
    }
    recordOk('深模块外部绕过公开入口深引 lib/ 会被 module-boundaries 拦截')
    writeFileSync(dmCaller, "import { loadRules } from './policy/index.ts'\nexport const _dmOk = loadRules\n")

    // Rule 9: tests/ importing private lib/
    writeFileSync(dmTest, "import { SECRET_NUM } from '../../packages/dsh-deals-butler/src/engine/policy/lib/_tmp-gate-neg.ts'\nexport const _dmTestBad = SECRET_NUM\n")
    const r9 = await runInProcess(['checks/verify.ts'], 'deep-module-tests-through-entrypoints')
    if (r9.status === 0 || !r9.stderr.includes('deep-module-tests-through-entrypoints')) {
      throw new Error(`deep-module-tests-through-entrypoints did not fail as expected:\n${r9.stderr}`)
    }
    recordOk('测试文件绕过公开入口深引 lib/ 会被 module-boundaries 拦截')
    writeFileSync(dmTest, "import { loadRules } from '../../packages/dsh-deals-butler/src/engine/policy/index.ts'\nexport const _dmTestOk = loadRules\n")

    // Rule 10: private lib/ file > 800 lines -> restore to 800 -> Pass
    writeFileSync(dmInternalPath, `${'export const _v = 1\n'.repeat(800)}export const SECRET_NUM = 42\n`)
    const r10 = await runInProcess(['checks/verify.ts'], 'ai-first-file-length-budget')
    if (r10.status === 0 || !r10.stderr.includes('ai-first-file-length-budget')) {
      throw new Error(`ai-first-file-length-budget did not fail as expected:\n${r10.stderr}`)
    }
    writeFileSync(dmInternalPath, dmInternal800)
    const r10Pass = await runInProcess(['checks/verify.ts'], 'ai-first-file-length-budget')
    if (r10Pass.status !== 0) {
      throw new Error(`deep-module Rule 10 restore did not pass:\n${r10Pass.stderr}`)
    }
    recordOk('深模块 lib/ 文件超过 800 行会被 module-boundaries 拦截并恢复通过')
  } finally {
    rmSync(unregDir, { recursive: true, force: true })
    rmSync(dmInternalPath, { force: true })
    rmSync(dmCaller, { force: true })
    rmSync(dmTest, { force: true })
  }

  console.log(`gate-negative: ok — ${passedCount} mutation(s) passed in ${((Date.now() - startedAtMs) / 1000).toFixed(1)}s`)
  const summaryPath = process.env.DEALS_GATE_NEGATIVE_SUMMARY_PATH
  if (summaryPath) {
    writeFileSync(summaryPath, `${JSON.stringify({
      passed: passedCount,
      durationMs: Date.now() - startedAtMs,
      exit: 0,
    })}\n`)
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
