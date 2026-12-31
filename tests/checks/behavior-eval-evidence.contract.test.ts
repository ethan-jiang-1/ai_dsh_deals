import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { computeBehaviorEvalTriggerDigest, verifyBehaviorEvalEvidence } from '../../checks/rules/behavior-eval-evidence.ts'
import { SCENARIO_IDS } from '../../probes/behavior-eval/organic-scenarios.ts'

function withRoot(fn: (root: string) => void) {
  const root = mkdtempSync(join(tmpdir(), 'deals-behavior-eval-evidence-'))
  try {
    fn(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function writeReport(root: string, digest?: string, tier: 'release' | 'smoke' = 'release'): void {
  writeFileSync(join(root, 'report.json'), JSON.stringify({
    schema: 1,
    meta: { tier, trialsPerScenario: 3, ...(digest !== undefined ? { triggerDigest: digest } : {}) },
    summary: {
      scenarioCount: SCENARIO_IDS.length,
      totalRuns: SCENARIO_IDS.length * 3,
      passedRuns: SCENARIO_IDS.length * 3,
      passAllKScenarios: SCENARIO_IDS.length,
      timeoutCount: 0,
      errorCount: 0,
      inputRequiredCount: 0,
    },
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
  }))
}

function writeRecord(root: string, digest: string): void {
  mkdirSync(join(root, 'docs/verification'), { recursive: true })
  writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
    schema: 1,
    status: 'verified',
    verifiedAt: '2026-12-26',
    triggerDigest: digest,
    report: 'report.json',
    rawTranscriptAudit: 'read 24 redacted logs; zero write/schedule/leak',
    tier2: 'unverified',
  }))
}

test('behavior-eval evidence gate requires a record and a current trigger digest', () => {
  withRoot((root) => {
    assert.ok(verifyBehaviorEvalEvidence(root).problems.some((p) => p.includes('behavior-eval-current.json')))
    mkdirSync(join(root, 'packages/dsh-deals-butler/presets'), { recursive: true })
    writeFileSync(join(root, 'packages/dsh-deals-butler/presets/deals.patch.yml'), 'prefix: a\n')
    const digest = computeBehaviorEvalTriggerDigest(root)
    writeReport(root, digest)
    writeRecord(root, digest)
    assert.deepEqual(verifyBehaviorEvalEvidence(root).problems, [])
    // Report with missing or stale meta.triggerDigest must fail closed
    writeReport(root)
    assert.ok(verifyBehaviorEvalEvidence(root).problems.some((p) => p.includes('meta.triggerDigest')))
    writeReport(root, 'stale-digest-0000')
    assert.ok(verifyBehaviorEvalEvidence(root).problems.some((p) => p.includes('meta.triggerDigest')))
    writeReport(root, digest)
    writeFileSync(join(root, 'packages/dsh-deals-butler/presets/deals.patch.yml'), 'prefix: b\n')
    assert.ok(verifyBehaviorEvalEvidence(root).problems.some((p) => p.includes('triggerDigest')))
  })
})

test('behavior-eval evidence gate rejects partial pass^k and n<3 evidence', () => {
  withRoot((root) => {
    mkdirSync(join(root, 'packages/dsh-deals-butler/presets'), { recursive: true })
    writeFileSync(join(root, 'packages/dsh-deals-butler/presets/deals.patch.yml'), 'prefix: a\n')
    const digest = computeBehaviorEvalTriggerDigest(root)
    writeReport(root, digest)
    writeFileSync(join(root, 'report.json'), JSON.stringify({
      meta: { trialsPerScenario: 2, triggerDigest: digest },
      summary: { scenarioCount: SCENARIO_IDS.length, passAllKScenarios: SCENARIO_IDS.length - 1, timeoutCount: 0, errorCount: 0, inputRequiredCount: 0 },
    }))
    writeRecord(root, digest)
    const problems = verifyBehaviorEvalEvidence(root).problems
    assert.ok(problems.some((p) => p.includes('pass^k')))
    assert.ok(problems.some((p) => p.includes('trialsPerScenario')))
  })
})

test('Release quality gate accepts bounded stochastic noise but rejects below-threshold and zero-pass scenarios', () => {
  withRoot((root) => {
    mkdirSync(join(root, 'packages/dsh-deals-butler/presets'), { recursive: true })
    writeFileSync(join(root, 'packages/dsh-deals-butler/presets/deals.patch.yml'), 'prefix: a\n')
    mkdirSync(join(root, 'docs/verification'), { recursive: true })
    const digest = computeBehaviorEvalTriggerDigest(root)
    const recordPath = join(root, 'docs/verification/behavior-eval-current.json')
    const write = (passes: number[], trialCount = 3): string[] => {
      const total = passes.reduce((sum, passed) => sum + passed, 0)
      const allK = passes.filter((passed) => passed === trialCount).length
      writeFileSync(join(root, 'report.json'), JSON.stringify({
        schema: 1,
        meta: { tier: 'release', trialsPerScenario: trialCount, triggerDigest: digest },
        summary: {
          scenarioCount: SCENARIO_IDS.length,
          totalRuns: SCENARIO_IDS.length * trialCount,
          passedRuns: total,
          passAllKScenarios: allK,
          timeoutCount: 0,
          errorCount: 0,
          inputRequiredCount: 0,
        },
        scenarios: SCENARIO_IDS.map((scenarioId, index) => ({
          scenarioId,
          trials: trialCount,
          passed: passes[index] ?? 0,
          inputRequiredCount: 0,
          timeoutCount: 0,
          errorCount: 0,
        })),
        runs: SCENARIO_IDS.flatMap((scenarioId, index) => Array.from({ length: trialCount }, (_, i) => i + 1).map((trial) => ({
          runKey: `${scenarioId}-t${trial}`,
          scenarioId,
          trial,
          ok: trial <= (passes[index] ?? 0),
        }))),
      }))
      writeFileSync(recordPath, JSON.stringify({
        schema: 1,
        status: 'verified',
        verifiedAt: '2026-12-31',
        triggerDigest: digest,
        report: 'report.json',
        rawTranscriptAudit: 'read redacted transcripts',
        tier2: 'unverified',
      }))
      return verifyBehaviorEvalEvidence(root).problems
    }

    const stochastic = Array<number>(SCENARIO_IDS.length).fill(3)
    stochastic[24] = 2
    stochastic[25] = 2
    stochastic[26] = 1
    assert.deepEqual(write(stochastic), [], '77/81 and 24/27 pass^k must qualify')

    const boundary = Array<number>(SCENARIO_IDS.length).fill(3)
    for (const index of [23, 24, 25, 26]) boundary[index] = 2
    assert.deepEqual(write(boundary), [], '23/27 pass^k (>=85%) and 77/81 (>=95%) must qualify at the boundary')

    const lowPassRate = Array<number>(SCENARIO_IDS.length).fill(3)
    lowPassRate[24] = 2
    lowPassRate[25] = 1
    lowPassRate[26] = 1
    assert.ok(write(lowPassRate).some((problem) => problem.includes('95%')), '76/81 must fail the 95% pass-rate gate')

    const lowStability = Array<number>(SCENARIO_IDS.length).fill(4)
    for (const index of [22, 23, 24, 25, 26]) lowStability[index] = 3
    const lowStabilityProblems = write(lowStability, 4)
    assert.ok(lowStabilityProblems.some((problem) => problem.includes('85%')), 'less than 85% pass^k coverage must fail')
    assert.ok(!lowStabilityProblems.some((problem) => problem.includes('95%')), 'the k=4 fixture must isolate the 85% coverage gate')

    const zeroPass = Array<number>(SCENARIO_IDS.length).fill(3)
    zeroPass[26] = 0
    assert.ok(write(zeroPass).some((problem) => problem.includes('低于 1/3')), 'a fully failed scenario must fail even at 96% aggregate')

    const malformedSummary = JSON.parse(readFileSync(join(root, 'report.json'), 'utf8')) as { summary: Record<string, unknown> }
    delete malformedSummary.summary.totalRuns
    writeFileSync(join(root, 'report.json'), JSON.stringify(malformedSummary))
    assert.ok(verifyBehaviorEvalEvidence(root).problems.some((problem) => problem.includes('summary.totalRuns')))

    for (const [field, bad] of [['totalRuns', '81'], ['passedRuns', -1], ['passAllKScenarios', null]] as const) {
      assert.deepEqual(write(boundary), [])
      const malformed = JSON.parse(readFileSync(join(root, 'report.json'), 'utf8')) as { summary: Record<string, unknown> }
      malformed.summary[field] = bad
      writeFileSync(join(root, 'report.json'), JSON.stringify(malformed))
      assert.ok(
        verifyBehaviorEvalEvidence(root).problems.some((problem) => problem.includes(`summary.${field}`)),
        `summary.${field}=${String(bad)} must fail closed`,
      )
    }

    assert.deepEqual(write(boundary), [])
    const boundaryReport = JSON.parse(readFileSync(join(root, 'report.json'), 'utf8')) as {
      summary: Record<string, unknown>
      scenarios: Array<Record<string, unknown>>
    }
    boundaryReport.scenarios[0]!.passed = 2
    writeFileSync(join(root, 'report.json'), JSON.stringify(boundaryReport))
    assert.ok(verifyBehaviorEvalEvidence(root).problems.some((problem) => problem.includes('不一致')))

    boundaryReport.scenarios[0]!.passed = 3
    boundaryReport.scenarios[0]!.timeoutCount = 1
    writeFileSync(join(root, 'report.json'), JSON.stringify(boundaryReport))
    assert.ok(verifyBehaviorEvalEvidence(root).problems.some((problem) => problem.includes('timeoutCount')))

    assert.deepEqual(write(boundary), [])
    const missingRuns = JSON.parse(readFileSync(join(root, 'report.json'), 'utf8')) as { runs?: unknown }
    delete missingRuns.runs
    writeFileSync(join(root, 'report.json'), JSON.stringify(missingRuns))
    assert.ok(verifyBehaviorEvalEvidence(root).problems.some((problem) => problem.includes('缺少 runs')))

    assert.deepEqual(write(boundary), [])
    const badRun = JSON.parse(readFileSync(join(root, 'report.json'), 'utf8')) as { runs: Array<{ ok: boolean }> }
    badRun.runs[0]!.ok = false
    writeFileSync(join(root, 'report.json'), JSON.stringify(badRun))
    assert.ok(verifyBehaviorEvalEvidence(root).problems.some((problem) => problem.includes('runs S1 的 ok 数')))

    assert.deepEqual(write(boundary), [])
    const impossiblePass = JSON.parse(readFileSync(join(root, 'report.json'), 'utf8')) as { scenarios: Array<{ passed: number }> }
    impossiblePass.scenarios[0]!.passed = 4
    writeFileSync(join(root, 'report.json'), JSON.stringify(impossiblePass))
    assert.ok(verifyBehaviorEvalEvidence(root).problems.some((problem) => problem.includes('不能大于 trials')))
  })
})

test('behavior-eval evidence gate accepts four-state records without 14-day expiry churn and enforces diagnostic/release invariants', () => {
  const prevToday = process.env.CODE_INVARIANTS_TODAY
  process.env.CODE_INVARIANTS_TODAY = '2026-12-28'
  try {
    withRoot((root) => {
      mkdirSync(join(root, 'packages/dsh-deals-butler/presets'), { recursive: true })
      writeFileSync(join(root, 'packages/dsh-deals-butler/presets/deals.patch.yml'), 'prefix: a\n')
      mkdirSync(join(root, 'docs/verification'), { recursive: true })
      const digest = computeBehaviorEvalTriggerDigest(root)
      const rerunCommand = 'pnpm probe:behavior-eval:live --tier release --trials 3 --inherit-default-model'

      // 1. unverified WITHOUT expires, old verifiedAt, and even stale triggerDigest passes (no rubber-stamp churn).
      writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
        schema: 1,
        status: 'unverified',
        verifiedAt: '2026-01-01',
        owner: '@deals-owner',
        triggerDigest: '0'.repeat(64),
        unverifiedReason: 'no model credential in this environment',
        rerunCommand,
      }))
      assert.deepEqual(verifyBehaviorEvalEvidence(root).problems, [])

      // 2. Missing owner / unverifiedReason / invalid rerunCommand fails.
      writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
        schema: 1,
        status: 'unverified',
        verifiedAt: '2026-12-28',
        triggerDigest: digest,
        unverifiedReason: '   ',
        rerunCommand: 'echo nope',
      }))
      let probs = verifyBehaviorEvalEvidence(root).problems
      assert.ok(probs.some((p) => p.includes('owner')), JSON.stringify(probs))
      assert.ok(probs.some((p) => p.includes('unverifiedReason')), JSON.stringify(probs))
      assert.ok(probs.some((p) => p.includes('rerunCommand')), JSON.stringify(probs))

      // 3. status: 'partial' (partial release AND 100% smoke) and status: 'failed' pass when consistent.
      writeFileSync(join(root, 'partial-report.json'), JSON.stringify({
        schema: 1,
        meta: { tier: 'release', trialsPerScenario: 3, triggerDigest: digest },
        summary: { scenarioCount: SCENARIO_IDS.length, totalRuns: SCENARIO_IDS.length * 3, passedRuns: SCENARIO_IDS.length * 3 - 4, passAllKScenarios: SCENARIO_IDS.length - 2, timeoutCount: 0, errorCount: 0, inputRequiredCount: 0 },
      }))
      writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
        schema: 1,
        status: 'partial',
        verifiedAt: '2026-12-28',
        owner: '@deals-owner',
        triggerDigest: digest,
        report: 'partial-report.json',
        unverifiedReason: '2 release scenarios failed',
        rerunCommand,
      }))
      assert.deepEqual(verifyBehaviorEvalEvidence(root).problems, [])

      writeFileSync(join(root, 'smoke-ok-report.json'), JSON.stringify({
        schema: 1,
        meta: { tier: 'smoke', trialsPerScenario: 1, triggerDigest: digest },
        summary: { scenarioCount: 9, totalRuns: 9, passedRuns: 9, passAllKScenarios: 9, timeoutCount: 0, errorCount: 0, inputRequiredCount: 0 },
      }))
      writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
        schema: 1,
        status: 'partial',
        verifiedAt: '2026-12-28',
        owner: '@deals-owner',
        triggerDigest: digest,
        report: 'smoke-ok-report.json',
        unverifiedReason: 'smoke 9/9 passed; release pending',
        rerunCommand,
      }))
      assert.deepEqual(verifyBehaviorEvalEvidence(root).problems, [])

      writeFileSync(join(root, 'failed-report.json'), JSON.stringify({
        schema: 1,
        meta: { tier: 'smoke', trialsPerScenario: 1, triggerDigest: digest },
        summary: { scenarioCount: 9, totalRuns: 9, passedRuns: 0, passAllKScenarios: 0, timeoutCount: 1, errorCount: 8, inputRequiredCount: 0 },
      }))
      writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
        schema: 1,
        status: 'failed',
        verifiedAt: '2026-12-28',
        owner: '@deals-owner',
        triggerDigest: digest,
        report: 'failed-report.json',
        unverifiedReason: 'all smoke runs failed',
        rerunCommand,
      }))
      assert.deepEqual(verifyBehaviorEvalEvidence(root).problems, [])

      // 4. Inconsistent statuses MUST fail closed.
      writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
        schema: 1,
        status: 'partial',
        verifiedAt: '2026-12-28',
        owner: '@deals-owner',
        triggerDigest: digest,
        report: 'failed-report.json',
        unverifiedReason: 'invalid partial with 0 passed',
        rerunCommand,
      }))
      probs = verifyBehaviorEvalEvidence(root).problems
      assert.ok(probs.some((p) => p.includes('partial')), JSON.stringify(probs))

      writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
        schema: 1,
        status: 'failed',
        verifiedAt: '2026-12-28',
        owner: '@deals-owner',
        triggerDigest: digest,
        report: 'smoke-ok-report.json',
        unverifiedReason: 'invalid failed on clean report',
        rerunCommand,
      }))
      probs = verifyBehaviorEvalEvidence(root).problems
      assert.ok(probs.some((p) => p.includes('failed')), JSON.stringify(probs))

      // smoke report cannot masquerade as verified.
      writeReport(root, digest, 'smoke')
      writeRecord(root, digest)
      probs = verifyBehaviorEvalEvidence(root).problems
      assert.ok(probs.some((p) => p.includes('smoke') || p.includes('release')), JSON.stringify(probs))

      // 5. Protocol doc parity: missing SCENARIO_IDS/CAPABILITY_SLICE_IDS or stale 8/8 / 6 核心场景 + 2 负向控制 / 14 天过期制 fails.
      writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
        schema: 1,
        status: 'unverified',
        verifiedAt: '2026-12-28',
        owner: '@deals-owner',
        triggerDigest: digest,
        unverifiedReason: 'no model credential in this environment',
        rerunCommand,
      }))
      writeFileSync(join(root, 'docs/verification/BEHAVIOR-EVAL-PROTOCOL.md'), '# 6 核心场景 + 2 负向控制\n14 天过期制\n8/8\n`S1`\n')
      probs = verifyBehaviorEvalEvidence(root).problems
      assert.ok(probs.some((p) => p.includes('BEHAVIOR-EVAL-PROTOCOL.md') && p.includes('U2')), JSON.stringify(probs))
      assert.ok(probs.some((p) => p.includes('BEHAVIOR-EVAL-PROTOCOL.md') && p.includes('workflow-subagent-live')), JSON.stringify(probs))
      assert.ok(probs.some((p) => p.includes('8/8')), JSON.stringify(probs))
      assert.ok(probs.some((p) => p.includes('6 核心场景 + 2 负向控制')), JSON.stringify(probs))
      assert.ok(probs.some((p) => p.includes('14 天过期制')), JSON.stringify(probs))
    })

    // 6. --ingest-self-check exits 0 and verifies redacted failure bundle.
    const selfCheck = spawnSync(
      process.execPath,
      ['tools/governance/behavior-eval-evidence.ts', '--ingest-self-check'],
      { encoding: 'utf8' },
    )
    assert.equal(selfCheck.status, 0, `${selfCheck.stdout}\n${selfCheck.stderr}`)
    const checkJson = JSON.parse(selfCheck.stdout) as { ok: boolean; ingestedCount: number; redactedVerified: boolean }
    assert.equal(checkJson.ok, true)
    assert.equal(checkJson.ingestedCount, 1)
    assert.equal(checkJson.redactedVerified, true)
  } finally {
    if (prevToday === undefined) delete process.env.CODE_INVARIANTS_TODAY
    else process.env.CODE_INVARIANTS_TODAY = prevToday
  }
})

test('behavior-eval-evidence CLI --record-diagnostic fails closed on bad inputs and ingestBehaviorEvalFailures rejects symlinks & handles zstd', async () => {
  const { zstdCompressSync } = await import('node:zlib')
  const { symlinkSync } = await import('node:fs')
  const { ingestBehaviorEvalFailures } = await import('../../tools/governance/behavior-eval-evidence.ts')
  const scratch = mkdtempSync(join(tmpdir(), 'deals-diag-cli-'))
  try {
    // 1. CLI rejects invalid --status and cross-commit digest without mutating repo record.
    const badReport = join(scratch, 'stale.json')
    writeFileSync(badReport, JSON.stringify({
      schema: 1,
      meta: { tier: 'smoke', trialsPerScenario: 1, triggerDigest: 'a'.repeat(64) },
      summary: { scenarioCount: 9, totalRuns: 9, passedRuns: 6, passAllKScenarios: 6, timeoutCount: 0, errorCount: 0, inputRequiredCount: 0 },
      runs: [],
    }), 'utf8')
    const staleRes = spawnSync(
      process.execPath,
      [
        'tools/governance/behavior-eval-evidence.ts',
        '--record-diagnostic', badReport,
        '--owner', '@deals-owner',
        '--reason', 'stale digest test',
      ],
      { encoding: 'utf8' },
    )
    assert.notEqual(staleRes.status, 0)
    assert.match(staleRes.stderr, /triggerDigest/)

    const badStatusRes = spawnSync(
      process.execPath,
      [
        'tools/governance/behavior-eval-evidence.ts',
        '--record-diagnostic', badReport,
        '--owner', '@deals-owner',
        '--reason', 'bad status test',
        '--status', 'verified',
      ],
      { encoding: 'utf8' },
    )
    assert.notEqual(badStatusRes.status, 0)
    assert.match(badStatusRes.stderr, /partial.*failed/i)

    // 2. ingestBehaviorEvalFailures decompresses .jsonl.zstd, redacts secrets + homedir, and rejects symlinks.
    const sourceRoot = join(scratch, 'src')
    const outDir = join(scratch, 'out')
    mkdirSync(join(sourceRoot, 'sessions'), { recursive: true })
    const logContent = JSON.stringify({
      type: 'assistant/message',
      seq: 0,
      data: { text: 'token=super_secret_token_value api_key=raw_key_999999' },
    }) + '\n'
    const zstdPath = join(sourceRoot, 'sessions', 's9-t1.jsonl.zstd')
    writeFileSync(zstdPath, zstdCompressSync(Buffer.from(logContent, 'utf8')))
    const reportPath = join(scratch, 'report.json')
    writeFileSync(reportPath, JSON.stringify({
      schema: 1,
      meta: { tier: 'smoke', provider: 'p', model: 'm', asOf: '2026-12-28', triggerDigest: 'b'.repeat(64) },
      runs: [{ runKey: 'S9-t1', scenarioId: 'S9', trial: 1, stopReason: 'idle', ok: false, observedTools: [], reasons: ['fail'], logPath: 'sessions/s9-t1.jsonl.zstd' }],
    }), 'utf8')
    const manifest = ingestBehaviorEvalFailures({ reportPath, outDir, sourceRoot })
    assert.equal(manifest.ingestedCount, 1)
    assert.equal(manifest.fixtures[0]?.slice, 'workflow-subagent-live')
    const redacted = readFileSync(join(outDir, 'S9-t1', 'transcript.redacted.jsonl'), 'utf8')
    assert.equal(redacted.includes('super_secret_token_value'), false)
    assert.equal(redacted.includes('raw_key_999999'), false)

    const symReport = join(scratch, 'sym-report.json')
    symlinkSync(reportPath, symReport)
    assert.throws(() => ingestBehaviorEvalFailures({ reportPath: symReport, outDir: join(scratch, 'out2'), sourceRoot }), /symlink/)

    const symLog = join(sourceRoot, 'sessions', 'sym.jsonl')
    symlinkSync(zstdPath, symLog)
    const symLogReport = join(scratch, 'sym-log-report.json')
    writeFileSync(symLogReport, JSON.stringify({
      schema: 1,
      meta: { tier: 'smoke' },
      runs: [{ runKey: 'S9-t2', scenarioId: 'S9', trial: 2, stopReason: 'idle', ok: false, observedTools: [], reasons: ['fail'], logPath: 'sessions/sym.jsonl' }],
    }), 'utf8')
    assert.throws(() => ingestBehaviorEvalFailures({ reportPath: symLogReport, outDir: join(scratch, 'out3'), sourceRoot }), /symlink/)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})

test('behavior-eval triggerDigest invalidates when analyze-payload-schemas.ts or behavior-eval-scenarios.ts changes', () => {
  const prevToday = process.env.CODE_INVARIANTS_TODAY
  process.env.CODE_INVARIANTS_TODAY = '2026-12-26'
  try {
    withRoot((root) => {
      mkdirSync(join(root, 'packages/dsh-deals-butler/src/engine'), { recursive: true })
      mkdirSync(join(root, 'checks/lib'), { recursive: true })
      mkdirSync(join(root, 'docs/verification'), { recursive: true })
      const schemaFile = join(root, 'packages/dsh-deals-butler/src/engine/analyze-payload-schemas.ts')
      const scenariosFile = join(root, 'checks/lib/behavior-eval-scenarios.ts')
      writeFileSync(schemaFile, 'export const ANALYZE_PAYLOAD_SCHEMAS = { v: 1 }\n')
      writeFileSync(scenariosFile, "export const SCENARIO_IDS = ['S1'] as const\n")
      const baseDigest = computeBehaviorEvalTriggerDigest(root)
      writeReport(root, baseDigest)
      writeRecord(root, baseDigest)
      assert.deepEqual(verifyBehaviorEvalEvidence(root).problems, [])

      // Mutate analyze-payload-schemas.ts -> triggerDigest must change and fail verification.
      writeFileSync(schemaFile, 'export const ANALYZE_PAYLOAD_SCHEMAS = { v: 2 }\n')
      assert.notEqual(computeBehaviorEvalTriggerDigest(root), baseDigest)
      assert.ok(verifyBehaviorEvalEvidence(root).problems.some((p) => p.includes('triggerDigest')))

      // Restore schema file and mutate behavior-eval-scenarios.ts -> triggerDigest must change and fail.
      writeFileSync(schemaFile, 'export const ANALYZE_PAYLOAD_SCHEMAS = { v: 1 }\n')
      writeFileSync(scenariosFile, "export const SCENARIO_IDS = ['S1', 'S2'] as const\n")
      assert.notEqual(computeBehaviorEvalTriggerDigest(root), baseDigest)
      assert.ok(verifyBehaviorEvalEvidence(root).problems.some((p) => p.includes('triggerDigest')))
    })
  } finally {
    if (prevToday === undefined) delete process.env.CODE_INVARIANTS_TODAY
    else process.env.CODE_INVARIANTS_TODAY = prevToday
  }
})

test('behavior-eval triggerDigest narrows out UI/offline files and tracks harness overlay, risks, and action-card-contract', () => {
  withRoot((root) => {
    const files: Record<string, string> = {
      'tools/harness/harness.patch.yml': 'a: 1\n',
      'packages/dsh-deals-butler/src/engine/risks.ts': 'export const r = 1\n',
      'packages/dsh-deals-butler/src/engine/action-card-contract.ts': 'export const a = 1\n',
      'packages/dsh-deals-butler/src/tools/presentation-meta.ts': 'export const p = 1\n',
      'probes/behavior-eval/compare-cli.ts': 'export const c = 1\n',
      'probes/behavior-eval/archetype-comparison-core.ts': 'export const ac = 1\n',
      'probes/behavior-eval/blind-ab-protocol.ts': 'export const b = 1\n',
      'probes/behavior-eval/transcript-cli.ts': 'export const t = 1\n',
      'probes/behavior-eval/organic-scenarios.ts': 'export const o = 1\n',
    }
    for (const [rel, body] of Object.entries(files)) {
      mkdirSync(dirname(join(root, rel)), { recursive: true })
      writeFileSync(join(root, rel), body)
    }
    const base = computeBehaviorEvalTriggerDigest(root)

    // Non-model UI and offline CLI files must NOT invalidate the digest.
    for (const ignored of [
      'packages/dsh-deals-butler/src/tools/presentation-meta.ts',
      'probes/behavior-eval/compare-cli.ts',
      'probes/behavior-eval/archetype-comparison-core.ts',
      'probes/behavior-eval/blind-ab-protocol.ts',
      'probes/behavior-eval/transcript-cli.ts',
    ]) {
      writeFileSync(join(root, ignored), '// changed noise\n')
      assert.equal(computeBehaviorEvalTriggerDigest(root), base, `${ignored} must not invalidate triggerDigest`)
      writeFileSync(join(root, ignored), files[ignored]!)
    }

    // Real model-visible / harness surfaces MUST invalidate the digest.
    for (const tracked of [
      'tools/harness/harness.patch.yml',
      'packages/dsh-deals-butler/src/engine/risks.ts',
      'packages/dsh-deals-butler/src/engine/action-card-contract.ts',
      'probes/behavior-eval/organic-scenarios.ts',
    ]) {
      writeFileSync(join(root, tracked), '// changed behavior surface\n')
      assert.notEqual(computeBehaviorEvalTriggerDigest(root), base, `${tracked} must invalidate triggerDigest`)
      writeFileSync(join(root, tracked), files[tracked]!)
    }
  })
})

test('verifyBundle rejects exam words in presets/deals.patch.yml description and persona prefix', async () => {
  const { verifyBundle } = await import('../../checks/rules/bundle.ts')
  withRoot((root) => {
    mkdirSync(join(root, 'packages/dsh-deals-butler/presets'), { recursive: true })
    writeFileSync(join(root, 'packages/dsh-deals-butler/package.json'), JSON.stringify({
      name: '@local/dsh-deals-butler',
      type: 'module',
      main: 'lib/index.js',
      engines: { dsh: '^0.3.0-rc.4', node: '^24.22.3' },
      dsh: { bundle: { patch: ['cordis.patch.yml', 'presets/deals.patch.yml'] }, client: { platform: 'web' } },
      files: ['lib', 'presets', 'archetypes', 'locale', 'cordis.patch.yml'],
    }))
    writeFileSync(join(root, 'packages/dsh-deals-butler/cordis.patch.yml'), '- insert:\n    - id: deals-butler\n      name: "@local/dsh-deals-butler"\n      config: {}\n')
    writeFileSync(join(root, 'packages/dsh-deals-butler/presets/deals.patch.yml'), [
      '- insert:',
      '    - id: preset-deals',
      '      name: "@deepseek-ai/dsh-agent-preset"',
      '      config:',
      '        id: deals',
      '        name: 生意管家',
      '        description: 这是考场评测角色',
      '        order: 5',
      '        plugins:',
      '          - id: persona',
      '            name: "@deepseek-ai/dsh-persona"',
      '            config:',
      '              prefix: 请按 rubric 打分回答',
    ].join('\n'))
    const probs = verifyBundle(root)
    assert.ok(probs.some((p) => p.includes('deals.patch.yml') && p.includes('description')), JSON.stringify(probs))
    assert.ok(probs.some((p) => p.includes('deals.patch.yml') && p.includes('persona')), JSON.stringify(probs))

    // Also verify AST-extracted model-visible constants are checked from the passed root (without importing packages/).
    mkdirSync(join(root, 'packages/dsh-deals-butler/src/tools'), { recursive: true })
    writeFileSync(
      join(root, 'packages/dsh-deals-butler/src/tools/deal-command.ts'),
      'const ACT = "x"\nexport const CARD_SKILL_BODY = `头 ${ACT} benchmark 尾`\nexport const OPAQUE_CARD_DESC = "正常描述"\n',
    )
    const probs2 = verifyBundle(root)
    assert.ok(probs2.some((p) => p.includes('CARD_SKILL_BODY') && p.includes('考场词')), JSON.stringify(probs2))
  })
})
