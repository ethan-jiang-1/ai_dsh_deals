#!/usr/bin/env node
/**
 * Budget-enforcing `node:test` runner for Test & Performance Architecture 3.0.
 *
 * Runs the standard `spec` reporter to stdout and attaches
 * `tools/test/telemetry-reporter.ts` to capture exact per-test durations and
 * XFAIL counts. Fails loud if wall-clock time or any single test exceeds its
 * budget, so suite growth can never silently drift past its health envelope.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { applyProcessNice, hasExplicitConcurrencyFlag, testWorkerBudget } from './cpu-budget.ts'
import { compileCacheEnv } from './compile-cache.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const REPORTER_URL = pathToFileURL(join(REPO_ROOT, 'tools', 'test', 'telemetry-reporter.ts')).href

function readBudget(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw.trim() === '') return fallback
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} 必须是正数毫秒，收到长度 ${raw.length} 的非法值`)
  }
  return value
}

function main() {
  const rawArgs = process.argv.slice(2)
  const rawMode = rawArgs[0] === '--raw'
  const userArgs = rawMode ? rawArgs.slice(1) : rawArgs
  const targets = userArgs.length > 0 ? userArgs : ['tests/**/*.test.ts']

  const niceResult = applyProcessNice()
  const maxWorkers = testWorkerBudget()
  const explicitConcurrency = hasExplicitConcurrencyFlag(userArgs)
  const concurrencyArgs = explicitConcurrency ? [] : [`--test-concurrency=${maxWorkers}`]
  const testEnv: NodeJS.ProcessEnv = { ...process.env, ...compileCacheEnv() }

  if (rawMode) {
    const result = spawnSync(
      process.execPath,
      ['--test', ...concurrencyArgs, ...targets],
      { cwd: REPO_ROOT, env: testEnv, stdio: 'inherit' },
    )
    process.exitCode = result.signal !== null ? 1 : (result.status ?? 1)
    return
  }

  const wallBudgetMs = readBudget('DEALS_TEST_WALL_BUDGET_MS', 120_000)
  const singleBudgetMs = readBudget('DEALS_TEST_SINGLE_BUDGET_MS', 25_000)
  const slowWarnMs = readBudget('DEALS_TEST_SLOW_WARN_MS', 1_500)

  const concurrencyLabel = explicitConcurrency ? 'explicit' : String(maxWorkers)
  const niceLabel = niceResult.reason === 'disabled'
    ? 'off'
    : niceResult.after !== null
      ? String(niceResult.after)
      : 'unsupported'
  console.log(
    `test: node:test concurrency=${concurrencyLabel} (availableParallelism=${availableParallelism()}; nice=${niceLabel}; DEALS_TEST_WORKERS/DEALS_TEST_NICE override)`,
  )

  const scratch = mkdtempSync(join(tmpdir(), 'deals-test-telemetry-'))
  const telemetryPath = join(scratch, 'telemetry.json')

  let exitCode = 1
  let signal: NodeJS.Signals | null = null
  let wallMs = 0
  let telemetry: {
    total: number
    passed: number
    failed: number
    skipped?: number
    todo?: number
    cancelled?: number
    xfailCount: number
    durationMs: number
    hollowFiles?: string[]
    slowest: Array<{ name: string; file: string; durationMs: number; status: string }>
  } | null = null

  try {
    const start = performance.now()
    const result = spawnSync(
      process.execPath,
      [
        '--test',
        ...concurrencyArgs,
        '--test-reporter=spec',
        '--test-reporter-destination=stdout',
        `--test-reporter=${REPORTER_URL}`,
        `--test-reporter-destination=${telemetryPath}`,
        ...targets,
      ],
      { cwd: REPO_ROOT, env: testEnv, stdio: 'inherit' },
    )
    wallMs = Math.round(performance.now() - start)
    signal = result.signal ?? null
    exitCode = signal !== null ? 1 : (result.status ?? 1)

    if (existsSync(telemetryPath)) {
      const raw = readFileSync(telemetryPath, 'utf8').trim()
      if (raw !== '') {
        const lines = raw.split('\n').filter(Boolean)
        telemetry = JSON.parse(lines.at(-1)!)
      }
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }

  if (signal !== null) {
    console.error(`health: test subprocess terminated by signal ${signal}`)
  }

  if (telemetry === null) {
    console.error('health: telemetry reporter did not emit summary JSON')
    process.exitCode = exitCode === 0 ? 1 : exitCode
    return
  }

  const slowestItem = telemetry.slowest[0]
  const slowName = slowestItem ? slowestItem.name.slice(0, 60) : 'none'
  const slowMs = slowestItem ? Math.round(slowestItem.durationMs) : 0
  const wallSec = (wallMs / 1000).toFixed(2)
  const budgetSec = (wallBudgetMs / 1000).toFixed(1)

  const skipped = Number(telemetry.skipped ?? 0)
  const todo = Number(telemetry.todo ?? 0)
  const cancelled = Number(telemetry.cancelled ?? 0)
  const nonPassParts: string[] = []
  if (skipped > 0) nonPassParts.push(`skipped ${skipped}`)
  if (todo > 0) nonPassParts.push(`todo ${todo}`)
  if (cancelled > 0) nonPassParts.push(`cancelled ${cancelled}`)
  const nonPassSuffix = nonPassParts.length > 0 ? ` | ${nonPassParts.join(', ')}` : ''

  console.log(
    `health: tests ${telemetry.passed}/${telemetry.total} (${wallSec}s / budget ${budgetSec}s, slowest: ${slowName} ${slowMs}ms) | xfail ${telemetry.xfailCount}${nonPassSuffix}`,
  )

  const warnList = telemetry.slowest.filter((item) => item.durationMs > slowWarnMs)
  if (warnList.length > 0) {
    console.log(`health: slow tests (>${slowWarnMs}ms):`)
    for (const item of warnList) {
      const rel = item.file ? relative(REPO_ROOT, item.file) : ''
      console.log(`  - ${Math.round(item.durationMs)}ms ${item.name}${rel ? ` (${rel})` : ''}`)
    }
  }

  const allowSkipped = process.env.DEALS_ALLOW_SKIPPED === '1'
  const budgetErrors: string[] = []
  if (telemetry.total === 0) {
    budgetErrors.push(`matched 0 tests for targets: ${targets.join(' ')}`)
  } else if (telemetry.passed === 0) {
    budgetErrors.push(
      `0 passing tests (total=${telemetry.total}, failed=${telemetry.failed}, skipped=${skipped}, todo=${todo}, cancelled=${cancelled})`,
    )
  }
  const accounted = telemetry.passed + telemetry.failed + skipped + todo + cancelled
  if (accounted !== telemetry.total) {
    budgetErrors.push(`reporter count mismatch (passed+failed+skipped+todo+cancelled=${accounted} !== total=${telemetry.total})`)
  }
  if (telemetry.failed > 0) {
    budgetErrors.push(`${telemetry.failed} failing test(s) reported by telemetry`)
  }
  if (cancelled > 0) {
    budgetErrors.push(`${cancelled} cancelled test(s) reported by telemetry`)
  }
  const hollowFiles = Array.isArray(telemetry.hollowFiles) ? telemetry.hollowFiles : []
  if (hollowFiles.length > 0) {
    budgetErrors.push(`hollow test file(s) with 0 executed tests: ${hollowFiles.map((f) => relative(REPO_ROOT, f) || f).join(', ')}`)
  }
  if (!allowSkipped && (skipped > 0 || todo > 0)) {
    budgetErrors.push(`hidden non-passing test(s): skipped=${skipped}, todo=${todo} (set DEALS_ALLOW_SKIPPED=1 only for explicit temporary runs)`)
  }
  if (wallMs > wallBudgetMs) {
    budgetErrors.push(`wall-clock ${wallMs}ms exceeded DEALS_TEST_WALL_BUDGET_MS=${wallBudgetMs}ms`)
  }
  if (slowestItem && slowestItem.durationMs > singleBudgetMs) {
    budgetErrors.push(`slowest test "${slowestItem.name}" ${Math.round(slowestItem.durationMs)}ms exceeded DEALS_TEST_SINGLE_BUDGET_MS=${singleBudgetMs}ms`)
  }
  if (budgetErrors.length > 0) {
    for (const err of budgetErrors) console.error(`health: BUDGET EXCEEDED — ${err}`)
    process.exitCode = 1
    return
  }
  const summaryPath = process.env.DEALS_TEST_SUMMARY_PATH
  if (summaryPath) {
    writeFileSync(summaryPath, `${JSON.stringify({
      total: telemetry.total,
      passed: telemetry.passed,
      failed: telemetry.failed,
      xfail: telemetry.xfailCount,
      skipped,
      todo,
      cancelled,
      wallMs,
    })}\n`)
  }
  process.exitCode = exitCode
}

main()
