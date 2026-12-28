import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

function report(rows: ReadonlyArray<{ readonly scenarioId: string; readonly ok: readonly boolean[] }>): Record<string, unknown> {
  return {
    schema: 1,
    runs: rows.flatMap((row) => row.ok.map((ok, index) => ({
      runKey: `${row.scenarioId}-t${index + 1}`,
      scenarioId: row.scenarioId,
      trial: index + 1,
      ok,
    }))),
  }
}

function rawReport(rows: ReadonlyArray<{ readonly scenarioId: string; readonly trial: number; readonly ok: unknown; readonly runKey?: string }>): Record<string, unknown> {
  return {
    schema: 1,
    runs: rows.map((row) => ({ runKey: row.runKey ?? `${row.scenarioId}-t${row.trial}`, scenarioId: row.scenarioId, trial: row.trial, ok: row.ok })),
  }
}

function runCompare(root: string, base: unknown, candidate: unknown) {
  const basePath = join(root, 'baseline-report.json')
  const candidatePath = join(root, 'candidate-report.json')
  writeFileSync(basePath, JSON.stringify(base), 'utf8')
  writeFileSync(candidatePath, JSON.stringify(candidate), 'utf8')
  const res = spawnSync(process.execPath, [
    'probes/behavior-eval/compare-cli.ts',
    '--live',
    '--baseline-report', basePath,
    '--candidate-report', candidatePath,
  ], { encoding: 'utf8' })
  let payload: Record<string, unknown> = {}
  try { payload = JSON.parse(res.stdout) as Record<string, unknown> } catch { /* assert below uses raw output */ }
  return { res, payload }
}

test('C2-3: compare-cli --live consumes two live-runner reports in batch (improved / regressed)', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-report-compare-'))
  try {
    const improved = runCompare(
      root,
      report([{ scenarioId: 'S1', ok: [true, false] }]),
      report([{ scenarioId: 'S1', ok: [true, true] }]),
    )
    assert.equal(improved.res.status, 0, improved.res.stderr)
    assert.equal(improved.payload.mode, 'live-runner-report-compare')
    const improvedResult = improved.payload.result as Record<string, unknown>
    assert.equal(improvedResult.verdict, 'candidate-better')
    assert.deepEqual(improvedResult.improved, ['S1'])
    assert.equal(improvedResult.deltaOverallPassRate, 0.5)

    const regressed = runCompare(
      root,
      report([{ scenarioId: 'S2', ok: [true, true] }]),
      report([{ scenarioId: 'S2', ok: [false, false] }]),
    )
    assert.equal(regressed.res.status, 1, 'regressed candidate must exit 1')
    assert.equal(regressed.payload.ok, false)
    assert.equal((regressed.payload.result as Record<string, unknown>).verdict, 'candidate-worse')
    assert.deepEqual((regressed.payload.result as Record<string, unknown>).regressed, ['S2'])

    const mismatch = runCompare(
      root,
      report([{ scenarioId: 'S1', ok: [true, true] }]),
      report([{ scenarioId: 'S2', ok: [true, true] }]),
    )
    assert.notEqual(mismatch.res.status, 0, 'different scenarios must be rejected')
    assert.match(mismatch.res.stderr, /scenarios differ/)

    const duplicateTrial = runCompare(
      root,
      rawReport([{ scenarioId: 'S1', trial: 1, ok: true }, { scenarioId: 'S1', trial: 2, ok: false }]),
      rawReport([{ scenarioId: 'S1', trial: 1, ok: true }, { scenarioId: 'S1', trial: 1, ok: true, runKey: 'S1-t1-dup' }]),
    )
    assert.notEqual(duplicateTrial.res.status, 0, 'duplicate trial must be rejected')
    assert.match(duplicateTrial.res.stderr, /duplicate trial/)

    const trialMismatch = runCompare(
      root,
      rawReport([{ scenarioId: 'S1', trial: 1, ok: true }, { scenarioId: 'S1', trial: 2, ok: false }]),
      rawReport([{ scenarioId: 'S1', trial: 2, ok: true }, { scenarioId: 'S1', trial: 3, ok: true }]),
    )
    assert.notEqual(trialMismatch.res.status, 0, 'trial set mismatch must be rejected')
    assert.match(trialMismatch.res.stderr, /trial (sequence|sets differ|counts differ)/)

    const unchanged = runCompare(
      root,
      report([{ scenarioId: 'S1', ok: [true, false] }, { scenarioId: 'S2', ok: [false, false] }]),
      report([{ scenarioId: 'S1', ok: [true, false] }, { scenarioId: 'S2', ok: [false, false] }]),
    )
    assert.equal(unchanged.res.status, 0, unchanged.res.stderr)
    assert.equal((unchanged.payload.result as Record<string, unknown>).verdict, 'tie')
    assert.deepEqual((unchanged.payload.result as Record<string, unknown>).unchanged, ['S1', 'S2'])

    const empty = runCompare(root, rawReport([]), rawReport([]))
    assert.notEqual(empty.res.status, 0, 'empty runs must be rejected')
    const badScenario = runCompare(
      root,
      rawReport([{ scenarioId: 'ZZ', trial: 1, ok: true }]),
      rawReport([{ scenarioId: 'ZZ', trial: 1, ok: true }]),
    )
    assert.notEqual(badScenario.res.status, 0, 'unknown scenarioId must be rejected')
    const badOk = runCompare(
      root,
      { schema: 1, runs: [{ runKey: 's1-t1', scenarioId: 'S1', trial: 1, ok: 'yes' }] },
      { schema: 1, runs: [{ runKey: 's1-t1', scenarioId: 'S1', trial: 1, ok: true }] },
    )
    assert.notEqual(badOk.res.status, 0, 'non-boolean ok must be rejected')
    const badSchema = runCompare(root, { schema: 2, runs: [] }, { schema: 2, runs: [] })
    assert.notEqual(badSchema.res.status, 0, 'non-schema:1 report must be rejected')

    const missingFlag = spawnSync(process.execPath, [
      'probes/behavior-eval/compare-cli.ts', '--live', '--baseline-report', join(root, 'baseline-report.json'),
    ], { encoding: 'utf8' })
    assert.notEqual(missingFlag.status, 0, 'missing candidate report must exit non-zero')

    const symlink = join(root, 'symlink-report.json')
    symlinkSync(join(root, 'baseline-report.json'), symlink)
    const symRes = spawnSync(process.execPath, [
      'probes/behavior-eval/compare-cli.ts', '--live', '--baseline-report', symlink, '--candidate-report', join(root, 'candidate-report.json'),
    ], { encoding: 'utf8' })
    assert.notEqual(symRes.status, 0, 'symlinked report must be rejected')

    const realDir = join(root, 'reports-real')
    mkdirSync(realDir)
    const linkedDir = join(root, 'reports-link')
    symlinkSync(realDir, linkedDir)
    writeFileSync(join(realDir, 'base.json'), JSON.stringify(report([{ scenarioId: 'S1', ok: [true, true] }])), 'utf8')
    writeFileSync(join(realDir, 'cand.json'), JSON.stringify(report([{ scenarioId: 'S1', ok: [true, true] }])), 'utf8')
    const parentSym = spawnSync(process.execPath, [
      'probes/behavior-eval/compare-cli.ts', '--live', '--baseline-report', join(linkedDir, 'base.json'), '--candidate-report', join(linkedDir, 'cand.json'),
    ], { encoding: 'utf8' })
    assert.notEqual(parentSym.status, 0, 'report path traversing symlink directory must be rejected')

    const outFile = join(root, 'compare-out.json')
    const withOut = spawnSync(process.execPath, [
      'probes/behavior-eval/compare-cli.ts', '--live',
      '--baseline-report', join(realDir, 'base.json'), '--candidate-report', join(realDir, 'cand.json'), '--out', outFile,
    ], { encoding: 'utf8' })
    assert.equal(withOut.status, 0, withOut.stderr)
    assert.equal(readFileSync(outFile, 'utf8'), withOut.stdout, '--out must match stdout bytes')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
