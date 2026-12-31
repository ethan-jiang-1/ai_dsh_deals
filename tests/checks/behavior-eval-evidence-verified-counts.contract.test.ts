import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { computeBehaviorEvalTriggerDigest, verifyBehaviorEvalEvidence } from '../../checks/rules/behavior-eval-evidence.ts'
import { SCENARIO_IDS } from '../../probes/behavior-eval/organic-scenarios.ts'

function setup(root: string) {
  mkdirSync(join(root, 'packages/dsh-deals-butler/presets'), { recursive: true })
  writeFileSync(join(root, 'packages/dsh-deals-butler/presets/deals.patch.yml'), 'prefix: a\n')
  mkdirSync(join(root, 'docs/verification'), { recursive: true })
  const digest = computeBehaviorEvalTriggerDigest(root)
  writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
    schema: 1,
    status: 'verified',
    verifiedAt: '2026-12-29',
    triggerDigest: digest,
    report: 'report.json',
    rawTranscriptAudit: 'read all redacted transcripts',
    tier2: 'unverified',
  }))
  return digest
}

function writeReport(root: string, digest: string, options: { omit?: readonly string[]; overrides?: Record<string, unknown> } = {}) {
  const summary: Record<string, unknown> = {
    scenarioCount: SCENARIO_IDS.length,
    totalRuns: SCENARIO_IDS.length * 3,
    passedRuns: SCENARIO_IDS.length * 3,
    passAllKScenarios: SCENARIO_IDS.length,
    timeoutCount: 0,
    errorCount: 0,
    inputRequiredCount: 0,
    ...options.overrides,
  }
  for (const field of options.omit ?? []) delete summary[field]
  writeFileSync(join(root, 'report.json'), JSON.stringify({
    schema: 1,
    meta: { tier: 'release', trialsPerScenario: 3, triggerDigest: digest },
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
  }))
}

test('verified behavior-eval records require all three failure counters to be present integers, never defaulting to zero', () => {
  for (const field of ['timeoutCount', 'errorCount', 'inputRequiredCount'] as const) {
    const root = mkdtempSync(join(tmpdir(), 'deals-eval-verified-counts-'))
    try {
      const digest = setup(root)
      writeReport(root, digest, { omit: [field] })
      const problems = verifyBehaviorEvalEvidence(root).problems
      assert.ok(
        problems.some((problem) => problem.includes(field)),
        `a verified report missing summary.${field} must be rejected, got ${JSON.stringify(problems)}`,
      )
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }
})

test('verified behavior-eval counters reject non-integer values as well as missing fields', () => {
  for (const field of ['timeoutCount', 'errorCount', 'inputRequiredCount'] as const) {
    for (const bad of ['0', -1, 0.5, true, null] as const) {
      const root = mkdtempSync(join(tmpdir(), 'deals-eval-verified-counts-'))
      try {
        const digest = setup(root)
        writeReport(root, digest, { overrides: { [field]: bad } })
        const problems = verifyBehaviorEvalEvidence(root).problems
        assert.ok(
          problems.some((problem) => problem.includes(field)),
          `summary.${field}=${String(bad)} must be rejected, got ${JSON.stringify(problems)}`,
        )
      } finally {
        rmSync(root, { recursive: true, force: true })
      }
    }
  }
})

test('verified behavior-eval records still accept the complete zero-failure report', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-eval-verified-counts-'))
  try {
    const digest = setup(root)
    writeReport(root, digest)
    assert.deepEqual(verifyBehaviorEvalEvidence(root).problems, [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
