#!/usr/bin/env node
/**
 * Test-teeth canary: mutate one comparison in product source, run the boundary
 * behaviour test that guards it, and require the test to turn red.
 *
 * `gate-negative` proves the gates bite. This proves the tests bite at the
 * ten equalities Round 3 found blind (see the research note). Every mutation
 * must match exactly one source substring; a missing/surviving mutation is a
 * failure, never a skip. The CLI works on a scratch copy; the test-runner
 * baseline must be green before any mutation is tried, and the source is
 * restored in `finally` after each run.
 */
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyProcessNice } from '../tools/test/cpu-budget.ts'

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

export const TEST_TEETH_MUTATIONS: readonly TestTeethMutation[] = [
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

export interface TeethOutcome {
  readonly killed: readonly string[]
  readonly survived: readonly string[]
  readonly errors: readonly string[]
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
    if (baseline.status !== 0) errors.push(`test-teeth: baseline test run failed for ${testFile}`)
  }
  if (errors.length > 0) return { killed, survived, errors }

  for (const mutation of mutations) {
    const target = resolve(root, mutation.file)
    if (!existsSync(target)) {
      errors.push(`test-teeth: missing source file ${mutation.file}`)
      continue
    }
    const original = readFileSync(target, 'utf8')
    try {
      writeFileSync(target, mutateSource(original, mutation))
      const result = runTest(root, mutation.testFile)
      const verdict = classifyTestResult(result)
      if (verdict.kind === 'killed') killed.push(mutation.id)
      else if (verdict.kind === 'survived') survived.push(mutation.id)
      else errors.push(`test-teeth: ${mutation.id} ${verdict.error ?? 'ended without a pass/fail verdict'}`)
    } catch (error) {
      errors.push(`${mutation.id}: ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      writeFileSync(target, original)
      if (readFileSync(target, 'utf8') !== original) errors.push(`test-teeth: ${mutation.id} source was not restored`)
    }
  }
  return { killed, survived, errors }
}

function copyFilter(source: string): boolean {
  const relativePath = relative(ROOT, source).split(sep).join('/')
  if (relativePath === '') return true
  return !/(^|\/)(?:\.git|node_modules|\.pnpm-store|runtime|_dist|dist|coverage|\.cache|\.vite)(\/|$)/.test(relativePath)
}

const invokedAsScript = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedAsScript) {
  applyProcessNice()
  const scratch = mkdtempSync(join(tmpdir(), 'deals-test-teeth-'))
  const copy = join(scratch, 'repo')
  let outcome: TeethOutcome
  try {
    cpSync(ROOT, copy, { recursive: true, filter: copyFilter })
    outcome = runTestTeeth(copy)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
  if (outcome.errors.length > 0) {
    for (const message of outcome.errors) console.error(`✗ ${message}`)
  }
  if (outcome.survived.length > 0) {
    console.error(`✗ test-teeth: ${outcome.survived.length} mutation(s) survived: ${outcome.survived.join(', ')}`)
  }
  const failed = outcome.errors.length > 0 || outcome.survived.length > 0 || outcome.killed.length !== TEST_TEETH_MUTATIONS.length
  if (failed) {
    console.error(`test-teeth: failed — killed ${outcome.killed.length}/${TEST_TEETH_MUTATIONS.length}`)
    process.exitCode = 1
  } else {
    console.log(`test-teeth: ok — ${outcome.killed.length}/${TEST_TEETH_MUTATIONS.length} mutation(s) killed`)
  }
}
