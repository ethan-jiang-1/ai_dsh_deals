import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, it } from 'node:test'
import { loadArchetypeBlueprints } from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import type { DealAnalyzeInput } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import {
  evaluateExitGate,
  runHostDeterministicOperator,
} from '../../packages/dsh-deals-butler/src/engine/workflow-gate-core.ts'
import {
  buildRoleTaskPrompt,
  ChildRolePolicyStore,
  runMultiRoleWorkflow,
  type SubagentActivationLike,
  type SubagentsServiceLike,
} from '../../packages/dsh-deals-butler/src/tools/workflow-runner.ts'

const REPO_ROOT = resolve(import.meta.dirname, '../..')
const ARCH_ROOT = join(REPO_ROOT, 'packages', 'dsh-deals-butler', 'archetypes')

function readSampleDeal(rel: string): DealAnalyzeInput {
  const raw = JSON.parse(readFileSync(join(ARCH_ROOT, rel), 'utf8'))
  return (raw.sampleDeal ?? raw.input ?? raw) as DealAnalyzeInput
}

function makeTempDir() {
  const workspace = mkdtempSync(join(tmpdir(), 'deals-wf-wave2-'))
  const dataDir = join(workspace, '生意管家')
  mkdirSync(join(dataDir, '原始资料'), { recursive: true })
  writeFileSync(join(dataDir, '原始资料', '合同原文.md'), '甲方承诺书面锁约条款与原厂返点。\n')
  return { workspace, dataDir }
}

describe('Wave 2 multi-role workflow receipt, retry, stop-the-line & CLI hardening', () => {
  it('reconciles all 6 secondary role structured outputs inside runHostDeterministicOperator (zero dead letters)', async () => {
    const { workspace, dataDir } = makeTempDir()
    try {
      const loaded = await loadArchetypeBlueprints(dataDir)
      const bpById = new Map(loaded.blueprints.map((b) => [b.id, b]))

      const cases: Array<{
        readonly label: string
        readonly sample: string
        readonly archetypeId: string
        readonly operator: 'evaluate-deal-with-audit' | 'reconcile-composite-locks-and-evaluate'
        readonly primaryStepId: string
        readonly primaryOut: Record<string, unknown>
        readonly secondaryStepId: string
        readonly secondaryOut: Record<string, unknown>
        readonly expectedKeyword: RegExp
      }> = [
        {
          label: '01-fixed-delivery',
          sample: '01-fixed-delivery/examples/BJ-2026-1201.json',
          archetypeId: 'fixed-delivery',
          operator: 'evaluate-deal-with-audit',
          primaryStepId: 'sow-scope-audit',
          primaryOut: { scopeLockEvidenceFound: true, freeCustomDevExcluded: true },
          secondaryStepId: 'delivery-payment-review',
          secondaryOut: { milestonePaymentClear: false, warrantyBoundaryClear: false, paymentRiskNotes: [] },
          expectedKeyword: /付款节点|质保边界/,
        },
        {
          label: '02-trade-epc',
          sample: '02-trade-epc/examples/DEAL-EPC-204.json',
          archetypeId: 'trade-epc',
          operator: 'evaluate-deal-with-audit',
          primaryStepId: 'evidence-collect',
          primaryOut: { rebateLockEvidenceFound: true, dealerAuthEvidenceFound: true },
          secondaryStepId: 'cashflow-risk-review',
          secondaryOut: { backToBackAligned: false, arrivalAcceptanceOnly: false, cashRiskNotes: [] },
          expectedKeyword: /背靠背|终验/,
        },
        {
          label: '03-recurring-saas',
          sample: '03-recurring-saas/examples/DEAL-SAAS-308.json',
          archetypeId: 'recurring-saas',
          operator: 'evaluate-deal-with-audit',
          primaryStepId: 'term-lock-audit',
          primaryOut: { renewalLockEvidenceFound: true, earlyTerminationPenaltyFound: true },
          secondaryStepId: 'sla-onboarding-review',
          secondaryOut: { onboardingBoundaryClear: false, annualPrepayConfirmed: false, slaRiskNotes: [] },
          expectedKeyword: /上线实施|预付/,
        },
        {
          label: '04-time-material',
          sample: '04-time-material/examples/DEAL-TM-412.json',
          archetypeId: 'time-material',
          operator: 'evaluate-deal-with-audit',
          primaryStepId: 'rate-settlement-audit',
          primaryOut: { rateSettlementVerified: true, freeCapTrapFound: false },
          secondaryStepId: 'bench-payroll-review',
          secondaryOut: { timesheetCutoffClear: false, handoverBufferDocumented: false, benchRiskNotes: [] },
          expectedKeyword: /工时|交接/,
        },
        {
          label: '05-milestone-mfg',
          sample: '05-milestone-mfg/examples/DEAL-OEM-509.json',
          archetypeId: 'milestone-mfg',
          operator: 'evaluate-deal-with-audit',
          primaryStepId: 'moq-tooling-audit',
          primaryOut: { moqLockEvidenceFound: true, nreRecoveryClauseFound: true },
          secondaryStepId: 'yield-credit-review',
          secondaryOut: { yieldStandardDocumented: false, bomPriceLocked: false, supplyRiskNotes: [] },
          expectedKeyword: /良率|BOM/,
        },
        {
          label: '06a-composite',
          sample: '06a-composite/examples/DEAL-COMP-601.json',
          archetypeId: 'composite',
          operator: 'reconcile-composite-locks-and-evaluate',
          primaryStepId: 'scope-lock-audit',
          primaryOut: { subPackageLocks: [{ subPackageId: 'hw', claimedLocked: true }, { subPackageId: 'impl', claimedLocked: true }] },
          secondaryStepId: 'delivery-ops-audit',
          secondaryOut: { scopeExclusionsDocumented: false, slaBoundaryClear: false, riskNotes: [] },
          expectedKeyword: /排除清单|SLA/,
        },
      ]

      for (const c of cases) {
        const deal = readSampleDeal(c.sample)
        const res = runHostDeterministicOperator(c.operator, {
          dealInput: deal,
          blueprint: bpById.get(c.archetypeId as never),
          blueprintById: bpById,
          stepOutputs: {
            [c.primaryStepId]: c.primaryOut,
            [c.secondaryStepId]: c.secondaryOut,
          },
          stepStatuses: {
            [c.primaryStepId]: 'completed',
            [c.secondaryStepId]: 'completed',
          },
          gateReceipts: [
            { stepId: c.primaryStepId, roleId: 'p', phase: 'exit', action: 'pass', attempt: 0, checks: [], downgradedPaths: [], failureDiffs: [] },
            { stepId: c.secondaryStepId, roleId: 's', phase: 'exit', action: 'pass', attempt: 0, checks: [], downgradedPaths: [], failureDiffs: [] },
          ],
        })
        const matched = res.injectedUnknowns.some((u) => c.expectedKeyword.test(`${u.item} ${u.reason}`))
        assert.equal(matched, true, `${c.label}: secondary step negative flags must inject blocking unknown, got ${JSON.stringify(res.injectedUnknowns)}`)
        assert.notEqual(res.verdict, '能接', `${c.label}: unresolved secondary review risks must prevent 能接`)
      }
    } finally {
      rmSync(workspace, { recursive: true, force: true })
    }
  })

  it('02-trade-epc evidence-verified triggers retry(1) on forged excerpt and strips unverified flags on downgrade', async () => {
    const { workspace, dataDir } = makeTempDir()
    try {
      const loaded = await loadArchetypeBlueprints(dataDir)
      const epcWf = loaded.workflows.find((w) => w.id === 'wf-trade-compliance-cashflow-audit')!
      const epcDeal = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')

      let collectCalls = 0
      const fakeService: SubagentsServiceLike = {
        startActivation: async (spec) => {
          const isCollect = spec.label.includes('evidence-collect')
          if (isCollect) collectCalls += 1
          return {
            childId: spec.childId,
            name: spec.name,
            result: Promise.resolve({
              stopReason: 'completed',
              structured: isCollect
                ? {
                    rebateLockEvidenceFound: true,
                    dealerAuthEvidenceFound: true,
                    evidenceRefs: [{ file: '原始资料/合同原文.md', excerpt: '不存在的伪造摘录' }],
                    missingDocs: [],
                  }
                : {
                    backToBackAligned: false,
                    arrivalAcceptanceOnly: true,
                    cashRiskNotes: ['存在终验风险'],
                    evidenceRefs: [],
                  },
            }),
            dispose: async () => {},
          }
        },
      }

      const res = await runMultiRoleWorkflow({
        workflow: epcWf.v2!,
        roleMarkdownById: epcWf.roleMarkdownById ?? {},
        dealInput: epcDeal,
        dataDir,
        workspace,
        blueprints: loaded.blueprints,
        parentAgent: { id: 'root', session: { id: 'r-retry' } },
        subagents: fakeService,
        policyStore: new ChildRolePolicyStore(),
        signal: new AbortController().signal,
      })

      assert.equal(collectCalls, 2, 'evidence-verified must trigger retry(1) before downgrade-unverified')
      const evStep = res.steps.find((s) => s.stepId === 'evidence-collect')
      assert.equal(evStep?.attempts, 2)
      assert.equal(evStep?.status, 'degraded')

      // Also verify secondary boolean claim requires evidence when true
      const collectStepSpec = epcWf.v2!.steps.find((s) => s.stepId === 'evidence-collect')!
      const secondaryReceipt = evaluateExitGate(
        collectStepSpec,
        {
          rebateLockEvidenceFound: false,
          dealerAuthEvidenceFound: true,
          evidenceRefs: [],
          missingDocs: [],
        },
        {
          attempt: 1,
          dealInput: epcDeal,
          evidenceVerifier: () => ({ verified: false, reason: 'missing' }),
        },
      )
      assert.notEqual(secondaryReceipt.action, 'pass', 'dealerAuthEvidenceFound=true with empty evidenceRefs must fail exitGate')
    } finally {
      rmSync(workspace, { recursive: true, force: true })
    }
  })

  it('workflow-runner enforces per-step timeout with dispose() and stops downstream wave on upstream error', { timeout: 1500 }, async () => {
    const { workspace, dataDir } = makeTempDir()
    try {
      const loaded = await loadArchetypeBlueprints(dataDir)
      const epcWf = loaded.workflows.find((w) => w.id === 'wf-trade-compliance-cashflow-audit')!
      const epcDeal = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')

      let disposedCount = 0
      const spawnedLabels: string[] = []
      const fakeService: SubagentsServiceLike = {
        startActivation: async (spec): Promise<SubagentActivationLike> => {
          spawnedLabels.push(spec.label)
          return {
            childId: spec.childId,
            name: spec.name,
            result: new Promise(() => {
              // Intentionally hangs forever to test wall-clock step timeout.
            }),
            dispose: async () => {
              disposedCount += 1
            },
          }
        },
      }

      const started = Date.now()
      const res = await runMultiRoleWorkflow({
        workflow: epcWf.v2!,
        roleMarkdownById: epcWf.roleMarkdownById ?? {},
        dealInput: epcDeal,
        dataDir,
        workspace,
        blueprints: loaded.blueprints,
        parentAgent: { id: 'root', session: { id: 'r-timeout' } },
        subagents: fakeService,
        policyStore: new ChildRolePolicyStore(),
        signal: new AbortController().signal,
        stepTimeoutMs: 40,
      })
      const elapsed = Date.now() - started

      assert.ok(elapsed < 2000, `step timeout must resolve promptly, took ${elapsed}ms`)
      assert.ok(disposedCount >= 1, 'timed-out activation must call dispose()')
      assert.equal(spawnedLabels.some((l) => l.includes('cashflow-risk-review')), false, 'stop-the-line: Wave 2 LLM step must NOT spawn after Wave 1 error')
      const wave2Step = res.steps.find((s) => s.stepId === 'cashflow-risk-review')
      assert.equal(wave2Step?.status, 'skipped')
      assert.notEqual(res.verdict, '能接')
    } finally {
      rmSync(workspace, { recursive: true, force: true })
    }
  })

  it('buildRoleTaskPrompt caps oversized inputSlice JSON within byte budget', async () => {
    const { workspace, dataDir } = makeTempDir()
    try {
      const loaded = await loadArchetypeBlueprints(dataDir)
      const epcWf = loaded.workflows.find((w) => w.id === 'wf-trade-compliance-cashflow-audit')!
      const step = epcWf.v2!.steps[0]
      const hugeSlice = {
        dealId: 'BIG-1',
        evidence: Array.from({ length: 80 }, (_, idx) => ({
          file: `原始资料/doc-${idx}.md`,
          excerpt: '很长的合同条款摘录内容'.repeat(40),
        })),
      }
      const prompt = buildRoleTaskPrompt(step, '', hugeSlice, [], [])
      assert.ok(Buffer.byteLength(prompt, 'utf8') <= 16_384, `prompt must stay bounded, got ${Buffer.byteLength(prompt, 'utf8')} bytes`)
      assert.ok(prompt.includes('BIG-1'), 'bounded prompt must retain key identifier')
    } finally {
      rmSync(workspace, { recursive: true, force: true })
    }
  })

  it('workflow-cli dry-run has default fixtures for all 6 v2 workflows', () => {
    const workflowIds = [
      'wf-fixed-delivery-sow-audit',
      'wf-trade-compliance-cashflow-audit',
      'wf-saas-retention-sla-audit',
      'wf-tm-utilization-rate-audit',
      'wf-mfg-moq-tooling-audit',
      'wf-composite-parallel-audit',
    ]
    for (const wfId of workflowIds) {
      const res = spawnSync(process.execPath, ['tools/deals/workflow-cli.ts', 'dry-run', wfId], {
        cwd: REPO_ROOT,
        encoding: 'utf8',
      })
      assert.equal(res.status, 0, `workflow-cli dry-run ${wfId} failed:\n${res.stdout}\n${res.stderr}`)
      const parsed = JSON.parse(res.stdout) as { predictedAction?: string; clarifyQuestions?: unknown[] }
      assert.equal(parsed.predictedAction, 'ready', `workflow-cli dry-run ${wfId} must load a real default fixture instead of falling back to clarify:\n${res.stdout}`)
      assert.deepEqual(parsed.clarifyQuestions, [])
    }
  })

  it('strips downgradedPaths even when escalate-boss also triggers, and propagates stop-the-line transitively across 3 waves', async () => {
    const { workspace, dataDir } = makeTempDir()
    try {
      const loaded = await loadArchetypeBlueprints(dataDir)
      const baseWf = loaded.workflows.find((w) => w.id === 'wf-trade-compliance-cashflow-audit')!.v2!
      const deal = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')

      // 1) Escalate-boss + unverified downgradedPaths: downstream step must see rebateLocked: false
      const escalateStep0 = {
        ...baseWf.steps[0],
        exitGate: {
          ...baseWf.steps[0].exitGate,
          maxRetries: 0,
          checks: [
            ...baseWf.steps[0].exitGate.checks,
            {
              id: 'force-escalate-policy',
              kind: 'predicate' as const,
              severity: 'blocker' as const,
              lockLevel: 'policy' as const,
              onFail: 'escalate-boss' as const,
              labelZh: '触发升级',
              labelEn: 'Trigger escalate',
              params: { predicate: { op: 'eq', metric: 'always', value: false } },
            },
          ],
        },
      }
      const escalateWf = {
        ...baseWf,
        steps: [escalateStep0, ...baseWf.steps.slice(1)],
      }
      let capturedWave2Prompt = ''
      const fakeEscalateService: SubagentsServiceLike = {
        startActivation: async (spec): Promise<SubagentActivationLike> => {
          if (spec.label.includes('cashflow-risk-review')) {
            capturedWave2Prompt = spec.prompt.map((p) => p.text).join('\n')
            return {
              childId: spec.childId,
              name: spec.name,
              result: Promise.resolve({
                stopReason: 'completed',
                structured: {
                  backToBackAligned: true,
                  arrivalAcceptanceOnly: true,
                  cashRiskNotes: [],
                  evidenceRefs: [],
                },
              }),
              dispose: async () => {},
            }
          }
          return {
            childId: spec.childId,
            name: spec.name,
            result: Promise.resolve({
              stopReason: 'completed',
              structured: {
                rebateLockEvidenceFound: true,
                dealerAuthEvidenceFound: true,
                evidenceRefs: [{ file: '原始资料/not-real.md', excerpt: '不存在的摘录' }],
                missingDocs: ['待老板特批返利协议'],
              },
            }),
            dispose: async () => {},
          }
        },
      }
      const escRes = await runMultiRoleWorkflow({
        workflow: escalateWf,
        roleMarkdownById: {},
        dealInput: deal,
        dataDir,
        workspace,
        blueprints: loaded.blueprints,
        parentAgent: { id: 'root', session: { id: 'r-esc' } },
        subagents: fakeEscalateService,
        policyStore: new ChildRolePolicyStore(),
        signal: new AbortController().signal,
      })
      assert.equal(escRes.escalated, true, 'escalate-boss check must mark workflow escalated')
      assert.ok(capturedWave2Prompt.includes('"rebateLockEvidenceFound": false'), `downgradedPaths must be stripped even under escalate-boss; got prompt:\n${capturedWave2Prompt}`)

      // 2) 3-wave transitive stop-the-line: Wave 0 error -> Wave 1 skipped -> Wave 2 LLM skipped
      const wave2Clone = {
        ...baseWf.steps[1],
        stepId: 'wave2-followup-review',
        dependsOn: ['cashflow-risk-review'],
      }
      const threeWaveWf = {
        ...baseWf,
        steps: [baseWf.steps[0], baseWf.steps[1], wave2Clone, ...baseWf.steps.slice(2)],
      }
      const spawned: string[] = []
      const fake3WaveService: SubagentsServiceLike = {
        startActivation: async (spec): Promise<SubagentActivationLike> => {
          spawned.push(spec.label)
          return {
            childId: spec.childId,
            name: spec.name,
            result: Promise.reject(new Error('wave0 crash')),
            dispose: async () => {},
          }
        },
      }
      const res3 = await runMultiRoleWorkflow({
        workflow: threeWaveWf,
        roleMarkdownById: {},
        dealInput: deal,
        dataDir,
        workspace,
        blueprints: loaded.blueprints,
        parentAgent: { id: 'root', session: { id: 'r-3w' } },
        subagents: fake3WaveService,
        policyStore: new ChildRolePolicyStore(),
        signal: new AbortController().signal,
      })
      assert.equal(spawned.some((s) => s.includes('cashflow-risk-review')), false)
      assert.equal(spawned.some((s) => s.includes('wave2-followup-review')), false, 'Wave 2 LLM step must be skipped transitively when Wave 1 was skipped by stop-the-line')
      assert.equal(res3.steps.find((s) => s.stepId === 'wave2-followup-review')?.status, 'skipped')
    } finally {
      rmSync(workspace, { recursive: true, force: true })
    }
  })
})
