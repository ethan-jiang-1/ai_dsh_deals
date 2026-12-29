import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  DEFAULT_ARCHETYPE_THRESHOLDS,
  evaluateDealEconomics,
  finalizeDealEvaluation,
  type DealAnalyzeInput,
  type DealArchetypeId,
  type DealCustomKernelFn,
} from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import {
  applyEffectivePolicyToInput,
  collectExplicitThresholdKeysFromDeal,
  evaluateDealWithPolicy,
  resolveEffectivePolicy,
} from '../../packages/dsh-deals-butler/src/engine/policy/index.ts'
import { buildArchetypeProjection, loadArchetypeBlueprints } from '../../packages/dsh-deals-butler/src/engine/policy/loader.ts'
import { createArchetypeRegistry } from '../../packages/dsh-deals-butler/src/engine/archetype-registry.ts'
import { createInMemorySubagentRunnerPort, runMultiRoleWorkflow } from '../../packages/dsh-deals-butler/src/engine/workflow/runner.ts'
import { dryRunMultiRoleWorkflow } from '../../packages/dsh-deals-butler/src/engine/workflow/runtime.ts'
import { evaluateEntryGate } from '../../packages/dsh-deals-butler/src/engine/workflow/gates.ts'
import { loadWorkspaceLedger } from '../../packages/dsh-deals-butler/src/engine/ledger/workspace.ts'
import { runOverview } from '../../packages/dsh-deals-butler/src/engine/overview.ts'
import { runHealth } from '../../packages/dsh-deals-butler/src/engine/health.ts'
import { computeQuote, runQuotes } from '../../packages/dsh-deals-butler/src/engine/quote.ts'
import { computeQuoteAdjusterDeltaBig, evaluateHistoryDeviationBps, evaluateSingleQuote } from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { buildDealBoard } from '../../packages/dsh-deals-butler/src/engine/deal-board.ts'
import * as moneyMod from '../../packages/dsh-deals-butler/src/engine/money.ts'
import type { HomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'

const REPO_ROOT = resolve(process.cwd())
const DEMO_DIR = join(REPO_ROOT, 'deals-workspace', '生意管家')

function healthyLeafInputs(): ReadonlyArray<DealAnalyzeInput> {
  const base = { customer: 'C', asOf: '2026-12-29', unknowns: [], evidence: [] }
  return [
    {
      ...base,
      archetypeId: 'fixed-delivery',
      dealId: 'LEAF-FD',
      title: 'FD',
      fixedDelivery: {
        quoteInput: {
          quoteAmountCents: 1_500_000_000,
          vatRateBps: 900,
          directCostCents: 400_000_000,
          personDaysHundredths: 100_000,
          dayRateCents: 150_000,
          warrantyYears: 2,
          warrantyRateBps: 100,
          avgFundedCents: 0,
          annualCapitalRateBps: 500,
          fundingDays: 0,
          surchargeRateBps: 1200,
          advanceRatioBps: 3000,
          scopeDefined: true,
          plannedDurationDays: 200,
        },
        rules: {
          floorMarginBps: 1200,
          targetMarginBps: 1800,
          maxStandardWarrantyYears: 2,
          minAdvanceRatioBps: 3000,
          fundingDaysAlert: 120,
        },
      },
    },
    {
      ...base,
      archetypeId: 'trade-epc',
      dealId: 'LEAF-EPC',
      title: 'EPC',
      tradeEpc: {
        quoteAmountCents: 1_000_000_000,
        vatRateBps: 1300,
        bomCostCents: 600_000_000,
        bomVatRateBps: 1300,
        logisticsAndInstallCents: 20_000_000,
        logisticsVatRateBps: 600,
        surchargeRateBps: 1200,
        rebateRateBps: 0,
        rebateLocked: true,
        customerAdvanceBps: 10000,
        retentionBps: 0,
        upstreamPrepayBps: 0,
        supplierPayDays: 30,
        customerPayDays: 0,
        retentionExtraDays: 0,
        annualCapitalRateBps: 600,
        floorNetMarginBps: 600,
        targetNetMarginBps: 1200,
        peakCashCapCents: 500_000_000,
      },
    },
    {
      ...base,
      archetypeId: 'recurring-saas',
      dealId: 'LEAF-SAAS',
      title: 'SAAS',
      recurringSaas: {
        seats: 100,
        listAnnualPriceCents: 500_000,
        discountBps: 0,
        contractYears: 1,
        renewalLocked: true,
        onboardingFeeCents: 5_000_000,
        onboardingCostCents: 1_000_000,
        cacCents: 1_000_000,
        variableCloudOpsBps: 1000,
        vatRateBps: 600,
        surchargeRateBps: 1200,
        billingFrequency: 'annual',
        annualCapitalRateBps: 500,
        maxPaybackMonthsTenths: 120,
        targetPaybackMonthsTenths: 80,
        floorMarginBps: 2500,
        targetMarginBps: 4500,
      },
    },
    {
      ...base,
      archetypeId: 'time-material',
      dealId: 'LEAF-TM',
      title: 'TM',
      timeMaterial: {
        roles: [{ role: '高工', count: 2, months: 6, monthlyRateCents: 5_000_000, monthlyCostCents: 2_000_000 }],
        discountBps: 0,
        idleRateBps: 0,
        billingCycleDays: 30,
        vatRateBps: 600,
        surchargeRateBps: 1200,
        annualCapitalRateBps: 500,
        overtimeCappedFree: false,
        floorMarginBps: 2000,
        targetMarginBps: 3000,
      },
    },
    {
      ...base,
      archetypeId: 'milestone-mfg',
      dealId: 'LEAF-MFG',
      title: 'MFG',
      milestoneMfg: {
        orderQty: 1000,
        unitPriceCents: 300_000,
        unitMaterialProcessCostCents: 150_000,
        scrapRateBps: 200,
        nreCostCents: 5_000_000,
        customerNreShareBps: 10000,
        vatRateBps: 1300,
        surchargeRateBps: 1200,
        customerAdvanceBps: 5000,
        prepayMaterialDays: 30,
        annualCapitalRateBps: 500,
        moqBindingClause: true,
        floorMarginBps: 1500,
        targetMarginBps: 2400,
      },
    },
  ]
}

test('P0 #6: all 5 leaf archetypes downgrade 能接 to 待核实 on blocking unknowns while preserving 不能接 and non-blocking 能接', () => {
  for (const input of healthyLeafInputs()) {
    const overlay = input.archetypeId === 'time-material'
      ? { disabledClauseIds: ['tm.monthlyTimesheet', 'tm.handoverBuffer'] }
      : undefined
    const clean = evaluateDealEconomics(input, {}, overlay)
    assert.equal(clean.verdict, '能接', `fixture ${input.archetypeId} must be 能接 without unknowns`)

    const blocked = evaluateDealEconomics({
      ...input,
      unknowns: [{ item: '隐性费用', reason: '未报价', needed: '补证', impactsEconomics: true }],
    }, {}, overlay)
    assert.equal(blocked.verdict, '待核实', `${input.archetypeId} with blocking unknown must downgrade to 待核实`)

    const nonBlocking = evaluateDealEconomics({
      ...input,
      unknowns: [{ item: '展示简称', reason: '非经济属性', needed: '后补', impactsEconomics: false }],
    }, {}, overlay)
    assert.equal(nonBlocking.verdict, '能接', `${input.archetypeId} with impactsEconomics=false must stay 能接`)
  }

  const fd = healthyLeafInputs()[0]!
  const losing = evaluateDealEconomics({
    ...fd,
    fixedDelivery: {
      quoteInput: { ...fd.fixedDelivery!.quoteInput, quoteAmountCents: 100_000_000 },
      rules: fd.fixedDelivery!.rules,
    },
    unknowns: [{ item: '隐性费用', reason: '未报价', needed: '补证', impactsEconomics: true }],
  })
  assert.equal(losing.verdict, '不能接', 'blocking unknown must preserve 不能接')
})

test('P0 #6: floor > target throws explicit invariant error and throwing Layer 2 customKernel records fallback reason', () => {
  const fd = healthyLeafInputs()[0]!
  assert.throws(() => evaluateDealEconomics({
    ...fd,
    fixedDelivery: {
      ...fd.fixedDelivery!,
      rules: { ...fd.fixedDelivery!.rules, floorMarginBps: 2500, targetMarginBps: 1800 },
    },
  }), /floor|target|threshold/i)

  const saas = healthyLeafInputs()[2]!
  assert.throws(() => evaluateDealEconomics({
    ...saas,
    recurringSaas: { ...saas.recurringSaas!, targetPaybackMonthsTenths: 140, maxPaybackMonthsTenths: 120 },
  }), /payback|target|max|threshold/i)

  const throwingKernel: DealCustomKernelFn = () => {
    throw new Error('boom-custom-kernel')
  }
  const res = evaluateDealEconomics(fd, {}, undefined, new Map<DealArchetypeId, DealCustomKernelFn>([['fixed-delivery', throwingKernel]]))
  assert.equal(res.verdict, '能接')
  assert.match(res.customKernelFallbackReason ?? '', /boom-custom-kernel/)
})

test('P1 #7: explicit caller threshold equal to Layer 0 default is preserved over Layer 1 override', async () => {
  const loaded = await loadArchetypeBlueprints(join(REPO_ROOT, '__nonexistent_l1__'))
  const baseFd = loaded.blueprints.find((b) => b.id === 'fixed-delivery')!
  const l1Fd = {
    ...baseFd,
    origin: 'company-config' as const,
    thresholds: { ...baseFd.thresholds, floorMarginBps: 1800, targetMarginBps: 2400 },
    overriddenThresholdKeys: ['floorMarginBps', 'targetMarginBps'],
  }
  const deal = {
    ...healthyLeafInputs()[0]!,
    fixedDelivery: {
      quoteInput: healthyLeafInputs()[0]!.fixedDelivery!.quoteInput,
      rules: { floorMarginBps: 1200 },
    },
  }
  const explicitKeys = collectExplicitThresholdKeysFromDeal(deal)
  assert.equal(explicitKeys.has('floorMarginBps'), true, 'explicit 1200 equal to Layer 0 default must be preserved')
  const policy = resolveEffectivePolicy(l1Fd, { explicitKeys })
  const hydrated = applyEffectivePolicyToInput(deal, policy)
  assert.equal(hydrated.fixedDelivery?.rules?.floorMarginBps, 1200)
  assert.equal(hydrated.fixedDelivery?.rules?.targetMarginBps, 2400, 'omitted key still reads Layer 1')
})

test('P1 #8: disk Layer 1 enforces cross-archetype guard, bans core workflow disable/detach, enforces floor <= target, and preserves audit records across Layer 2 merge', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-policy-l1-invariants-'))
  try {
    const fdDir = join(root, '定制叠加', 'archetypes', '01-fixed-delivery')
    mkdirSync(fdDir, { recursive: true })
    writeFileSync(join(fdDir, 'economics.override.json'), JSON.stringify({
      archetypeId: 'fixed-delivery',
      thresholds: { floorMarginBps: 2500, targetMarginBps: 1800 },
      costAdjusters: [{ id: 'adj-l1', label: '质保金', kind: 'cost', basis: 'fixedCents', fixedCents: 100_000, enabled: true }],
    }))
    writeFileSync(join(fdDir, 'workflows.override.json'), JSON.stringify({
      archetypeId: 'fixed-delivery',
      attach: ['wf-trade-compliance-cashflow-audit'],
      detach: ['wf-fixed-delivery-sow-audit'],
      workflowOverrides: {
        'wf-fixed-delivery-sow-audit': { enabled: false },
      },
    }))

    const registry = createArchetypeRegistry()
    const dispose = registry.register({
      id: 'companion-audit',
      overrides: {
        'fixed-delivery': {
          workflowOverrides: {
            'wf-fixed-delivery-sow-audit': { humanApprovalBeforeEscalation: true },
          },
        },
      },
    })
    try {
      const loaded = await loadArchetypeBlueprints(root, { registry })
      const fd = loaded.blueprints.find((b) => b.id === 'fixed-delivery')!
      assert.ok(fd.thresholds.floorMarginBps <= fd.thresholds.targetMarginBps, `expected floor <= target, got ${fd.thresholds.floorMarginBps} > ${fd.thresholds.targetMarginBps}`)
      assert.equal(fd.attachedWorkflowIds.includes('wf-trade-compliance-cashflow-audit'), false, 'cross-archetype attach must be blocked')
      assert.equal(fd.attachedWorkflowIds.includes('wf-fixed-delivery-sow-audit'), true, 'core analyze-review detach must be blocked')
      const sowWf = loaded.workflows.find((w) => w.id === 'wf-fixed-delivery-sow-audit')!
      assert.equal(sowWf.disabledByOverride, false, 'disk Layer 1 must not disable core analyze-review workflow')
      assert.ok(fd.overlayFileCount! >= 2, 'Layer 1 overlayFileCount audit must survive Layer 2 merge')
      assert.ok(fd.overlayWarningCount! >= 2, 'Layer 1 warnings must be counted')
      assert.equal(fd.costAdjusters.some((a) => a.id === 'adj-l1'), true, 'Layer 1 adjuster must survive Layer 2 merge')
    } finally {
      dispose()
    }

    // History cap parity: projection must ignore oversized (>40 MiB) history snapshots (not 64 MiB).
    const histDir = join(root, '定制叠加', '.history', '01-fixed-delivery')
    mkdirSync(histDir, { recursive: true })
    const bigSnap = join(histDir, '1700000000000-abcdef.json')
    writeFileSync(bigSnap, JSON.stringify({ savedAt: '2026-12-29T00:00:00.000Z', filler: 'x'.repeat(41 * 1024 * 1024) }))
    const proj = await buildArchetypeProjection(root)
    const fdProj = proj.blueprints.find((b) => b.id === 'fixed-delivery')!
    assert.equal(fdProj.overrideHistory?.lastSavedAt, null, '41 MiB history snapshot must exceed unified 40 MiB cap')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('P1 #9: hostStep blocked triggers stop-the-line before Wave N+1 LLM step, history baseline unknowns run before final verdict, and deal-slice does not inject 0 thresholds', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-wf-invariants-'))
  try {
    const dataDir = join(root, '生意管家')
    cpSync(DEMO_DIR, dataDir, { recursive: true })
    const loaded = await loadArchetypeBlueprints(dataDir)
    const baseWf = loaded.workflows.find((w) => w.id === 'wf-fixed-delivery-sow-audit')!.v2!

    // Construct Wave 0 host-deterministic that blocks, and Wave 1 LLM step that MUST NOT run.
    const hostStep = {
      ...baseWf.steps.find((s) => s.kind === 'host-deterministic')!,
      stepId: 'gate-host',
      dependsOn: [],
      exitGate: {
        description: 'block',
        maxRetries: 0,
        checks: [{
          id: 'force-host-block',
          kind: 'predicate' as const,
          labelZh: '阻断',
          labelEn: 'Block',
          severity: 'blocker' as const,
          lockLevel: 'policy' as const,
          onFail: 'block' as const,
          params: { when: { op: 'eq', metric: 'always', value: false } },
        }],
      },
    }
    const downstreamLlm = {
      ...baseWf.steps.find((s) => s.kind === 'llm-subagent')!,
      stepId: 'downstream-llm',
      dependsOn: ['gate-host'],
    }
    const customWf = { ...baseWf, steps: [hostStep, downstreamLlm] }
    let llmStarted = 0
    const port = createInMemorySubagentRunnerPort(async () => {
      llmStarted += 1
      return { stopReason: 'completed', structured: {} }
    })
    const blockedRes = await runMultiRoleWorkflow({
      workflow: customWf,
      roleMarkdownById: {},
      dealInput: healthyLeafInputs()[0]!,
      dataDir,
      workspace: root,
      blueprints: loaded.blueprints,
      runnerPort: port,
      signal: new AbortController().signal,
    })
    assert.equal(llmStarted, 0, 'downstream Wave N+1 LLM step must not execute after blocked hostStep')
    assert.equal(blockedRes.status, 'blocked')
    assert.equal(blockedRes.steps.find((s) => s.stepId === 'gate-host')?.status, 'blocked')

    // History baseline insufficient sample prevents 能接 on fixed-delivery.
    writeFileSync(join(dataDir, '原始资料/scope.md'), '范围已核实并排除免费二开。付款节点明确，质保边界明确。')
    const refs = [{ file: '原始资料/scope.md', excerpt: '范围已核实并排除免费二开。' }]
    const fdWithBadHistory = {
      ...healthyLeafInputs()[0]!,
      fixedDelivery: {
        ...healthyLeafInputs()[0]!.fixedDelivery!,
        historyBaseline: {
          projectType: '工程',
          sampleSize: 1,
          personDaysHundredths: 160000,
          dayRateCents: 180000,
          durationDays: 150,
          thresholdBps: 1500,
        },
      },
    }
    const histPort = createInMemorySubagentRunnerPort(async (req) => ({
      stopReason: 'completed',
      structured: req.stepId === 'sow-scope-audit'
        ? { scopeLockEvidenceFound: true, freeCustomDevExcluded: true, evidenceRefs: refs, missingDocs: [] }
        : { milestonePaymentClear: true, warrantyBoundaryClear: true, paymentRiskNotes: [], evidenceRefs: refs },
    }))
    const histRes = await runMultiRoleWorkflow({
      workflow: baseWf,
      roleMarkdownById: {},
      dealInput: fdWithBadHistory,
      dataDir,
      workspace: root,
      blueprints: loaded.blueprints,
      runnerPort: histPort,
      signal: new AbortController().signal,
    })
    assert.notEqual(histRes.verdict, '能接', 'insufficient history baseline must prevent 能接 verdict')
    assert.equal(histRes.verdict, '待核实')

    // deal-slice must NOT inject silent 0 for omitted targetMarginBps (floor=1500 vs real default 2400 -> ok; floor=3000 vs real default 2400 -> caught).
    const mfgStep = {
      ...baseWf.steps.find((s) => s.kind === 'llm-subagent')!,
      entryGate: {
        description: 'required',
        checks: [{
          id: 'req-fields',
          kind: 'required-fields' as const,
          labelZh: '必填',
          labelEn: 'Required',
          severity: 'blocker' as const,
          lockLevel: 'invariant' as const,
          onFail: 'clarify' as const,
          params: { paths: ['milestoneMfg'], analyzeRequired: true },
        }],
      },
    }
    const mfgMissingTarget = {
      archetypeId: 'milestone-mfg',
      dealId: 'MFG-SLICE',
      title: 'slice',
      milestoneMfg: {
        orderQty: 100,
        unitPriceCents: 300_000,
        unitMaterialProcessCostCents: 150_000,
        scrapRateBps: 200,
        nreCostCents: 1_000_000,
        customerNreShareBps: 10000,
        vatRateBps: 1300,
        surchargeRateBps: 1200,
        customerAdvanceBps: 5000,
        prepayMaterialDays: 30,
        annualCapitalRateBps: 500,
        moqBindingClause: true,
        floorMarginBps: 1500,
      },
    }
    const okGate = evaluateEntryGate(mfgStep, mfgMissingTarget, { sourceFiles: [], stepOutputs: {} })
    assert.equal(
      okGate.action,
      'pass',
      `omitted targetMarginBps must use real Layer 0 default (2400), NOT silent 0 (got: ${okGate.failureDiffs.join('；')})`,
    )
    const mfgInverted = {
      ...mfgMissingTarget,
      milestoneMfg: { ...mfgMissingTarget.milestoneMfg, floorMarginBps: 3000 },
    }
    const badGate = evaluateEntryGate(mfgStep, mfgInverted, { sourceFiles: [], stepOutputs: {} })
    assert.notEqual(
      badGate.action,
      'pass',
      'floor=3000 > real Layer 0 target=2400 must fail semantic validation via entry gate',
    )
    const dryRes = dryRunMultiRoleWorkflow({
      ...baseWf,
      applicableArchetypes: ['milestone-mfg'],
      steps: [mfgStep],
    }, mfgInverted)
    assert.equal(dryRes.predictedAction, 'clarify')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('P2 #4: loadWorkspaceLedger omits dead eager summaries and all 4 entrypoints validate rootDir/asOf before reading disk', async () => {
  const ledger = await loadWorkspaceLedger(DEMO_DIR, { asOf: '2026-12-18', quarter: '2026Q4' })
  assert.equal('opportunities' in ledger, false, 'dead eager opportunities summary must be removed')
  assert.equal('contracts' in ledger, false, 'dead eager contracts summary must be removed')
  assert.equal('receivables' in ledger, false, 'dead eager receivables summary must be removed')

  const badRoot = join(tmpdir(), 'deals-nonexistent-root-check')
  await assert.rejects(() => runOverview(badRoot, { asOf: '2026-12-18', quarter: '2026Q4', ledger }), /rootDir/)
  await assert.rejects(() => runHealth(badRoot, { asOf: '2026-12-18', ledger }), /rootDir/)
  await assert.rejects(() => runQuotes(badRoot, { asOf: '2026-12-18', ledger }), /rootDir/)
  await assert.rejects(() => buildDealBoard(badRoot, { asOf: '2026-12-18', quarter: '2026Q4', ledger }), /rootDir/)

  // runHealth must check asOf BEFORE attempting loadL1Sources on DEMO_DIR (and reject badRoot before disk).
  await assert.rejects(() => runHealth(DEMO_DIR, { asOf: '2026-12-19', ledger }), /asOf/)
  await assert.rejects(() => runHealth(badRoot, { asOf: '2026-12-19', ledger }), /rootDir|asOf/)
})

test('quote.ts delegates to evaluateSingleQuote and shares BigInt history deviation math; money.ts exports BigInt formatters; HomeSnapshot type exported', async () => {
  const fd = healthyLeafInputs()[0]!.fixedDelivery!
  const rules = {
    floorMarginBps: 1200,
    targetMarginBps: 1800,
    maxStandardWarrantyYears: 2,
    minAdvanceRatioBps: 3000,
    fundingDaysAlert: 120,
    historyDeviationThresholdBps: 1500,
    minHistoricalSamples: 2,
  }
  const lowPriceInput = { ...fd.quoteInput, quoteAmountCents: 500_000_000 }
  const single = evaluateSingleQuote(lowPriceInput, rules)
  const qRes = computeQuote(
    {
      record: { rowNumber: 2, raw: {}, fields: {} },
      quoteId: 'Q-UNIFY',
      project: 'P',
      customer: 'C',
      projectType: '工程',
      values: lowPriceInput,
    },
    {
      rules: { quote: rules },
      history: { status: 'missing', file: '报价/历史项目.csv', reason: '无' },
      historyRows: [],
      asOf: '2026-12-29',
      quotesTable: { status: 'read', file: '报价/报价单.csv', rows: [] },
    },
  )
  assert.equal(qRes.verdict, single.verdict)
  assert.equal(qRes.verdictReason, single.verdictReason)
  assert.equal(qRes.mustNegotiateText, `必须谈的条款：${single.mustNegotiate.map((m) => `${m.label}（${m.demand}）`).join('；')}`)

  // History deviation boundary: symmetric vs under-estimate clearly distinguished.
  const exactOver = evaluateHistoryDeviationBps(11500, 10000, 1500)
  assert.equal(exactOver?.deviationBps, 1500n)
  assert.equal(exactOver?.triggered, false, 'under-estimate stress must not fire on +1500 bps')
  const exactUnder = evaluateHistoryDeviationBps(8500, 10000, 1500)
  assert.equal(exactUnder?.deviationBps, -1500n)
  assert.equal(exactUnder?.triggered, true, 'under-estimate stress fires at -1500 bps')

  // money.ts BigInt formatters
  const m = moneyMod as Record<string, unknown>
  assert.equal(typeof m.formatCentsBig, 'function', 'money.ts must export formatCentsBig')
  assert.equal(typeof m.formatBpsBig, 'function', 'money.ts must export formatBpsBig')
  assert.equal(typeof m.formatSignedCentsBig, 'function', 'money.ts must export formatSignedCentsBig')
  assert.equal(typeof m.formatWanFromCents, 'function', 'money.ts must export formatWanFromCents')
  assert.equal(typeof m.formatSignedBpsBig, 'function', 'money.ts must export formatSignedBpsBig')
  assert.equal(typeof m.formatHundredthsBig, 'function', 'money.ts must export formatHundredthsBig')
  const fmtCentsBig = m.formatCentsBig as (v: bigint | number | null | undefined, alwaysDecimals?: boolean) => string
  assert.equal(fmtCentsBig(-50n), '-¥0.50')
  assert.equal(fmtCentsBig(-0), '¥0')
  assert.equal(fmtCentsBig(123456789012345678901234n), '¥1,234,567,890,123,456,789,012.34')

  const typeCheckOnly: HomeSnapshot | null = null
  assert.equal(typeCheckOnly, null)
})

test('review fixes: customKernel unknown downgrade, reason join+redaction, inverted 规则.json & Layer 2 warning count', async () => {
  const loaded = await loadArchetypeBlueprints(join(REPO_ROOT, '__nonexistent_l1__'))
  const baseFd = loaded.blueprints.find((b) => b.id === 'fixed-delivery')!
  const policy = resolveEffectivePolicy(baseFd)
  const fdBlocked: DealAnalyzeInput = {
    ...healthyLeafInputs()[0]!,
    unknowns: [{ item: '关键分包报价', reason: '未锁价', needed: '补证', impactsEconomics: true }],
  }
  const cleanEval = evaluateDealEconomics(healthyLeafInputs()[0]!)
  const outcome = evaluateDealWithPolicy(fdBlocked, policy, {}, {
    customKernel: () => ({ ...cleanEval, verdict: '能接', confidence: '已证实' }),
  })
  assert.equal(outcome.result.verdict, '待核实', 'succeeding customKernel returning 能接 with blocking unknown must downgrade to 待核实')
  assert.equal(outcome.result.confidence, '缺失')

  // Secret redaction when customKernel throws.
  const secretOutcome = evaluateDealWithPolicy(healthyLeafInputs()[0]!, policy, {}, {
    customKernel: () => { throw new Error('upstream failed Bearer sk-secret-token-1234567890') },
  })
  assert.equal(secretOutcome.customKernelFallbackReason?.includes('sk-secret-token-1234567890'), false, 'thrown secret must be redacted')

  // Composite child fallback + top-level fallback reason concatenation.
  const compDeal: DealAnalyzeInput = {
    archetypeId: 'composite',
    dealId: 'COMP-REASON',
    title: 'Comp',
    customer: 'C',
    asOf: '2026-12-29',
    unknowns: [],
    evidence: [],
    composite: {
      floorMarginBps: 1200,
      targetMarginBps: 1800,
      subPackages: [
        {
          id: 'fd1',
          label: '集成包',
          lockedByContract: true,
          archetypeId: 'fixed-delivery',
          fixedDelivery: healthyLeafInputs()[0]!.fixedDelivery!,
        },
        {
          id: 'epc1',
          label: '硬件包',
          lockedByContract: true,
          archetypeId: 'trade-epc',
          tradeEpc: healthyLeafInputs()[1]!.tradeEpc!,
        },
      ],
    },
  }
  const compRes = evaluateDealEconomics(compDeal, {}, undefined, new Map<DealArchetypeId, DealCustomKernelFn>([
    ['fixed-delivery', () => { throw new Error('child-kernel-boom') }],
    ['composite', () => { throw new Error('top-kernel-boom') }],
  ]))
  assert.match(compRes.customKernelFallbackReason ?? '', /child-kernel-boom/)
  assert.match(compRes.customKernelFallbackReason ?? '', /top-kernel-boom/)

  // Inverted 规则.json + Layer 2 inverted thresholds must revert and record warnings / overlayWarningCount.
  const root = mkdtempSync(join(tmpdir(), 'deals-inverted-rules-'))
  try {
    writeFileSync(join(root, '规则.json'), JSON.stringify({
      quote: { floorMarginBps: 2500, targetMarginBps: 1800 },
    }))
    const registry = createArchetypeRegistry()
    const dispose = registry.register({
      id: 'bad-l2-thresholds',
      overrides: {
        'fixed-delivery': { thresholds: { floorMarginBps: 2500, targetMarginBps: 1800 } },
      },
    })
    try {
      const merged = await loadArchetypeBlueprints(root, { registry })
      const fd = merged.blueprints.find((b) => b.id === 'fixed-delivery')!
      assert.ok(fd.thresholds.floorMarginBps <= fd.thresholds.targetMarginBps, 'inverted 规则.json and Layer 2 must not persist floor > target')
      assert.ok(merged.warnings.some((w) => w.includes('规则.json') || w.includes('底线毛利率')), `expected ordering warning, got: ${merged.warnings.join('; ')}`)
      assert.ok(merged.warnings.some((w) => w.includes('bad-l2-thresholds')), `expected Layer 2 ordering warning, got: ${merged.warnings.join('; ')}`)
    } finally {
      dispose()
    }

    // Separate Layer 2 test with valid ordered registry merge rejected only against Layer 1 floor/target.
    const l1Dir = join(root, '定制叠加', 'archetypes', '01-fixed-delivery')
    mkdirSync(l1Dir, { recursive: true })
    writeFileSync(join(l1Dir, 'economics.override.json'), JSON.stringify({
      archetypeId: 'fixed-delivery',
      thresholds: { floorMarginBps: 2000, targetMarginBps: 2500 },
    }))
    const reg2 = createArchetypeRegistry()
    const dispose2 = reg2.register({
      id: 'l2-conflict',
      overrides: {
        'fixed-delivery': { thresholds: { floorMarginBps: 2800 } },
      },
    })
    try {
      const merged2 = await loadArchetypeBlueprints(root, { registry: reg2 })
      const fd2 = merged2.blueprints.find((b) => b.id === 'fixed-delivery')!
      assert.ok(fd2.thresholds.floorMarginBps <= fd2.thresholds.targetMarginBps)
      assert.ok((fd2.overlayWarningCount ?? 0) >= 1, 'rejected Layer 2 mutation must increment overlayWarningCount')
    } finally {
      dispose2()
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('review fixes: DEFAULT_ARCHETYPE_THRESHOLDS deep-equals every Layer 0 economics.json thresholds', () => {
  const slugByArchetype: Record<DealArchetypeId, string> = {
    'fixed-delivery': '01-fixed-delivery',
    'trade-epc': '02-trade-epc',
    'recurring-saas': '03-recurring-saas',
    'time-material': '04-time-material',
    'milestone-mfg': '05-milestone-mfg',
    composite: '06a-composite',
    'general-fallback': '06b-general-fallback',
  }
  for (const [archId, slug] of Object.entries(slugByArchetype) as Array<[DealArchetypeId, string]>) {
    const raw = JSON.parse(readFileSync(join(REPO_ROOT, 'packages', 'dsh-deals-butler', 'archetypes', slug, 'economics.json'), 'utf8')) as {
      thresholds: Record<string, number>
    }
    assert.deepEqual(DEFAULT_ARCHETYPE_THRESHOLDS[archId], raw.thresholds, `DEFAULT_ARCHETYPE_THRESHOLDS.${archId} drifted from ${slug}/economics.json`)
  }
})

test('review fixes: composite & general-fallback blocking unknowns, NaN thresholds, Wave N+1 hostStep stop-the-line, sanitizePlainValue depth fail-closed, adjuster enabled', async () => {
  const cleanFd = healthyLeafInputs()[0]!
  const compClean: DealAnalyzeInput = {
    archetypeId: 'composite',
    dealId: 'COMP-CLEAN',
    title: 'Comp',
    customer: 'C',
    asOf: '2026-12-29',
    unknowns: [],
    evidence: [],
    composite: {
      floorMarginBps: 1200,
      targetMarginBps: 1800,
      subPackages: [
        {
          id: 'fd1',
          label: '集成包',
          lockedByContract: true,
          archetypeId: 'fixed-delivery',
          fixedDelivery: cleanFd.fixedDelivery!,
        },
        {
          id: 'epc1',
          label: '硬件包',
          lockedByContract: true,
          archetypeId: 'trade-epc',
          tradeEpc: healthyLeafInputs()[1]!.tradeEpc!,
        },
      ],
    },
  }
  const compOverlay = { disabledClauseIds: ['composite.slaBoundary'] }
  assert.equal(evaluateDealEconomics(compClean, {}, compOverlay).verdict, '能接')
  assert.equal(evaluateDealEconomics({
    ...compClean,
    unknowns: [{ item: '子包成本', reason: '未确认', needed: '核价', impactsEconomics: true }],
  }, {}, compOverlay).verdict, '待核实')
  assert.throws(() => evaluateDealEconomics({
    ...compClean,
    composite: { ...compClean.composite!, floorMarginBps: 2500, targetMarginBps: 1800 },
  }), /floor|target|threshold/i)

  const gfClean: DealAnalyzeInput = {
    archetypeId: 'general-fallback',
    dealId: 'GF-CLEAN',
    title: 'GF',
    customer: 'C',
    asOf: '2026-12-29',
    unknowns: [],
    evidence: [],
    generalFallback: {
      grossRevenueCents: 200_000_000,
      vatRateBps: 600,
      surchargeRateBps: 1200,
      knownCosts: [{ label: '直接成本', amountCents: 50_000_000, verified: true }],
      knownFundingDays: 0,
      annualCapitalRateBps: 500,
      floorMarginBps: 1500,
      targetMarginBps: 2500,
      hasCriticalCostUnknown: false,
    },
  }
  const gfOverlay = { disabledClauseIds: ['general.fundingCap', 'general.reconciliationBasis', 'general.stopLossExit'] }
  const gfBase = evaluateDealEconomics(gfClean, {}, gfOverlay)
  assert.equal(gfBase.verdict, '能接')
  assert.equal(evaluateDealEconomics({
    ...gfClean,
    unknowns: [{ item: '未知费用', reason: '缺失', needed: '补充', impactsEconomics: true }],
  }, {}, gfOverlay).verdict, '待核实')
  assert.throws(() => evaluateDealEconomics({
    ...gfClean,
    generalFallback: { ...gfClean.generalFallback!, floorMarginBps: 3000, targetMarginBps: 2000 },
  }), /floor|target|threshold/i)

  // NaN floorVal / targetVal must throw in finalizeDealEvaluation (BigInt safe integer check).
  const fdRes = evaluateDealEconomics(cleanFd)
  assert.throws(() => finalizeDealEvaluation({
    ...fdRes,
    primaryMetric: { ...fdRes.primaryMetric, floorVal: Number.NaN },
  }), /safe integer|threshold/i)
  assert.throws(() => finalizeDealEvaluation({
    ...fdRes,
    primaryMetric: { ...fdRes.primaryMetric, targetVal: Number.NaN },
  }), /safe integer|threshold/i)

  // Wave N LLM error prevents downstream Wave N+1 hostStep from executing.
  const root = mkdtempSync(join(tmpdir(), 'deals-host-stl-'))
  try {
    const dataDir = join(root, '生意管家')
    cpSync(DEMO_DIR, dataDir, { recursive: true })
    const loaded = await loadArchetypeBlueprints(dataDir)
    const baseWf = loaded.workflows.find((w) => w.id === 'wf-fixed-delivery-sow-audit')!.v2!
    const llmFailStep = {
      ...baseWf.steps.find((s) => s.kind === 'llm-subagent')!,
      stepId: 'wave0-llm-fail',
      dependsOn: [],
    }
    const hostDownstream = {
      ...baseWf.steps.find((s) => s.kind === 'host-deterministic')!,
      stepId: 'wave1-host',
      dependsOn: ['wave0-llm-fail'],
    }
    const port = createInMemorySubagentRunnerPort(async () => ({
      stopReason: 'error',
      error: 'llm failed',
    }))
    const stlRes = await runMultiRoleWorkflow({
      workflow: { ...baseWf, steps: [llmFailStep, hostDownstream] },
      roleMarkdownById: {},
      dealInput: cleanFd,
      dataDir,
      workspace: root,
      blueprints: loaded.blueprints,
      runnerPort: port,
      signal: new AbortController().signal,
    })
    assert.equal(stlRes.steps.find((s) => s.stepId === 'wave0-llm-fail')?.status, 'error')
    assert.equal(stlRes.steps.find((s) => s.stepId === 'wave1-host')?.status, 'skipped')
    assert.match(stlRes.steps.find((s) => s.stepId === 'wave1-host')?.skipReason ?? '', /stop-the-line/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }

  // Deep nesting (>8) in workflowOverrides must fail closed via public registry entrypoint (sanitizePlainValue).
  let deep: Record<string, unknown> = { leaf: 1 }
  for (let i = 0; i < 10; i++) deep = { nested: deep }
  const deepReg = createArchetypeRegistry()
  assert.throws(() => deepReg.register({
    id: 'deep-wf-ov',
    overrides: {
      'fixed-delivery': {
        workflowOverrides: {
          'wf-fixed-delivery-sow-audit': deep,
        },
      },
    },
  }), /嵌套深度/)

  // isValidQuoteAdjuster rejects omitted enabled.
  const omittedEnabled = computeQuoteAdjusterDeltaBig(
    [{ id: 'no-flag', label: '缺少enabled', kind: 'cost', basis: 'fixedCents', fixedCents: 1000 }],
    { revExVatCents: 100_000n, quoteGrossCents: 109_000n, directCostCents: 40_000n },
  )
  assert.equal(omittedEnabled.items.length, 0)
  assert.equal(omittedEnabled.totalAdjusterCostCents, 0n)
})
