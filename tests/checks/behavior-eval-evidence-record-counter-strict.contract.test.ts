import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { computeBehaviorEvalTriggerDigest } from '../../checks/rules/behavior-eval-evidence.ts'
import { SCENARIO_IDS } from '../../probes/behavior-eval/organic-scenarios.ts'

function copyRepoForRecordCli(): string {
  const repoRoot = process.cwd()
  const root = mkdtempSync(join(tmpdir(), 'deals-eval-record-'))
  const skipped = new Set(['.git', 'node_modules', '.pnpm-store', 'runtime', '_backlog', '_dist', 'snapshots', 'dist', 'coverage', '.cache', '.vite'])
  cpSync(repoRoot, root, {
    recursive: true,
    filter: (source) => {
      if (source === repoRoot) return true
      const rel = source.slice(repoRoot.length + 1)
      return !rel.split('/').some((part) => skipped.has(part))
    },
  })
  symlinkSync(join(repoRoot, 'node_modules'), join(root, 'node_modules'))
  return root
}

function reportJson(root: string, summary: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    schema: 1,
    meta: { tier: 'release', trialsPerScenario: 3, triggerDigest: computeBehaviorEvalTriggerDigest(root) },
    summary,
    scenarios: SCENARIO_IDS.map((scenarioId) => ({
      scenarioId,
      trials: 3,
      passed: 3,
      inputRequiredCount: 0,
      timeoutCount: 0,
      errorCount: 0,
    })),
    runs: SCENARIO_IDS.flatMap((scenarioId) => [1, 2, 3].map((trial) => ({
      runKey: `${scenarioId}-t${trial}`,
      scenarioId,
      trial,
      ok: true,
    }))),
    ...extra,
  })
}

function runCli(root: string, args: readonly string[]) {
  return spawnSync(process.execPath, ['tools/governance/behavior-eval-evidence.ts', ...args], { cwd: root, encoding: 'utf8' })
}

function zeroFailureSummary(): Record<string, unknown> {
  const n = SCENARIO_IDS.length
  return { scenarioCount: n, totalRuns: n * 3, passedRuns: n * 3, passAllKScenarios: n, timeoutCount: 0, errorCount: 0, inputRequiredCount: 0 }
}

test('--record accepts a complete zero-failure report, rejects missing/invalid counters by field name, and never writes the record on rejection', () => {
  const root = realpathSync(copyRepoForRecordCli())
  try {
    const recordPath = join(root, 'docs/verification/behavior-eval-current.json')
    const reportPath = join(root, 'report.json')
    const before = readFileSync(recordPath, 'utf8')
    const cases: Array<[string, unknown]> = [
      ['timeoutCount', undefined],
      ['errorCount', undefined],
      ['inputRequiredCount', undefined],
      ['timeoutCount', '0'],
      ['errorCount', -1],
      ['inputRequiredCount', 0.5],
    ]
    for (const [field, bad] of cases) {
      const summary = zeroFailureSummary()
      if (bad === undefined) delete summary[field]
      else summary[field] = bad
      writeFileSync(reportPath, reportJson(root, summary))
      const res = runCli(root, ['--record', reportPath, '--audit', 'read all redacted raw transcripts'])
      const out = `${res.stdout}\n${res.stderr}`
      assert.notEqual(res.status, 0, `summary.${field}=${String(bad)} must be rejected`)
      assert.match(out, new RegExp(field))
      assert.equal(readFileSync(recordPath, 'utf8'), before, 'rejected --record must not rewrite the evidence record')
    }

    writeFileSync(reportPath, reportJson(root, zeroFailureSummary()))
    const ok = runCli(root, ['--record', reportPath, '--audit', 'read all redacted raw transcripts'])
    assert.equal(ok.status, 0, `${ok.stdout}\n${ok.stderr}`)
    assert.equal(JSON.parse(readFileSync(recordPath, 'utf8')).status, 'verified')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('--record-diagnostic accepts a complete partial report and rejects a missing counter instead of defaulting to 0', () => {
  const root = realpathSync(copyRepoForRecordCli())
  try {
    const recordPath = join(root, 'docs/verification/behavior-eval-current.json')
    const reportPath = join(root, 'report.json')
    const partial = zeroFailureSummary()
    partial.passedRuns = 40
    partial.passAllKScenarios = 10
    partial.timeoutCount = 1
    writeFileSync(reportPath, reportJson(root, partial))

    const ok = runCli(root, ['--record-diagnostic', reportPath, '--owner', '@deals-owner', '--reason', 'partial run', '--status', 'partial'])
    assert.equal(ok.status, 0, `${ok.stdout}\n${ok.stderr}`)
    assert.equal(JSON.parse(readFileSync(recordPath, 'utf8')).status, 'partial')

    const before = readFileSync(recordPath, 'utf8')
    delete partial.timeoutCount
    writeFileSync(reportPath, reportJson(root, partial))
    const res = runCli(root, ['--record-diagnostic', reportPath, '--owner', '@deals-owner', '--reason', 'missing counter', '--status', 'partial'])
    assert.notEqual(res.status, 0)
    assert.match(`${res.stdout}\n${res.stderr}`, /timeoutCount/)
    assert.equal(readFileSync(recordPath, 'utf8'), before, 'rejected --record-diagnostic must not rewrite the evidence record')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
