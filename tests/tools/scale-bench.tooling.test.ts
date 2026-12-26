import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { describe, it } from 'node:test'

const REPO_ROOT = resolve(import.meta.dirname, '../..')

describe('scale-bench explain-the-number contract', () => {
  it('emits run count, median/IQR spread, machine load, verified work, errorCount=0, dominant limiter, and verdict', () => {
    const res = spawnSync(process.execPath, ['benchmarks/scale-bench.ts', '--json', '--runs', '3', '--rows', '200'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    })
    assert.equal(res.status, 0, `scale-bench failed:\n${res.stdout}\n${res.stderr}`)
    const report = JSON.parse(res.stdout) as {
      readonly schema: number
      readonly runs: number
      readonly warmupRuns: number
      readonly verdict: string
      readonly errorCount: number
      readonly machineLoad: { readonly cores: number; readonly loadRatio: number }
      readonly limiter: { readonly dominantPhase: string; readonly dominantSharePct: number; readonly breakdown: readonly unknown[] }
      readonly verifiedWork: { readonly csvRows: number; readonly xlsxRows: number; readonly snapshotDeals: number; readonly economicsVerified: number; readonly clientLoadCalls: number }
      readonly metrics: Record<string, { readonly runs: number; readonly medianMs: number; readonly iqrMs: number; readonly spreadRatio: number }>
    }

    assert.equal(report.schema, 2)
    assert.equal(report.runs, 3)
    assert.equal(report.warmupRuns, 1)
    assert.equal(report.errorCount, 0)
    assert.ok(['PASS', 'FAIL', 'INCONCLUSIVE'].includes(report.verdict), `unexpected verdict: ${report.verdict}`)
    assert.ok(report.machineLoad.cores >= 1)
    assert.ok(Number.isFinite(report.machineLoad.loadRatio))
    assert.equal(report.verifiedWork.csvRows, 200)
    assert.equal(report.verifiedWork.xlsxRows, 50)
    assert.ok(report.verifiedWork.snapshotDeals > 0)
    assert.equal(report.verifiedWork.economicsVerified, 600)
    assert.ok(report.verifiedWork.clientLoadCalls >= 1)
    assert.ok(report.limiter.dominantPhase.length > 0)
    assert.ok(report.limiter.breakdown.length >= 5)
    assert.equal(report.metrics.buildHomeSnapshot.runs, 3)
    assert.ok(report.metrics.buildHomeSnapshot.medianMs >= 0)
    assert.ok(report.metrics.buildHomeSnapshot.iqrMs >= 0)
  })

  it('exits non-zero under --assert-budget when --runs 1 produces INCONCLUSIVE', () => {
    const res = spawnSync(process.execPath, ['benchmarks/scale-bench.ts', '--json', '--runs', '1', '--rows', '100', '--assert-budget'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    })
    assert.notEqual(res.status, 0, '--assert-budget must not exit 0 on INCONCLUSIVE low-run benchmark')
    const report = JSON.parse(res.stdout) as { readonly verdict: string }
    assert.equal(report.verdict, 'INCONCLUSIVE')
  })
})
