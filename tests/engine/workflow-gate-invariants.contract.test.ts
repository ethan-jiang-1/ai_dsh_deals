/**
 * Workflow host-path invariants for BUG-520 / 524 / 525 / 529 / 530.
 * Each case asserts the public contract: host exit actions, entry semantic
 * intercept, title normalize, explicit thresholds, and applicableArchetypes.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createArchetypeRegistry } from '../../packages/dsh-deals-butler/src/engine/archetype-registry.ts'
import { loadArchetypeBlueprints } from '../../packages/dsh-deals-butler/src/engine/policy/loader.ts'
import { evaluateDealEconomics } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { evaluateDealWithBlueprint } from '../../packages/dsh-deals-butler/src/engine/policy/index.ts'
import { validateMultiRoleWorkflowSpec } from '../../packages/dsh-deals-butler/src/engine/workflow/waves.ts'
import { applyWorkflowOverride } from '../../packages/dsh-deals-butler/src/engine/workflow/override.ts'
import { dryRunMultiRoleWorkflow, runHostDeterministicOperator } from '../../packages/dsh-deals-butler/src/engine/workflow/runtime.ts'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import {
  ChildRolePolicyStore,
  normalizeWorkflowDealInput,
  runMultiRoleWorkflow,
} from '../../packages/dsh-deals-butler/src/engine/workflow/runner.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const ARCH_ROOT = join(REPO_ROOT, 'packages', 'dsh-deals-butler', 'archetypes')
const COMPANION_ARCH_ROOT = join(REPO_ROOT, 'packages', 'dsh-deals-companion-template', 'archetypes')

const WORKFLOW_BY_ARCHETYPE: Readonly<Record<string, string>> = {
  'fixed-delivery': 'wf-fixed-delivery-sow-audit',
  'trade-epc': 'wf-trade-compliance-cashflow-audit',
  'recurring-saas': 'wf-saas-retention-sla-audit',
  'time-material': 'wf-tm-utilization-rate-audit',
  'milestone-mfg': 'wf-mfg-moq-tooling-audit',
  composite: 'wf-composite-parallel-audit',
}

const SAMPLE_BY_ARCHETYPE: Readonly<Record<string, string>> = {
  'fixed-delivery': '01-fixed-delivery/examples/BJ-2026-1201.json',
  'trade-epc': '02-trade-epc/examples/DEAL-EPC-204.json',
  'recurring-saas': '03-recurring-saas/examples/DEAL-SAAS-308.json',
  'time-material': '04-time-material/examples/DEAL-TM-412.json',
  'milestone-mfg': '05-milestone-mfg/examples/DEAL-OEM-509.json',
  composite: '06a-composite/examples/DEAL-COMP-601.json',
  'general-fallback': '06b-general-fallback/examples/DEAL-TAIL-999.json',
}

function readSampleDeal(relPath: string): any {
  return JSON.parse(readFileSync(join(ARCH_ROOT, relPath), 'utf8')).sampleDeal
}

function makeWorkspace(prefix: string): { workspace: string; dataDir: string } {
  const workspace = mkdtempSync(join(tmpdir(), prefix))
  const dataDir = join(workspace, '生意管家')
  mkdirSync(join(dataDir, '原始资料'), { recursive: true })
  return { workspace, dataDir }
}

function fakeSubagents(structuredFor: (label: string) => unknown) {
  return {
    capacityOf: () => ({ running: 0, limit: 6 }),
    async startActivation(spec: any) {
      return {
        childId: spec.childId,
        name: spec.name,
        result: Promise.resolve({ stopReason: 'completed', structured: structuredFor(String(spec.label ?? '')) }),
        dispose: async () => {},
      }
    },
  }
}

async function runWorkflow(
  wf: any,
  deal: any,
  dataDir: string,
  workspace: string,
  blueprints: readonly any[],
  subagents: any,
) {
  return runMultiRoleWorkflow({
    workflow: wf,
    roleMarkdownById: {},
    dealInput: deal,
    dataDir,
    workspace,
    blueprints,
    parentAgent: { id: 'root', session: { id: 'workflow-gate-invariants' } },
    subagents,
    policyStore: new ChildRolePolicyStore(),
    signal: new AbortController().signal,
  })
}

/** Register the real tool surface with just enough host plumbing for a workflow call. */
function createToolHarness(workspace: string, registry: any, subagents: any): Map<string, any> {
  const tools = new Map<string, any>()
  const ctx: any = {
    tools: {
      register(tool: any) { tools.set(tool.name, tool); return () => {} },
      guard() { return () => {} },
    },
    workingDirectory: {
      async ensure() { return workspace },
      get() { return workspace },
    },
    get(key: string) {
      if (key === 'dealsArchetypes') return registry
      if (key === 'subagents') return subagents
      return undefined
    },
  }
  registerTools(ctx, {})
  return tools
}

function profitableFixedDeal(): any {
  const deal = readSampleDeal('01-fixed-delivery/examples/BJ-2026-1201.json')
  const q = deal.fixedDelivery.quoteInput
  q.quoteAmountCents = q.quoteAmountCents * 2
  q.scopeDefined = true
  q.advanceRatioBps = 5000
  q.warrantyYears = 1
  q.fundingDays = 10
  return deal
}

function passingFixedSubagents() {
  const refs = [{ file: '原始资料/scope.md', excerpt: '甲方确认范围边界清晰，二开另计。' }]
  return fakeSubagents((label) => label.includes('sow-scope-audit')
    ? { scopeLockEvidenceFound: true, freeCustomDevExcluded: true, evidenceRefs: refs, missingDocs: [] }
    : { milestonePaymentClear: true, warrantyBoundaryClear: true, paymentRiskNotes: [], evidenceRefs: refs })
}

function collectNumericLeaves(value: unknown, prefix: string, out: Array<{ path: string; value: number }>): void {
  if (typeof value === 'number' && Number.isFinite(value)) {
    out.push({ path: prefix, value })
    return
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => collectNumericLeaves(item, `${prefix}[${idx}]`, out))
    return
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      collectNumericLeaves(child, prefix === '' ? key : `${prefix}.${key}`, out)
    }
  }
}

function setByPath(root: any, path: string, next: number): void {
  const parts = path.replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean)
  let cur = root
  for (let i = 0; i < parts.length - 1; i += 1) cur = cur[parts[i]]
  cur[parts[parts.length - 1]] = next
}

test('BUG-520: host-deterministic exit gate downgrade-unverified must not end completed/能接', async () => {
  const { workspace, dataDir } = makeWorkspace('deals-kb520-')
  try {
    writeFileSync(join(dataDir, '原始资料', 'scope.md'), '甲方确认范围边界清晰，二开另计。\n')
    const loaded = await loadArchetypeBlueprints(dataDir)
    const wf = loaded.workflows.find((w: any) => w.id === 'wf-fixed-delivery-sow-audit')!
    const deal = profitableFixedDeal()
    const ov = applyWorkflowOverride(wf.v2!, {
      stepOverrides: {
        'host-economics-verdict': {
          extraExitChecks: [{
            id: 'company-policy-hold',
            kind: 'predicate',
            labelZh: '公司策略暂停放行',
            labelEn: 'Company policy hold',
            severity: 'blocker',
            lockLevel: 'policy',
            onFail: 'downgrade-unverified',
            params: { when: { op: 'eq', metric: 'always', value: false } },
          }],
        },
      },
    })
    assert.equal(
      ov.warnings.length,
      0,
      `BUG-520 fixture sanity: override must be an accepted policy tightening: ${ov.warnings.join('; ')}`,
    )
    const res = await runWorkflow(ov.workflow, deal, dataDir, workspace, loaded.blueprints, passingFixedSubagents())
    const hostExit = res.gateReceipts.filter((r: any) => r.stepId === 'host-economics-verdict' && r.phase === 'exit')
    assert.equal(
      hostExit.at(-1)?.action,
      'downgrade-unverified',
      'BUG-520 fixture sanity: the host exit gate actually failed',
    )
    assert.equal(
      hostExit.at(-1)?.checks.find((c: any) => c.checkId === 'company-policy-hold')?.passed,
      false,
      'BUG-520 fixture sanity: the company-policy-hold exit check must fail',
    )
    assert.ok(
      res.status !== 'completed' && res.verdict !== '能接',
      `BUG-520 host-deterministic exit gate returned downgrade-unverified but workflow still reports status=${res.status} verdict=${res.verdict}`,
    )
    assert.equal(res.status, 'degraded')
    assert.equal(res.verdict, '待核实')
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('BUG-520: host-deterministic exit gate escalate-boss must not end completed/能接', async () => {
  const { workspace, dataDir } = makeWorkspace('deals-kb520e-')
  try {
    writeFileSync(join(dataDir, '原始资料', 'scope.md'), '甲方确认范围边界清晰，二开另计。\n')
    const loaded = await loadArchetypeBlueprints(dataDir)
    const wf = loaded.workflows.find((w: any) => w.id === 'wf-fixed-delivery-sow-audit')!
    const ov = applyWorkflowOverride(wf.v2!, {
      stepOverrides: {
        'host-economics-verdict': {
          extraExitChecks: [{
            id: 'company-policy-escalate',
            kind: 'predicate',
            labelZh: '公司策略升级老板',
            labelEn: 'Company policy escalate',
            severity: 'blocker',
            lockLevel: 'policy',
            onFail: 'escalate-boss',
            params: { when: { op: 'eq', metric: 'always', value: false } },
          }],
        },
      },
    })
    assert.equal(ov.warnings.length, 0, ov.warnings.join('; '))
    const res = await runWorkflow(ov.workflow, profitableFixedDeal(), dataDir, workspace, loaded.blueprints, passingFixedSubagents())
    const hostExit = res.gateReceipts.filter((r: any) => r.stepId === 'host-economics-verdict' && r.phase === 'exit')
    assert.equal(hostExit.at(-1)?.action, 'escalate-boss')
    assert.ok(
      res.status !== 'completed' && res.verdict !== '能接',
      `BUG-520 escalate-boss still reports status=${res.status} verdict=${res.verdict}`,
    )
    assert.equal(res.status, 'escalated')
    assert.equal(res.escalated, true)
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('BUG-520: host-deterministic exit gate retry must not end completed/能接', async () => {
  const { workspace, dataDir } = makeWorkspace('deals-kb520r-')
  try {
    writeFileSync(join(dataDir, '原始资料', 'scope.md'), '甲方确认范围边界清晰，二开另计。\n')
    const loaded = await loadArchetypeBlueprints(dataDir)
    const wf = loaded.workflows.find((w: any) => w.id === 'wf-fixed-delivery-sow-audit')!
    const ov = applyWorkflowOverride(wf.v2!, {
      stepOverrides: {
        'host-economics-verdict': {
          maxRetries: 1,
          extraExitChecks: [{
            id: 'host-no-mental-math',
            kind: 'no-mental-math',
            labelZh: '宿主禁心算字段',
            labelEn: 'Host no mental math',
            severity: 'blocker',
            lockLevel: 'policy',
            onFail: 'retry',
            params: { forbidVerdictClaim: true },
          }],
        },
      },
    })
    assert.equal(ov.warnings.length, 0, ov.warnings.join('; '))
    const res = await runWorkflow(ov.workflow, profitableFixedDeal(), dataDir, workspace, loaded.blueprints, passingFixedSubagents())
    const hostExit = res.gateReceipts.filter((r: any) => r.stepId === 'host-economics-verdict' && r.phase === 'exit')
    assert.ok(hostExit.length >= 1, 'host exit gate must run')
    assert.ok(
      hostExit.some((r: any) => r.action === 'retry' || r.action === 'downgrade-unverified'),
      `BUG-520 retry fixture sanity: host exit actions=${hostExit.map((r: any) => r.action).join(',')}`,
    )
    assert.ok(
      res.status !== 'completed' && res.verdict !== '能接',
      `BUG-520 retry still reports status=${res.status} verdict=${res.verdict}`,
    )
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('BUG-524: semantic-invalid trade payload is intercepted before subagents and live does not throw', async () => {
  const { workspace, dataDir } = makeWorkspace('deals-kb524-')
  try {
    writeFileSync(join(dataDir, '原始资料', '返点函.md'), '原厂书面承诺返点 4%。\n')
    const loaded = await loadArchetypeBlueprints(dataDir)
    const wf = loaded.workflows.find((w: any) => w.id === 'wf-trade-compliance-cashflow-audit')!
    const deal = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')
    deal.tradeEpc.customerAdvanceBps = 6000
    deal.tradeEpc.retentionBps = 5000
    const dry = dryRunMultiRoleWorkflow(wf.v2!, normalizeWorkflowDealInput(deal, '2026-12-27'), {
      sourceFiles: ['原始资料/返点函.md'],
    })
    let calls = 0
    const inner = fakeSubagents(() => ({
      rebateLockEvidenceFound: true,
      dealerAuthEvidenceFound: true,
      evidenceRefs: [{ file: '原始资料/返点函.md', excerpt: '原厂书面承诺返点 4%。' }],
      missingDocs: [],
    }))
    const subagents = {
      ...inner,
      async startActivation(spec: any) { calls += 1; return inner.startActivation(spec) },
    }
    let liveOutcome = ''
    let liveThrew = false
    try {
      const res = await runWorkflow(wf.v2!, deal, dataDir, workspace, loaded.blueprints, subagents)
      liveOutcome = `live status=${res.status} verdict=${res.verdict}`
    } catch (error) {
      liveThrew = true
      liveOutcome = `live THREW: ${error instanceof Error ? error.message : String(error)} (after ${calls} subagent activations)`
    }
    const detail = `dry predictedAction=${dry.predictedAction} estimatedLlmCalls=${dry.estimatedLlmCalls}; ${liveOutcome}`
    assert.notEqual(
      dry.predictedAction,
      'ready',
      `BUG-524 semantic-invalid trade payload (advance=6000 + retention=5000) ${detail}`,
    )
    assert.equal(liveThrew, false, `BUG-524 semantic-invalid trade payload ${detail}`)
    assert.equal(calls, 0, `BUG-524 must intercept before subagents: ${detail}`)
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('BUG-524: out-of-range retentionBps is intercepted; a legal trade sample stays dry-run ready', async () => {
  const { workspace, dataDir } = makeWorkspace('deals-kb524b-')
  try {
    writeFileSync(join(dataDir, '原始资料', '返点函.md'), '原厂书面承诺返点 4%。\n')
    const loaded = await loadArchetypeBlueprints(dataDir)
    const wf = loaded.workflows.find((w: any) => w.id === 'wf-trade-compliance-cashflow-audit')!
    const legal = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')
    const legalDry = dryRunMultiRoleWorkflow(wf.v2!, normalizeWorkflowDealInput(legal, '2026-12-27'), {
      sourceFiles: ['原始资料/返点函.md'],
    })
    assert.equal(legalDry.predictedAction, 'ready', 'legal trade sample must remain dry-run ready')

    const deal = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')
    deal.tradeEpc.retentionBps = 6000
    const dry = dryRunMultiRoleWorkflow(wf.v2!, normalizeWorkflowDealInput(deal, '2026-12-27'), {
      sourceFiles: ['原始资料/返点函.md'],
    })
    assert.notEqual(dry.predictedAction, 'ready', 'retentionBps=6000 exceeds kernel 0..5000 and must not be ready')
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('BUG-524: dry-run ready implies live does not throw for mutated numeric example fields', async () => {
  const { workspace, dataDir } = makeWorkspace('deals-kb524p-')
  try {
    const loaded = await loadArchetypeBlueprints(dataDir)
    for (const [archetypeId, wfId] of Object.entries(WORKFLOW_BY_ARCHETYPE)) {
      const wf = loaded.workflows.find((w: any) => w.id === wfId)!
      const sample = readSampleDeal(SAMPLE_BY_ARCHETYPE[archetypeId]!)
      const leaves: Array<{ path: string; value: number }> = []
      collectNumericLeaves(sample, '', leaves)
      for (const leaf of leaves) {
        if (leaf.path === 'asOf') continue
        const mutated = structuredClone(sample)
        const illegal = leaf.value >= 0 ? -1 : 99_999_999
        setByPath(mutated, leaf.path, illegal)
        let kernelThrew = false
        try {
          evaluateDealEconomics(normalizeWorkflowDealInput(mutated, '2026-12-27') as any)
        } catch {
          kernelThrew = true
        }
        if (!kernelThrew) continue
        const dry = dryRunMultiRoleWorkflow(wf.v2!, normalizeWorkflowDealInput(mutated, '2026-12-27'), {
          sourceFiles: ['原始资料/返点函.md'],
        })
        if (dry.predictedAction !== 'ready') continue
        let liveThrew = false
        try {
          await runWorkflow(wf.v2!, mutated, dataDir, workspace, loaded.blueprints, fakeSubagents(() => ({
            scopeLockEvidenceFound: true,
            freeCustomDevExcluded: true,
            milestonePaymentClear: true,
            warrantyBoundaryClear: true,
            rebateLockEvidenceFound: true,
            dealerAuthEvidenceFound: true,
            renewalLocked: true,
            slaBoundaryClear: true,
            timesheetSigned: true,
            handoverBufferDocumented: true,
            yieldStandardDocumented: true,
            bomPriceLocked: true,
            scopeExclusionsDocumented: true,
            evidenceRefs: [],
            missingDocs: [],
            paymentRiskNotes: [],
          })))
        } catch {
          liveThrew = true
        }
        assert.equal(
          liveThrew,
          false,
          `BUG-524 dry-run ready must imply live does not throw: ${archetypeId} ${leaf.path}=${illegal}`,
        )
      }
    }
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('BUG-525: missing title must clarify or not end blocked/不能接', async () => {
  const { workspace, dataDir } = makeWorkspace('deals-kb525-')
  try {
    writeFileSync(join(dataDir, '原始资料', '返点函.md'), '原厂书面承诺返点 4%。\n')
    const loaded = await loadArchetypeBlueprints(dataDir)
    const wf = loaded.workflows.find((w: any) => w.id === 'wf-trade-compliance-cashflow-audit')!
    const deal = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')
    delete (deal as any).title
    const dry = dryRunMultiRoleWorkflow(wf.v2!, normalizeWorkflowDealInput(deal, '2026-12-27'), {
      sourceFiles: ['原始资料/返点函.md'],
    })
    const subagents = fakeSubagents(() => ({
      rebateLockEvidenceFound: true,
      dealerAuthEvidenceFound: true,
      evidenceRefs: [{ file: '原始资料/返点函.md', excerpt: '原厂书面承诺返点 4%。' }],
      missingDocs: [],
    }))
    const res = await runWorkflow(wf.v2!, deal, dataDir, workspace, loaded.blueprints, subagents)
    assert.ok(
      dry.predictedAction !== 'ready' || res.status !== 'blocked',
      `BUG-525 missing title: dry predictedAction=${dry.predictedAction} estimatedLlmCalls=${dry.estimatedLlmCalls} → live status=${res.status} verdict=${res.verdict} (expected clarify or a non-blocked outcome)`,
    )
    assert.notEqual(res.status, 'blocked', `BUG-525 missing title must not surface as blocked: status=${res.status} verdict=${res.verdict}`)
    assert.equal(
      (res.unknowns ?? []).some((item: any) => item.item === '单据输入缺失'),
      false,
      'BUG-525 missing title must not be treated as a missing dealInput',
    )
    const normalized = normalizeWorkflowDealInput(deal, '2026-12-27') as { title?: unknown }
    assert.equal(typeof normalized.title, 'string')
    assert.notEqual(String(normalized.title).trim(), '')
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('BUG-525: missing title on fixed-delivery also stays non-blocked after normalize', async () => {
  const { workspace, dataDir } = makeWorkspace('deals-kb525b-')
  try {
    writeFileSync(join(dataDir, '原始资料', 'scope.md'), '甲方确认范围边界清晰，二开另计。\n')
    const loaded = await loadArchetypeBlueprints(dataDir)
    const wf = loaded.workflows.find((w: any) => w.id === 'wf-fixed-delivery-sow-audit')!
    const deal = profitableFixedDeal()
    delete deal.title
    const res = await runWorkflow(wf.v2!, deal, dataDir, workspace, loaded.blueprints, passingFixedSubagents())
    assert.notEqual(res.status, 'blocked')
    assert.notEqual(res.verdict, '不能接')
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('BUG-529: workflow host operator must honor explicit thresholds like deals_analyze_deal', async () => {
  const { workspace, dataDir } = makeWorkspace('deals-kb529-')
  try {
    mkdirSync(join(dataDir, '定制叠加', 'archetypes', '02-trade-epc'), { recursive: true })
    writeFileSync(
      join(dataDir, '定制叠加', 'archetypes', '02-trade-epc', 'economics.override.json'),
      JSON.stringify({ archetypeId: 'trade-epc', thresholds: { floorNetMarginBps: 0 } }),
    )
    const loaded = await loadArchetypeBlueprints(dataDir)
    const bp = loaded.blueprints.find((b: any) => b.id === 'trade-epc')!
    assert.equal(bp.thresholds.floorNetMarginBps, 0, 'BUG-529 fixture sanity: Layer 1 floor=0 must load')
    const byId = new Map(loaded.blueprints.map((b: any) => [b.id, b] as const))
    const deal = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')
    deal.tradeEpc.floorNetMarginBps = 5000
    deal.tradeEpc.targetNetMarginBps = 5500
    const analyze = evaluateDealWithBlueprint(deal, bp, {}, {
      explicitThresholdKeys: new Set(['floorNetMarginBps', 'targetNetMarginBps']),
      blueprintById: byId,
    }).result
    const host = runHostDeterministicOperator('evaluate-deal-with-audit', {
      dealInput: deal,
      blueprint: bp,
      blueprintById: byId,
      stepOutputs: {},
      gateReceipts: [],
      stepStatuses: {},
    })
    assert.equal(analyze.verdict, '不能接', 'BUG-529 fixture sanity: analyze honors the explicit 5000 bps floor')
    assert.equal(
      host.verdict,
      analyze.verdict,
      `BUG-529 workflow host operator ignored explicit threshold floorNetMarginBps=5000: analyze=${analyze.verdict} host=${host.verdict}`,
    )
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('BUG-529: omitted threshold still reads Layer 1, and live workflow matches analyze', async () => {
  const { workspace, dataDir } = makeWorkspace('deals-kb529b-')
  try {
    mkdirSync(join(dataDir, '定制叠加', 'archetypes', '02-trade-epc'), { recursive: true })
    writeFileSync(
      join(dataDir, '定制叠加', 'archetypes', '02-trade-epc', 'economics.override.json'),
      JSON.stringify({ archetypeId: 'trade-epc', thresholds: { floorNetMarginBps: 0 } }),
    )
    writeFileSync(join(dataDir, '原始资料', '返点函.md'), '原厂书面承诺返点 4%。\n')
    const loaded = await loadArchetypeBlueprints(dataDir)
    const bp = loaded.blueprints.find((b: any) => b.id === 'trade-epc')!
    const byId = new Map(loaded.blueprints.map((b: any) => [b.id, b] as const))
    const omitted = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')
    delete omitted.tradeEpc.floorNetMarginBps
    const analyzeOmitted = evaluateDealWithBlueprint(omitted, bp, {}, {
      explicitThresholdKeys: new Set(),
      blueprintById: byId,
    }).result
    const hostOmitted = runHostDeterministicOperator('evaluate-deal-with-audit', {
      dealInput: omitted,
      blueprint: bp,
      blueprintById: byId,
      stepOutputs: {},
      gateReceipts: [],
      stepStatuses: {},
    })
    assert.equal(hostOmitted.verdict, analyzeOmitted.verdict)

    const wf = loaded.workflows.find((w: any) => w.id === 'wf-trade-compliance-cashflow-audit')!
    const explicit = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')
    explicit.tradeEpc.floorNetMarginBps = 5000
    explicit.tradeEpc.targetNetMarginBps = 5500
    const analyze = evaluateDealWithBlueprint(explicit, bp, {}, {
      explicitThresholdKeys: new Set(['floorNetMarginBps', 'targetNetMarginBps', 'peakCashCapCents', 'logisticsVatRateBps', 'retentionExtraDays']),
      blueprintById: byId,
    }).result
    const live = await runWorkflow(
      wf.v2!,
      explicit,
      dataDir,
      workspace,
      loaded.blueprints,
      fakeSubagents(() => ({
        rebateLockEvidenceFound: true,
        dealerAuthEvidenceFound: true,
        evidenceRefs: [{ file: '原始资料/返点函.md', excerpt: '原厂书面承诺返点 4%。' }],
        missingDocs: [],
      })),
    )
    assert.equal(live.verdict, analyze.verdict, `live workflow verdict ${live.verdict} must match analyze ${analyze.verdict}`)
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('BUG-529: deals_analyze_deal and workflow host share explicit-caller-key semantics (P1 #7)', async () => {
  const { workspace, dataDir } = makeWorkspace('deals-kb529-parity-')
  try {
    mkdirSync(join(dataDir, '定制叠加', 'archetypes', '02-trade-epc'), { recursive: true })
    writeFileSync(
      join(dataDir, '定制叠加', 'archetypes', '02-trade-epc', 'economics.override.json'),
      JSON.stringify({ archetypeId: 'trade-epc', thresholds: { floorNetMarginBps: 0 } }),
    )
    mkdirSync(join(dataDir, '定制叠加', 'archetypes', '01-fixed-delivery'), { recursive: true })
    writeFileSync(
      join(dataDir, '定制叠加', 'archetypes', '01-fixed-delivery', 'economics.override.json'),
      JSON.stringify({ archetypeId: 'fixed-delivery', thresholds: { floorMarginBps: 9000, targetMarginBps: 9500 } }),
    )
    const loaded = await loadArchetypeBlueprints(dataDir)
    const byId = new Map(loaded.blueprints.map((b: any) => [b.id, b] as const))
    const tools = createToolHarness(workspace, undefined, fakeSubagents(() => ({})))
    const analyzeTool = tools.get('deals_analyze_deal')!
    const exec = { agent: { id: 'root', session: { id: 'kb529-parity' } }, signal: new AbortController().signal }

    // Case 1: trade-epc Layer 1 floor=0; omitted vs explicit 600 match between tool and host.
    const tradeOmitted = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')
    delete tradeOmitted.tradeEpc.floorNetMarginBps
    const tradeAnalyze = await analyzeTool.execute({ ...tradeOmitted, asOf: '2026-12-27' }, exec)
    const tradeHost = runHostDeterministicOperator('evaluate-deal-with-audit', {
      dealInput: tradeOmitted,
      blueprint: byId.get('trade-epc')!,
      blueprintById: byId,
      stepOutputs: {},
      gateReceipts: [],
      stepStatuses: {},
    })
    assert.equal(tradeAnalyze.verdict, tradeHost.verdict, `trade-epc parity failed: tool=${tradeAnalyze.verdict} host=${tradeHost.verdict}`)

    // Case 2: profitable fixed-delivery deal (margin between 1800 and 9000 bps).
    // Omitted thresholds inherit Layer 1 floor=9000 (不能接); explicit 1200/1800 overrides Layer 1 (!== 不能接).
    const fdProfitable = {
      ...readSampleDeal('01-fixed-delivery/examples/BJ-2026-1201.json'),
      unknowns: [],
    }
    fdProfitable.fixedDelivery.quoteInput = {
      ...fdProfitable.fixedDelivery.quoteInput,
      quoteAmountCents: 1_500_000_000,
      directCostCents: 400_000_000,
      personDaysHundredths: 100_000,
      dayRateCents: 150_000,
      warrantyYears: 2,
      warrantyRateBps: 100,
      avgFundedCents: 0,
      fundingDays: 0,
      advanceRatioBps: 3000,
      scopeDefined: false,
    }
    const fdOmitted = structuredClone(fdProfitable)
    if (fdOmitted.fixedDelivery.rules) {
      delete fdOmitted.fixedDelivery.rules.floorMarginBps
      delete fdOmitted.fixedDelivery.rules.targetMarginBps
    }
    const fdOmittedAnalyze = await analyzeTool.execute({ ...fdOmitted, asOf: '2026-12-27' }, exec)
    const fdOmittedHost = runHostDeterministicOperator('evaluate-deal-with-audit', {
      dealInput: fdOmitted,
      blueprint: byId.get('fixed-delivery')!,
      blueprintById: byId,
      stepOutputs: {},
      gateReceipts: [],
      stepStatuses: {},
    })
    assert.equal(fdOmittedAnalyze.verdict, '不能接', 'omitted thresholds must inherit Layer 1 floor=9000')
    assert.equal(fdOmittedAnalyze.verdict, fdOmittedHost.verdict, `fixed-delivery omitted parity failed: tool=${fdOmittedAnalyze.verdict} host=${fdOmittedHost.verdict}`)

    const fdExplicit = structuredClone(fdProfitable)
    fdExplicit.fixedDelivery.rules = {
      ...(fdExplicit.fixedDelivery.rules ?? {}),
      floorMarginBps: 1200,
      targetMarginBps: 1800,
    }
    const fdExplicitAnalyze = await analyzeTool.execute({ ...fdExplicit, asOf: '2026-12-27' }, exec)
    const fdExplicitHost = runHostDeterministicOperator('evaluate-deal-with-audit', {
      dealInput: fdExplicit,
      blueprint: byId.get('fixed-delivery')!,
      blueprintById: byId,
      stepOutputs: {},
      gateReceipts: [],
      stepStatuses: {},
    })
    assert.notEqual(fdExplicitAnalyze.verdict, '不能接', 'P1 #7: explicit 1200/1800 equal to Layer 0 default must override Layer 1 floor=9000')
    assert.equal(fdExplicitAnalyze.verdict, fdExplicitHost.verdict, `fixed-delivery explicit parity failed: tool=${fdExplicitAnalyze.verdict} host=${fdExplicitHost.verdict}`)
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('BUG-530: workflow applicableArchetypes must block a mismatched archetype before dry-run/live', async () => {
  const { workspace, dataDir } = makeWorkspace('deals-kb530-')
  const registry = createArchetypeRegistry()
  const dispose = registry.register({ id: 'companion-template', archetypesDir: COMPANION_ARCH_ROOT })
  try {
    writeFileSync(join(dataDir, '原始资料', '授权书.md'), '原厂医疗器械经销授权书，有效期至 2027-12-31。\n')
    const loaded = await loadArchetypeBlueprints(dataDir, { registry })
    const wf = loaded.workflows.find((w: any) => w.id === 'wf-companion-med-compliance-audit')!
    assert.deepEqual(
      wf.v2!.applicableArchetypes,
      ['trade-epc'],
      'BUG-530 fixture sanity: workflow is trade-epc only',
    )
    const deal = readSampleDeal('01-fixed-delivery/examples/BJ-2026-1201.json')
    assert.equal(deal.archetypeId, 'fixed-delivery', 'BUG-530 fixture sanity: deal is fixed-delivery')
    const subagents = fakeSubagents(() => ({
      dealerAuthValid: true,
      evidenceRefs: [{ file: '原始资料/授权书.md', excerpt: '原厂医疗器械经销授权书，有效期至 2027-12-31。' }],
      missingDocs: [],
    }))
    const tools = createToolHarness(workspace, registry, subagents)
    const audit = tools.get('deals_audit_workflow')!
    const exec = { agent: { id: 'root', session: { id: 'kb530' } }, signal: new AbortController().signal }
    const dry = await audit.execute({
      workflowId: 'wf-companion-med-compliance-audit',
      mode: 'dry-run',
      dealInput: deal,
      asOf: '2026-12-27',
    }, exec)
    const dryAction = dry?.dryRun?.predictedAction
    assert.notEqual(
      dryAction,
      'ready',
      `BUG-530 workflow applicableArchetypes=[trade-epc] ran on fixed-delivery deal: dry predictedAction=${dryAction} (deals_audit_workflow must clarify/block before running)`,
    )
    const live = await audit.execute({
      workflowId: 'wf-companion-med-compliance-audit',
      mode: 'live',
      dealInput: deal,
      asOf: '2026-12-27',
    }, exec)
    assert.notEqual(
      live.verdict,
      '能接',
      `BUG-530 workflow applicableArchetypes=[trade-epc] ran on fixed-delivery deal: live status=${live.status} verdict=${live.verdict}`,
    )
    assert.notEqual(live.status, 'completed')
  } finally {
    dispose()
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('BUG-529: stale Layer 0 defaults on the host path must not bypass a Layer 1 floor', async () => {
  const loaded = await loadArchetypeBlueprints(join(REPO_ROOT, 'deals-workspace', '生意管家'))
  const baseBp = loaded.blueprints.find((b: any) => b.id === 'fixed-delivery')!
  const strictBp = {
    ...baseBp,
    origin: 'company-config' as const,
    thresholds: { ...baseBp.thresholds, floorMarginBps: 2500, targetMarginBps: 3000 },
    overriddenThresholdKeys: ['floorMarginBps', 'targetMarginBps'],
  }
  const host = runHostDeterministicOperator('evaluate-deal-with-audit', {
    dealInput: {
      dealId: 'BJ-STRICT-1',
      title: '测试叠加不绕过',
      customer: '测试客户',
      asOf: '2026-12-18',
      archetypeId: 'fixed-delivery',
      fixedDelivery: {
        quoteInput: {
          quoteAmountCents: 1_000_000_000,
          vatRateBps: 600,
          directCostCents: 520_000_000,
          personDaysHundredths: 100_000,
          dayRateCents: 180_000,
          plannedDurationDays: 180,
          warrantyYears: 2,
          warrantyRateBps: 100,
          avgFundedCents: 300_000_000,
          annualCapitalRateBps: 600,
          fundingDays: 90,
          surchargeRateBps: 1200,
          advanceRatioBps: 3000,
          scopeDefined: true,
        },
        // P1 #7: omitted floor/target inherit Layer 1 2500/3000; explicit 1200/1800 overrides it.
        rules: {
          maxStandardWarrantyYears: 2,
          minAdvanceRatioBps: 3000,
          fundingDaysAlert: 120,
        },
      },
      unknowns: [],
      evidence: [],
    } as any,
    blueprint: strictBp,
    blueprintById: new Map(loaded.blueprints.map((b: any) => [b.id, b.id === 'fixed-delivery' ? strictBp : b])),
    stepOutputs: {
      'sow-scope-audit': { scopeLockEvidenceFound: true, freeCustomDevExcluded: true, evidenceRefs: [], missingDocs: [] },
    },
    gateReceipts: [{
      stepId: 'sow-scope-audit',
      roleId: 'sow-scope-auditor',
      phase: 'exit',
      action: 'pass',
      attempt: 0,
      checks: [],
      downgradedPaths: [],
      failureDiffs: [],
    }],
    stepStatuses: {},
  })
  assert.equal(host.verdict, '不能接', 'omitted threshold must inherit Layer 1 floorMarginBps=2500')
})

test('BUG-530: matching trade-epc deal still runs; empty applicableArchetypes fails validation', async () => {
  const { workspace, dataDir } = makeWorkspace('deals-kb530b-')
  const registry = createArchetypeRegistry()
  const dispose = registry.register({ id: 'companion-template', archetypesDir: COMPANION_ARCH_ROOT })
  try {
    writeFileSync(join(dataDir, '原始资料', '授权书.md'), '原厂医疗器械经销授权书，有效期至 2027-12-31。\n')
    const loaded = await loadArchetypeBlueprints(dataDir, { registry })
    const wf = loaded.workflows.find((w: any) => w.id === 'wf-companion-med-compliance-audit')!
    const deal = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')
    const tools = createToolHarness(workspace, registry, fakeSubagents(() => ({
      dealerAuthValid: true,
      evidenceRefs: [{ file: '原始资料/授权书.md', excerpt: '原厂医疗器械经销授权书，有效期至 2027-12-31。' }],
      missingDocs: [],
    })))
    const audit = tools.get('deals_audit_workflow')!
    const exec = { agent: { id: 'root', session: { id: 'kb530b' } }, signal: new AbortController().signal }
    const dry = await audit.execute({
      workflowId: 'wf-companion-med-compliance-audit',
      mode: 'dry-run',
      dealInput: deal,
      asOf: '2026-12-27',
    }, exec)
    assert.equal(dry?.dryRun?.predictedAction, 'ready', 'matching trade-epc deal must stay dry-run ready')

    const invalid = { ...wf.v2!, applicableArchetypes: [] }
    const validated = validateMultiRoleWorkflowSpec(invalid)
    assert.equal(validated.ok, false, 'empty applicableArchetypes must fail validation')
    assert.ok(validated.issues.some((issue) => issue.jsonPath === 'applicableArchetypes'))
  } finally {
    dispose()
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('BUG-530: missing or blank archetypeId must not complete a restricted companion workflow', async () => {
  const { workspace, dataDir } = makeWorkspace('deals-kb530c-')
  const registry = createArchetypeRegistry()
  const dispose = registry.register({ id: 'companion-template', archetypesDir: COMPANION_ARCH_ROOT })
  try {
    writeFileSync(join(dataDir, '原始资料', '授权书.md'), '原厂医疗器械经销授权书，有效期至 2027-12-31。\n')
    const tools = createToolHarness(workspace, registry, fakeSubagents(() => ({
      dealerAuthValid: true,
      evidenceRefs: [{ file: '原始资料/授权书.md', excerpt: '原厂医疗器械经销授权书，有效期至 2027-12-31。' }],
      missingDocs: [],
    })))
    const audit = tools.get('deals_audit_workflow')!
    const exec = { agent: { id: 'root', session: { id: 'kb530c' } }, signal: new AbortController().signal }
    for (const [label, dealInput] of [
      ['missing', { dealId: 'DEAL-NOARCH', title: 'no archetype', customer: '测试' }],
      ['blank', { dealId: 'DEAL-NOARCH', title: 'blank archetype', customer: '测试', archetypeId: '   ' }],
    ] as const) {
      const dry = await audit.execute({
        workflowId: 'wf-companion-med-compliance-audit',
        mode: 'dry-run',
        dealInput,
        asOf: '2026-12-27',
      }, exec)
      const live = await audit.execute({
        workflowId: 'wf-companion-med-compliance-audit',
        mode: 'live',
        dealInput,
        asOf: '2026-12-27',
      }, exec)
      assert.notEqual(
        dry?.dryRun?.predictedAction,
        'ready',
        `BUG-530 companion ${label} archetypeId must not dry-run ready: predictedAction=${dry?.dryRun?.predictedAction}`,
      )
      assert.notEqual(
        live.verdict,
        '能接',
        `BUG-530 companion ${label} archetypeId ran to live verdict=${live.verdict} status=${live.status}`,
      )
      assert.notEqual(live.status, 'completed', `BUG-530 companion ${label} archetypeId must not complete`)
    }
    const matching = readSampleDeal('02-trade-epc/examples/DEAL-EPC-204.json')
    const dryMatch = await tools.get('deals_audit_workflow')!.execute({
      workflowId: 'wf-companion-med-compliance-audit',
      mode: 'dry-run',
      dealInput: matching,
      asOf: '2026-12-27',
    }, exec)
    assert.equal(dryMatch?.dryRun?.predictedAction, 'ready', 'matching trade-epc deal must stay dry-run ready')
  } finally {
    dispose()
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('BUG-542: dry-run still plans waves when archetypeId is missing or mismatched', async () => {
  const { workspace, dataDir } = makeWorkspace('deals-kb542-')
  try {
    const loaded = await loadArchetypeBlueprints(dataDir)
    const wf = loaded.workflows.find((w: any) => w.id === 'wf-composite-parallel-audit')!
    assert.deepEqual(wf.v2!.applicableArchetypes, ['composite'], 'BUG-542 fixture sanity')

    const emptyDry = dryRunMultiRoleWorkflow(wf.v2!, {}, { sourceFiles: [] })
    assert.equal(emptyDry.valid, true)
    assert.ok(emptyDry.waves.length >= 1, `BUG-542 empty dealInput dry-run must still plan waves, got ${emptyDry.waves.length}`)
    assert.equal(emptyDry.predictedAction, 'clarify')
    assert.equal(emptyDry.estimatedLlmCalls, 0)
    assert.ok(
      emptyDry.clarifyQuestions.some((q) => q.fieldPath === 'archetypeId'),
      'BUG-542 empty dealInput must ask for archetypeId',
    )

    const mismatched = readSampleDeal('01-fixed-delivery/examples/BJ-2026-1201.json')
    assert.equal(mismatched.archetypeId, 'fixed-delivery')
    const mismatchDry = dryRunMultiRoleWorkflow(wf.v2!, mismatched, { sourceFiles: [] })
    assert.ok(mismatchDry.waves.length >= 1, `BUG-542 mismatched archetype dry-run must still plan waves, got ${mismatchDry.waves.length}`)
    assert.notEqual(mismatchDry.predictedAction, 'ready')
    assert.equal(mismatchDry.estimatedLlmCalls, 0)

    const matching = readSampleDeal('06a-composite/examples/DEAL-COMP-601.json')
    const demoLoaded = await loadArchetypeBlueprints(join(REPO_ROOT, 'deals-workspace', '生意管家'))
    const demoWf = demoLoaded.workflows.find((w: any) => w.id === 'wf-composite-parallel-audit')!
    const demoSources = readdirSync(join(REPO_ROOT, 'deals-workspace', '生意管家', '原始资料'))
      .map((name) => `原始资料/${name}`)
    const matchDry = dryRunMultiRoleWorkflow(demoWf.v2!, matching, { sourceFiles: demoSources })
    assert.ok(matchDry.waves.length >= 1)
    assert.equal(matchDry.predictedAction, 'ready', 'matching composite deal must stay dry-run ready')

    const tools = createToolHarness(workspace, undefined, fakeSubagents(() => ({})))
    const audit = tools.get('deals_audit_workflow')!
    const exec = { agent: { id: 'root', session: { id: 'kb542' } }, signal: new AbortController().signal }
    const toolDry = await audit.execute({
      workflowId: 'wf-composite-parallel-audit',
      mode: 'dry-run',
    }, exec)
    assert.equal(toolDry?.ok, true)
    assert.equal(toolDry?.dryRun?.valid, true)
    assert.ok(
      Array.isArray(toolDry?.dryRun?.waves) && toolDry.dryRun.waves.length >= 1,
      `BUG-542 deals_audit_workflow dry-run without dealInput must plan waves, got ${toolDry?.dryRun?.waves?.length}`,
    )
    assert.equal(toolDry?.dryRun?.predictedAction, 'clarify')
    assert.equal(toolDry?.dryRun?.estimatedLlmCalls, 0)

    const live = await audit.execute({
      workflowId: 'wf-composite-parallel-audit',
      mode: 'live',
      dealInput: { dealId: 'DEAL-NOARCH', title: 'no archetype', customer: '测试' },
      asOf: '2026-12-27',
    }, exec)
    assert.notEqual(live.status, 'completed', 'BUG-542 live missing archetypeId must not complete')
    assert.notEqual(live.verdict, '能接')
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})
