#!/usr/bin/env node
/**
 * Budget-enforcing `node:test` runner for Test & Performance Architecture 3.0.
 *
 * Runs the standard `spec` reporter to stdout and attaches
 * `tools/test-telemetry-reporter.ts` to capture exact per-test durations and
 * XFAIL counts. Fails loud if wall-clock time or any single test exceeds its
 * budget, so suite growth can never silently drift past its health envelope.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const REPORTER_URL = pathToFileURL(join(REPO_ROOT, 'tools', 'test-telemetry-reporter.ts')).href

function readBudget(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw.trim() === '') return fallback
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} 必须是正数毫秒，收到：${raw}`)
  }
  return value
}

function main() {
  const wallBudgetMs = readBudget('DEALS_TEST_WALL_BUDGET_MS', 60_000)
  const singleBudgetMs = readBudget('DEALS_TEST_SINGLE_BUDGET_MS', 10_000)
  const slowWarnMs = readBudget('DEALS_TEST_SLOW_WARN_MS', 1_500)

  const userArgs = process.argv.slice(2)
  const targets = userArgs.length > 0 ? userArgs : ['tests/**/*.test.ts']

  const scratch = mkdtempSync(join(tmpdir(), 'deals-test-telemetry-'))
  const telemetryPath = join(scratch, 'telemetry.json')

  let exitCode = 1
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
    slowest: Array<{ name: string; file: string; durationMs: number; status: string }>
  } | null = null

  try {
    const start = performance.now()
    const result = spawnSync(
      process.execPath,
      [
        '--test',
        '--test-reporter=spec',
        '--test-reporter-destination=stdout',
        `--test-reporter=${REPORTER_URL}`,
        `--test-reporter-destination=${telemetryPath}`,
        ...targets,
      ],
      { cwd: REPO_ROOT, stdio: 'inherit' },
    )
    wallMs = Math.round(performance.now() - start)
    exitCode = result.status ?? 1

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

  const budgetErrors: string[] = []
  if (telemetry.total === 0) {
    budgetErrors.push(`matched 0 tests for targets: ${targets.join(' ')}`)
  } else if (telemetry.passed === 0) {
    budgetErrors.push(
      `0 passing tests (total=${telemetry.total}, failed=${telemetry.failed}, skipped=${skipped}, todo=${todo}, cancelled=${cancelled})`,
    )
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
  process.exitCode = exitCode
}

main()
