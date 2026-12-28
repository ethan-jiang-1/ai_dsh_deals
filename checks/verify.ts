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
const problems: string[] = []

problems.push(...verifyBundle(ROOT))
problems.push(...verifyRepoLayout(ROOT))
problems.push(...verifyDocsAndLinks(ROOT))

const skipArchetypeDynamicImports = problems.some(
  (p) => p.includes('未声明的外部模块') || p.includes('client 代码不得引用'),
)
problems.push(...await verifyArchetypes(ROOT, { skipDynamicImports: skipArchetypeDynamicImports }))

const backlog = verifyBacklog({ root: ROOT })
problems.push(...backlog.problems)
const notes = verifyAgentNotes(ROOT)
problems.push(...notes.errors)
const hygiene = verifyTrackedHygiene({ root: ROOT })
problems.push(...hygiene.problems)
const privateHostPaths = verifyPrivateHostPaths(ROOT)
problems.push(...privateHostPaths.problems)
const behaviorEvalEvidence = verifyBehaviorEvalEvidence(ROOT)
problems.push(...behaviorEvalEvidence.problems)
const trace = verifyContractTestMap(ROOT)
problems.push(...trace.problems)
const testArch = verifyTestArchitecture(ROOT)
problems.push(...testArch.problems)
const codeInvariants = verifyCodeInvariants(ROOT)
problems.push(...codeInvariants.problems)
const clientContracts = verifyClientContracts(ROOT)
problems.push(...clientContracts.problems)
const moduleBoundaries = verifyModuleBoundaries(ROOT)
problems.push(...moduleBoundaries.problems)
const currentVerification = verifyCurrentVerification(ROOT, {
  bugs: backlog.summary.bugs,
  notes: notes.notes.length,
  issues: backlog.summary.issues,
  methods: backlog.summary.methods,
  contractRows: trace.rows,
  xfail: testArch.xfailCount,
})
problems.push(...currentVerification.problems)

if (problems.length > 0) {
  for (const message of problems) console.error(`✗ ${message}`)
  console.error(`verify: ${problems.length} problem(s)`)
  process.exitCode = 1
} else {
  console.log(`verify: ok — layout, bundle, YAML patches, preset, skills, docs, links, Agent Notes, backlog, contract trace, test-arch, code-invariants, client-contracts, module-boundaries (${notes.notes.length} notes, ${backlog.summary.issues} issues, ${backlog.summary.bugs} bugs, ${backlog.summary.methods} methods, ${trace.rows} contract rows, xfail ${testArch.xfailCount}, repro-dirs ${testArch.forbiddenReproDirs.length}, any ${codeInvariants.counts['no-new-explicit-any']}, cycles ${moduleBoundaries.cycleCount}, client-mods ${moduleBoundaries.clientRuntimeModules}, client-scanned ${clientContracts.scanned})`)
}
