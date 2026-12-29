/**
 * Behavioral seam contract tests for `src/engine/workflow/` and `SubagentRunnerPort`.
 * Exclusively imports domain-root entrypoints so internal refactors keep every test green.
 */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import type { DealAnalyzeInput } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { loadArchetypeBlueprints } from '../../packages/dsh-deals-butler/src/engine/policy/loader.ts'
import { validateWorkflow } from '../../packages/dsh-deals-butler/src/engine/workflow/waves.ts'
import { dryRunWorkflow } from '../../packages/dsh-deals-butler/src/engine/workflow/runtime.ts'
import { type MultiRoleWorkflowSpec, type WorkflowStepSpec } from '../../packages/dsh-deals-butler/src/engine/workflow/contract.ts'
import {
  ChildRolePolicyStore,
  MAX_WORKFLOW_AUDIT_META_BYTES,
  buildWorkflowAuditMeta,
  createDshSubagentRunnerPort,
  createInMemorySubagentRunnerPort,
  isEvidencePathAllowedByScopes,
  runWorkflow,
  type SubagentActivationLike,
  type SubagentRunRequest,
  type SubagentsServiceLike,
} from '../../packages/dsh-deals-butler/src/engine/workflow/runner.ts'

const REPO_ROOT = resolve(import.meta.dirname, '../..')
const ARCH_ROOT = join(REPO_ROOT, 'packages', 'dsh-deals-butler', 'archetypes')

function readSampleDeal(rel: string): DealAnalyzeInput {
  const raw = JSON.parse(readFileSync(join(ARCH_ROOT, rel), 'utf8')) as { sampleDeal?: DealAnalyzeInput; input?: DealAnalyzeInput }
  return (raw.sampleDeal ?? raw.input ?? raw) as DealAnalyzeInput
}

function makeTempWorkspace(prefix: string): { workspace: string; dataDir: string } {
  const workspace = mkdtempSync(join(tmpdir(), prefix))
  const dataDir = join(workspace, '生意管家')
  mkdirSync(join(dataDir, '原始资料'), { recursive: true })
  mkdirSync(join(dataDir, '财务'), { recursive: true })
  writeFileSync(join(dataDir, '原始资料', '返点函.md'), '原厂书面承诺返点 4%，授权经销商资格有效。\n')
  writeFileSync(join(dataDir, '原始资料', '现金流函.md'), '账期背靠背且到货验收即回款。\n')
  writeFileSync(join(dataDir, '财务', '机密.md'), 'internal payroll\n')
  return { workspace, dataDir }
}

test('dryRunWorkflow and runWorkflow share single-track preflight for approval gate, archetype mismatch, skipped steps, and DAG cycles', async () => {
  const { workspace, dataDir } = makeTempWorkspace('deals-wf-preflight-')
  try {
    const loaded = await loadArchetypeBlueprints(dataDir)
    const baseWf = loaded.workflows.find((w) => w.id === 'wf-trade-compliance-cashflow-audit')!.v2!
    const epcDeal = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')
    const memPort = createInMemorySubagentRunnerPort(async () => ({
      stopReason: 'completed',
      structured: {},
    }))

    // 1. humanApprovalGate requiredBeforeStart without humanApproved
    const approvalWf: MultiRoleWorkflowSpec = {
      ...baseWf,
      humanApprovalGate: { requiredBeforeStart: true, promptZh: '请老板先批准启动。' },
    }
    const approvalDry = dryRunWorkflow(approvalWf, epcDeal, { sourceFiles: ['原始资料/返点函.md'] })
    const approvalLive = await runWorkflow({
      workflow: approvalWf,
      roleMarkdownById: {},
      dealInput: epcDeal,
      dataDir,
      workspace,
      blueprints: loaded.blueprints,
      runnerPort: memPort,
      signal: new AbortController().signal,
    })
    assert.equal(approvalDry.predictedAction, 'approval-required')
    assert.equal(approvalLive.status, 'approval-required')
    assert.equal(memPort.calls.length, 0)

    // 2. applicableArchetypes mismatch (both wrong and blank archetypeId)
    for (const badDeal of [{ ...epcDeal, archetypeId: 'fixed-delivery' }, { ...epcDeal, archetypeId: '' }]) {
      const mismatchDry = dryRunWorkflow(baseWf, badDeal, { sourceFiles: ['原始资料/返点函.md'] })
      const mismatchLive = await runWorkflow({
        workflow: baseWf,
        roleMarkdownById: {},
        dealInput: badDeal,
        dataDir,
        workspace,
        blueprints: loaded.blueprints,
        runnerPort: memPort,
        signal: new AbortController().signal,
      })
      assert.equal(mismatchDry.predictedAction, 'clarify')
      assert.equal(mismatchLive.status, 'clarified')
      assert.ok(mismatchDry.clarifyQuestions.some((q) => q.id === 'workflow_archetype_mismatch'))
      assert.ok(mismatchLive.askUserQuestions.some((q) => q.id === 'workflow_archetype_mismatch'))
      assert.equal(memPort.calls.length, 0)
    }

    // 3. step.enabled === false / runWhen false produce matching skip reasons
    const skippedWf: MultiRoleWorkflowSpec = {
      ...baseWf,
      steps: baseWf.steps.map((step: WorkflowStepSpec) => (
        step.stepId === 'cashflow-risk-review'
          ? { ...step, enabled: false }
          : step.stepId === 'evidence-collect'
            ? { ...step, runWhen: { metric: 'rebateRateBps', op: 'gt', value: 9999 } }
            : step
      )),
    }
    const skippedDry = dryRunWorkflow(skippedWf, epcDeal, { sourceFiles: ['原始资料/返点函.md'], humanApproved: true })
    const skippedLive = await runWorkflow({
      workflow: skippedWf,
      roleMarkdownById: {},
      dealInput: epcDeal,
      dataDir,
      workspace,
      blueprints: loaded.blueprints,
      runnerPort: memPort,
      signal: new AbortController().signal,
    })
    assert.equal(skippedDry.waves.flat().find((s) => s.stepId === 'cashflow-risk-review')?.skipReason, 'disabled-by-override')
    assert.equal(skippedLive.steps.find((s) => s.stepId === 'cashflow-risk-review')?.skipReason, 'disabled-by-override')
    assert.equal(skippedDry.waves.flat().find((s) => s.stepId === 'evidence-collect')?.skipReason, 'runWhen-false')
    assert.equal(skippedLive.steps.find((s) => s.stepId === 'evidence-collect')?.skipReason, 'runWhen-false')
    assert.equal(memPort.calls.length, 0)

    // 4. Invalid DAG cycle fails identically in validateWorkflow, dryRunWorkflow, and runWorkflow
    const cyclicWf: MultiRoleWorkflowSpec = {
      ...baseWf,
      steps: baseWf.steps.map((s) => {
        if (s.stepId === 'evidence-collect') return { ...s, dependsOn: ['cashflow-risk-review'] }
        if (s.stepId === 'cashflow-risk-review') return { ...s, dependsOn: ['evidence-collect'] }
        return s
      }),
    }
    assert.equal(validateWorkflow(cyclicWf).ok, false)
    assert.equal(dryRunWorkflow(cyclicWf, epcDeal).valid, false)
    const cyclicLive = await runWorkflow({
      workflow: cyclicWf,
      roleMarkdownById: {},
      dealInput: epcDeal,
      dataDir,
      workspace,
      blueprints: loaded.blueprints,
      runnerPort: memPort,
      signal: new AbortController().signal,
    })
    assert.equal(cyclicLive.ok, false)
    assert.equal(cyclicLive.status, 'error')

    // 5. Unapproved + cyclic or mismatched deal must report the same precedence in dry-run and live
    const unapprovedCyclic: MultiRoleWorkflowSpec = {
      ...cyclicWf,
      humanApprovalGate: { requiredBeforeStart: true, promptZh: '请先批准。' },
    }
    assert.equal(dryRunWorkflow(unapprovedCyclic, epcDeal).valid, false)
    const unapprovedCyclicLive = await runWorkflow({
      workflow: unapprovedCyclic,
      roleMarkdownById: {},
      dealInput: epcDeal,
      dataDir,
      workspace,
      blueprints: loaded.blueprints,
      runnerPort: memPort,
      signal: new AbortController().signal,
    })
    assert.equal(unapprovedCyclicLive.status, 'error')

    assert.equal(dryRunWorkflow(approvalWf, { ...epcDeal, archetypeId: 'fixed-delivery' }).predictedAction, 'clarify')
    const unapprovedMismatchLive = await runWorkflow({
      workflow: approvalWf,
      roleMarkdownById: {},
      dealInput: { ...epcDeal, archetypeId: 'fixed-delivery' },
      dataDir,
      workspace,
      blueprints: loaded.blueprints,
      runnerPort: memPort,
      signal: new AbortController().signal,
    })
    assert.equal(unapprovedMismatchLive.status, 'clarified')
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('runWorkflow executes multi-wave happy path via in-memory SubagentRunnerPort with retry diffs, bounded meta, and scope containment', async () => {
  const { workspace, dataDir } = makeTempWorkspace('deals-wf-inmem-')
  try {
    const loaded = await loadArchetypeBlueprints(dataDir)
    const epcWf = loaded.workflows.find((w) => w.id === 'wf-trade-compliance-cashflow-audit')!.v2!
    const epcDeal = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')

    let evidenceAttempt = 0
    let retryPromptSawDiff = false
    const memPort = createInMemorySubagentRunnerPort(async (req: SubagentRunRequest) => {
      if (req.stepId === 'evidence-collect') {
        evidenceAttempt += 1
        if (evidenceAttempt === 1) {
          // Attempt 0 claims verified rebate with an unverified excerpt (must trigger retry without consuming chip budget)
          return {
            stopReason: 'completed',
            structured: {
              rebateLockEvidenceFound: true,
              dealerAuthEvidenceFound: true,
              evidenceRefs: [{ file: '原始资料/返点函.md', excerpt: '这段话在原文里不存在。' }],
              missingDocs: [],
            },
          }
        }
        retryPromptSawDiff = req.retryDiffs.length > 0 && req.promptText.includes('重试修正指令')
        return {
          stopReason: 'completed',
          structured: {
            rebateLockEvidenceFound: true,
            dealerAuthEvidenceFound: true,
            evidenceRefs: [{ file: '原始资料/返点函.md', excerpt: '原厂书面承诺返点 4%，授权经销商资格有效。' }],
            missingDocs: [],
          },
        }
      }
      return {
        stopReason: 'completed',
        structured: {
          backToBackAligned: true,
          arrivalAcceptanceOnly: true,
          cashRiskNotes: ['核对通过'],
        },
      }
    })

    const started = Date.now()
    const res = await runWorkflow({
      workflow: epcWf,
      roleMarkdownById: {},
      dealInput: epcDeal,
      dataDir,
      workspace,
      blueprints: loaded.blueprints,
      runnerPort: memPort,
      signal: new AbortController().signal,
      asOf: '2026-12-28',
    })
    const elapsedMs = Date.now() - started

    assert.ok(elapsedMs < 2000, `in-memory run should be fast, got ${elapsedMs}ms`)
    assert.equal(evidenceAttempt, 2)
    assert.equal(retryPromptSawDiff, true)
    assert.equal(res.ok, true)
    assert.equal(res.evidenceChips.length, 1, 'rejected attempt 0 must not consume the shared chip budget')
    assert.equal(res.evidenceChips[0]?.verified, true)

    const meta = buildWorkflowAuditMeta({ workflowId: epcWf.id, mode: 'live', dealInput: epcDeal }, { ...res }, dataDir, dataDir)
    assert.ok(Buffer.byteLength(JSON.stringify(meta), 'utf8') <= MAX_WORKFLOW_AUDIT_META_BYTES)

    // Evidence scope containment rejects out-of-scope dir and symlink escape
    assert.equal(isEvidencePathAllowedByScopes(join(dataDir, '原始资料', '返点函.md'), dataDir, ['原始资料/']), true)
    assert.equal(isEvidencePathAllowedByScopes(join(dataDir, '财务', '机密.md'), dataDir, ['原始资料/']), false)
    const escapeLink = join(dataDir, '原始资料', 'link-secret.md')
    symlinkSync(join(dataDir, '财务', '机密.md'), escapeLink)
    assert.equal(isEvidencePathAllowedByScopes(escapeLink, dataDir, ['原始资料/']), false)
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('runWorkflow enforces per-step timeout, parent abort disposal, and maxTotalAgents budget via SubagentRunnerPort', async () => {
  const { workspace, dataDir } = makeTempWorkspace('deals-wf-limits-')
  try {
    const loaded = await loadArchetypeBlueprints(dataDir)
    const epcWf = loaded.workflows.find((w) => w.id === 'wf-trade-compliance-cashflow-audit')!.v2!
    const epcDeal = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')

    // 1. Per-step timeout disposes activation and skips downstream wave
    let timeoutDisposed = 0
    const customHangPort = {
      start: async (req: SubagentRunRequest) => ({
        name: req.name,
        childId: req.childId,
        result: new Promise<never>(() => {}),
        dispose: async () => { timeoutDisposed += 1 },
      }),
    }
    const timeoutRes = await runWorkflow({
      workflow: epcWf,
      roleMarkdownById: {},
      dealInput: epcDeal,
      dataDir,
      workspace,
      blueprints: loaded.blueprints,
      runnerPort: customHangPort,
      signal: new AbortController().signal,
      stepTimeoutMs: 40,
    })
    assert.ok(timeoutDisposed >= 1)
    assert.equal(timeoutRes.steps.find((s) => s.stepId === 'cashflow-risk-review')?.status, 'skipped')
    assert.notEqual(timeoutRes.verdict, '能接')

    // 2. Parent AbortSignal disposes in-flight activation promptly (does not stall until stepTimeoutMs)
    let abortDisposed = 0
    const abortCtrl = new AbortController()
    const abortPort = {
      start: async (req: SubagentRunRequest) => {
        setTimeout(() => abortCtrl.abort(new Error('cancelled-by-parent')), 15)
        return {
          name: req.name,
          childId: req.childId,
          result: new Promise<never>(() => {}),
          dispose: async () => { abortDisposed += 1 },
        }
      },
    }
    const abortStarted = Date.now()
    const abortRes = await runWorkflow({
      workflow: epcWf,
      roleMarkdownById: {},
      dealInput: epcDeal,
      dataDir,
      workspace,
      blueprints: loaded.blueprints,
      runnerPort: abortPort,
      signal: abortCtrl.signal,
      stepTimeoutMs: 10_000,
    })
    const abortElapsed = Date.now() - abortStarted
    assert.equal(abortRes.status, 'aborted')
    assert.ok(abortDisposed >= 1)
    assert.ok(abortElapsed < 400, `parent abort must settle promptly instead of waiting for stepTimeoutMs, took ${abortElapsed}ms`)

    // 3. BUG-338: capacity() returning 0 free slots suppresses spawning cleanly
    const fullCapPort = createInMemorySubagentRunnerPort(
      async () => ({ stopReason: 'completed', structured: {} }),
      { capacity: { running: 3, limit: 3 } },
    )
    const fullCapRes = await runWorkflow({
      workflow: epcWf,
      roleMarkdownById: {},
      dealInput: epcDeal,
      dataDir,
      workspace,
      blueprints: loaded.blueprints,
      runnerPort: fullCapPort,
      signal: new AbortController().signal,
    })
    assert.equal(fullCapPort.calls.length, 0)
    assert.equal(fullCapRes.steps.find((s) => s.stepId === 'evidence-collect')?.status, 'error')
    assert.match(fullCapRes.steps.find((s) => s.stepId === 'evidence-collect')?.note ?? '', /容量/)

    // 4. Runtime maxTotalAgents budget halts excess spawns
    const budgetWf: MultiRoleWorkflowSpec = {
      ...epcWf,
      limits: { ...epcWf.limits, maxTotalAgents: 1 },
    }
    const budgetPort = createInMemorySubagentRunnerPort(async () => ({
      stopReason: 'completed',
      structured: {
        rebateLockEvidenceFound: true,
        dealerAuthEvidenceFound: true,
        evidenceRefs: [{ file: '原始资料/返点函.md', excerpt: '原厂书面承诺返点 4%，授权经销商资格有效。' }],
        missingDocs: [],
      },
    }))
    const budgetRes = await runWorkflow({
      workflow: budgetWf,
      roleMarkdownById: {},
      dealInput: epcDeal,
      dataDir,
      workspace,
      blueprints: loaded.blueprints,
      runnerPort: budgetPort,
      signal: new AbortController().signal,
    })
    assert.equal(budgetPort.calls.length, 1)
    const budgetWave2 = budgetRes.steps.find((s) => s.stepId === 'cashflow-risk-review')
    assert.equal(budgetWave2?.status, 'error')
    assert.match(budgetWave2?.note ?? '', /maxTotalAgents/)
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('createDshSubagentRunnerPort registers child policy before startActivation, forwards DSH invariants, and retains policy after dispose (BUG-377)', async () => {
  const { workspace, dataDir } = makeTempWorkspace('deals-wf-dsh-port-')
  try {
    const policyStore = new ChildRolePolicyStore()
    const parentAgent = { id: 'boss-root' }
    let policySeenAtStart: ReturnType<ChildRolePolicyStore['get']>
    let capturedSpec: Parameters<SubagentsServiceLike['startActivation']>[0] | undefined
    let disposed = false
    const fakeService: SubagentsServiceLike = {
      startActivation: async (spec): Promise<SubagentActivationLike> => {
        capturedSpec = spec
        policySeenAtStart = policyStore.get(spec.childId)
        return {
          childId: spec.childId,
          name: spec.name,
          result: Promise.resolve({ stopReason: 'completed', structured: { ok: true } }),
          dispose: async () => { disposed = true },
        }
      },
    }
    const port = createDshSubagentRunnerPort(fakeService, {
      parentAgent,
      policyStore,
      dataDir,
    })
    const handle = await port.start({
      stepId: 'evidence-collect',
      roleId: 'trade-rebate-auditor',
      label: 'evidence-collect (返点核查)',
      name: 'w1-abcd-rebate-a0',
      childId: 'child-123',
      promptText: '核查原文',
      outputSchema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false },
      allowedTools: ['read', 'structured_output'],
      allowedEvidenceScopes: ['原始资料/'],
      retryDiffs: [],
      signal: new AbortController().signal,
    })
    assert.ok(policySeenAtStart, 'policy must be registered before startActivation runs')
    assert.deepEqual(policySeenAtStart.allowedTools, ['read', 'structured_output'])
    assert.deepEqual(policySeenAtStart.allowedEvidenceScopes, ['原始资料/'])
    assert.equal(policySeenAtStart.dataDir, dataDir)
    assert.equal(capturedSpec?.provider, 'spawn')
    assert.equal(capturedSpec?.delivery, 'caller')
    assert.equal(capturedSpec?.maxDepth, 1)
    assert.equal(capturedSpec?.parent, parentAgent)
    assert.equal(capturedSpec?.cwd, dataDir)
    const out = await handle.result
    assert.equal(out.stopReason, 'completed')
    await handle.dispose()
    assert.equal(disposed, true)
    assert.equal(policyStore.has('child-123'), true, 'BUG-377: policy must stay registered after dispose for continuable children')
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})
