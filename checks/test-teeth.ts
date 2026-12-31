#!/usr/bin/env node
/**
 * Test-teeth canary: mutate one comparison/guard in product source, run the
 * boundary behaviour test that guards it, and require the test to turn red.
 *
 * `gate-negative` proves the gates bite. This proves the tests bite across all
 * six critical modules (quote-core, deal-economics-core, host, workflow gates,
 * ledger/safe-path, tools). Every mutation must match exactly one source
 * substring; a missing/surviving mutation is a failure, never a skip. The CLI
 * creates a single filtered base copy and clones lightweight per-worker
 * scratch dirs (COPYFILE_FICLONE on APFS/Linux CoW) so concurrent workers
 * never cross-contaminate mutated files.
 */
import { constants as fsConstants, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyProcessNice, testWorkerBudget } from '../tools/test/cpu-budget.ts'

export interface TestTeethMutation {
  readonly id: string
  readonly file: string
  readonly find: string
  readonly replace: string
  readonly testFile: string
}

export interface TestTeethRunResult {
  readonly status: number | null
  readonly signal: string | null
  readonly stderr: string | null
  readonly stdout?: string | null
}

export interface TestTeethVerdict {
  readonly kind: 'killed' | 'survived' | 'error'
  readonly error?: string
}

const LOADER_FAILURE_RE = /(?:SyntaxError|ERR_MODULE_NOT_FOUND|ERR_UNKNOWN_FILE_EXTENSION|ERR_INVALID_MODULE_SPECIFIER|Cannot find module)/

/** Classify a child test run: status 1 only counts as a kill when it is not a loader crash. */
export function classifyTestResult(result: TestTeethRunResult): TestTeethVerdict {
  if (result.status === 1) {
    const output = `${result.stderr ?? ''}\n${result.stdout ?? ''}`
    if (LOADER_FAILURE_RE.test(output)) {
      const firstLine = output.split('\n').map((line) => line.trim()).find((line) => line !== '') ?? ''
      return { kind: 'error', error: `loader failure (status 1, signal ${String(result.signal)}; output ${firstLine})` }
    }
    return { kind: 'killed' }
  }
  if (result.status === 0) return { kind: 'survived' }
  return { kind: 'error', error: `ended without a pass/fail verdict (status ${String(result.status)}, signal ${String(result.signal)})` }
}

const BOUNDARY_TEST = 'tests/engine/quote-core-boundary.contract.test.ts'
const QUOTE_CORE = 'packages/dsh-deals-butler/src/engine/quote-core.ts'
const ECON_CORE = 'packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
const ECON_TEST = 'tests/engine/economics-boundary.contract.test.ts'
const HOST_INDEX = 'packages/dsh-deals-butler/src/host/index.ts'
const HOST_TEST = 'tests/host/host-route.host.test.ts'
const WF_GATES = 'packages/dsh-deals-butler/src/engine/workflow/lib/gates.ts'
const WF_HOST_OPS = 'packages/dsh-deals-butler/src/engine/workflow/lib/host-operators.ts'
const WF_TEST = 'tests/engine/workflow-gate-core.contract.test.ts'
const LEDGER_IDENTITY = 'packages/dsh-deals-butler/src/engine/ledger/lib/entity-identity.ts'
const LEDGER_IDENTITY_TEST = 'tests/engine/contract-ledger-identity.contract.test.ts'
const LEDGER_TABLES = 'packages/dsh-deals-butler/src/engine/ledger/lib/tables.ts'
const LEDGER_TEST = 'tests/engine/ledger-evidence-invariants.contract.test.ts'
const SAFE_PATH = 'packages/dsh-deals-butler/src/engine/safe-path.ts'
const TOOLS_TOOLING = 'packages/dsh-deals-butler/src/tools/tooling.ts'
const TOOLS_TEST = 'tests/tools/read-boundary.tooling.test.ts'
const GUARD_POLICY = 'packages/dsh-deals-butler/src/engine/guard-policy.ts'
const GUARD_POLICY_TEST = 'tests/engine/guard-policy-mvp-plus.contract.test.ts'
const MCP_GUARD_TEST = 'tests/tools/mcp-readonly-guard.tooling.test.ts'
const CONN_HOOKS = 'packages/dsh-deals-butler/src/tools/connector-guard-hooks.ts'
const CONN_HOOKS_TEST = 'tests/tools/connector-live-guards.tooling.test.ts'
const CONN_ROUTES = 'packages/dsh-deals-butler/src/host/connector-routes.ts'
const CONN_ROUTES_TEST = 'tests/host/connector-runtime-and-routes.host.test.ts'

export const TEST_TEETH_MUTATIONS: readonly TestTeethMutation[] = [
  // Module 1: quote-core.ts (10 Round-3 boundary teeth)
  {
    id: 'person-days-max-equality',
    file: QUOTE_CORE,
    find: 'hundredths > maxHundredths',
    replace: 'hundredths >= maxHundredths',
    testFile: BOUNDARY_TEST,
  },
  {
    id: 'money-min-safe-equality',
    file: QUOTE_CORE,
    find: 'signed < -MAX_SAFE',
    replace: 'signed <= -MAX_SAFE',
    testFile: BOUNDARY_TEST,
  },
  {
    id: 'gte-predicate-equality',
    file: QUOTE_CORE,
    find: "predicate.op === 'gte'",
    replace: "predicate.op !== 'gte'",
    testFile: BOUNDARY_TEST,
  },
  {
    id: 'info-severity-equality',
    file: QUOTE_CORE,
    find: "rule.severity === 'info'",
    replace: "rule.severity === 'warn'",
    testFile: BOUNDARY_TEST,
  },
  {
    id: 'fixed-cents-max-equality',
    file: QUOTE_CORE,
    find: 'rec.fixedCents <= MAX_QUOTE_ADJUSTER_FIXED_CENTS',
    replace: 'rec.fixedCents < MAX_QUOTE_ADJUSTER_FIXED_CENTS',
    testFile: BOUNDARY_TEST,
  },
  {
    id: 'quote-gross-basis-equality',
    file: QUOTE_CORE,
    find: "} else if (adj.basis === 'quoteGross') {",
    replace: "} else if (adj.basis !== 'quoteGross') {",
    testFile: BOUNDARY_TEST,
  },
  {
    id: 'funding-alert-equality',
    file: QUOTE_CORE,
    find: 'if (input.fundingDays > rules.fundingDaysAlert) {\n    terms.push({',
    replace: 'if (input.fundingDays >= rules.fundingDaysAlert) {\n    terms.push({',
    testFile: BOUNDARY_TEST,
  },
  {
    id: 'floor-margin-equality',
    file: QUOTE_CORE,
    find: "if (costs.grossMarginBps === null || costs.grossMarginBps < BigInt(rules.floorMarginBps)) {\n    verdict = '不能接'",
    replace: "if (costs.grossMarginBps === null || costs.grossMarginBps <= BigInt(rules.floorMarginBps)) {\n    verdict = '不能接'",
    testFile: BOUNDARY_TEST,
  },
  {
    id: 'quarter-end-equality',
    file: QUOTE_CORE,
    find: 'endMonth === 3',
    replace: 'endMonth !== 3',
    testFile: BOUNDARY_TEST,
  },
  {
    id: 'gap-min-safe-equality',
    file: QUOTE_CORE,
    find: 'gapBig < -MAX_SAFE',
    replace: 'gapBig <= -MAX_SAFE',
    testFile: BOUNDARY_TEST,
  },
  // Module 2: deal-economics-core.ts (5 Round-4 teeth, Part D.1 #1-#5)
  {
    id: 'trade-floor-net-margin-equality',
    file: ECON_CORE,
    find: 'if (netMarginBps === null || netMarginBps < BigInt(base.floorNetMarginBps))',
    replace: 'if (netMarginBps === null || netMarginBps <= BigInt(base.floorNetMarginBps))',
    testFile: ECON_TEST,
  },
  {
    id: 'trade-cash-trap-alert-equality',
    file: ECON_CORE,
    find: 'cashTrapDays > cashTrapAlertDays',
    replace: 'cashTrapDays >= cashTrapAlertDays',
    testFile: ECON_TEST,
  },
  {
    id: 'saas-max-payback-equality',
    file: ECON_CORE,
    find: 'paybackTenths > BigInt(base.maxPaybackMonthsTenths)',
    replace: 'paybackTenths >= BigInt(base.maxPaybackMonthsTenths)',
    testFile: ECON_TEST,
  },
  {
    id: 'mfg-breakeven-qty-equality',
    file: ECON_CORE,
    find: 'qtyBig < breakEvenQty',
    replace: 'qtyBig <= breakEvenQty',
    testFile: ECON_TEST,
  },
  {
    id: 'composite-locked-cannot-accept',
    file: ECON_CORE,
    find: '|| lockedCannotAccept\n',
    replace: '\n',
    testFile: ECON_TEST,
  },
  // Module 3: host/index.ts (3 Round-4 teeth, Part D.1 #6-#8)
  {
    id: 'host-deals-preset-guard',
    file: HOST_INDEX,
    find: "if (typeof sessionHeader?.agentPreset === 'string' && sessionHeader.agentPreset !== 'deals')",
    replace: "if (false && typeof sessionHeader?.agentPreset === 'string' && sessionHeader.agentPreset !== 'deals')",
    testFile: HOST_TEST,
  },
  {
    id: 'host-evidence-unsupported-422',
    file: HOST_INDEX,
    find: "fastResult.code === 'EVIDENCE_KIND_UNSUPPORTED' ? 422 : 404",
    replace: "fastResult.code === 'EVIDENCE_KIND_UNSUPPORTED' ? 404 : 404",
    testFile: HOST_TEST,
  },
  {
    id: 'host-origin-required-csrf',
    file: HOST_INDEX,
    find: "if (!origin) {\n    return { ok: false, status: 403, code: 'ORIGIN_REQUIRED'",
    replace: "if (false && !origin) {\n    return { ok: false, status: 403, code: 'ORIGIN_REQUIRED'",
    testFile: HOST_TEST,
  },
  // Module 4: workflow/lib/{gates,host-operators}.ts (3 Round-4 teeth, Part D.1 #9-#11)
  {
    id: 'workflow-claim-status-enum',
    file: WF_GATES,
    find: 'if (stepOutput.claimStatus !== undefined\n',
    replace: 'if (false && stepOutput.claimStatus !== undefined\n',
    testFile: WF_TEST,
  },
  {
    id: 'workflow-escalate-no-retry',
    file: WF_GATES,
    find: "if (shouldRetry && nonRetryAction !== 'block' && nonRetryAction !== 'escalate-boss')",
    replace: "if (shouldRetry && nonRetryAction !== 'block')",
    testFile: WF_TEST,
  },
  {
    id: 'workflow-secondary-downgraded-guard',
    file: WF_HOST_OPS,
    find: 'const passedFlag = secOut?.[rule.flagKey] === true && !downgraded',
    replace: 'const passedFlag = secOut?.[rule.flagKey] === true',
    testFile: WF_TEST,
  },
  // Module 5: ledger/ + safe-path.ts (3 Round-4 teeth, Part D.1 #12-#14)
  {
    id: 'ledger-unknown-opportunity-id',
    file: LEDGER_IDENTITY,
    find: 'return byId.has(quote.opportunityId) ? quote.opportunityId : null',
    replace: 'return quote.opportunityId',
    testFile: LEDGER_IDENTITY_TEST,
  },
  {
    id: 'ledger-foreign-currency-guard',
    file: LEDGER_TABLES,
    find: "        || alertCode === 'FOREIGN_CURRENCY_UNSUPPORTED')",
    replace: '        )',
    testFile: LEDGER_TEST,
  },
  {
    id: 'safe-path-async-dangling-symlink',
    file: SAFE_PATH,
    find: 'if ((await lstat(current)).isSymbolicLink())',
    replace: 'if (false && (await lstat(current)).isSymbolicLink())',
    testFile: LEDGER_TEST,
  },
  // Module 6: tools/tooling.ts (1 Round-4 tooth, Part D.1 #15 — real reachable subagent glob subdir guard)
  {
    id: 'tools-subagent-glob-escape',
    file: TOOLS_TOOLING,
    find: "if (typeof rec?.pattern === 'string' && (rec.pattern.includes('/') || rec.pattern.includes('\\\\')))",
    replace: "if (false && typeof rec?.pattern === 'string' && (rec.pattern.includes('/') || rec.pattern.includes('\\\\')))",
    testFile: TOOLS_TEST,
  },
  // Modules 7-9: connector security & rollback invariants (4 teeth)
  {
    id: 'guard-policy-session-fail-closed',
    file: GUARD_POLICY,
    find: "  // Direct MCP tool call: monotonic write-verb deny + anti-rug-pull hash + quarantine + session scope.\n  if (name.startsWith('mcp__')) {\n    if (runtimeCtx?.sessionScopeFailClosed === true) {",
    replace: "  // Direct MCP tool call: monotonic write-verb deny + anti-rug-pull hash + quarantine + session scope.\n  if (name.startsWith('mcp__')) {\n    if (false && runtimeCtx?.sessionScopeFailClosed === true) {",
    testFile: GUARD_POLICY_TEST,
  },
  {
    id: 'guard-policy-write-verb-deny',
    file: GUARD_POLICY,
    find: '    if (!parsedMcp || isWriteVerbToolName(parsedMcp[2]) || !isProvablyReadOnlyToolName(name)) {',
    replace: '    if (!parsedMcp) {',
    testFile: MCP_GUARD_TEST,
  },
  {
    id: 'guard-policy-positive-read-only-proof',
    file: GUARD_POLICY,
    find: '    if (!parsedMcp || isWriteVerbToolName(parsedMcp[2]) || !isProvablyReadOnlyToolName(name)) {',
    replace: '    if (!parsedMcp || isWriteVerbToolName(parsedMcp[2])) {',
    testFile: 'tests/tools/guard-boundary-matrix.tooling.test.ts',
  },
  {
    id: 'connector-hooks-corrupt-fail-closed',
    file: CONN_HOOKS,
    find: "    if (code === 'ENOENT') return { kind: 'ok', excluded: [] }",
    replace: "    if (true || code === 'ENOENT') return { kind: 'ok', excluded: [] }",
    testFile: CONN_HOOKS_TEST,
  },
  {
    id: 'connector-routes-commit-throw-rollback',
    file: CONN_ROUTES,
    find: '    } catch (error) {\n      await rollbackCommittedBundle(dataDir)\n      throw error\n    }',
    replace: '    } catch (error) {\n      throw error\n    }',
    testFile: CONN_ROUTES_TEST,
  },
  // Module 10: B2-0 OAuth credential key, conflict header, *:cli shadow, and CLI bridge guards (4 teeth)
  {
    id: 'oauth-key-injective-digest',
    file: 'packages/dsh-deals-butler/src/engine/connectors/lib/server-validation.ts',
    find: 'const digest = sha256Hex(serverName).slice(0, 8)',
    replace: "const digest = '00000000'",
    testFile: 'tests/engine/connector-oauth-contract.contract.test.ts',
  },
  {
    id: 'oauth-conflict-header-reject',
    file: 'packages/dsh-deals-butler/src/engine/connectors/lib/server-validation.ts',
    find: 'if (headerName !== undefined) {',
    replace: 'if (false && headerName !== undefined) {',
    testFile: 'tests/engine/connector-oauth-contract.contract.test.ts',
  },
  {
    id: 'cli-context-scope-shadow',
    file: TOOLS_TOOLING,
    find: "if (!ctxName.endsWith(':cli') || tracked.shadowedCliContexts.has(ctxName)) continue",
    replace: "if (true || !ctxName.endsWith(':cli') || tracked.shadowedCliContexts.has(ctxName)) continue",
    testFile: 'tests/tools/connector-cli-context-shadow.tooling.test.ts',
  },
  {
    id: 'cli-bridge-leading-dash',
    file: 'tools/mock-mcp/lib/cli-bridge-runtime.ts',
    find: "if (trimmed.startsWith('-')) {",
    replace: "if (false && trimmed.startsWith('-')) {",
    testFile: 'tests/tools/mock-mcp-oauth-and-cli.tooling.test.ts',
  },
  {
    id: 'oauth-discovery-issuer-mismatch',
    file: 'packages/dsh-deals-butler/src/host/connector-runtime.ts',
    find: 'if (!issuerMatches) {',
    replace: 'if (false && !issuerMatches) {',
    testFile: 'tests/host/connector-oauth-and-adopt.host.test.ts',
  },
  {
    id: 'oauth-client-id-secret-block',
    file: 'packages/dsh-deals-butler/src/client/connector-oauth-flow.ts',
    find: 'if ((clientId && detectPlaintextSecret(clientId)) || (scope && detectPlaintextSecret(scope))) {',
    replace: 'if (false && ((clientId && detectPlaintextSecret(clientId)) || (scope && detectPlaintextSecret(scope)))) {',
    testFile: 'tests/client/connector-oauth-flow.client.test.ts',
  },
  {
    id: 'ai-concierge-default-deny',
    file: 'packages/dsh-deals-butler/src/engine/guard-policy.ts',
    find: 'return !AI_CONCIERGE_ALLOW_SET.has(name)',
    replace: 'return false && !AI_CONCIERGE_ALLOW_SET.has(name)',
    testFile: 'tests/tools/connector-remote-schedule-anti-injection.tooling.test.ts',
  },
  {
    id: 'ipv6-mapped-loopback-ssrf',
    file: 'packages/dsh-deals-butler/src/engine/remote-cache-core.ts',
    find: 'if (mapped !== null && mapped[0] === 127) return true',
    replace: 'if (false && mapped !== null && mapped[0] === 127) return true',
    testFile: 'tests/host/connector-oauth-and-adopt.host.test.ts',
  },
  {
    id: 'delegated-subagent-forbidden-tools',
    file: 'packages/dsh-deals-butler/src/engine/guard-policy.ts',
    find: 'if (DELEGATED_SUBAGENT_FORBIDDEN_TOOLS.has(name)) {',
    replace: 'if (false && DELEGATED_SUBAGENT_FORBIDDEN_TOOLS.has(name)) {',
    testFile: 'tests/tools/connector-remote-schedule-anti-injection.tooling.test.ts',
  },
]

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))

/** Fail-closed substring mutation: zero or multiple matches is an error, not a skip. */
export function mutateSource(source: string, mutation: TestTeethMutation): string {
  const matches = source.split(mutation.find).length - 1
  if (matches !== 1) {
    throw new Error(`test-teeth: mutation ${mutation.id} needs exactly one source match, found ${matches}`)
  }
  const mutated = source.replace(mutation.find, mutation.replace)
  if (mutated === source) throw new Error(`test-teeth: mutation ${mutation.id} did not change the source`)
  return mutated
}

function cleanChildEnv(): NodeJS.ProcessEnv {
  const { NODE_TEST_CONTEXT: _omit, ...env } = process.env
  return env
}

function runNodeTest(root: string, testFile: string) {
  return spawnSync(process.execPath, ['--test', testFile], {
    cwd: root,
    env: cleanChildEnv(),
    encoding: 'utf8',
    timeout: 30_000,
  })
}

function runNodeTestAsync(root: string, testFile: string, timeoutMs = 30_000): Promise<TestTeethRunResult> {
  return new Promise((resolvePromise) => {
    let stdout = ''
    let stderr = ''
    let timedOut = false
    let killTimer: ReturnType<typeof setTimeout> | undefined
    const child = spawn(process.execPath, ['--test', testFile], {
      cwd: root,
      env: cleanChildEnv(),
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGTERM')
      killTimer = setTimeout(() => { child.kill('SIGKILL') }, 2_000)
      killTimer.unref()
    }, timeoutMs)
    const cleanup = () => {
      clearTimeout(timer)
      if (killTimer !== undefined) clearTimeout(killTimer)
    }
    child.stdout?.on('data', (chunk: Buffer) => { stdout += chunk.toString('utf8') })
    child.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString('utf8') })
    child.once('error', (error) => {
      cleanup()
      resolvePromise({ status: null, signal: null, stdout, stderr: `${stderr}\n${error.message}` })
    })
    child.once('close', (code, signal) => {
      cleanup()
      resolvePromise({
        status: timedOut ? null : code,
        signal: timedOut ? (signal ?? 'SIGTERM') : signal,
        stdout,
        stderr,
      })
    })
  })
}

function formatBaselineFailure(testFile: string, result: TestTeethRunResult): string {
  const detail = `${result.stderr ?? ''}\n${result.stdout ?? ''}`.split('\n').map((l) => l.trim()).find((l) => l !== '') ?? ''
  return `test-teeth: baseline test run failed for ${testFile} (status ${String(result.status)}, signal ${String(result.signal)}${detail ? `; ${detail.slice(0, 120)}` : ''})`
}

function recordVerdict(
  id: string,
  result: TestTeethRunResult,
  killed: string[],
  survived: string[],
  errors: string[],
): void {
  const verdict = classifyTestResult(result)
  if (verdict.kind === 'killed') killed.push(id)
  else if (verdict.kind === 'survived') survived.push(id)
  else errors.push(`test-teeth: ${id} ${verdict.error ?? 'ended without a pass/fail verdict'}`)
}

function restoreSource(target: string, id: string, original: string, errors: string[]): void {
  writeFileSync(target, original)
  if (readFileSync(target, 'utf8') !== original) errors.push(`test-teeth: ${id} source was not restored`)
}

function executeSingleMutationSync(
  root: string,
  mutation: TestTeethMutation,
  runTest: (root: string, testFile: string) => TestTeethRunResult,
  killed: string[],
  survived: string[],
  errors: string[],
): void {
  const target = resolve(root, mutation.file)
  if (!existsSync(target)) {
    errors.push(`test-teeth: missing source file ${mutation.file}`)
    return
  }
  const original = readFileSync(target, 'utf8')
  try {
    writeFileSync(target, mutateSource(original, mutation))
    recordVerdict(mutation.id, runTest(root, mutation.testFile), killed, survived, errors)
  } catch (error) {
    errors.push(`${mutation.id}: ${error instanceof Error ? error.message : String(error)}`)
  } finally {
    restoreSource(target, mutation.id, original, errors)
  }
}

async function executeSingleMutation(
  root: string,
  mutation: TestTeethMutation,
  runTest: (root: string, testFile: string) => Promise<TestTeethRunResult>,
  killed: string[],
  survived: string[],
  errors: string[],
): Promise<void> {
  const target = resolve(root, mutation.file)
  if (!existsSync(target)) {
    errors.push(`test-teeth: missing source file ${mutation.file}`)
    return
  }
  const original = readFileSync(target, 'utf8')
  try {
    writeFileSync(target, mutateSource(original, mutation))
    recordVerdict(mutation.id, await runTest(root, mutation.testFile), killed, survived, errors)
  } catch (error) {
    errors.push(`${mutation.id}: ${error instanceof Error ? error.message : String(error)}`)
  } finally {
    restoreSource(target, mutation.id, original, errors)
  }
}

export interface TeethOutcome {
  readonly killed: readonly string[]
  readonly survived: readonly string[]
  readonly errors: readonly string[]
}

export interface ParallelTeethOptions {
  readonly workers?: number
  readonly runTest?: (root: string, testFile: string) => Promise<TestTeethRunResult>
}

/**
 * Run the baseline (must be green) and then each mutation against its boundary
 * test in `root`, restoring the source after every attempt.
 */
export function runTestTeeth(
  root: string = ROOT,
  mutations: readonly TestTeethMutation[] = TEST_TEETH_MUTATIONS,
  runTest: (root: string, testFile: string) => TestTeethRunResult = runNodeTest,
): TeethOutcome {
  const killed: string[] = []
  const survived: string[] = []
  const errors: string[] = []
  if (mutations.length === 0) errors.push('test-teeth: mutation manifest is empty')

  for (const testFile of new Set(mutations.map((mutation) => mutation.testFile))) {
    if (!existsSync(resolve(root, testFile))) {
      errors.push(`test-teeth: missing test file ${testFile}`)
      continue
    }
    const baseline = runTest(root, testFile)
    if (baseline.status !== 0) errors.push(formatBaselineFailure(testFile, baseline))
  }
  if (errors.length > 0) return { killed, survived, errors }

  for (const mutation of mutations) {
    executeSingleMutationSync(root, mutation, runTest, killed, survived, errors)
  }
  return { killed, survived, errors }
}

/**
 * Concurrent scratch-isolated runner: validates every unique baseline test once
 * inside a single base snapshot, then runs mutations across isolated per-worker
 * CoW clones so concurrent workers can never cross-contaminate source files.
 */
export async function runTestTeethParallel(
  sourceRoot: string = ROOT,
  mutations: readonly TestTeethMutation[] = TEST_TEETH_MUTATIONS,
  options: ParallelTeethOptions = {},
): Promise<TeethOutcome> {
  const killed: string[] = []
  const survived: string[] = []
  const errors: string[] = []
  if (mutations.length === 0) return { killed, survived, errors: ['test-teeth: mutation manifest is empty'] }

  const runTest = options.runTest ?? runNodeTestAsync
  const workerCap = options.workers !== undefined && Number.isInteger(options.workers) && options.workers >= 1
    ? options.workers
    : testWorkerBudget()
  const scratch = mkdtempSync(join(tmpdir(), 'deals-test-teeth-'))
  const baseCopy = join(scratch, 'base')
  try {
    cpSync(sourceRoot, baseCopy, { recursive: true, filter: (src) => copyFilterFrom(sourceRoot, src) })

    const uniqueTests = [...new Set(mutations.map((mutation) => mutation.testFile))]
    for (const testFile of uniqueTests) {
      if (!existsSync(resolve(baseCopy, testFile))) {
        errors.push(`test-teeth: missing test file ${testFile}`)
      }
    }
    if (errors.length === 0) {
      const baselineWorkers = Math.min(workerCap, uniqueTests.length)
      let testCursor = 0
      await Promise.all(Array.from({ length: baselineWorkers }, async () => {
        while (true) {
          const idx = testCursor
          testCursor += 1
          if (idx >= uniqueTests.length) return
          const testFile = uniqueTests[idx]!
          const baseline = await runTest(baseCopy, testFile)
          if (baseline.status !== 0) {
            errors.push(formatBaselineFailure(testFile, baseline))
          }
        }
      }))
    }
    if (errors.length > 0) return { killed, survived, errors }

    // Dispatch heaviest test suites first so the tail finishes early.
    const queue = [...mutations].sort((a, b) => {
      const weight = (t: string) => (t === HOST_TEST ? 3 : t === WF_TEST || t === BOUNDARY_TEST ? 2 : 1)
      return weight(b.testFile) - weight(a.testFile)
    })
    const workerCount = Math.min(workerCap, queue.length)
    let cursor = 0
    await Promise.all(Array.from({ length: workerCount }, async (_, workerIdx) => {
      const workerRoot = join(scratch, `worker-${workerIdx}`)
      cpSync(baseCopy, workerRoot, { recursive: true, mode: fsConstants.COPYFILE_FICLONE })
      while (true) {
        const idx = cursor
        cursor += 1
        if (idx >= queue.length) return
        await executeSingleMutation(workerRoot, queue[idx]!, runTest, killed, survived, errors)
      }
    }))
    // Preserve deterministic manifest ordering in reported lists.
    const order = new Map(mutations.map((m, i) => [m.id, i] as const))
    killed.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
    survived.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
    return { killed, survived, errors }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

function copyFilterFrom(root: string, source: string): boolean {
  const relativePath = relative(root, source).split(sep).join('/')
  if (relativePath === '') return true
  return !/(^|\/)(?:\.git|node_modules|\.pnpm-store|runtime|_dist|dist|coverage|\.cache|\.vite)(\/|$)/.test(relativePath)
}

const invokedAsScript = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedAsScript) {
  applyProcessNice()
  const startedAt = Date.now()
  const outcome = await runTestTeethParallel(ROOT, TEST_TEETH_MUTATIONS)
  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2)
  if (outcome.errors.length > 0) {
    for (const message of outcome.errors) console.error(`✗ ${message}`)
  }
  if (outcome.survived.length > 0) {
    console.error(`✗ test-teeth: ${outcome.survived.length} mutation(s) survived: ${outcome.survived.join(', ')}`)
  }
  const failed = outcome.errors.length > 0 || outcome.survived.length > 0 || outcome.killed.length !== TEST_TEETH_MUTATIONS.length
  if (failed) {
    console.error(`test-teeth: failed — killed ${outcome.killed.length}/${TEST_TEETH_MUTATIONS.length} in ${elapsedSec}s`)
    process.exitCode = 1
  } else {
    console.log(`test-teeth: ok — ${outcome.killed.length}/${TEST_TEETH_MUTATIONS.length} mutation(s) killed in ${elapsedSec}s`)
    const summaryPath = process.env.DEALS_TEST_TEETH_SUMMARY_PATH
    if (summaryPath) {
      writeFileSync(summaryPath, `${JSON.stringify({
        killed: outcome.killed.length,
        total: TEST_TEETH_MUTATIONS.length,
        durationMs: Date.now() - startedAt,
        exit: 0,
      })}\n`)
    }
  }
}
