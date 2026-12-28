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

export type VerifyRuleId =
  | 'bundle'
  | 'repo-layout'
  | 'docs-and-links'
  | 'archetypes'
  | 'backlog'
  | 'agent-notes'
  | 'hygiene'
  | 'private-paths'
  | 'behavior-eval-evidence'
  | 'contract-map'
  | 'test-architecture'
  | 'code-invariants'
  | 'client-contracts'
  | 'module-boundaries'
  | 'verification-current'

export interface VerifyRunResult {
  readonly problems: string[]
  readonly summaryLine: string
}

export interface VerifyRunOptions {
  readonly skipDynamicImports?: boolean
  readonly only?: readonly VerifyRuleId[]
}

export async function runVerify(root: string = ROOT, options: VerifyRunOptions = {}): Promise<VerifyRunResult> {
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
  const codeInvariants = wants('code-invariants') ? verifyCodeInvariants(root) : null
  if (codeInvariants) problems.push(...codeInvariants.problems)
  const clientContracts = wants('client-contracts') ? verifyClientContracts(root) : null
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

  const summaryLine = `verify: ok — layout, bundle, YAML patches, preset, skills, docs, links, Agent Notes, backlog, contract trace, test-arch, code-invariants, client-contracts, module-boundaries (${notes?.notes.length ?? '-'} notes, ${backlog?.summary.issues ?? '-'} issues, ${backlog?.summary.bugs ?? '-'} bugs, ${backlog?.summary.methods ?? '-'} methods, ${trace?.rows ?? '-'} contract rows, xfail ${testArch?.xfailCount ?? '-'}, repro-dirs ${testArch?.forbiddenReproDirs.length ?? '-'}, any ${codeInvariants?.counts['no-new-explicit-any'] ?? '-'}, cycles ${moduleBoundaries?.cycleCount ?? '-'}, client-mods ${moduleBoundaries?.clientRuntimeModules ?? '-'}, client-scanned ${clientContracts?.scanned ?? '-'})`
  return { problems, summaryLine }
}

const invokedAsScript = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedAsScript) {
  const result = await runVerify(ROOT)
  if (result.problems.length > 0) {
    for (const message of result.problems) console.error(`✗ ${message}`)
    console.error(`verify: ${result.problems.length} problem(s)`)
    process.exitCode = 1
  } else {
    console.log(result.summaryLine)
  }
}
