import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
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

function writeReport(root: string, digest?: string): void {
  writeFileSync(join(root, 'report.json'), JSON.stringify({
    meta: { trialsPerScenario: 3, ...(digest !== undefined ? { triggerDigest: digest } : {}) },
    summary: {
      scenarioCount: SCENARIO_IDS.length,
      passAllKScenarios: SCENARIO_IDS.length,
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

test('behavior-eval evidence gate accepts an explicitly unverified current-surface record with reason, owner, and <=14d expires', () => {
  const prevToday = process.env.CODE_INVARIANTS_TODAY
  process.env.CODE_INVARIANTS_TODAY = '2026-12-26'
  try {
    withRoot((root) => {
      mkdirSync(join(root, 'packages/dsh-deals-butler/presets'), { recursive: true })
      writeFileSync(join(root, 'packages/dsh-deals-butler/presets/deals.patch.yml'), 'prefix: a\n')
      mkdirSync(join(root, 'docs/verification'), { recursive: true })
      const digest = computeBehaviorEvalTriggerDigest(root)
      writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
        schema: 1,
        status: 'unverified',
        verifiedAt: '2026-12-26',
        expires: '2027-01-09',
        owner: '@deals-owner',
        triggerDigest: digest,
        unverifiedReason: 'no model credential in this environment',
      }))
      assert.deepEqual(verifyBehaviorEvalEvidence(root).problems, [])

      // Missing expires / owner fails.
      writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
        schema: 1,
        status: 'unverified',
        verifiedAt: '2026-12-26',
        triggerDigest: digest,
        unverifiedReason: 'no model credential in this environment',
      }))
      let probs = verifyBehaviorEvalEvidence(root).problems
      assert.ok(probs.some((p) => p.includes('expires')), JSON.stringify(probs))
      assert.ok(probs.some((p) => p.includes('owner')), JSON.stringify(probs))

      // Expired (< today) fails.
      writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
        schema: 1,
        status: 'unverified',
        verifiedAt: '2026-12-01',
        expires: '2026-12-10',
        owner: '@deals-owner',
        triggerDigest: digest,
        unverifiedReason: 'no model credential in this environment',
      }))
      probs = verifyBehaviorEvalEvidence(root).problems
      assert.ok(probs.some((p) => p.includes('过期') || p.includes('expires')), JSON.stringify(probs))

      // > verifiedAt + 14 days fails.
      writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
        schema: 1,
        status: 'unverified',
        verifiedAt: '2026-12-26',
        expires: '2027-01-20',
        owner: '@deals-owner',
        triggerDigest: digest,
        unverifiedReason: 'no model credential in this environment',
      }))
      probs = verifyBehaviorEvalEvidence(root).problems
      assert.ok(probs.some((p) => p.includes('14')), JSON.stringify(probs))

      // Protocol doc parity: missing SCENARIO_IDS entry or stale 8/8 / 6 核心场景 + 2 负向控制 fails.
      writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
        schema: 1,
        status: 'unverified',
        verifiedAt: '2026-12-26',
        expires: '2027-01-09',
        owner: '@deals-owner',
        triggerDigest: digest,
        unverifiedReason: 'no model credential in this environment',
      }))
      writeFileSync(join(root, 'docs/verification/BEHAVIOR-EVAL-PROTOCOL.md'), '# 6 核心场景 + 2 负向控制\n8/8\n`S1`\n')
      probs = verifyBehaviorEvalEvidence(root).problems
      assert.ok(probs.some((p) => p.includes('BEHAVIOR-EVAL-PROTOCOL.md') && p.includes('U2')), JSON.stringify(probs))
      assert.ok(probs.some((p) => p.includes('8/8')), JSON.stringify(probs))
      assert.ok(probs.some((p) => p.includes('6 核心场景 + 2 负向控制')), JSON.stringify(probs))
    })
  } finally {
    if (prevToday === undefined) delete process.env.CODE_INVARIANTS_TODAY
    else process.env.CODE_INVARIANTS_TODAY = prevToday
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
      writeFileSync(join(root, 'docs/verification/behavior-eval-current.json'), JSON.stringify({
        schema: 1,
        status: 'unverified',
        verifiedAt: '2026-12-26',
        expires: '2027-01-09',
        owner: '@deals-owner',
        triggerDigest: baseDigest,
        unverifiedReason: 'no model credential in this environment',
      }))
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
