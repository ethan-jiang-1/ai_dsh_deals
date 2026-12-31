#!/usr/bin/env node
/**
 * Single producer for `docs/verification/current-verification.json`.
 *
 * The old `pnpm check:full` was a shell chain and left the success record to a
 * human JSON edit. Successful runs now collect the test/gate progress files
 * written by the real runners and emit a schema-3 provenance receipt only
 * after every step exits 0. A failed or partial run leaves the previous
 * record untouched.
 */
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { VERIFY_RULE_IDS } from '../../checks/verify.ts'
import {
  CHECK_FULL_RUNNER,
  CHECK_FULL_STEP_IDS,
  collectVerificationCounts,
  computeVerificationSourceDigest,
  countActiveVerificationBugs,
  countVerificationTestFiles,
  verifyCurrentVerification,
} from '../../checks/rules/verification-current.ts'
import { resolveInstalledDshPackageDir } from '../harness/dsh-install.ts'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const RECORD_PATH = join(ROOT, 'docs', 'verification', 'current-verification.json')
const PNPM = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'

type StepId = (typeof CHECK_FULL_STEP_IDS)[number]

interface StepResult {
  readonly id: StepId
  readonly exit: number
  readonly durationMs: number
}

interface TestSummary {
  readonly total: number
  readonly passed: number
  readonly failed: number
  readonly xfail: number
}

interface GateNegativeSummary {
  readonly passed: number
}

interface TestTeethSummary {
  readonly killed: number
  readonly total: number
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function readSummary<T>(path: string, label: string): T {
  if (!existsSync(path)) throw new Error(`check:full: ${label} 未写出机器摘要（${path}）`)
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'))
  if (!isPlainRecord(parsed)) throw new Error(`check:full: ${label} 摘要不是对象`)
  return parsed as T
}

function requireCount(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`check:full: ${label} 必须是非负安全整数（拒绝缺失或非法值）`)
  }
  return value
}

function readDshVersion(): string {
  const packageDir = resolveInstalledDshPackageDir()
  if (packageDir !== null) {
    try {
      const parsed: unknown = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'))
      if (isPlainRecord(parsed) && typeof parsed.version === 'string' && parsed.version.trim() !== '') {
        return parsed.version
      }
    } catch {
      // Fall through to the explicit unknown marker; the record schema rejects an empty value.
    }
  }
  return 'unknown'
}

function runStep(id: StepId, executable: string, args: readonly string[], env: NodeJS.ProcessEnv): Promise<StepResult> {
  const started = performance.now()
  return new Promise((resolveStep) => {
    // Node cannot invoke a `.cmd` shim directly on Windows; let cmd.exe carry
    // the pnpm steps there while keeping the POSIX path shell-free.
    const child = spawn(executable, [...args], {
      cwd: ROOT,
      env,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    })
    child.on('error', (error) => {
      console.error(`check:full: ${id} spawn failed: ${error.message}`)
      resolveStep({ id, exit: 1, durationMs: Math.round(performance.now() - started) })
    })
    child.on('close', (code, signal) => {
      if (signal !== null) console.error(`check:full: ${id} terminated by ${signal}`)
      resolveStep({
        id,
        exit: signal !== null ? 1 : (code ?? 1),
        durationMs: Math.round(performance.now() - started),
      })
    })
  })
}

async function main(): Promise<void> {
  const scratch = mkdtempSync(join(tmpdir(), 'deals-check-full-'))
  const testSummaryPath = join(scratch, 'tests.json')
  const gateSummaryPath = join(scratch, 'gate-negative.json')
  const teethSummaryPath = join(scratch, 'test-teeth.json')
  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    DEALS_TEST_SUMMARY_PATH: testSummaryPath,
    DEALS_GATE_NEGATIVE_SUMMARY_PATH: gateSummaryPath,
    DEALS_TEST_TEETH_SUMMARY_PATH: teethSummaryPath,
    // `npm pack` in dist-smoke must not depend on a shared ~/.npm cache that
    // can be root-owned or corrupt in a developer sandbox. This cache lives
    // inside the per-run scratch directory and is removed with it.
    npm_config_cache: join(scratch, 'npm-cache'),
  }
  const startedAt = new Date()
  try {
    const verifyOnly = VERIFY_RULE_IDS.filter((id) => id !== 'verification-current').join(',')
    const runs: ReadonlyArray<{ readonly id: StepId; readonly executable: string; readonly args: readonly string[] }> = [
      { id: 'typecheck', executable: PNPM, args: ['typecheck'] },
      { id: 'build', executable: PNPM, args: ['build'] },
      { id: 'tests', executable: PNPM, args: ['test:nobuild'] },
      { id: 'verify', executable: process.execPath, args: ['checks/verify.ts', `--only=${verifyOnly}`] },
      { id: 'gate-negative', executable: PNPM, args: ['gate:negative'] },
      { id: 'test-teeth', executable: PNPM, args: ['test:teeth'] },
      { id: 'runtime', executable: PNPM, args: ['check:runtime:nobuild'] },
      { id: 'build-dist', executable: PNPM, args: ['build:dist:nobuild'] },
      { id: 'dist-smoke', executable: process.execPath, args: ['probes/dsh/dist-smoke.ts'] },
    ]
    if (runs.map((step) => step.id).join(',') !== CHECK_FULL_STEP_IDS.join(',')) {
      throw new Error('check:full: step list drifted from checks/rules/verification-current.ts')
    }

    const results: StepResult[] = []
    for (const step of runs) {
      console.log(`\n[check:full] ${step.id}`)
      const result = await runStep(step.id, step.executable, step.args, childEnv)
      results.push(result)
      if (result.exit !== 0) {
        console.error(`check:full: FAILED at ${step.id} (exit ${result.exit}); current-verification.json 未改动`)
        process.exitCode = 1
        return
      }
    }

    const testSummary = readSummary<TestSummary>(testSummaryPath, 'tests')
    const gateSummary = readSummary<GateNegativeSummary>(gateSummaryPath, 'gate-negative')
    const teethSummary = readSummary<TestTeethSummary>(teethSummaryPath, 'test-teeth')
    const totalTests = requireCount(testSummary.total, 'tests.total')
    const passedTests = requireCount(testSummary.passed, 'tests.passed')
    const failedTests = requireCount(testSummary.failed, 'tests.failed')
    const xfailTests = requireCount(testSummary.xfail, 'tests.xfail')
    const gateNegative = requireCount(gateSummary.passed, 'gateNegative.passed')
    const testTeeth = requireCount(teethSummary.total, 'testTeeth.total')
    const killedMutations = requireCount(teethSummary.killed, 'testTeeth.killed')
    if (totalTests !== passedTests + failedTests) {
      throw new Error(`check:full: test summary is inconsistent (total=${totalTests}, pass=${passedTests}, fail=${failedTests})`)
    }
    if (failedTests !== 0 || gateNegative < 1 || testTeeth < 1 || killedMutations !== testTeeth) {
      throw new Error('check:full: success step summaries contain failing or empty counts')
    }

    const verificationCounts = collectVerificationCounts(ROOT)
    const activeBugs = countActiveVerificationBugs(ROOT)
    const testFiles = countVerificationTestFiles(ROOT)
    const counts = {
      tests: totalTests,
      pass: passedTests,
      fail: failedTests,
      xfail: xfailTests,
      bugs: verificationCounts.bugs,
      activeBugs,
      notes: verificationCounts.notes,
      issues: verificationCounts.issues,
      methods: verificationCounts.methods,
      contractRows: verificationCounts.contractRows,
      gateNegative,
      testTeeth,
      testFiles,
    }
    const completedAt = new Date()
    const record: Record<string, unknown> = {
      schema: 3,
      verifiedAt: completedAt.toISOString().slice(0, 10),
      command: 'pnpm check:full',
      exit: 0,
      dsh: readDshVersion(),
      node: process.version,
      sourceDigest: computeVerificationSourceDigest(ROOT),
      provenance: {
        runner: CHECK_FULL_RUNNER,
        runId: randomUUID(),
        startedAt: startedAt.toISOString(),
        completedAt: completedAt.toISOString(),
        steps: results,
      },
      counts,
    }
    const previous = existsSync(RECORD_PATH) ? readFileSync(RECORD_PATH, 'utf8') : null
    const candidatePath = `${RECORD_PATH}.${process.pid}.tmp`
    writeFileSync(candidatePath, `${JSON.stringify(record, null, 2)}\n`)
    renameSync(candidatePath, RECORD_PATH)
    const checked = verifyCurrentVerification(ROOT, verificationCounts)
    if (checked.problems.length > 0) {
      if (previous !== null) writeFileSync(RECORD_PATH, previous)
      else rmSync(RECORD_PATH, { force: true })
      for (const problem of checked.problems) console.error(`✗ ${problem}`)
      throw new Error('check:full: 写入后的 verification-current 不通过，已恢复旧记录')
    }
    console.log(`check:full: ok — ${totalTests}/${totalTests} tests, gate-negative ${gateNegative}, test-teeth ${testTeeth}/${testTeeth}; current-verification.json written`)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

const invokedAsScript = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedAsScript) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.stack ?? error.message : String(error))
    process.exitCode = 1
  })
}
