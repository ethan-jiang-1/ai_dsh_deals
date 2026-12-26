import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { computeBehaviorEvalTriggerDigest, verifyBehaviorEvalEvidence } from '../../checks/rules/behavior-eval-evidence.ts'

function withRoot(fn: (root: string) => void) {
  const root = mkdtempSync(join(tmpdir(), 'deals-behavior-eval-evidence-'))
  try {
    fn(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function writeReport(root: string): void {
  writeFileSync(join(root, 'report.json'), JSON.stringify({
    meta: { trialsPerScenario: 3 },
    summary: {
      scenarioCount: 8,
      passAllKScenarios: 8,
      timeoutCount: 0,
      errorCount: 0,
      inputRequiredCount: 0,
    },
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
    writeReport(root)
    writeRecord(root, computeBehaviorEvalTriggerDigest(root))
    assert.deepEqual(verifyBehaviorEvalEvidence(root).problems, [])
    writeFileSync(join(root, 'packages/dsh-deals-butler/presets/deals.patch.yml'), 'prefix: b\n')
    assert.ok(verifyBehaviorEvalEvidence(root).problems.some((p) => p.includes('triggerDigest')))
  })
})

test('behavior-eval evidence gate rejects partial pass^k and n<3 evidence', () => {
  withRoot((root) => {
    mkdirSync(join(root, 'packages/dsh-deals-butler/presets'), { recursive: true })
    writeFileSync(join(root, 'packages/dsh-deals-butler/presets/deals.patch.yml'), 'prefix: a\n')
    writeReport(root)
    writeFileSync(join(root, 'report.json'), JSON.stringify({
      meta: { trialsPerScenario: 2 },
      summary: { scenarioCount: 8, passAllKScenarios: 7, timeoutCount: 0, errorCount: 0, inputRequiredCount: 0 },
    }))
    writeRecord(root, computeBehaviorEvalTriggerDigest(root))
    const problems = verifyBehaviorEvalEvidence(root).problems
    assert.ok(problems.some((p) => p.includes('pass^k')))
    assert.ok(problems.some((p) => p.includes('trialsPerScenario')))
  })
})

test('behavior-eval evidence gate accepts an explicitly unverified current-surface record with a reason', () => {
  withRoot((root) => {
    mkdirSync(join(root, 'packages/dsh-deals-butler/presets'), { recursive: true })
    writeFileSync(join(root, 'packages/dsh-deals-butler/presets/deals.patch.yml'), 'prefix: a\n')
    mkdirSync(join(root, 'docs/verification'), { recursive: true })
    writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
      schema: 1,
      status: 'unverified',
      verifiedAt: '2026-12-26',
      triggerDigest: computeBehaviorEvalTriggerDigest(root),
      unverifiedReason: 'no model credential in this environment',
    }))
    assert.deepEqual(verifyBehaviorEvalEvidence(root).problems, [])
  })
})
