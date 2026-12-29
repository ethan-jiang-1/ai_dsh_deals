#!/usr/bin/env node
/**
 * Orchestrator for repository static checks that do not need a running DSH
 * profile. Individual rule modules live in `checks/rules/`; shared AST/fs/
 * markdown helpers live in `checks/lib/`.
 */
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyAgentNotes } from './rules/agent-notes.ts'
import { verifyArchetypes } from './rules/archetypes.ts'
import { verifyBacklog } from './rules/backlog.ts'
import { verifyBehaviorEvalEvidence } from './rules/behavior-eval-evidence.ts'
import { verifyBundle } from './rules/bundle.ts'
import { verifyClientContracts } from './rules/client-contracts.ts'
import { verifyCodeInvariants } from './rules/code-invariants.ts'
import { verifyContractTestMap } from './rules/contract-map.ts'
import { verifyDocsAndLinks } from './rules/docs-and-links.ts'
import { verifyTrackedHygiene } from './rules/hygiene.ts'
import { verifyModuleBoundaries } from './rules/module-boundaries.ts'
import { verifyPrivateHostPaths } from './rules/private-paths.ts'
import { verifyRepoLayout } from './rules/repo-layout.ts'
import { verifyTestArchitecture } from './rules/test-architecture.ts'
import { verifyCurrentVerification } from './rules/verification-current.ts'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export const VERIFY_RULE_IDS = [
  'bundle',
  'repo-layout',
  'docs-and-links',
  'archetypes',
  'backlog',
  'agent-notes',
  'hygiene',
  'private-paths',
  'behavior-eval-evidence',
  'contract-map',
  'test-architecture',
  'code-invariants',
  'client-contracts',
  'module-boundaries',
  'verification-current',
] as const

export type VerifyRuleId = (typeof VERIFY_RULE_IDS)[number]

const VERIFY_RULE_ID_SET: ReadonlySet<string> = new Set(VERIFY_RULE_IDS)

/** Parse `--only=a,b` for scripted subset runs; unknown or empty input fails closed. */
export function parseVerifyOnlyArgument(argv: readonly string[]): readonly VerifyRuleId[] | undefined {
  const onlyArgs = argv.filter((arg) => arg === '--only' || arg.startsWith('--only='))
  if (onlyArgs.length === 0) return undefined
  if (onlyArgs.length > 1) throw new Error('verify: --only 只能出现一次')
  const onlyArg = onlyArgs[0]
  if (!onlyArg.startsWith('--only=')) {
    throw new Error(`verify: --only 必须写成 --only=<规则名>（可用：${VERIFY_RULE_IDS.join(', ')}）`)
  }
  const names = onlyArg.slice('--only='.length).split(',').map((name) => name.trim())
  if (names.some((name) => name === '')) {
    throw new Error(`verify: --only 需要逗号分隔的非空规则名（可用：${VERIFY_RULE_IDS.join(', ')}）`)
  }
  const unknown = names.filter((name) => !VERIFY_RULE_ID_SET.has(name))
  if (unknown.length > 0) {
    throw new Error(`verify: 未知的 --only 规则名：${unknown.join(', ')}（可用：${VERIFY_RULE_IDS.join(', ')}）`)
  }
  if (new Set(names).size !== names.length) {
    throw new Error(`verify: --only 规则名不能重复：${names.join(', ')}`)
  }
  return names as VerifyRuleId[]
}

export interface VerifyRunResult {
  readonly problems: string[]
  readonly summaryLine: string
}

export interface VerifyRunOptions {
  readonly skipDynamicImports?: boolean
  readonly only?: readonly VerifyRuleId[]
  readonly files?: readonly string[]
}

export async function runVerify(root: string = ROOT, options: VerifyRunOptions = {}): Promise<VerifyRunResult> {
  if (options.only !== undefined) {
    if (options.only.length === 0) throw new Error('runVerify: only 不能为空数组')
    const unknown = options.only.filter((id) => !VERIFY_RULE_ID_SET.has(id))
    if (unknown.length > 0) throw new Error(`runVerify: 未知的 only 规则名：${unknown.join(', ')}`)
  }
  const onlySet = options.only ? new Set<VerifyRuleId>(options.only) : null
  const wants = (id: VerifyRuleId): boolean => onlySet === null || onlySet.has(id)
  const problems: string[] = []

  if (wants('bundle')) problems.push(...verifyBundle(root))
  if (wants('repo-layout')) problems.push(...verifyRepoLayout(root))
  if (wants('docs-and-links')) problems.push(...verifyDocsAndLinks(root))

  if (wants('archetypes')) {
    const skipArchetypeDynamicImports = options.skipDynamicImports === true || problems.some(
      (p) => p.includes('未声明的外部模块') || p.includes('client 代码不得引用'),
    )
    problems.push(...await verifyArchetypes(root, { skipDynamicImports: skipArchetypeDynamicImports }))
  }

  const backlog = wants('backlog') ? verifyBacklog({ root }) : null
  if (backlog) problems.push(...backlog.problems)
  const notes = wants('agent-notes') ? verifyAgentNotes(root) : null
  if (notes) problems.push(...notes.errors)
  if (wants('hygiene')) problems.push(...verifyTrackedHygiene({ root }).problems)
  if (wants('private-paths')) problems.push(...verifyPrivateHostPaths(root).problems)
  if (wants('behavior-eval-evidence')) problems.push(...verifyBehaviorEvalEvidence(root).problems)
  const trace = wants('contract-map') ? verifyContractTestMap(root) : null
  if (trace) problems.push(...trace.problems)
  const testArch = wants('test-architecture') ? verifyTestArchitecture(root) : null
  if (testArch) problems.push(...testArch.problems)
  const singleRule = options.only?.length === 1 ? options.only[0] : undefined
  const codeInvariants = wants('code-invariants')
    ? verifyCodeInvariants(root, singleRule === 'code-invariants' && options.files ? { files: options.files } : {})
    : null
  if (codeInvariants) problems.push(...codeInvariants.problems)
  const clientContracts = wants('client-contracts')
    ? verifyClientContracts(root, singleRule === 'client-contracts' && options.files ? { files: options.files } : {})
    : null
  if (clientContracts) problems.push(...clientContracts.problems)
  const moduleBoundaries = wants('module-boundaries') ? verifyModuleBoundaries(root) : null
  if (moduleBoundaries) problems.push(...moduleBoundaries.problems)
  if (wants('verification-current')) {
    const counts = backlog && notes && trace && testArch
      ? {
          bugs: backlog.summary.bugs,
          notes: notes.notes.length,
          issues: backlog.summary.issues,
          methods: backlog.summary.methods,
          contractRows: trace.rows,
          xfail: testArch.xfailCount,
        }
      : undefined
    problems.push(...verifyCurrentVerification(root, counts).problems)
  }

  const summaryLine = options.only
    ? `verify: ok — only: ${options.only.join(', ')}`
    : `verify: ok — layout, bundle, YAML patches, preset, skills, docs, links, Agent Notes, backlog, contract trace, test-arch, code-invariants, client-contracts, module-boundaries (${notes?.notes.length ?? '-'} notes, ${backlog?.summary.issues ?? '-'} issues, ${backlog?.summary.bugs ?? '-'} bugs, ${backlog?.summary.methods ?? '-'} methods, ${trace?.rows ?? '-'} contract rows, xfail ${testArch?.xfailCount ?? '-'}, repro-dirs ${testArch?.forbiddenReproDirs.length ?? '-'}, any ${codeInvariants?.counts['no-new-explicit-any'] ?? '-'}, cycles ${moduleBoundaries?.cycleCount ?? '-'}, client-mods ${moduleBoundaries?.clientRuntimeModules ?? '-'}, client-scanned ${clientContracts?.scanned ?? '-'})`
  return { problems, summaryLine }
}

const invokedAsScript = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedAsScript) {
  try {
    const only = parseVerifyOnlyArgument(process.argv.slice(2))
    const result = await runVerify(ROOT, only === undefined ? {} : { only })
    if (result.problems.length > 0) {
      for (const message of result.problems) console.error(`✗ ${message}`)
      console.error(`verify: ${result.problems.length} problem(s)`)
      process.exitCode = 1
    } else {
      console.log(result.summaryLine)
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
