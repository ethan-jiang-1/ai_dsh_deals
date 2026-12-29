import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type DealArchetypeBlueprintRecord } from '../../packages/dsh-deals-butler/src/engine/policy/types.ts'
import { applyEffectivePolicyToInput, collectExplicitCompositeSubKeysFromDeal, collectExplicitThresholdKeysFromDeal, evaluateDealWithPolicy, resolveEffectivePolicy, runMoqStressSweep } from '../../packages/dsh-deals-butler/src/engine/policy/index.ts'
import { loadArchetypeBlueprints } from '../../packages/dsh-deals-butler/src/engine/policy/loader.ts'
import { mutateCompanyOverlay } from '../../packages/dsh-deals-butler/src/engine/policy/store.ts'
import type {
  DealArchetypeId,
  MilestoneMfgInput,
  RawDealAnalyzeInput,
} from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'

const REPO_WORKSPACE = join(process.cwd(), 'deals-workspace', '生意管家')

function makeMfgPayload(overrides: Partial<MilestoneMfgInput> = {}): MilestoneMfgInput {
  return {
    orderQty: 1_000,
    unitPriceCents: 210_000,
    unitMaterialProcessCostCents: 145_000,
    scrapRateBps: 400,
    nreCostCents: 15_000_000,
    customerNreShareBps: 2500,
    vatRateBps: 1300,
    surchargeRateBps: 1200,
    customerAdvanceBps: 3000,
    prepayMaterialDays: 75,
    annualCapitalRateBps: 600,
    moqBindingClause: true,
    floorMarginBps: 1200,
    targetMarginBps: 1800,
    ...overrides,
  }
}

function makeMfgInput(overrides: Partial<MilestoneMfgInput> = {}): RawDealAnalyzeInput {
  return {
    archetypeId: 'milestone-mfg',
    dealId: 'POLICY-MFG-01',
    title: '定制模具试产',
    customer: '星河装备',
    asOf: '2026-12-28',
    milestoneMfg: makeMfgPayload(overrides),
    unknowns: [],
    evidence: [],
  }
}

function customizeFloorMargin(bp: DealArchetypeBlueprintRecord, floorMarginBps: number): DealArchetypeBlueprintRecord {
  const targetMarginBps = Math.max(bp.thresholds.targetMarginBps ?? floorMarginBps, floorMarginBps)
  return {
    ...bp,
    origin: 'company-config',
    thresholds: { ...bp.thresholds, floorMarginBps, targetMarginBps },
    overriddenThresholdKeys: [...new Set([...bp.overriddenThresholdKeys, 'floorMarginBps', 'targetMarginBps'])],
  }
}

test('resolveEffectivePolicy defaults to company-policy-wins and runMoqStressSweep honors Layer-1 override instead of stale input thresholds', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-policy-seam-'))
  try {
    const dataDir = join(root, '生意管家')
    cpSync(REPO_WORKSPACE, dataDir, { recursive: true })
    const loaded = await loadArchetypeBlueprints(dataDir)
    const baseMfgBp = loaded.blueprints.find((b) => b.id === 'milestone-mfg')
    assert.ok(baseMfgBp)
    const customBp = customizeFloorMargin(baseMfgBp, 2500)

    const policy = resolveEffectivePolicy(customBp)
    assert.equal(policy.resolutionMode.kind, 'company-policy-wins')
    assert.equal(policy.thresholds.floorMarginBps, 2500)

    const staleMfg = makeMfgPayload({ floorMarginBps: 1000, targetMarginBps: 1500 })
    const staleInput: RawDealAnalyzeInput = { ...makeMfgInput(), milestoneMfg: staleMfg }
    const hydrated = applyEffectivePolicyToInput(staleInput, policy)
    assert.equal(hydrated.milestoneMfg?.floorMarginBps, 2500)

    const evaluated = evaluateDealWithPolicy(staleInput, policy)
    assert.equal(evaluated.result.verdict, '不能接')

    const sweep = runMoqStressSweep(staleMfg, customBp)
    const baseScenario = sweep.scenarios.find((s) => s.ratioBps === 10000)
    assert.ok(baseScenario)
    assert.equal(baseScenario.verdict, '不能接')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('explicit-caller-keys-win allows valid explicit keys, reads Layer-1 for omitted keys, rejects out-of-range keys, and handles composite sub-packages', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-policy-seam-'))
  try {
    const dataDir = join(root, '生意管家')
    cpSync(REPO_WORKSPACE, dataDir, { recursive: true })
    const loaded = await loadArchetypeBlueprints(dataDir)
    const byId = new Map<DealArchetypeId, DealArchetypeBlueprintRecord>(loaded.blueprints.map((b) => [b.id, b]))
    const baseTradeBp = byId.get('trade-epc')
    assert.ok(baseTradeBp)
    const customTradeBp: DealArchetypeBlueprintRecord = {
      ...baseTradeBp,
      origin: 'company-config',
      thresholds: {
        ...baseTradeBp.thresholds,
        floorNetMarginBps: 1400,
        targetNetMarginBps: 2100,
      },
      overriddenThresholdKeys: ['floorNetMarginBps', 'targetNetMarginBps'],
    }
    byId.set('trade-epc', customTradeBp)

    const partialTradeInput: RawDealAnalyzeInput = {
      archetypeId: 'trade-epc',
      dealId: 'POLICY-TRADE-01',
      title: '设备集采',
      customer: '海川',
      asOf: '2026-12-28',
      tradeEpc: {
        quoteAmountCents: 1_000_000_000,
        vatRateBps: 1300,
        bomCostCents: 800_000_000,
        bomVatRateBps: 1300,
        logisticsAndInstallCents: 20_000_000,
        logisticsVatRateBps: 600,
        surchargeRateBps: 1200,
        rebateRateBps: 0,
        rebateLocked: true,
        customerAdvanceBps: 2000,
        retentionBps: 1000,
        upstreamPrepayBps: 5000,
        supplierPayDays: 30,
        customerPayDays: 90,
        retentionExtraDays: 30,
        annualCapitalRateBps: 600,
        floorNetMarginBps: 900,
        targetNetMarginBps: 1200,
        peakCashCapCents: 500_000_000,
      },
      unknowns: [],
      evidence: [],
    }
    const partialPolicy = resolveEffectivePolicy(customTradeBp, {
      explicitKeys: new Set(['floorNetMarginBps']),
    })
    assert.equal(partialPolicy.resolutionMode.kind, 'explicit-caller-keys-win')
    const hydrated = applyEffectivePolicyToInput(partialTradeInput, partialPolicy)
    assert.equal(hydrated.tradeEpc?.floorNetMarginBps, 900)
    assert.equal(hydrated.tradeEpc?.targetNetMarginBps, 2100)

    const badPolicy = resolveEffectivePolicy(customTradeBp, {
      explicitKeys: new Set(['floorNetMarginBps']),
    })
    assert.throws(
      () => applyEffectivePolicyToInput({
        ...partialTradeInput,
        tradeEpc: { ...partialTradeInput.tradeEpc!, floorNetMarginBps: 99_999 },
      }, badPolicy),
      /invalid argument/,
    )

    const compositeInput: RawDealAnalyzeInput = {
      archetypeId: 'composite',
      dealId: 'POLICY-COMP-01',
      title: '组合单',
      customer: '海川',
      asOf: '2026-12-28',
      composite: {
        subPackages: [
          {
            id: 'sp-1',
            label: '设备包',
            lockedByContract: false,
            archetypeId: 'trade-epc',
            tradeEpc: {
              ...partialTradeInput.tradeEpc!,
              floorNetMarginBps: 800,
              targetNetMarginBps: 1200,
            },
          },
        ],
      },
      unknowns: [],
      evidence: [],
    }
    const subKeys = collectExplicitCompositeSubKeysFromDeal(compositeInput)
    assert.equal(subKeys.get(0)?.has('floorNetMarginBps'), true)
    assert.equal(collectExplicitThresholdKeysFromDeal(partialTradeInput).has('floorNetMarginBps'), true)
    const compBp = byId.get('composite')!
    const compPolicy = resolveEffectivePolicy(compBp, {
      blueprintById: byId,
      explicitSubKeys: new Map([[0, new Set(['floorNetMarginBps'])]]),
    })
    const hydratedComp = applyEffectivePolicyToInput(compositeInput, compPolicy)
    assert.equal(hydratedComp.composite?.subPackages[0]?.tradeEpc?.floorNetMarginBps, 800)
    assert.equal(hydratedComp.composite?.subPackages[0]?.tradeEpc?.targetNetMarginBps, 2100)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('mutateCompanyOverlay atomically saves and resets Layer-1 overrides read by loadArchetypeBlueprints and runMoqStressSweep', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-policy-seam-'))
  try {
    const dataDir = join(root, '生意管家')
    cpSync(REPO_WORKSPACE, dataDir, { recursive: true })
    const saved = await mutateCompanyOverlay(dataDir, {
      action: 'save',
      payload: {
        archetypeId: 'milestone-mfg',
        economics: { thresholds: { floorMarginBps: 2600, targetMarginBps: 3000 } },
      },
    })
    assert.equal(saved.ok, true, JSON.stringify(saved))

    const afterSave = await loadArchetypeBlueprints(dataDir)
    const mfgBp = afterSave.blueprints.find((b) => b.id === 'milestone-mfg')
    assert.ok(mfgBp)
    assert.equal(mfgBp.thresholds.floorMarginBps, 2600)
    assert.ok(mfgBp.overriddenThresholdKeys.includes('floorMarginBps'))

    const sweep = runMoqStressSweep(makeMfgPayload(), mfgBp)
    const at100 = sweep.scenarios.find((s) => s.ratioBps === 10000)
    assert.ok(at100)
    assert.equal(at100.verdict, '不能接')

    const reset = await mutateCompanyOverlay(dataDir, {
      action: 'reset',
      payload: {
        archetypeId: 'milestone-mfg',
        mode: 'reset',
      },
    })
    assert.equal(reset.ok, true, JSON.stringify(reset))

    const afterReset = await loadArchetypeBlueprints(dataDir)
    const resetBp = afterReset.blueprints.find((b) => b.id === 'milestone-mfg')
    assert.ok(resetBp)
    assert.equal(resetBp.overriddenThresholdKeys.includes('floorMarginBps'), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('policy public seam does not accept legacy respectInputThresholds double-flag options', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-policy-seam-'))
  try {
    const dataDir = join(root, '生意管家')
    cpSync(REPO_WORKSPACE, dataDir, { recursive: true })
    const loaded = await loadArchetypeBlueprints(dataDir)
    const bp = loaded.blueprints.find((b) => b.id === 'milestone-mfg')
    assert.ok(bp)
    const policy = resolveEffectivePolicy(bp)
    assert.equal('respectInputThresholds' in policy, false)
    assert.equal('explicitThresholdKeys' in policy, false)
    assert.equal(typeof applyEffectivePolicyToInput, 'function')
    assert.equal(typeof evaluateDealWithPolicy, 'function')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('deals_archetypes(action=stress) honors Layer-1 override against stale Layer-0 defaults and rejects invalid thresholds', async () => {
  const { registerTools } = await import('../../packages/dsh-deals-butler/src/tools/tooling.ts')
  const root = mkdtempSync(join(tmpdir(), 'deals-policy-stress-'))
  try {
    const dataDir = join(root, '生意管家')
    cpSync(REPO_WORKSPACE, dataDir, { recursive: true })
    const saved = await mutateCompanyOverlay(dataDir, {
      action: 'save',
      payload: {
        archetypeId: 'milestone-mfg',
        economics: { thresholds: { floorMarginBps: 2600, targetMarginBps: 3000 } },
      },
    })
    assert.equal(saved.ok, true, JSON.stringify(saved))

    const registered = new Map<string, { execute: (args: Record<string, unknown>, exec: Record<string, unknown>) => Promise<Record<string, unknown>> }>()
    registerTools({
      tools: {
        register: (spec: { name: string; execute: (a: Record<string, unknown>, e: Record<string, unknown>) => Promise<Record<string, unknown>> }) => {
          registered.set(spec.name, spec)
          return () => {}
        },
        guard: () => () => {},
      },
      workingDirectory: { async ensure() { return root } },
    } as Parameters<typeof registerTools>[0], { dataDir })
    const archTool = registered.get('deals_archetypes')!
    const execCtx = { agent: {}, signal: new AbortController().signal }

    // Omitted thresholds inherit Layer-1 floor=2600 (unitPriceCents=240_000 puts margin between 1500 and 2600).
    const { floorMarginBps: _f, targetMarginBps: _t, ...omittedThresholds } = makeMfgPayload({ unitPriceCents: 240_000 })
    const inheritedRes = await archTool.execute({
      action: 'stress',
      milestoneMfg: omittedThresholds,
    }, execCtx)
    const inheritedScenarios = inheritedRes.scenarios as Array<{ ratioBps: number; verdict: string }>
    assert.equal(inheritedScenarios.find((s) => s.ratioBps === 10000)?.verdict, '不能接')

    // Explicit caller thresholds equal to Layer-0 defaults (1500/2400) must be preserved over Layer-1 floor=2600 (P1 #7).
    const layer0ExplicitRes = await archTool.execute({
      action: 'stress',
      milestoneMfg: makeMfgPayload({ unitPriceCents: 240_000, floorMarginBps: 1500, targetMarginBps: 2400 }),
    }, execCtx)
    const layer0ExplicitScenarios = layer0ExplicitRes.scenarios as Array<{ ratioBps: number; verdict: string }>
    assert.notEqual(layer0ExplicitScenarios.find((s) => s.ratioBps === 10000)?.verdict, '不能接')

    // Explicit non-default override wins for the supplied key.
    const explicitRes = await archTool.execute({
      action: 'stress',
      milestoneMfg: makeMfgPayload({ floorMarginBps: 500, targetMarginBps: 1000 }),
    }, execCtx)
    const explicitScenarios = explicitRes.scenarios as Array<{ ratioBps: number; verdict: string }>
    assert.notEqual(explicitScenarios.find((s) => s.ratioBps === 10000)?.verdict, '不能接')

    // Non-numeric / out-of-range explicit threshold fails closed.
    await assert.rejects(
      () => archTool.execute({
        action: 'stress',
        milestoneMfg: { ...makeMfgPayload(), floorMarginBps: 'bad' },
      }, execCtx),
      /数字|invalid/,
    )
    await assert.rejects(
      () => archTool.execute({
        action: 'stress',
        milestoneMfg: makeMfgPayload({ floorMarginBps: 99_999 }),
      }, execCtx),
      /invalid argument/,
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
