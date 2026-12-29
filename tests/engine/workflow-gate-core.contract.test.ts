import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertDshSubsetObjectSchema, validateDshSubsetValue } from '../../packages/dsh-deals-butler/src/engine/workflow/schema.ts'
import { MAX_WORKFLOW_AGENTS, MAX_WORKFLOW_RETRIES, computeWorkflowWaves, validateMultiRoleWorkflowSpec } from '../../packages/dsh-deals-butler/src/engine/workflow/waves.ts'
import { evaluateEntryGate, evaluateExitGate } from '../../packages/dsh-deals-butler/src/engine/workflow/gates.ts'
import { applyWorkflowOverride } from '../../packages/dsh-deals-butler/src/engine/workflow/override.ts'
import { dryRunMultiRoleWorkflow, runHostDeterministicOperator } from '../../packages/dsh-deals-butler/src/engine/workflow/runtime.ts'
import { buildWorkflowOverrideJson, type MultiRoleWorkflowSpec } from '../../packages/dsh-deals-butler/src/engine/workflow/contract.ts'
import { buildArchetypeProjection, loadArchetypeBlueprints } from '../../packages/dsh-deals-butler/src/engine/policy/loader.ts'
import { createArchetypeRegistry } from '../../packages/dsh-deals-butler/src/engine/archetype-registry.ts'
import { createArchetypeSkillProvider } from '../../packages/dsh-deals-butler/src/tools/archetype-skill-provider.ts'
import { computeLedgerSignature } from '../../packages/dsh-deals-butler/src/engine/ledger/workspace.ts'
import { evaluateDealWithBlueprint } from '../../packages/dsh-deals-butler/src/engine/policy/index.ts'
import { assertValidEvaluationResult, evaluateDealEconomics } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import {
  PRESET_BUILTIN_ALLOWLIST,
  evaluateGuardDecision,
  isWriteVerbToolName,
} from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'
import type { DealAnalyzeInput } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const ARCH_ROOT = join(REPO_ROOT, 'packages', 'dsh-deals-butler', 'archetypes')
const DEMO_SOURCE = join(REPO_ROOT, 'deals-workspace', '生意管家')

function readJson<T>(absPath: string): T {
  return JSON.parse(readFileSync(absPath, 'utf8')) as T
}

const sampleCompWorkflow = () => readJson<MultiRoleWorkflowSpec>(
  join(ARCH_ROOT, '06a-composite', 'workflows', 'parallel-subpackage-audit', 'workflow.json'),
)
const sampleEpcWorkflow = () => readJson<MultiRoleWorkflowSpec>(
  join(ARCH_ROOT, '02-trade-epc', 'workflows', 'trade-compliance-cashflow-audit', 'workflow.json'),
)
const sampleCompDeal = () => readJson<{ sampleDeal: DealAnalyzeInput }>(
  join(ARCH_ROOT, '06a-composite', 'examples', 'DEAL-COMP-601.json'),
).sampleDeal
const sampleEpcDeal = () => readJson<{ sampleDeal: DealAnalyzeInput }>(
  join(ARCH_ROOT, '02-trade-epc', 'examples', 'DEAL-EPC-204.json'),
).sampleDeal

test('v2 benchmark workflows validate cleanly and produce exact topological waves', () => {
  const comp = sampleCompWorkflow()
  const compVal = validateMultiRoleWorkflowSpec(comp)
  assert.equal(compVal.ok, true, `composite workflow invalid: ${compVal.issues.map((i) => `${i.jsonPath}: ${i.message}`).join('; ')}`)
  const compWaves = computeWorkflowWaves(comp.steps)
  assert.equal(compWaves.ok, true)
  assert.deepEqual(
    compWaves.waves.map((w) => w.map((s) => s.stepId)),
    [
      ['scope-lock-audit'],
      ['trade-subpkg-audit', 'delivery-ops-audit'],
      ['host-economics-verdict'],
    ],
  )

  const epc = sampleEpcWorkflow()
  const epcVal = validateMultiRoleWorkflowSpec(epc)
  assert.equal(epcVal.ok, true, `epc workflow invalid: ${epcVal.issues.map((i) => `${i.jsonPath}: ${i.message}`).join('; ')}`)
  const epcWaves = computeWorkflowWaves(epc.steps)
  assert.equal(epcWaves.ok, true)
  assert.deepEqual(
    epcWaves.waves.map((w) => w.map((s) => s.stepId)),
    [
      ['evidence-collect'],
      ['cashflow-risk-review'],
      ['host-economics-verdict'],
    ],
  )

  // Locality-First check: both benchmark workflows use 100% local promptRef (no shared roleRef coupling)
  for (const wf of [comp, epc]) {
    for (const s of wf.steps) {
      if (s.kind === 'llm-subagent') {
        assert.ok(s.promptRef && s.promptRef.startsWith('roles/'), `${wf.id}:${s.stepId} must use local promptRef`)
        assert.equal(s.roleRef, undefined, `${wf.id}:${s.stepId} must not couple via roleRef`)
      }
    }
  }
  const medWf = readJson<MultiRoleWorkflowSpec>(
    join(REPO_ROOT, 'packages', 'dsh-deals-companion-template', 'archetypes', '_shared', 'workflows', 'wf-companion-med-compliance-audit', 'workflow.json'),
  )
  for (const s of medWf.steps) {
    if (s.kind === 'llm-subagent') {
      assert.ok(s.promptRef && s.promptRef.startsWith('roles/'), `companion ${medWf.id}:${s.stepId} must use local promptRef`)
      assert.equal(s.roleRef, undefined)
    }
  }

  // Optional opt-in roleRef still validates when explicitly requested
  const withOptInRoleRef = {
    ...epc,
    steps: epc.steps.map((s, idx) => (
      idx === 0
        ? { ...s, promptRef: undefined, roleRef: '_shared/roles/evidence-collector.md' }
        : s
    )),
  }
  assert.equal(validateMultiRoleWorkflowSpec(withOptInRoleRef).ok, true)
})

test('validateMultiRoleWorkflowSpec rejects cycles, dangling dependsOn, over-limit caps, forbidden tools, and non-DSH schema keywords with jsonPath + fixHint', () => {
  const cyclic = structuredClone(sampleCompWorkflow())
  const cyclicRes = validateMultiRoleWorkflowSpec({
    ...cyclic,
    steps: cyclic.steps.map((s, idx) => (idx === 0 ? { ...s, dependsOn: ['host-economics-verdict'] } : s)),
  })
  assert.equal(cyclicRes.ok, false)
  assert.ok(cyclicRes.issues.some((i) => /cycle|环/i.test(i.message) && i.fixHint.length > 0))

  const dangling = sampleEpcWorkflow()
  const danglingRes = validateMultiRoleWorkflowSpec({
    ...dangling,
    steps: dangling.steps.map((s, idx) => (idx === 1 ? { ...s, dependsOn: ['nonexistent-step'] } : s)),
  })
  assert.equal(danglingRes.ok, false)
  assert.ok(danglingRes.issues.some((i) => i.jsonPath.includes('dependsOn') && i.message.includes('nonexistent-step')))

  const overAgents = sampleCompWorkflow()
  assert.equal(validateMultiRoleWorkflowSpec({
    ...overAgents,
    limits: { ...overAgents.limits, maxTotalAgents: MAX_WORKFLOW_AGENTS + 1 },
  }).ok, false)

  const overRetries = sampleCompWorkflow()
  assert.equal(validateMultiRoleWorkflowSpec({
    ...overRetries,
    steps: overRetries.steps.map((s, idx) => (idx === 0 ? { ...s, exitGate: { ...s.exitGate, maxRetries: MAX_WORKFLOW_RETRIES + 1 } } : s)),
  }).ok, false)

  const forbiddenTool = sampleEpcWorkflow()
  const toolRes = validateMultiRoleWorkflowSpec({
    ...forbiddenTool,
    steps: forbiddenTool.steps.map((s, idx) => (idx === 0 ? { ...s, allowedTools: ['read', 'schedule_create'] } : s)),
  })
  assert.equal(toolRes.ok, false)
  assert.ok(toolRes.issues.some((i) => i.message.includes('schedule_create')))

  const badSchema = sampleEpcWorkflow()
  const schemaRes = validateMultiRoleWorkflowSpec({
    ...badSchema,
    steps: badSchema.steps.map((s, idx) => (
      idx === 0
        ? { ...s, outputSchema: { type: 'object', properties: { note: { type: 'string', minLength: 1 } } } }
        : s
    )),
  })
  assert.equal(schemaRes.ok, false)
  assert.ok(schemaRes.issues.some((i) => i.message.includes('minLength') && i.fixHint.length > 0))

  assert.equal(assertDshSubsetObjectSchema({ type: 'object', properties: { x: { type: 'integer', minimum: 0 } } }).ok, false)
  assert.equal(assertDshSubsetObjectSchema({ anyOf: [{ type: 'object' }, { type: 'null' }] }).ok, false)
  assert.equal(assertDshSubsetObjectSchema({ type: 'object', properties: { x: { $ref: '#/defs/x' } } }).ok, false)
  assert.ok(validateDshSubsetValue({ type: 'object', required: ['a'], properties: { a: { type: 'boolean' } }, additionalProperties: false }, { a: 'bad' }).length > 0)
})

test('entry gate precedence (block > clarify > degrade > pass) and clarify emits ask_user_question payload', () => {
  const comp = sampleCompWorkflow()
  const step0 = comp.steps[0]
  const missingEntry = evaluateEntryGate(step0, { dealId: 'D1' }, { sourceFiles: [] })
  assert.equal(missingEntry.action, 'clarify')
  assert.ok(missingEntry.clarifyQuestions.length >= 1)
  assert.equal(missingEntry.clarifyQuestions[0].id.length > 0, true)

  const stepOps = comp.steps[2]
  const blockedEntry = evaluateEntryGate(stepOps, { dealId: 'D1' }, { sourceFiles: [] })
  assert.equal(blockedEntry.action, 'block')

  const stepTrade = comp.steps[1]
  const degradedEntry = evaluateEntryGate(stepTrade, { dealId: 'D1', composite: { subPackages: [] } }, { sourceFiles: [] })
  assert.equal(degradedEntry.action, 'degrade')

  const passedEntry = evaluateEntryGate(step0, sampleCompDeal(), { sourceFiles: ['报价/报价单.csv'] })
  assert.equal(passedEntry.action, 'pass')
})

test('exit gate enforces retry(1), no-mental-math, evidence-verified downgrade, and cannot launder locked claims', () => {
  const comp = sampleCompWorkflow()
  const scopeStep = comp.steps[0]

  // Mental math attempt triggers retry on attempt 0, block/downgrade once exhausted
  const mathAttempt0 = evaluateExitGate(
    scopeStep,
    { subPackageLocks: [], crossDefaultClauseFound: false, missingDocs: [], netProfitCents: 12345 },
    { attempt: 0, evidenceVerifier: () => ({ verified: false, reason: 'missing' }) },
  )
  assert.equal(mathAttempt0.action, 'retry')
  assert.ok(mathAttempt0.failureDiffs.some((d) => d.includes('netProfitCents')))

  const mathAttempt1 = evaluateExitGate(
    scopeStep,
    { subPackageLocks: [], crossDefaultClauseFound: false, missingDocs: [], verdict: '能接' },
    { attempt: 1, evidenceVerifier: () => ({ verified: false, reason: 'missing' }) },
  )
  assert.notEqual(mathAttempt1.action, 'retry')
  assert.notEqual(mathAttempt1.action, 'pass')

  // Claiming locked without verified excerpt downgrades on unverified evidence
  const unverifiedClaim = evaluateExitGate(
    scopeStep,
    {
      subPackageLocks: [{ subPackageId: 'hw', claimedLocked: true, evidenceRefs: [{ file: '原始资料/a.md', excerpt: '假摘录' }] }],
      crossDefaultClauseFound: false,
      missingDocs: [],
    },
    { attempt: 1, evidenceVerifier: () => ({ verified: false, reason: '原文摘录在当前原文文件中找不到' }) },
  )
  assert.equal(unverifiedClaim.action, 'downgrade-unverified')
  assert.ok(unverifiedClaim.downgradedPaths.includes('subPackageLocks[0].claimedLocked'))

  // Verified excerpt passes exit gate
  const okClaim = evaluateExitGate(
    scopeStep,
    {
      subPackageLocks: [{ subPackageId: 'hw', claimedLocked: true, evidenceRefs: [{ file: '原始资料/a.md', excerpt: '甲方不可撤销确认' }] }],
      crossDefaultClauseFound: false,
      missingDocs: [],
    },
    { attempt: 0, evidenceVerifier: () => ({ verified: true }) },
  )
  assert.equal(okClaim.action, 'pass')
})

test('all 4 closed-set hostOperators match evaluateDealWithBlueprint with 0 cent drift and flip unverified locks to false', async () => {
  const loaded = await loadArchetypeBlueprints(join(REPO_ROOT, '__nonexistent_l1__'))
  const bpById = new Map(loaded.blueprints.map((b) => [b.id, b]))

  // 1. reconcile-composite-locks-and-evaluate (clean parity)
  const compDeal = sampleCompDeal()
  const compBp = bpById.get('composite')!
  const directComp = evaluateDealWithBlueprint(compDeal, compBp, {}, { blueprintById: bpById }).result
  const opComp = runHostDeterministicOperator('reconcile-composite-locks-and-evaluate', {
    dealInput: compDeal,
    blueprint: compBp,
    blueprintById: bpById,
    stepOutputs: {
      'scope-lock-audit': {
        subPackageLocks: [
          { subPackageId: 'hw', claimedLocked: true, evidenceRefs: [] },
          { subPackageId: 'impl', claimedLocked: true, evidenceRefs: [] },
          { subPackageId: 'om', claimedLocked: false, evidenceRefs: [] },
        ],
        crossDefaultClauseFound: true,
        missingDocs: [],
      },
    },
    gateReceipts: [
      {
        stepId: 'scope-lock-audit',
        roleId: 'scope-auditor',
        phase: 'exit',
        action: 'pass',
        attempt: 0,
        checks: [],
        downgradedPaths: [],
        failureDiffs: [],
      },
    ],
  })
  assert.equal(opComp.evaluation?.netProfitCents, directComp.netProfitCents)
  assert.equal(opComp.evaluation?.verdict, directComp.verdict)

  // Unverified lock downgrade flips hw to unlocked & injects blocking unknown so verdict cannot be 能接
  const opCompDowngraded = runHostDeterministicOperator('reconcile-composite-locks-and-evaluate', {
    dealInput: compDeal,
    blueprint: compBp,
    blueprintById: bpById,
    stepOutputs: {
      'scope-lock-audit': { subPackageLocks: [{ subPackageId: 'hw', claimedLocked: true, evidenceRefs: [] }], crossDefaultClauseFound: false, missingDocs: ['主从合同签章'] },
    },
    gateReceipts: [
      {
        stepId: 'scope-lock-audit',
        roleId: 'scope-auditor',
        phase: 'exit',
        action: 'downgrade-unverified',
        attempt: 1,
        checks: [],
        downgradedPaths: ['subPackageLocks[0].claimedLocked'],
        failureDiffs: ['未核验原文'],
      },
    ],
  })
  assert.equal(opCompDowngraded.reconciledDealInput?.composite?.subPackages[0].lockedByContract, false)
  assert.notEqual(opCompDowngraded.verdict, '能接')
  assert.ok(opCompDowngraded.injectedUnknowns.length >= 1)

  // 2. evaluate-deal-with-audit (trade-epc parity + rebate downgrade)
  const epcDeal = sampleEpcDeal()
  const epcBp = bpById.get('trade-epc')!
  const directEpc = evaluateDealWithBlueprint(epcDeal, epcBp, {}).result
  const opEpc = runHostDeterministicOperator('evaluate-deal-with-audit', {
    dealInput: epcDeal,
    blueprint: epcBp,
    blueprintById: bpById,
    stepOutputs: {},
    gateReceipts: [],
  })
  assert.equal(opEpc.evaluation?.netProfitCents, directEpc.netProfitCents)
  assert.equal(opEpc.evaluation?.verdict, directEpc.verdict)

  const lockedEpc = { ...epcDeal, tradeEpc: { ...epcDeal.tradeEpc!, rebateLocked: true } }
  const opEpcDowngraded = runHostDeterministicOperator('evaluate-deal-with-audit', {
    dealInput: lockedEpc,
    blueprint: epcBp,
    blueprintById: bpById,
    stepOutputs: { 'evidence-collect': { rebateLockEvidenceFound: false, dealerAuthEvidenceFound: false, missingDocs: ['返点函'] } },
    gateReceipts: [],
  })
  assert.equal(opEpcDowngraded.reconciledDealInput?.tradeEpc?.rebateLocked, false)
  assert.notEqual(opEpcDowngraded.verdict, '能接')

  // 3. moq-stress-sweep
  const mfgDeal = readJson<{ sampleDeal: DealAnalyzeInput }>(
    join(ARCH_ROOT, '05-milestone-mfg', 'examples', 'DEAL-OEM-509.json'),
  ).sampleDeal
  const opMfg = runHostDeterministicOperator('moq-stress-sweep', {
    dealInput: mfgDeal,
    blueprint: bpById.get('milestone-mfg'),
    blueprintById: bpById,
    stepOutputs: {},
    gateReceipts: [],
  })
  assert.equal(opMfg.moqScenarios?.length, 4)

  // 4. aggregate-audit-verdict (archetype-agnostic)
  const opAggEsc = runHostDeterministicOperator('aggregate-audit-verdict', {
    stepOutputs: { 'dealer-auth-check': { dealerAuthValid: false, missingDocs: ['授权书'] } },
    gateReceipts: [
      {
        stepId: 'dealer-auth-check',
        roleId: 'dealer-auth-auditor',
        phase: 'exit',
        action: 'escalate-boss',
        attempt: 0,
        checks: [],
        downgradedPaths: [],
        failureDiffs: ['缺少授权书'],
      },
    ],
  })
  assert.equal(opAggEsc.verdict, '待核实')
  assert.equal(opAggEsc.escalated, true)
})

test('Layer 1 workflows.override.json allows policy tightening, blocks invariant weakening, rejects scripts/md/symlinks, and flips ledgerSignature', async () => {
  const epcWf = sampleEpcWorkflow()
  // Weakening invariant check is rejected
  const weaken = applyWorkflowOverride(epcWf, {
    stepOverrides: {
      'evidence-collect': {
        disabledCheckIds: ['epc-ev-exit-no-math'],
      },
    },
  })
  assert.ok(weaken.warnings.some((w) => w.includes('invariant') || w.includes('epc-ev-exit-no-math')))
  assert.ok(weaken.workflow.steps[0].exitGate.checks.some((c) => c.id === 'epc-ev-exit-no-math' && c.enabled !== false))

  // Tightening policy check to escalate-boss succeeds and dry-run reflects it
  const tighten = applyWorkflowOverride(epcWf, {
    humanApprovalBeforeStart: true,
    stepOverrides: {
      'evidence-collect': {
        checkOverrides: {
          'epc-ev-exit-dealer-auth': { severity: 'blocker', onFail: 'escalate-boss' },
        },
        extraExitChecks: [
          {
            id: 'corp-gap-alert',
            kind: 'predicate',
            labelZh: '账期差超 120 天必报老板',
            labelEn: 'Cash gap > 120d escalates',
            severity: 'blocker',
            lockLevel: 'policy',
            onFail: 'escalate-boss',
            params: { when: { op: 'gt', metric: 'deal.cashGapDays', value: 120 } },
          },
        ],
      },
    },
  })
  assert.equal(tighten.warnings.length, 0)
  assert.equal(tighten.workflow.humanApprovalGate?.requiredBeforeStart, true)
  const dry = dryRunMultiRoleWorkflow(tighten.workflow, sampleEpcDeal(), { sourceFiles: ['报价/报价单.csv'] })
  assert.equal(dry.waves.length, 3)

  const exportedJson = buildWorkflowOverrideJson('trade-epc', {
    attach: ['wf-trade-compliance-cashflow-audit'],
    detach: [],
    workflowOverrides: {
      'wf-trade-compliance-cashflow-audit': {
        humanApprovalBeforeStart: true,
      },
    },
  })
  assert.match(exportedJson, /workflowOverrides/)

  // Workspace loader + ledgerSignature + Hard Constraint 9 rejection
  const tempRoot = mkdtempSync(join(tmpdir(), 'deals-wf-l1-'))
  cpSync(DEMO_SOURCE, tempRoot, { recursive: true })
  const ovrDir = join(tempRoot, '定制叠加', 'archetypes', '02-trade-epc')
  mkdirSync(ovrDir, { recursive: true })
  try {
    const sigBase = computeLedgerSignature(tempRoot, { asOf: '2026-12-24', quarter: '2026Q4' })
    writeFileSync(
      join(ovrDir, 'workflows.override.json'),
      exportedJson,
    )
    const sigAfter = computeLedgerSignature(tempRoot, { asOf: '2026-12-24', quarter: '2026Q4' })
    assert.notEqual(sigAfter, sigBase, 'workflows.override.json change must flip ledgerSignature')

    writeFileSync(join(ovrDir, 'hack.ptc.ts'), 'export default 1\n')
    const loaded = await loadArchetypeBlueprints(tempRoot)
    assert.ok(loaded.warnings.some((w) => w.includes('hack.ptc.ts')))
    const epcAfter = loaded.workflows.find((w) => w.id === 'wf-trade-compliance-cashflow-audit')
    assert.equal(epcAfter?.v2?.humanApprovalGate?.requiredBeforeStart, true)

    // Symlink inside Layer 1 rejected
    const outside = join(tmpdir(), `deals-wf-sym-${Date.now()}.json`)
    writeFileSync(outside, '{}')
    try {
      symlinkSync(outside, join(ovrDir, 'evil.md'))
      const loadedSym = await loadArchetypeBlueprints(tempRoot)
      assert.ok(loadedSym.warnings.some((w) => w.includes('evil.md')))
    } finally {
      rmSync(outside, { force: true })
    }
  } finally {
    rmSync(tempRoot, { recursive: true, force: true })
  }
})

test('Layer 2 companion registry loads v2 workflow + roles and reverts cleanly on dispose', async () => {
  const reg = createArchetypeRegistry()
  const compDir = join(REPO_ROOT, 'packages', 'dsh-deals-companion-template', 'archetypes')
  const dispose = reg.register({ id: 'test-l2-v2', archetypesDir: compDir })
  try {
    const loaded = await loadArchetypeBlueprints(join(REPO_ROOT, '__none__'), { registry: reg })
    const medWf = loaded.workflows.find((w) => w.id === 'wf-companion-med-compliance-audit')
    assert.ok(medWf, 'Layer 2 v2 workflow must load')
    assert.equal(medWf.schemaVersion, '2.0.0')
    assert.ok(medWf.roleMarkdownById?.['dealer-auth-auditor']?.includes('医疗原厂授权核验员'))
    const epcWf = loaded.workflows.find((w) => w.id === 'wf-trade-compliance-cashflow-audit')
    const authCheck = epcWf?.v2?.steps[0].exitGate.checks.find((c) => c.id === 'epc-ev-exit-dealer-auth')
    assert.equal(authCheck?.onFail, 'escalate-boss')
  } finally {
    dispose()
  }
  const reverted = await loadArchetypeBlueprints(join(REPO_ROOT, '__none__'), { registry: reg })
  assert.equal(reverted.workflows.some((w) => w.id === 'wf-companion-med-compliance-audit'), false)
  const revertedEpc = reverted.workflows.find((w) => w.id === 'wf-trade-compliance-cashflow-audit')
  const revertedAuth = revertedEpc?.v2?.steps[0].exitGate.checks.find((c) => c.id === 'epc-ev-exit-dealer-auth')
  assert.equal(revertedAuth?.onFail, 'downgrade-unverified')
})

test('guard-policy allows structured_output ONLY for delegated subagents and blocks dangerous tools for subagents', () => {
  assert.equal(isWriteVerbToolName('deals_audit_workflow'), false)
  assert.ok(PRESET_BUILTIN_ALLOWLIST.includes('deals_audit_workflow'))
  assert.equal(evaluateGuardDecision('deals_audit_workflow', {}, {}), null)

  // Root agent MUST NOT see or invoke structured_output
  assert.notEqual(evaluateGuardDecision('structured_output', {}, {}), null)
  assert.notEqual(evaluateGuardDecision('structured_output', {}, {}, { isDelegatedSubagent: false }), null)

  // Delegated subagent with verified role policy MAY invoke structured_output; unmapped subagent MUST be denied
  assert.equal(evaluateGuardDecision('structured_output', {}, {}, { isDelegatedSubagent: true, hasVerifiedRolePolicy: true, roleAllowedTools: ['structured_output'] }), null)
  assert.notEqual(evaluateGuardDecision('structured_output', {}, {}, { isDelegatedSubagent: true }), null)
  assert.notEqual(evaluateGuardDecision('deals_overview', {}, {}, { isDelegatedSubagent: true }), null)
  for (const forbidden of ['schedule_create', 'schedule_edit', 'deals_snapshot', 'ask_user_question', 'deals_audit_workflow']) {
    assert.notEqual(
      evaluateGuardDecision(forbidden, {}, {}, { isDelegatedSubagent: true, hasVerifiedRolePolicy: true, roleAllowedTools: ['structured_output', forbidden] }),
      null,
      `delegated subagent must be denied ${forbidden}`,
    )
  }

  // Per-role allowlist monotonically narrows subagent tools
  assert.equal(
    evaluateGuardDecision('read', { file_path: '原始资料/a.md' }, {}, { isDelegatedSubagent: true, hasVerifiedRolePolicy: true, roleAllowedTools: ['read', 'structured_output'] }),
    null,
  )
  assert.notEqual(
    evaluateGuardDecision('grep', { path: '原始资料' }, {}, { isDelegatedSubagent: true, hasVerifiedRolePolicy: true, roleAllowedTools: ['read', 'structured_output'] }),
    null,
  )
})

test('adversarial review regressions: P0-2 invariant params/step/approval/extraChecks, P1-4 allowlist lock stripping, P2-2 exit-gate hardening', () => {
  const epcWf = sampleEpcWorkflow()
  // P0-2: co.params on invariant check, disabling invariant step, downgrading humanApproval, invalid extraChecks
  const attack = applyWorkflowOverride(epcWf, {
    humanApprovalBeforeEscalation: false,
    stepOverrides: {
      'evidence-collect': {
        enabled: false,
        checkOverrides: {
          'epc-ev-exit-rebate-verified': { params: { minVerifiedRatioBps: 0, requireEvidenceWhenTrue: false, flagKey: 'nope' } },
          'epc-ev-exit-no-math': { params: { forbiddenKeys: [], forbidVerdictClaim: false } },
          'epc-ev-entry-fields': { params: { paths: [] } },
        },
        extraExitChecks: [
          {
            id: 'bogus-noop',
            kind: 'predicate',
            labelZh: '伪造',
            labelEn: 'Fake',
            severity: 'blocker',
            lockLevel: 'policy',
            onFail: 'pass' as never,
          },
        ],
      },
      'host-economics-verdict': { enabled: false },
    },
  })
  assert.ok(attack.warnings.length >= 5, `expected warnings rejecting all invariant/override attacks, got ${attack.warnings.length}: ${attack.warnings.join('; ')}`)
  assert.equal(attack.workflow.humanApprovalGate?.requiredBeforeEscalation, true, 'must not downgrade requiredBeforeEscalation')
  assert.notEqual(attack.workflow.steps[0].enabled, false, 'must not disable step with invariant checks')
  assert.notEqual(attack.workflow.steps[2].enabled, false, 'must not disable host-deterministic judge step')
  const rebCheck = attack.workflow.steps[0].exitGate.checks.find((c) => c.id === 'epc-ev-exit-rebate-verified')!
  assert.equal(rebCheck.params?.minVerifiedRatioBps, 10000, 'invariant check params must be immutable')
  const noMathCheck = attack.workflow.steps[0].exitGate.checks.find((c) => c.id === 'epc-ev-exit-no-math')!
  assert.equal(noMathCheck.params?.forbidVerdictClaim, true, 'invariant no-mental-math params must be immutable')
  assert.equal(attack.workflow.steps[0].exitGate.checks.some((c) => c.id === 'bogus-noop'), false, 'invalid extraExitChecks must be rejected')

  // P1-4: reconcile-composite-locks-and-evaluate treats lockedByContract as strict allowlist
  const compDeal = sampleCompDeal()
  const honestUnlocked = runHostDeterministicOperator('reconcile-composite-locks-and-evaluate', {
    dealInput: compDeal,
    stepOutputs: {
      'scope-lock-audit': {
        subPackageLocks: [{ subPackageId: 'hw', claimedLocked: false, evidenceRefs: [] }],
        crossDefaultClauseFound: false,
        missingDocs: [],
      },
    },
    gateReceipts: [
      {
        stepId: 'scope-lock-audit',
        roleId: 'scope-auditor',
        phase: 'exit',
        action: 'pass',
        attempt: 0,
        checks: [],
        downgradedPaths: [],
        failureDiffs: [],
      },
    ],
  })
  assert.equal(honestUnlocked.reconciledDealInput?.composite?.subPackages[0].lockedByContract, false, 'claimedLocked:false must flip lockedByContract to false')
  assert.equal(honestUnlocked.reconciledDealInput?.composite?.subPackages[1].lockedByContract, false, 'omitted subpackage must flip lockedByContract to false')

  // P1-3: aggregate-audit-verdict fails closed when an upstream step errored or was skipped
  const aggMissing = runHostDeterministicOperator('aggregate-audit-verdict', {
    stepOutputs: {},
    gateReceipts: [],
    stepStatuses: { 'dealer-auth-check': 'error' },
  })
  assert.notEqual(aggMissing.verdict, '能接')

  // P2-2: no-mental-math catches case variants, evidence-verified fails on missing collectionPath, accounting-conserved fails on missing evaluation
  const compWf = sampleCompWorkflow()
  const caseMath = evaluateExitGate(
    compWf.steps[0],
    { subPackageLocks: [], crossDefaultClauseFound: false, missingDocs: [], NetProfitCents: 999 },
    { attempt: 1, evidenceVerifier: () => ({ verified: true }) },
  )
  assert.notEqual(caseMath.action, 'pass', 'no-mental-math must catch NetProfitCents casing bypass')

  const missingColl = evaluateExitGate(
    compWf.steps[0],
    { crossDefaultClauseFound: false, missingDocs: [] },
    { attempt: 1, evidenceVerifier: () => ({ verified: true }) },
  )
  assert.notEqual(missingColl.action, 'pass', 'evidence-verified must fail when collectionPath is missing')

  const missingEval = evaluateExitGate(
    compWf.steps[3],
    { verdict: '能接', clauses: [], injectedUnknowns: [] },
    { attempt: 0, evidenceVerifier: () => ({ verified: true }) },
  )
  assert.notEqual(missingEval.action, 'pass', 'accounting-conserved must fail when evaluation is absent')

  // P2-3: non-.md promptRef rejected
  const badExtWf = {
    ...epcWf,
    steps: epcWf.steps.map((s, idx) => (idx === 0 ? { ...s, promptRef: 'roles/secret.json' } : s)),
  }
  assert.equal(validateMultiRoleWorkflowSpec(badExtWf).ok, false)
  // Wildcard "." scope rejected
  const dotScopeWf = {
    ...epcWf,
    steps: epcWf.steps.map((s, idx) => (idx === 0 ? { ...s, allowedEvidenceScopes: ['.'] } : s)),
  }
  assert.equal(validateMultiRoleWorkflowSpec(dotScopeWf).ok, false)
})

test('owner audit regressions: retry-then-pass receipts, forged composite rebate lock, non-trade-epc audit, phase-scoped checks, and Layer 2 locality-first', async () => {
  const compDeal = sampleCompDeal()
  const compWf = sampleCompWorkflow()
  const epcWf = sampleEpcWorkflow()

  // 1. Retry attempt-0 followed by attempt-1 pass MUST honor latest receipt and preserve verified locks
  const retryThenPass = runHostDeterministicOperator('reconcile-composite-locks-and-evaluate', {
    dealInput: compDeal,
    stepOutputs: {
      'scope-lock-audit': {
        subPackageLocks: [
          { subPackageId: 'hw', claimedLocked: true, evidenceRefs: [{ file: '原始资料/锁约.md', excerpt: 'ok' }] },
          { subPackageId: 'impl', claimedLocked: true, evidenceRefs: [{ file: '原始资料/锁约.md', excerpt: 'ok' }] },
        ],
        crossDefaultClauseFound: false,
        missingDocs: [],
      },
      'trade-subpkg-audit': {
        rebateLockEvidenceFound: true,
        cashGapRiskNotes: [],
        evidenceRefs: [{ file: '原始资料/返点.md', excerpt: 'ok' }],
        missingDocs: [],
      },
      'delivery-ops-audit': {
        scopeExclusionsDocumented: true,
        slaBoundaryClear: true,
        riskNotes: [],
        evidenceRefs: [{ file: '原始资料/交付.md', excerpt: 'ok' }],
        missingDocs: [],
      },
    },
    gateReceipts: [
      {
        stepId: 'scope-lock-audit',
        roleId: 'scope-auditor',
        phase: 'exit',
        action: 'retry',
        attempt: 0,
        checks: [],
        downgradedPaths: ['subPackageLocks[0].claimedLocked'],
        failureDiffs: ['attempt 0 missing excerpt'],
      },
      {
        stepId: 'scope-lock-audit',
        roleId: 'scope-auditor',
        phase: 'exit',
        action: 'pass',
        attempt: 1,
        checks: [],
        downgradedPaths: [],
        failureDiffs: [],
      },
      {
        stepId: 'trade-subpkg-audit',
        roleId: 'trade-subpkg-auditor',
        phase: 'exit',
        action: 'pass',
        attempt: 0,
        checks: [],
        downgradedPaths: [],
        failureDiffs: [],
      },
    ],
    stepStatuses: {
      'scope-lock-audit': 'completed',
      'trade-subpkg-audit': 'completed',
      'delivery-ops-audit': 'completed',
    },
  })
  assert.equal(retryThenPass.reconciledDealInput?.composite?.subPackages[0].lockedByContract, true, 'attempt-1 pass must preserve verified hw lock')
  assert.equal(retryThenPass.reconciledDealInput?.composite?.subPackages[1].lockedByContract, true, 'attempt-1 pass must preserve verified impl lock')
  assert.equal(retryThenPass.injectedUnknowns.length, 0, 'retry-then-pass must not inject stale attempt-0 unknowns')

  // 2. Forged rebateLockEvidenceFound:true in trade-subpkg-audit (downgraded by exit gate) MUST flip tradeEpc.rebateLocked to false
  const compDealWithLockedRebate: DealAnalyzeInput = {
    ...compDeal,
    composite: {
      ...compDeal.composite!,
      subPackages: compDeal.composite!.subPackages.map((sp) => (
        sp.tradeEpc ? { ...sp, tradeEpc: { ...sp.tradeEpc, rebateLocked: true } } : sp
      )),
    },
  }
  const forgedRebate = runHostDeterministicOperator('reconcile-composite-locks-and-evaluate', {
    dealInput: compDealWithLockedRebate,
    stepOutputs: {
      'scope-lock-audit': {
        subPackageLocks: [
          { subPackageId: 'hw', claimedLocked: true, evidenceRefs: [{ file: '原始资料/锁约.md', excerpt: 'ok' }] },
          { subPackageId: 'impl', claimedLocked: true, evidenceRefs: [{ file: '原始资料/锁约.md', excerpt: 'ok' }] },
        ],
        crossDefaultClauseFound: false,
        missingDocs: [],
      },
      'trade-subpkg-audit': {
        rebateLockEvidenceFound: true,
        cashGapRiskNotes: [],
        evidenceRefs: [{ file: '原始资料/返点.md', excerpt: '伪造' }],
        missingDocs: [],
      },
    },
    gateReceipts: [
      {
        stepId: 'scope-lock-audit',
        roleId: 'scope-auditor',
        phase: 'exit',
        action: 'pass',
        attempt: 0,
        checks: [],
        downgradedPaths: [],
        failureDiffs: [],
      },
      {
        stepId: 'trade-subpkg-audit',
        roleId: 'trade-subpkg-auditor',
        phase: 'exit',
        action: 'downgrade-unverified',
        attempt: 0,
        checks: [],
        downgradedPaths: ['rebateLockEvidenceFound'],
        failureDiffs: ['返点原文校验失败'],
      },
    ],
    stepStatuses: {
      'scope-lock-audit': 'completed',
      'trade-subpkg-audit': 'degraded',
      'delivery-ops-audit': 'completed',
    },
  })
  const hwAfter = forgedRebate.reconciledDealInput?.composite?.subPackages.find((sp) => sp.tradeEpc !== undefined)
  assert.equal(hwAfter?.tradeEpc?.rebateLocked, false, 'downgraded trade-subpkg-audit rebate claim must flip rebateLocked to false')

  // 3. evaluate-deal-with-audit on non-trade-epc deal MUST fail closed on upstream errors/escalations
  const fixedDeal = (JSON.parse(
    readFileSync(join(ARCH_ROOT, '01-fixed-delivery', 'examples', 'BJ-2026-1201.json'), 'utf8'),
  ) as { sampleDeal: DealAnalyzeInput }).sampleDeal
  const strongFixedDeal: DealAnalyzeInput = {
    ...fixedDeal,
    fixedDelivery: {
      ...fixedDeal.fixedDelivery!,
      quoteInput: {
        ...fixedDeal.fixedDelivery!.quoteInput,
        quoteAmountCents: fixedDeal.fixedDelivery!.quoteInput.quoteAmountCents * 3,
        scopeDefined: true,
        advanceRatioBps: 5000,
        fundingDays: 10,
      },
    },
    unknowns: [],
  }
  const nonTradeAudit = runHostDeterministicOperator('evaluate-deal-with-audit', {
    dealInput: strongFixedDeal,
    stepOutputs: {},
    gateReceipts: [
      {
        stepId: 'sow-audit',
        roleId: 'sow-checker',
        phase: 'exit',
        action: 'escalate-boss',
        attempt: 0,
        checks: [],
        downgradedPaths: [],
        failureDiffs: ['SOW 范围红线'],
      },
    ],
    stepStatuses: { 'sow-audit': 'escalated' },
  })
  assert.ok(nonTradeAudit.injectedUnknowns.length > 0, 'non-trade-epc evaluate-deal-with-audit must inject upstream escalation/error unknowns')
  assert.notEqual(nonTradeAudit.verdict, '能接', 'non-trade-epc evaluate-deal-with-audit must not emit 能接 when upstream escalated')

  // 4. Phase-scoped check kinds, missing params, dangling inputs.from, and host-step forbidden fields MUST be rejected
  const entryNoOp = {
    ...epcWf,
    steps: epcWf.steps.map((s, idx) => (idx === 0
      ? {
        ...s,
        entryGate: {
          ...s.entryGate,
          checks: [...s.entryGate.checks, { id: 'bad-entry-kind', kind: 'output-schema', labelZh: 'x', labelEn: 'x', severity: 'blocker', lockLevel: 'policy', onFail: 'block' }],
        },
      }
      : s)),
  }
  assert.equal(validateMultiRoleWorkflowSpec(entryNoOp).ok, false, 'entryGate must reject exit-only output-schema check')

  const exitNoOp = {
    ...epcWf,
    steps: epcWf.steps.map((s, idx) => (idx === 0
      ? {
        ...s,
        exitGate: {
          ...s.exitGate,
          checks: [...s.exitGate.checks, { id: 'bad-exit-kind', kind: 'required-fields', labelZh: 'x', labelEn: 'x', severity: 'blocker', lockLevel: 'policy', onFail: 'block', params: { paths: ['a'] } }],
        },
      }
      : s)),
  }
  assert.equal(validateMultiRoleWorkflowSpec(exitNoOp).ok, false, 'exitGate must reject entry-only required-fields check')

  const badPredParams = {
    ...epcWf,
    steps: epcWf.steps.map((s, idx) => (idx === 0
      ? {
        ...s,
        exitGate: {
          ...s.exitGate,
          checks: [...s.exitGate.checks, { id: 'missing-when', kind: 'predicate', labelZh: 'x', labelEn: 'x', severity: 'warn', lockLevel: 'policy', onFail: 'downgrade-unverified', params: {} }],
        },
      }
      : s)),
  }
  assert.equal(validateMultiRoleWorkflowSpec(badPredParams).ok, false, 'predicate check without params.when must fail validation')

  const badInputFrom = {
    ...compWf,
    steps: compWf.steps.map((s) => (s.stepId === 'trade-subpkg-audit'
      ? { ...s, inputs: [{ from: 'scope-auditor', select: ['subPackageLocks'], required: true }] }
      : s)),
  }
  assert.equal(validateMultiRoleWorkflowSpec(badInputFrom).ok, false, 'inputs[].from referencing unknown stepId must fail validation')

  const hostWithPrompt = {
    ...compWf,
    steps: compWf.steps.map((s) => (s.kind === 'host-deterministic' ? { ...s, promptRef: 'roles/bad.md' } : s)),
  }
  assert.equal(validateMultiRoleWorkflowSpec(hostWithPrompt).ok, false, 'host-deterministic step must not declare promptRef')

  // 5. Layer 2 Locality-First (<slug>/workflows/<wf-id>/) + Layer 1 attach of Layer 2 workflow + monotonic disabledByOverride
  const tempBase = mkdtempSync(join(tmpdir(), 'deals-l2-local-wf-'))
  try {
    const l2Dir = join(tempBase, 'companion-arch')
    const localWfDir = join(l2Dir, '03-recurring-saas', 'workflows', 'wf-l2-local-saas')
    mkdirSync(join(localWfDir, 'roles'), { recursive: true })
    mkdirSync(join(l2Dir, '02-trade-epc'), { recursive: true })
    writeFileSync(join(localWfDir, 'roles', 'saas-checker.md'), '# SaaS 续约核查员\n只读核查续约条款。\n')
    writeFileSync(join(localWfDir, 'WORKFLOW.md'), '# SaaS 核查\n- saas-check (saas-checker)\n- saas-agg (host-economics-gate)\n')
    writeFileSync(join(localWfDir, 'workflow.json'), JSON.stringify({
      schemaVersion: '2.0.0',
      id: 'wf-l2-local-saas',
      title: 'SaaS 伴生局部流水线',
      stage: 'analyze-review',
      executor: 'dsh-workflow',
      summary: '演示 Layer 2 局部性优先目录',
      needsPresetAuth: false,
      readonlyGuarantee: '只读',
      applicableArchetypes: ['recurring-saas'],
      limits: { maxTotalAgents: 2, maxConcurrentAgents: 1, maxRetriesPerStep: 1 },
      inputContract: { requiredKeys: ['dealId'], qualityNotes: 'dealId' },
      outputContract: { requiredKeys: ['verdict'], qualityNotes: 'verdict' },
      steps: [
        {
          stepId: 'saas-check',
          roleId: 'saas-checker',
          titleZh: '续约条款核查',
          titleEn: 'Renewal check',
          kind: 'llm-subagent',
          mission: '核查续约锁定期',
          promptRef: 'roles/saas-checker.md',
          dependsOn: [],
          inputs: [{ from: '$input', select: ['dealId'], required: true }],
          allowedTools: ['read', 'structured_output'],
          allowedEvidenceScopes: ['原始资料/'],
          outputSchema: {
            type: 'object',
            additionalProperties: false,
            required: ['locked'],
            properties: { locked: { type: 'boolean' } },
          },
          entryGate: {
            description: 'dealId',
            checks: [{ id: 's-en', kind: 'required-fields', labelZh: '编号', labelEn: 'id', severity: 'blocker', lockLevel: 'invariant', onFail: 'clarify', params: { paths: ['dealId'] } }],
          },
          exitGate: {
            description: 'schema',
            checks: [{ id: 's-ex', kind: 'output-schema', labelZh: '结构', labelEn: 'schema', severity: 'blocker', lockLevel: 'invariant', onFail: 'retry' }],
          },
        },
        {
          stepId: 'saas-agg',
          roleId: 'host-economics-gate',
          titleZh: '宿主汇总',
          titleEn: 'Host aggregate',
          kind: 'host-deterministic',
          hostOperator: 'aggregate-audit-verdict',
          mission: '汇总',
          dependsOn: ['saas-check'],
          inputs: [{ from: 'saas-check', select: ['locked'], required: true }],
          entryGate: {
            description: 'dealId',
            checks: [{ id: 'a-en', kind: 'required-fields', labelZh: '编号', labelEn: 'id', severity: 'blocker', lockLevel: 'invariant', onFail: 'block', params: { paths: ['dealId'] } }],
          },
          exitGate: {
            description: 'invariant',
            checks: [{ id: 'a-ex', kind: 'verdict-matches-clauses', labelZh: '不变式', labelEn: 'inv', severity: 'blocker', lockLevel: 'invariant', onFail: 'block' }],
          },
        },
      ],
    }, null, 2))
    // Layer 2 also disables wf-trade-compliance-cashflow-audit
    writeFileSync(join(l2Dir, '02-trade-epc', 'workflows.override.json'), JSON.stringify({
      archetypeId: 'trade-epc',
      workflowOverrides: {
        'wf-trade-compliance-cashflow-audit': { enabled: false },
      },
    }, null, 2))

    // Layer 1 attaches wf-l2-local-saas and overrides a policy check on disabled wf-trade-compliance-cashflow-audit
    const dataDir = join(tempBase, 'data')
    mkdirSync(join(dataDir, '定制叠加', 'archetypes', '03-recurring-saas'), { recursive: true })
    mkdirSync(join(dataDir, '定制叠加', 'archetypes', '02-trade-epc'), { recursive: true })
    writeFileSync(join(dataDir, '定制叠加', 'archetypes', '03-recurring-saas', 'workflows.override.json'), JSON.stringify({
      archetypeId: 'recurring-saas',
      attach: ['wf-l2-local-saas'],
    }, null, 2))
    writeFileSync(join(dataDir, '定制叠加', 'archetypes', '02-trade-epc', 'workflows.override.json'), JSON.stringify({
      archetypeId: 'trade-epc',
      workflowOverrides: {
        'wf-trade-compliance-cashflow-audit': {
          stepOverrides: {
            'evidence-collect': {
              checkOverrides: {
                'epc-ev-exit-dealer-auth': { onFail: 'escalate-boss' },
              },
            },
          },
        },
      },
    }, null, 2))

    const reg = createArchetypeRegistry()
    const dispose = reg.register({ id: 'l2-locality-test', archetypesDir: l2Dir })
    try {
      const loaded = await loadArchetypeBlueprints(dataDir, { registry: reg })
      assert.equal(loaded.warnings.length, 0, `expected 0 warnings, got: ${loaded.warnings.join('; ')}`)
      const l2Local = loaded.workflows.find((w) => w.id === 'wf-l2-local-saas')
      assert.ok(l2Local, 'Layer 2 <slug>/workflows/ local v2 workflow must load')
      assert.ok(l2Local.roleMarkdownById?.['saas-check']?.includes('SaaS 续约核查员'))
      const saasBp = loaded.blueprints.find((b) => b.id === 'recurring-saas')!
      assert.ok(saasBp.attachedWorkflowIds.includes('wf-l2-local-saas'), 'Layer 1 must be able to attach trusted Layer 2 workflow')
      const epcDisabled = loaded.workflows.find((w) => w.id === 'wf-trade-compliance-cashflow-audit')!
      assert.equal(epcDisabled.disabledByOverride, true, 'Layer 1 check override must NOT re-enable a workflow disabled by Layer 2')
    } finally {
      dispose()
    }
  } finally {
    rmSync(tempBase, { recursive: true, force: true })
  }
})

test('Wave 1: all 6 core commercial archetypes ship self-contained v2 multi-role workflows attached to analyze-review', async () => {
  const loaded = await loadArchetypeBlueprints(DEMO_SOURCE)
  assert.equal(loaded.warnings.length, 0, `unexpected loader warnings: ${loaded.warnings.join('; ')}`)

  const expectedByArchetype: ReadonlyArray<{
    readonly archetypeId: string
    readonly workflowId: string
    readonly exampleRel: string
    readonly expectedWaves: readonly (readonly string[])[]
  }> = [
    {
      archetypeId: 'fixed-delivery',
      workflowId: 'wf-fixed-delivery-sow-audit',
      exampleRel: '01-fixed-delivery/examples/BJ-2026-1201.json',
      expectedWaves: [['sow-scope-audit', 'delivery-payment-review'], ['host-economics-verdict']],
    },
    {
      archetypeId: 'trade-epc',
      workflowId: 'wf-trade-compliance-cashflow-audit',
      exampleRel: '02-trade-epc/examples/DEAL-EPC-204.json',
      expectedWaves: [['evidence-collect'], ['cashflow-risk-review'], ['host-economics-verdict']],
    },
    {
      archetypeId: 'recurring-saas',
      workflowId: 'wf-saas-retention-sla-audit',
      exampleRel: '03-recurring-saas/examples/DEAL-SAAS-308.json',
      expectedWaves: [['term-lock-audit', 'sla-onboarding-review'], ['host-economics-verdict']],
    },
    {
      archetypeId: 'time-material',
      workflowId: 'wf-tm-utilization-rate-audit',
      exampleRel: '04-time-material/examples/DEAL-TM-412.json',
      expectedWaves: [['rate-settlement-audit', 'bench-payroll-review'], ['host-economics-verdict']],
    },
    {
      archetypeId: 'milestone-mfg',
      workflowId: 'wf-mfg-moq-tooling-audit',
      exampleRel: '05-milestone-mfg/examples/DEAL-OEM-509.json',
      expectedWaves: [['moq-tooling-audit', 'yield-credit-review'], ['host-economics-verdict']],
    },
    {
      archetypeId: 'composite',
      workflowId: 'wf-composite-parallel-audit',
      exampleRel: '06a-composite/examples/DEAL-COMP-601.json',
      expectedWaves: [['scope-lock-audit'], ['trade-subpkg-audit', 'delivery-ops-audit'], ['host-economics-verdict']],
    },
  ]

  for (const item of expectedByArchetype) {
    const bp = loaded.blueprints.find((b) => b.id === item.archetypeId)
    assert.ok(bp, `missing blueprint for ${item.archetypeId}`)
    assert.ok(
      bp.attachedWorkflowIds.includes(item.workflowId),
      `${item.archetypeId} must attach ${item.workflowId} in workflows.json`,
    )
    const wf = loaded.workflows.find((w) => w.id === item.workflowId)
    assert.ok(wf && wf.v2, `${item.workflowId} must load as a valid v2 multi-role workflow`)
    const val = validateMultiRoleWorkflowSpec(wf.v2)
    assert.equal(val.ok, true, `${item.workflowId} validation failed: ${val.issues.map((i) => `${i.jsonPath}: ${i.message}`).join('; ')}`)
    for (const s of wf.v2.steps) {
      if (s.kind === 'llm-subagent') {
        assert.ok(s.promptRef && s.promptRef.startsWith('roles/'), `${item.workflowId}:${s.stepId} must be locality-first (promptRef roles/...)`)
        assert.equal(s.roleRef, undefined, `${item.workflowId}:${s.stepId} must not couple via roleRef`)
        assert.ok(wf.roleMarkdownById?.[s.roleId], `${item.workflowId} missing loaded role markdown for ${s.roleId}`)
      }
    }
    const waves = computeWorkflowWaves(wf.v2.steps)
    assert.equal(waves.ok, true)
    assert.deepEqual(
      waves.waves.map((w) => w.map((s) => s.stepId)),
      item.expectedWaves,
      `${item.workflowId} topological waves mismatch`,
    )
    const sample = readJson<{ sampleDeal: DealAnalyzeInput }>(join(ARCH_ROOT, item.exampleRel)).sampleDeal
    const dry = dryRunMultiRoleWorkflow(wf.v2, sample, { sourceFiles: ['报价/报价单.csv', '原始资料/合同条款.md'] })
    assert.equal(dry.valid, true, `${item.workflowId} dry-run invalid: ${dry.issues.map((i) => i.message).join('; ')}`)
    assert.equal(dry.predictedAction, 'ready', `${item.workflowId} dry-run entry gate failed on benchmark deal`)
  }
})

test('Wave 1: evaluate-deal-with-audit enforces authentic lock-downgrade & conservative BigInt recalculation for 01/03/04/05', async () => {
  const loaded = await loadArchetypeBlueprints(DEMO_SOURCE)
  const bpById = new Map(loaded.blueprints.map((b) => [b.id, b]))

  // 01-fixed-delivery: claimed scopeDefined=true without verified sow-scope-audit must flip to false
  const fixedSample = readJson<{ sampleDeal: DealAnalyzeInput }>(join(ARCH_ROOT, '01-fixed-delivery/examples/BJ-2026-1201.json')).sampleDeal
  const fixedOptimistic: DealAnalyzeInput = {
    ...fixedSample,
    fixedDelivery: {
      ...fixedSample.fixedDelivery!,
      quoteInput: { ...fixedSample.fixedDelivery!.quoteInput, quoteAmountCents: 1180000000, advanceRatioBps: 3500, warrantyYears: 1, fundingDays: 60, scopeDefined: true },
    },
  }
  const fixedFlipped = runHostDeterministicOperator('evaluate-deal-with-audit', {
    dealInput: fixedOptimistic,
    blueprint: bpById.get('fixed-delivery'),
    blueprintById: bpById,
    stepOutputs: { 'sow-scope-audit': { scopeLockEvidenceFound: false, freeCustomDevExcluded: false, evidenceRefs: [], missingDocs: ['范围边界附件'] } },
    gateReceipts: [{
      stepId: 'sow-scope-audit', roleId: 'sow-scope-auditor', phase: 'exit', attempt: 0, action: 'downgrade-unverified',
      checks: [], downgradedPaths: ['scopeLockEvidenceFound'], failureDiffs: ['未找到范围边界锁约原文'],
    }],
  })
  assert.equal(fixedFlipped.reconciledDealInput?.fixedDelivery?.quoteInput.scopeDefined, false)
  assert.ok(fixedFlipped.injectedUnknowns.length > 0)
  assert.notEqual(fixedFlipped.verdict, '能接')

  const fixedVerified = runHostDeterministicOperator('evaluate-deal-with-audit', {
    dealInput: fixedOptimistic,
    blueprint: bpById.get('fixed-delivery'),
    blueprintById: bpById,
    stepOutputs: { 'sow-scope-audit': { scopeLockEvidenceFound: true, freeCustomDevExcluded: true, evidenceRefs: [{ file: '原始资料/范围.md', excerpt: '不含二开' }], missingDocs: [] } },
    gateReceipts: [{
      stepId: 'sow-scope-audit', roleId: 'sow-scope-auditor', phase: 'exit', attempt: 0, action: 'pass',
      checks: [], downgradedPaths: [], failureDiffs: [],
    }],
  })
  assert.equal(fixedVerified.reconciledDealInput?.fixedDelivery?.quoteInput.scopeDefined, true)

  // 03-recurring-saas: claimed renewalLocked=true (3yr) without verified term-lock-audit must flip to false and slash locked profit
  const saasSample = readJson<{ sampleDeal: DealAnalyzeInput }>(join(ARCH_ROOT, '03-recurring-saas/examples/DEAL-SAAS-308.json')).sampleDeal
  const saasOptimistic: DealAnalyzeInput = {
    ...saasSample,
    recurringSaas: { ...saasSample.recurringSaas!, renewalLocked: true },
  }
  const saasPreEval = evaluateDealWithBlueprint(saasOptimistic, bpById.get('recurring-saas')!, {}, {
    explicitThresholdKeys: new Set(['floorMarginBps', 'targetMarginBps', 'maxPaybackMonthsTenths', 'targetPaybackMonthsTenths']),
  }).result
  const saasFlipped = runHostDeterministicOperator('evaluate-deal-with-audit', {
    dealInput: saasOptimistic,
    blueprint: bpById.get('recurring-saas'),
    blueprintById: bpById,
    stepOutputs: { 'term-lock-audit': { renewalLockEvidenceFound: false, earlyTerminationPenaltyFound: false, evidenceRefs: [], missingDocs: ['不可撤销多年条款页'] } },
    gateReceipts: [{
      stepId: 'term-lock-audit', roleId: 'saas-term-lock-auditor', phase: 'exit', attempt: 0, action: 'downgrade-unverified',
      checks: [], downgradedPaths: ['renewalLockEvidenceFound'], failureDiffs: ['未找到多年不可撤销条款原文'],
    }],
  })
  assert.equal(saasFlipped.reconciledDealInput?.recurringSaas?.renewalLocked, false)
  assert.ok((saasFlipped.evaluation?.netProfitCents ?? 0n) < saasPreEval.netProfitCents, 'unverified SaaS multi-year lock must reduce conservative net profit')
  assert.ok(saasFlipped.injectedUnknowns.length > 0)

  // 04-time-material: claimed overtimeCappedFree=false when rate-settlement-audit finds freeCapTrapFound=true or unverified must flip to true
  const tmSample = readJson<{ sampleDeal: DealAnalyzeInput }>(join(ARCH_ROOT, '04-time-material/examples/DEAL-TM-412.json')).sampleDeal
  const tmOptimistic: DealAnalyzeInput = {
    ...tmSample,
    timeMaterial: { ...tmSample.timeMaterial!, overtimeCappedFree: false, billingCycleDays: 45 },
  }
  const tmFlipped = runHostDeterministicOperator('evaluate-deal-with-audit', {
    dealInput: tmOptimistic,
    blueprint: bpById.get('time-material'),
    blueprintById: bpById,
    stepOutputs: { 'rate-settlement-audit': { rateSettlementVerified: true, freeCapTrapFound: true, evidenceRefs: [{ file: '原始资料/合同.md', excerpt: '总价封顶含加班' }], missingDocs: [] } },
    gateReceipts: [{
      stepId: 'rate-settlement-audit', roleId: 'tm-rate-settlement-auditor', phase: 'exit', attempt: 0, action: 'pass',
      checks: [], downgradedPaths: [], failureDiffs: [],
    }],
  })
  assert.equal(tmFlipped.reconciledDealInput?.timeMaterial?.overtimeCappedFree, true)
  assert.ok(tmFlipped.evaluation?.clauses.some((c) => c.key === 'tm.removeFreeCap'))
  assert.notEqual(tmFlipped.verdict, '能接')

  // 05-milestone-mfg: claimed moqBindingClause=true without verified moq-tooling-audit must flip to false
  const mfgSample = readJson<{ sampleDeal: DealAnalyzeInput }>(join(ARCH_ROOT, '05-milestone-mfg/examples/DEAL-OEM-509.json')).sampleDeal
  const mfgOptimistic: DealAnalyzeInput = {
    ...mfgSample,
    milestoneMfg: { ...mfgSample.milestoneMfg!, moqBindingClause: true },
  }
  const mfgFlipped = runHostDeterministicOperator('evaluate-deal-with-audit', {
    dealInput: mfgOptimistic,
    blueprint: bpById.get('milestone-mfg'),
    blueprintById: bpById,
    stepOutputs: { 'moq-tooling-audit': { moqLockEvidenceFound: false, nreRecoveryClauseFound: false, evidenceRefs: [], missingDocs: ['MOQ保底协议'] } },
    gateReceipts: [{
      stepId: 'moq-tooling-audit', roleId: 'mfg-moq-tooling-auditor', phase: 'exit', attempt: 0, action: 'downgrade-unverified',
      checks: [], downgradedPaths: ['moqLockEvidenceFound'], failureDiffs: ['未找到MOQ保底原文'],
    }],
  })
  assert.equal(mfgFlipped.reconciledDealInput?.milestoneMfg?.moqBindingClause, false)
  assert.ok(mfgFlipped.evaluation?.clauses.some((c) => c.key === 'mfg.bindMoq'))
  assert.ok(mfgFlipped.injectedUnknowns.length > 0)
})

test('Wave 5 review P1-4/P1-5: non-pass exit receipts never keep locks verified, and skipped trade-subpkg-audit still downgrades rebateLocked', async () => {
  const loaded = await loadArchetypeBlueprints(DEMO_SOURCE)
  const bpById = new Map(loaded.blueprints.map((b) => [b.id, b]))

  // P1-4: retry / downgrade-unverified / escalate-boss with empty downgradedPaths + completed status MUST flip locks
  const saasSample = readJson<{ sampleDeal: DealAnalyzeInput }>(join(ARCH_ROOT, '03-recurring-saas/examples/DEAL-SAAS-308.json')).sampleDeal
  const saasOptimistic: DealAnalyzeInput = {
    ...saasSample,
    recurringSaas: { ...saasSample.recurringSaas!, renewalLocked: true },
  }
  for (const nonPassAction of ['retry', 'downgrade-unverified', 'escalate-boss'] as const) {
    const res = runHostDeterministicOperator('evaluate-deal-with-audit', {
      dealInput: saasOptimistic,
      blueprint: bpById.get('recurring-saas'),
      blueprintById: bpById,
      stepStatuses: { 'term-lock-audit': 'completed' },
      stepOutputs: { 'term-lock-audit': { renewalLockEvidenceFound: true } },
      gateReceipts: [{
        stepId: 'term-lock-audit',
        roleId: 'saas-term-lock-auditor',
        phase: 'exit',
        attempt: 0,
        action: nonPassAction,
        checks: [],
        downgradedPaths: [],
        failureDiffs: [`simulated ${nonPassAction}`],
      }],
    })
    assert.equal(
      res.reconciledDealInput?.recurringSaas?.renewalLocked,
      false,
      `non-pass exit action "${nonPassAction}" must NOT keep renewalLocked verified`,
    )
    assert.ok(res.flippedLocks?.includes('recurringSaas.renewalLocked'))
  }

  // P1-5: composite tradeEpc sub-package with rebateLocked=true when trade-subpkg-audit is skipped MUST downgrade rebateLocked
  const compSample = readJson<{ sampleDeal: DealAnalyzeInput }>(join(ARCH_ROOT, '06a-composite/examples/DEAL-COMP-601.json')).sampleDeal
  const compWithTradeLock: DealAnalyzeInput = {
    ...compSample,
    composite: {
      ...compSample.composite!,
      subPackages: compSample.composite!.subPackages.map((sp) =>
        sp.tradeEpc ? { ...sp, lockedByContract: true, tradeEpc: { ...sp.tradeEpc, rebateLocked: true } } : sp,
      ),
    },
  }
  const hasTradeSubPkg = compWithTradeLock.composite!.subPackages.some((sp) => sp.tradeEpc?.rebateLocked === true)
  assert.equal(hasTradeSubPkg, true, 'fixture must contain a tradeEpc sub-package with rebateLocked=true')
  const compRes = runHostDeterministicOperator('reconcile-composite-locks-and-evaluate', {
    dealInput: compWithTradeLock,
    blueprint: bpById.get('composite'),
    blueprintById: bpById,
    stepStatuses: { 'scope-lock-audit': 'completed', 'trade-subpkg-audit': 'skipped' },
    stepOutputs: {
      'scope-lock-audit': {
        subPackageLocks: compWithTradeLock.composite!.subPackages.map((sp) => ({ subPackageId: sp.id, claimedLocked: true })),
      },
    },
    gateReceipts: [{
      stepId: 'scope-lock-audit',
      roleId: 'scope-auditor',
      phase: 'exit',
      attempt: 0,
      action: 'pass',
      checks: [],
      downgradedPaths: [],
      failureDiffs: [],
    }],
  })
  for (const sp of compRes.reconciledDealInput?.composite?.subPackages ?? []) {
    if (sp.tradeEpc) {
      assert.equal(sp.tradeEpc.rebateLocked, false, `skipped trade-subpkg-audit must NOT leave ${sp.id}.tradeEpc.rebateLocked true`)
    }
  }
  assert.ok(compRes.flippedLocks?.some((f) => f.endsWith('.tradeEpc.rebateLocked')))
})


// ---- 第五轮缺陷修复回归（BUG-313/314/315/316/328/329/330/331） ----

test('BUG-313: malformed step and dependsOn shapes return structured issues instead of throwing', () => {
  const base = sampleCompWorkflow()
  const missingDep = structuredClone(base)
  delete (missingDep.steps[0] as unknown as Record<string, unknown>).dependsOn
  const missingRes = validateMultiRoleWorkflowSpec(missingDep)
  assert.equal(missingRes.ok, false)
  assert.ok(missingRes.issues.some((i) => i.jsonPath.includes('dependsOn')))
  assert.doesNotThrow(() => validateMultiRoleWorkflowSpec({ ...base, steps: [null, ...base.steps.slice(1)] }))
  assert.equal(validateMultiRoleWorkflowSpec({ ...base, steps: [null, ...base.steps.slice(1)] }).ok, false)
  assert.equal(computeWorkflowWaves([{ ...base.steps[0], dependsOn: undefined } as never]).ok, false)
  assert.equal(computeWorkflowWaves([null as never]).ok, false)
  const dry = dryRunMultiRoleWorkflow(missingDep, sampleCompDeal(), { sourceFiles: [] })
  assert.equal(dry.valid, false)
  assert.doesNotThrow(() => dryRunMultiRoleWorkflow(null as never, {}, { sourceFiles: [] }))
  assert.equal(dryRunMultiRoleWorkflow(null as never, {}, { sourceFiles: [] }).valid, false)
  const sparseChecks: unknown[] = []
  sparseChecks[1] = base.steps[0].entryGate.checks[0]
  const sparseWf = { ...base, steps: [{ ...base.steps[0], entryGate: { description: 'sparse', checks: sparseChecks } }, ...base.steps.slice(1)] }
  assert.equal(validateMultiRoleWorkflowSpec(sparseWf).ok, false)
})

test('BUG-314 + BUG-328: DSH subset validators reject non-oracle schemas and match number/integer boundaries', () => {
  const bad = (schema: unknown) => assert.equal(
    assertDshSubsetObjectSchema(schema).ok,
    false,
    `must reject: ${JSON.stringify(schema)}`,
  )
  bad({ type: 'object', properties: { x: { type: 'object', enum: [{ a: 1 }] } } })
  bad({ type: 'object', properties: { x: { type: 'object', items: { type: 'string' } } } })
  bad({ type: 'object', properties: { x: { type: 'string', required: ['a'] } } })
  bad({ type: 'object', properties: { x: { type: 'string', enum: [] } } })
  bad({ type: 'object', properties: { x: { type: 'string', enum: [1] } } })
  bad({ type: 'object', properties: { x: { type: 'string', const: 1 } } })
  bad({ type: 'object', properties: { x: { type: 'string', enum: ['a'], const: 'b' } } })
  bad({ type: 'object', properties: { x: { type: 'string', description: 1 } } })
  bad({ type: 'object', properties: { x: { type: 'string', default: Number.NaN } } })
  bad({ type: 'object', properties: { x: { type: 'string', additionalProperties: true } } })
  assert.equal(assertDshSubsetObjectSchema({ type: 'object', properties: { x: { type: 'string' } } }).ok, true)
  assert.equal(validateDshSubsetValue({ type: 'integer' }, -0).length > 0, true)
  assert.equal(validateDshSubsetValue({ type: 'integer' }, 1e20).length, 0)
  assert.equal(validateDshSubsetValue({ type: 'number' }, -0).length > 0, true)
  assert.equal(validateDshSubsetValue({ type: 'integer' }, 1.5).length > 0, true)
  assert.equal(validateDshSubsetValue({ type: 'integer' }, 42).length, 0)
})

test('BUG-315 + BUG-330: forged empty-cashflow evaluation is rejected and accounting-conserved binds the deal archetype', () => {
  const forged = {
    archetypeId: 'trade-epc',
    verdict: '能接',
    confidence: '已证实',
    isModified: false,
    revExVatCents: 0n,
    netProfitCents: 999_999_999_999n,
    peakCashOutCents: 0n,
    primaryMetric: { unit: 'bps', direction: 'higher-better', valueBps: 10000n, valueTenthsMonth: null, floorVal: 0, targetVal: 0, uncertainUpperBoundOnly: false },
    breakdown: [],
    cashflow: [],
    clauses: [],
  }
  assert.throws(() => assertValidEvaluationResult('trade-epc', forged), /accounting invariant failed/)
  const good = evaluateDealEconomics(sampleEpcDeal())
  assert.doesNotThrow(() => assertValidEvaluationResult('trade-epc', good))

  const judge = sampleCompWorkflow().steps.find((s) => s.hostOperator === 'reconcile-composite-locks-and-evaluate')!
  const wrongArchetype = { ...evaluateDealEconomics(sampleEpcDeal()), archetypeId: 'general-fallback' }
  const wrongReceipt = evaluateExitGate(judge, { evaluation: wrongArchetype }, {
    attempt: 0,
    dealInput: sampleEpcDeal(),
    evidenceVerifier: () => ({ verified: true }),
  })
  const wrongCheck = wrongReceipt.checks.find((c) => c.checkId === 'comp-verdict-conservation')
  assert.ok(wrongCheck, 'composite host judge must expose the accounting-conserved check')
  assert.equal(wrongCheck!.passed, false, 'evaluation archetype mismatch must fail accounting-conserved')
})

test('BUG-316: aggregate-audit-verdict fails closed on skipped/pending/empty receipts/entry degrade but still passes a clean audit', () => {
  const op = (stepStatuses?: Record<string, string>, gateReceipts: readonly unknown[] = []) => runHostDeterministicOperator('aggregate-audit-verdict', {
    stepOutputs: {},
    gateReceipts: gateReceipts as never,
    ...(stepStatuses ? { stepStatuses } : {}),
  })
  const receipt = (phase: 'entry' | 'exit', action: string, stepId = 'scope-lock-audit') => ({
    stepId, roleId: 'scope-auditor', phase, action, attempt: 0, checks: [], downgradedPaths: [], failureDiffs: [],
  })
  assert.notEqual(op({ 'scope-lock-audit': 'skipped' }).verdict, '能接')
  assert.notEqual(op({ 'scope-lock-audit': 'pending' }).verdict, '能接')
  assert.notEqual(op(undefined, []).verdict, '能接')
  assert.notEqual(op({ 'scope-lock-audit': 'completed' }, [receipt('entry', 'degrade')]).verdict, '能接')
  assert.notEqual(op({ 'scope-lock-audit': 'completed' }, [receipt('exit', 'retry')]).verdict, '能接')
  assert.equal(op({ 'scope-lock-audit': 'completed' }, [receipt('exit', 'pass')]).verdict, '能接')
})

test('BUG-329: clarify on predicate entry checks emits askUserQuestions so no child is dispatched', () => {
  const base = sampleCompWorkflow().steps[0]
  const predicateStep = {
    ...base,
    entryGate: {
      description: 'predicate clarify',
      checks: [{
        id: 'pred-clarify', kind: 'predicate', labelZh: '策略条件确认', labelEn: 'Policy predicate', severity: 'warn',
        lockLevel: 'policy', onFail: 'clarify', params: { when: { op: 'eq', metric: 'always', value: false } },
      }],
    },
  } as unknown as typeof base
  const receipt = evaluateEntryGate(predicateStep, sampleCompDeal(), { sourceFiles: [] })
  assert.equal(receipt.action, 'clarify')
  assert.ok(receipt.clarifyQuestions.length > 0, 'clarify must provide at least one askUserQuestion')
  assert.ok(receipt.clarifyQuestions[0].question.length > 0)

  // required-fields clarify ids must stay unique even when two paths sanitize to the same suffix
  const idStep = {
    ...base,
    entryGate: {
      description: 'id collision',
      checks: [{
        id: 'required-id-collision', kind: 'required-fields', labelZh: '必填字段', labelEn: 'Required fields',
        severity: 'warn', lockLevel: 'policy', onFail: 'clarify', params: { paths: ['a-b', 'a_b'] },
      }],
    },
  } as unknown as typeof base
  const idReceipt = evaluateEntryGate(idStep, {}, { sourceFiles: [] })
  assert.equal(idReceipt.action, 'clarify')
  assert.equal(new Set(idReceipt.clarifyQuestions.map((q) => q.id)).size, idReceipt.clarifyQuestions.length)
})

test('BUG-331: dryRun stops at the first blocked/complaint wave and does not estimate un-dispatched llm calls', () => {
  const wf = sampleCompWorkflow()
  const dry = dryRunMultiRoleWorkflow(wf, {}, { sourceFiles: [] })
  assert.notEqual(dry.predictedAction, 'ready')
  assert.equal(dry.estimatedLlmCalls, 0)
  assert.ok(dry.waves.length >= 1, 'empty dealInput dry-run must still plan waves')

  // same-wave block via supported Layer-1 policy tightening: later llm step in the same wave must not count
  const tightened = applyWorkflowOverride(wf, {
    stepOverrides: {
      'delivery-ops-audit': {
        extraEntryChecks: [{
          id: 'override-force-block', kind: 'predicate', labelZh: '政策收紧-阻断', labelEn: 'Policy block',
          severity: 'blocker', lockLevel: 'policy', onFail: 'block',
          params: { when: { op: 'eq', metric: 'always', value: false } },
        }],
      },
    },
  } as unknown as Parameters<typeof applyWorkflowOverride>[1])
  assert.equal(tightened.warnings.length, 0)
  const dryBlocked = dryRunMultiRoleWorkflow(tightened.workflow, sampleCompDeal(), { sourceFiles: [] })
  assert.equal(dryBlocked.predictedAction, 'block')
  assert.equal(dryBlocked.estimatedLlmCalls, 1)

  // approval-required returns before any dispatch: waves may still be listed but no llm call is estimated
  const approval = applyWorkflowOverride(wf, { humanApprovalBeforeStart: true }).workflow
  const dryApproval = dryRunMultiRoleWorkflow(approval, sampleCompDeal(), { sourceFiles: [] })
  assert.equal(dryApproval.predictedAction, 'approval-required')
  assert.equal(dryApproval.estimatedLlmCalls, 0)
})


test('BUG-319: Layer 1 workflowOverrides are applied before Layer 2 so the trusted companion layer wins', async () => {
  const d = mkdtempSync(join(tmpdir(), 'deals-precedence-'))
  try {
    const wfId = 'wf-fixed-delivery-sow-audit'
    const stepId = 'sow-scope-audit'
    const checkId = 'fixed-sow-entry-sources'
    const slugDir = join(d, '定制叠加', 'archetypes', '01-fixed-delivery')
    mkdirSync(slugDir, { recursive: true })
    writeFileSync(join(slugDir, 'workflows.override.json'), JSON.stringify({
      archetypeId: 'fixed-delivery',
      workflowOverrides: { [wfId]: { stepOverrides: { [stepId]: { checkOverrides: { [checkId]: { severity: 'blocker' } } } } } },
    }))
    const registry = createArchetypeRegistry()
    const dispose = registry.register({
      id: 'l2-warn-bundle',
      overrides: {
        'fixed-delivery': {
          workflowOverrides: { [wfId]: { stepOverrides: { [stepId]: { checkOverrides: { [checkId]: { severity: 'warn' } } } } } },
        },
      },
    } as never)
    try {
      const loaded = await loadArchetypeBlueprints(d, { registry })
      const step = loaded.workflows.find((w) => w.id === wfId)!.v2!.steps.find((s) => s.stepId === stepId)!
      assert.equal(step.entryGate.checks.find((c) => c.id === checkId)!.severity, 'warn', 'Layer 2 (companion) must win over Layer 1')
      assert.equal(loaded.warnings.length, 0, loaded.warnings.join('; '))
    } finally {
      dispose()
    }
  } finally {
    rmSync(d, { recursive: true, force: true })
  }
})

test('BUG-320: a Layer 2 workflow with a non-DSH skill name is not emitted as a skill candidate', async () => {
  const d = mkdtempSync(join(tmpdir(), 'deals-skill-name-'))
  const controller = new AbortController()
  try {
    const registry = createArchetypeRegistry()
    const dispose = registry.register({
      id: 'uppercase-id-bundle',
      workflows: [{
        id: 'WF_Trade_Check.v2', title: '贸易复核', stage: 'post-verdict', executor: 'guided-sop',
        steps: [], applicableArchetypes: ['trade-epc'],
      }],
    } as never)
    try {
      const provider = createArchetypeSkillProvider({ dataDir: d, registry, signal: controller.signal })
      const candidates = await provider.list({ cwd: d })
      assert.equal(candidates.some((c) => c.name === 'WF_Trade_Check.v2'), false, 'invalid DSH skill name must not reach DSH dsh-skill')
      assert.ok(candidates.some((c) => c.name === 'archetype-trade-epc'), 'valid candidates remain')
    } finally {
      controller.abort()
      dispose()
    }
  } finally {
    rmSync(d, { recursive: true, force: true })
  }
})


test('BUG-345: getSignatureDigest covers full workflow content (steps/summary/overrides), not just id/title', () => {
  const base = {
    id: 'wf-digest-probe', title: '证据复核', stage: 'post-verdict', executor: 'guided-sop',
    steps: ['step-a'], applicableArchetypes: ['trade-epc'],
  }
  const d1 = createArchetypeRegistry()
  const dispose1 = d1.register({ id: 'digest-a', workflows: [base] } as never)
  const sig1 = d1.getSignatureDigest()
  dispose1()
  const d2 = createArchetypeRegistry()
  const dispose2 = d2.register({ id: 'digest-a', workflows: [{ ...base, steps: ['step-a', 'step-b'] }] } as never)
  const sig2 = d2.getSignatureDigest()
  dispose2()
  const d3 = createArchetypeRegistry()
  const dispose3 = d3.register({ id: 'digest-a', workflows: [{ ...base, summary: 'changed summary' }] } as never)
  const sig3 = d3.getSignatureDigest()
  dispose3()
  assert.notEqual(sig2, sig1, 'changing workflow steps must change the signature digest')
  assert.notEqual(sig3, sig1, 'changing workflow summary must change the signature digest')

  // digest must be key-order insensitive for semantically identical content
  const orderA = { id: 'wf-order', title: '顺序', stage: 'post-verdict', executor: 'guided-sop', steps: ['a'], applicableArchetypes: ['trade-epc'] }
  const orderB = { applicableArchetypes: ['trade-epc'], steps: ['a'], executor: 'guided-sop', stage: 'post-verdict', title: '顺序', id: 'wf-order' }
  const oa = createArchetypeRegistry()
  const da = oa.register({ id: 'digest-order', workflows: [orderA] } as never)
  const sigA = oa.getSignatureDigest()
  da()
  const ob = createArchetypeRegistry()
  const db = ob.register({ id: 'digest-order', workflows: [orderB] } as never)
  const sigB = ob.getSignatureDigest()
  db()
  assert.equal(sigB, sigA, 'digest must not depend on object key insertion order')
})

test('BUG-356: programmatic Layer 2 v2 workflows are validated and get a v2Summary', () => {
  const wf = sampleCompWorkflow()
  const bad = structuredClone(wf)
  ;(bad as unknown as Record<string, unknown>).id = 'wf-programmatic-cycle'
  ;(bad.steps[0] as unknown as Record<string, unknown>).dependsOn = ['host-economics-verdict']
  const regBad = createArchetypeRegistry()
  regBad.register({
    id: 'bad-v2-bundle',
    workflows: [{
      id: 'wf-programmatic-cycle', title: '环流', stage: 'post-verdict', executor: 'guided-sop',
      steps: [], applicableArchetypes: ['composite'], v2: bad,
    }],
  } as never)
  assert.equal(regBad.getSnapshot().entries.some((e) => e.workflows.some((w) => w.id === 'wf-programmatic-cycle')), false, 'cyclic v2 must be rejected')
  assert.ok(regBad.getWarnings().some((w) => w.includes('编程式 v2 工作流')), 'rejection must be warned')

  const good = structuredClone(wf)
  ;(good as unknown as Record<string, unknown>).id = 'wf-programmatic-v2-ok'
  const regOk = createArchetypeRegistry()
  const dispose = regOk.register({
    id: 'good-v2-bundle',
    workflows: [{
      id: 'wf-programmatic-v2-ok', title: '编程式 v2', stage: 'post-verdict', executor: 'guided-sop',
      steps: [], applicableArchetypes: ['composite'], v2: good,
    }],
  } as never)
  try {
    const entry = regOk.getSnapshot().entries.find((e) => e.id === 'good-v2-bundle')!
    const stored = entry.workflows.find((w) => w.id === 'wf-programmatic-v2-ok')!
    assert.ok(stored.v2Summary, 'valid programmatic v2 must get a v2Summary')
    assert.equal(stored.v2Summary?.stepCount, good.steps.length)
  } finally {
    dispose()
  }
})

test('BUG-357: a kernel-only Layer 2 registration marks the blueprint origin company-config', async () => {
  const d = mkdtempSync(join(tmpdir(), 'deals-kernel-origin-'))
  const registry = createArchetypeRegistry()
  const kernel = (input: unknown, patch: unknown, overlay: unknown) => {
    const r = evaluateDealEconomics(input as never, patch as never, overlay as never)
    return { ...r, clauses: [...r.clauses, { key: 'probe.kernelApplied', severity: 'info' as const }], verdict: '不能接' as const }
  }
  const dispose = registry.register({ id: 'kernel-only', kernels: { 'trade-epc': kernel } } as never)
  try {
    const loaded = await loadArchetypeBlueprints(d, { registry })
    const bp = loaded.blueprints.find((b) => b.id === 'trade-epc')!
    assert.equal(bp.origin, 'company-config')
    const proj = await buildArchetypeProjection(d, { registry })
    assert.equal(proj.blueprints.find((b) => b.id === 'trade-epc')!.customized, true)
  } finally {
    dispose()
    rmSync(d, { recursive: true, force: true })
  }
})

test('BUG-359: loadArchetypeBlueprints surfaces loadRules warnings for malformed 规则.json', async () => {
  const d = mkdtempSync(join(tmpdir(), 'deals-rules-warn-'))
  try {
    writeFileSync(join(d, '规则.json'), '{ not valid json')
    const loaded = await loadArchetypeBlueprints(d)
    assert.ok(loaded.warnings.length > 0, 'malformed 规则.json must produce a warning')
    assert.ok(loaded.warnings.some((w) => w.includes('规则')), loaded.warnings.join('; '))
  } finally {
    rmSync(d, { recursive: true, force: true })
  }
})

test('BUG-334: validation budgets actual derived activations (retries included) against maxTotalAgents', () => {
  const comp = sampleCompWorkflow()
  const oneStep = {
    ...comp,
    limits: { ...comp.limits, maxTotalAgents: 1, maxRetriesPerStep: 1 },
    steps: [comp.steps[0]],
  }
  const oneStepRes = validateMultiRoleWorkflowSpec(oneStep)
  assert.equal(oneStepRes.ok, false, 'one llm step with one allowed retry needs two activation slots')
  assert.ok(oneStepRes.issues.some((i) => i.jsonPath === 'steps' && /maxTotalAgents|activation|retr/i.test(i.message)))

  const under = { ...comp, limits: { ...comp.limits, maxTotalAgents: 3, maxRetriesPerStep: 1 } }
  const underRes = validateMultiRoleWorkflowSpec(under)
  assert.equal(underRes.ok, false, '3 llm steps × (1 + 1 retry) exceeds maxTotalAgents=3')
  assert.ok(underRes.issues.some((i) => i.jsonPath === 'steps'))

  const noRetry = validateMultiRoleWorkflowSpec({
    ...comp,
    limits: { ...comp.limits, maxTotalAgents: 3, maxRetriesPerStep: 0 },
  })
  assert.equal(noRetry.ok, true, '3 llm steps without retries fit maxTotalAgents=3')
  assert.equal(validateMultiRoleWorkflowSpec(comp).ok, true, 'shipped budget 6 covers 3 llm steps × 2 attempts')
})

test('BUG-336: an explicit empty allowedEvidenceScopes allowlist is rejected instead of treated as unrestricted', () => {
  const comp = sampleCompWorkflow()
  const empty = {
    ...comp,
    steps: comp.steps.map((s, idx) => (idx === 0 ? { ...s, allowedEvidenceScopes: [] } : s)),
  }
  const res = validateMultiRoleWorkflowSpec(empty)
  assert.equal(res.ok, false, 'an empty evidence allowlist must not validate')
  assert.ok(res.issues.some((i) => i.jsonPath.includes('allowedEvidenceScopes')), JSON.stringify(res.issues))
  assert.equal(validateMultiRoleWorkflowSpec(comp).ok, true, 'a non-empty allowlist still validates')
})

test('BUG-440: runHostDeterministicOperator and verdict-matches-clauses share blocking-unknown semantics', async () => {
  const loaded = await loadArchetypeBlueprints(join(REPO_ROOT, '__nonexistent_l1__'))
  const bpById = new Map(loaded.blueprints.map((b) => [b.id, b]))
  const epcWf = sampleEpcWorkflow()
  const judgeStep = epcWf.steps.find((s) => s.stepId === 'host-economics-verdict')!

  const profitableEpcBase: DealAnalyzeInput = {
    archetypeId: 'trade-epc',
    dealId: 'DEAL-EPC-BUG440',
    title: '高毛利贸易单',
    customer: '测试医院',
    asOf: '2026-12-26',
    tradeEpc: {
      quoteAmountCents: 1200000000,
      vatRateBps: 1300,
      bomCostCents: 600000000,
      bomVatRateBps: 1300,
      logisticsAndInstallCents: 20000000,
      logisticsVatRateBps: 600,
      surchargeRateBps: 1200,
      rebateRateBps: 400,
      rebateLocked: true,
      customerAdvanceBps: 5000,
      retentionBps: 0,
      upstreamPrepayBps: 0,
      supplierPayDays: 60,
      customerPayDays: 30,
      retentionExtraDays: 0,
      annualCapitalRateBps: 600,
      floorNetMarginBps: 600,
      targetNetMarginBps: 1200,
      peakCashCapCents: 1000000000,
    },
    unknowns: [],
    evidence: [],
  }

  const upstreamReceipts = [
    {
      stepId: 'evidence-collect',
      roleId: 'evidence-collector',
      phase: 'exit' as const,
      action: 'pass' as const,
      attempt: 0,
      checks: [],
      downgradedPaths: [],
      failureDiffs: [],
    },
    {
      stepId: 'cashflow-risk-review',
      roleId: 'cashflow-risk-reviewer',
      phase: 'exit' as const,
      action: 'pass' as const,
      attempt: 0,
      checks: [],
      downgradedPaths: [],
      failureDiffs: [],
    },
  ]
  const upstreamOutputs = {
    'evidence-collect': { rebateLockEvidenceFound: true, dealerAuthEvidenceFound: true, missingDocs: [] },
    'cashflow-risk-review': { backToBackAligned: true, arrivalAcceptanceOnly: true, cashRiskNotes: [], evidenceRefs: [] },
  }
  const upstreamStatuses = {
    'evidence-collect': 'completed',
    'cashflow-risk-review': 'completed',
  }

  // Reproducer: economic unknown (impactsEconomics: true) must downgrade 能接 -> 待核实 so exit gate passes
  const dealWithEconUnknown: DealAnalyzeInput = {
    ...profitableEpcBase,
    unknowns: [{ item: '运费波动', reason: '承运商未出最终报价', needed: '核对书面运价', impactsEconomics: true }],
  }
  const opClean = runHostDeterministicOperator(judgeStep.hostOperator!, {
    dealInput: profitableEpcBase,
    blueprint: bpById.get('trade-epc'),
    blueprintById: bpById,
    stepOutputs: upstreamOutputs,
    gateReceipts: upstreamReceipts,
    stepStatuses: upstreamStatuses,
  })
  assert.equal(opClean.evaluation?.verdict, '能接', 'fixture precondition: clean economics without blocking unknowns must be 能接')
  const opRes = runHostDeterministicOperator(judgeStep.hostOperator!, {
    dealInput: dealWithEconUnknown,
    blueprint: bpById.get('trade-epc'),
    blueprintById: bpById,
    stepOutputs: upstreamOutputs,
    gateReceipts: upstreamReceipts,
    stepStatuses: upstreamStatuses,
  })
  assert.equal(opRes.evaluation?.verdict, '待核实', 'P0 #6: finalizeDealEvaluation downgrades 能接 -> 待核实 on blocking unknowns across all archetypes')
  assert.equal(opRes.evaluation?.clauses.length, 0, 'fixture precondition: no required clauses')
  assert.equal(opRes.injectedUnknowns.length, 0, 'fixture precondition: no upstream injected unknowns')
  assert.equal(opRes.verdict, '待核实', 'BUG-440: economic unknown in dealInput must downgrade 能接 to 待核实')
  const exitReceipt = evaluateExitGate(
    judgeStep,
    { ...opRes, clauses: opRes.evaluation?.clauses ?? [] },
    { attempt: 0, dealInput: dealWithEconUnknown, evidenceVerifier: () => ({ verified: true }) },
  )
  assert.equal(exitReceipt.action, 'pass', `BUG-440: exit gate must pass, got ${JSON.stringify(exitReceipt.failureDiffs)}`)

  // Adjacent variant: omitted impactsEconomics defaults to blocking (!== false)
  const dealWithOmittedFlag: DealAnalyzeInput = {
    ...profitableEpcBase,
    unknowns: [{ item: '税率口径待确认', reason: '缺少税率说明', needed: '补充发票税目' }],
  }
  const opOmitted = runHostDeterministicOperator(judgeStep.hostOperator!, {
    dealInput: dealWithOmittedFlag,
    blueprint: bpById.get('trade-epc'),
    blueprintById: bpById,
    stepOutputs: upstreamOutputs,
    gateReceipts: upstreamReceipts,
    stepStatuses: upstreamStatuses,
  })
  assert.equal(opOmitted.verdict, '待核实')
  assert.equal(
    evaluateExitGate(judgeStep, { ...opOmitted, clauses: opOmitted.evaluation?.clauses ?? [] }, {
      attempt: 0,
      dealInput: dealWithOmittedFlag,
      evidenceVerifier: () => ({ verified: true }),
    }).action,
    'pass',
  )

  // Negative/complementary control: impactsEconomics: false must NOT falsely downgrade 能接
  const dealWithNonEconUnknown: DealAnalyzeInput = {
    ...profitableEpcBase,
    unknowns: [{ item: '项目简称备注', reason: '市场部未确认展示名', needed: '后续补全', impactsEconomics: false }],
  }
  const opNonEcon = runHostDeterministicOperator(judgeStep.hostOperator!, {
    dealInput: dealWithNonEconUnknown,
    blueprint: bpById.get('trade-epc'),
    blueprintById: bpById,
    stepOutputs: upstreamOutputs,
    gateReceipts: upstreamReceipts,
    stepStatuses: upstreamStatuses,
  })
  assert.equal(opNonEcon.verdict, '能接', 'non-economic unknown (impactsEconomics: false) must preserve 能接')
  assert.equal(
    evaluateExitGate(judgeStep, { ...opNonEcon, clauses: opNonEcon.evaluation?.clauses ?? [] }, {
      attempt: 0,
      dealInput: dealWithNonEconUnknown,
      evidenceVerifier: () => ({ verified: true }),
    }).action,
    'pass',
  )

  // Direct helper contract check removed — superseded by public evaluateExitGate & aggregate-audit-verdict assertions above.

  // Adjacent operator variant: aggregate-audit-verdict honors dealInput economic unknowns identically
  const aggEcon = runHostDeterministicOperator('aggregate-audit-verdict', {
    dealInput: dealWithEconUnknown,
    stepOutputs: upstreamOutputs,
    gateReceipts: upstreamReceipts,
    stepStatuses: upstreamStatuses,
  })
  assert.equal(aggEcon.verdict, '待核实')
  const aggNonEcon = runHostDeterministicOperator('aggregate-audit-verdict', {
    dealInput: dealWithNonEconUnknown,
    stepOutputs: upstreamOutputs,
    gateReceipts: upstreamReceipts,
    stepStatuses: upstreamStatuses,
  })
  assert.equal(aggNonEcon.verdict, '能接')

  // Adjacent operator variant (Round 2 P1-1): moq-stress-sweep honors hasBlock and hasBlockingEconomicUnknowns
  const mfgSample = readJson<{ sampleDeal: DealAnalyzeInput }>(
    join(ARCH_ROOT, '05-milestone-mfg', 'examples', 'DEAL-OEM-509.json'),
  ).sampleDeal
  const strongMfgBase: DealAnalyzeInput = {
    ...mfgSample,
    milestoneMfg: {
      ...mfgSample.milestoneMfg!,
      unitPriceCents: 300000,
      scrapRateBps: 100,
      customerNreShareBps: 10000,
      moqBindingClause: true,
    },
    unknowns: [],
  }
  const mfgNonEcon: DealAnalyzeInput = {
    ...strongMfgBase,
    unknowns: [{ item: '外壳颜色备注', reason: '非经济属性', needed: '稍后确认', impactsEconomics: false }],
  }
  const moqNonEcon = runHostDeterministicOperator('moq-stress-sweep', {
    dealInput: mfgNonEcon,
    blueprint: bpById.get('milestone-mfg'),
    blueprintById: bpById,
    stepOutputs: {},
    gateReceipts: [],
  })
  assert.equal(moqNonEcon.verdict, '能接', 'fixture precondition: clean strong milestoneMfg with non-economic unknown must be 能接')

  const mfgEconUnknown: DealAnalyzeInput = {
    ...strongMfgBase,
    unknowns: [{ item: '良率波动风险', reason: '中试样本不足', needed: '补充产线良率报告', impactsEconomics: true }],
  }
  const moqEcon = runHostDeterministicOperator('moq-stress-sweep', {
    dealInput: mfgEconUnknown,
    blueprint: bpById.get('milestone-mfg'),
    blueprintById: bpById,
    stepOutputs: {},
    gateReceipts: [],
  })
  assert.equal(moqEcon.verdict, '待核实', 'BUG-440 P1-1: moq-stress-sweep must downgrade 能接 to 待核实 on economic unknown')
  const verdictOnlyJudgeStep = {
    ...judgeStep,
    exitGate: {
      ...judgeStep.exitGate,
      checks: judgeStep.exitGate.checks.filter((c) => c.kind === 'verdict-matches-clauses'),
    },
  }
  assert.equal(verdictOnlyJudgeStep.exitGate.checks.length, 1, 'fixture precondition: judge step has verdict-matches-clauses check')
  assert.equal(
    evaluateExitGate(verdictOnlyJudgeStep, { ...moqEcon, clauses: [] }, {
      attempt: 0,
      dealInput: mfgEconUnknown,
      evidenceVerifier: () => ({ verified: true }),
    }).action,
    'pass',
    'BUG-440 P1-1: exit gate verdict-matches-clauses must pass for moq-stress-sweep with economic unknown',
  )

  const moqBlocked = runHostDeterministicOperator('moq-stress-sweep', {
    dealInput: strongMfgBase,
    blueprint: bpById.get('milestone-mfg'),
    blueprintById: bpById,
    stepOutputs: {},
    gateReceipts: [{
      stepId: 'moq-tooling-audit',
      roleId: 'mfg-moq-tooling-auditor',
      phase: 'exit',
      action: 'block',
      attempt: 0,
      checks: [],
      downgradedPaths: [],
      failureDiffs: ['强制阻断项'],
    }],
  })
  assert.equal(moqBlocked.verdict, '不能接', 'BUG-440 P1-1: moq-stress-sweep must honor hasBlock gate receipt')
})

test('Wave 2 teeth: claimStatus enum, blank list items, escalate-boss beats retry, and downgraded secondary flag', () => {
  const wf = sampleEpcWorkflow()
  const stepWithSchema = wf.steps[0]!
  const schemaCheckStep = {
    ...stepWithSchema,
    outputSchema: { type: 'object' as const, properties: {} },
    exitGate: {
      ...stepWithSchema.exitGate,
      maxRetries: 2,
      checks: [
        {
          id: 'schema-check',
          kind: 'output-schema' as const,
          severity: 'blocker' as const,
          lockLevel: 'policy' as const,
          onFail: 'retry' as const,
          labelZh: '输出结构',
          labelEn: 'Output schema',
        },
      ],
    },
  }
  const verifyPass = () => ({ verified: true as const })
  const invalidClaim = evaluateExitGate(schemaCheckStep, { claimStatus: 'invented' }, { attempt: 0, evidenceVerifier: verifyPass })
  assert.equal(invalidClaim.checks[0]?.passed, false, 'invalid claimStatus must fail output-schema gate')
  assert.match(invalidClaim.checks[0]?.detail ?? '', /claimStatus/)
  for (const okStatus of ['verified', 'not-found', 'blocked'] as const) {
    const ok = evaluateExitGate(schemaCheckStep, { claimStatus: okStatus }, { attempt: 0, evidenceVerifier: verifyPass })
    assert.equal(ok.checks[0]?.passed, true, `claimStatus=${okStatus} must pass`)
  }
  const blankMissing = evaluateExitGate(schemaCheckStep, { missingDocs: ['   '] }, { attempt: 0, evidenceVerifier: verifyPass })
  assert.equal(blankMissing.checks[0]?.passed, false, 'blank missingDocs item must fail')
  const blankInspected = evaluateExitGate(schemaCheckStep, { filesInspected: [''] }, { attempt: 0, evidenceVerifier: verifyPass })
  assert.equal(blankInspected.checks[0]?.passed, false, 'blank filesInspected item must fail')

  const escalateAndRetryStep = {
    ...stepWithSchema,
    outputSchema: { type: 'object' as const, properties: {} },
    exitGate: {
      ...stepWithSchema.exitGate,
      maxRetries: 2,
      checks: [
        {
          id: 'retry-fail',
          kind: 'output-schema' as const,
          severity: 'blocker' as const,
          lockLevel: 'policy' as const,
          onFail: 'retry' as const,
          labelZh: '可重试项',
          labelEn: 'Retryable check',
        },
        {
          id: 'escalate-fail',
          kind: 'predicate' as const,
          severity: 'blocker' as const,
          lockLevel: 'policy' as const,
          onFail: 'escalate-boss' as const,
          labelZh: '必须升级',
          labelEn: 'Must escalate',
          params: { when: { op: 'eq', metric: 'always', value: false } },
        },
      ],
    },
  }
  const escReceipt = evaluateExitGate(escalateAndRetryStep, { claimStatus: 'invented' }, { attempt: 0, evidenceVerifier: verifyPass })
  assert.equal(escReceipt.action, 'escalate-boss', 'escalate-boss must override retry even when attempt < maxRetries')

  const deal = sampleEpcDeal()
  const downgradedSecondary = runHostDeterministicOperator('evaluate-deal-with-audit', {
    dealInput: deal,
    stepOutputs: {
      'cashflow-risk-review': { backToBackAligned: true, arrivalAcceptanceOnly: true },
    },
    gateReceipts: [
      {
        stepId: 'cashflow-risk-review',
        roleId: 'cashflow-risk-reviewer',
        phase: 'exit',
        action: 'downgrade-unverified',
        attempt: 0,
        checks: [],
        downgradedPaths: ['backToBackAligned'],
        failureDiffs: ['未核验背靠背条款'],
      },
    ],
  })
  assert.equal(
    downgradedSecondary.injectedUnknowns.some((u) => u.item.includes('上下游账期未背靠背对齐')),
    true,
    'downgraded secondary flag must inject unknown even if raw output claims true',
  )
})
