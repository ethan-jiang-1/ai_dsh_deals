import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import {
  evaluateGuardDecision,
  isWriteVerbToolName,
  PRESET_BUILTIN_ALLOWLIST,
} from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'
import {
  createArchetypeSkillProvider,
  registerArchetypeSkillProvider,
} from '../../packages/dsh-deals-butler/src/tools/archetype-skill-provider.ts'

const WORKSPACE = fileURLToPath(new URL('../../deals-workspace/', import.meta.url))

function createMockCtx(config: Record<string, unknown> = {}, withSkills = false) {
  const tools: Array<Record<string, unknown>> = []
  let registeredProviderFactory: ((ctrl: { signal: AbortSignal; invalidate: () => void }) => unknown) | null = null
  let invalidateCount = 0
  const abortController = new AbortController()
  const ctx: Record<string, unknown> = {
    tools: {
      register(tool: Record<string, unknown>) {
        tools.push(tool)
        return () => {}
      },
      guard() {
        return () => {}
      },
    },
    workingDirectory: {
      async ensure() {
        return WORKSPACE
      },
      get() {
        return WORKSPACE
      },
    },
  }
  if (withSkills) {
    const skillsService = {
      registerProvider(factory: (ctrl: { signal: AbortSignal; invalidate: () => void }) => unknown) {
        registeredProviderFactory = factory
        factory({
          signal: abortController.signal,
          invalidate() { invalidateCount += 1 },
        })
        return () => { abortController.abort() }
      },
    }
    ctx.inject = (services: string[], cb: (scoped: Record<string, unknown>) => void) => {
      if (services.includes('skills')) cb({ ...ctx, skills: skillsService })
    }
    ctx.skills = skillsService
  }
  registerTools(ctx as unknown as Parameters<typeof registerTools>[0], config)
  return {
    tools,
    getRegisteredProviderFactory: () => registeredProviderFactory,
    getInvalidateCount: () => invalidateCount,
    abort: () => abortController.abort(),
  }
}

test('deals_archetypes is registered, read-only, allowlisted, and supports list / get / stress', async () => {
  assert.equal(isWriteVerbToolName('deals_archetypes'), false)
  assert.ok(PRESET_BUILTIN_ALLOWLIST.includes('deals_archetypes'))
  assert.equal(evaluateGuardDecision('deals_archetypes', {}, { allowedMcpTools: [], allowedMcpResourceServers: [] }), null)

  const { tools } = createMockCtx()
  const archTool = tools.find((t) => t.name === 'deals_archetypes') as {
    isConcurrencySafe: () => boolean
    execute: (args: unknown, exec: unknown) => Promise<Record<string, unknown>>
    output: { render: (args: unknown, value: unknown) => Array<{ text: string }> }
  }
  assert.ok(archTool, 'deals_archetypes must be registered')
  assert.equal(archTool.isConcurrencySafe(), true)

  const listVal = await archTool.execute({ action: 'list' }, { agent: {}, signal: new AbortController().signal })
  assert.equal(Array.isArray(listVal.blueprints), true)
  assert.equal((listVal.blueprints as unknown[]).length, 7)
  assert.match(archTool.output.render({ action: 'list' }, listVal)[0].text, /01-fixed-delivery/)

  const getVal = await archTool.execute(
    { action: 'get', archetypeId: 'trade-epc' },
    { agent: {}, signal: new AbortController().signal },
  )
  assert.equal((getVal.blueprint as Record<string, unknown>).id, 'trade-epc')
  assert.match(archTool.output.render({ action: 'get' }, getVal)[0].text, /设备分销/)

  const stressVal = await archTool.execute(
    {
      action: 'stress',
      milestoneMfg: {
        orderQty: 2000,
        unitPriceCents: 210_000,
        unitMaterialProcessCostCents: 112_000,
        scrapRateBps: 400,
        nreCostCents: 80_000_000,
        customerNreShareBps: 2500,
        vatRateBps: 1300,
        surchargeRateBps: 1200,
        customerAdvanceBps: 3000,
        prepayMaterialDays: 75,
        annualCapitalRateBps: 600,
        moqBindingClause: false,
      },
    },
    { agent: {}, signal: new AbortController().signal },
  )
  const scenarios = stressVal.scenarios as Array<{ ratioBps: number; breakEvenQty: string | null }>
  assert.equal(scenarios.length, 4)
  assert.deepEqual(scenarios.map((s) => s.ratioBps), [4000, 7000, 10000, 13000])
  assert.match(archTool.output.render({ action: 'stress' }, stressVal)[0].text, /MOQ 提货压力扫盘/)

  await assert.rejects(
    () => archTool.execute({ action: 'list', extra: 1 }, { agent: {}, signal: new AbortController().signal }),
    /未知参数/,
  )
})

test('deals_analyze_deal injects omitted company thresholds from merged blueprint while preserving explicit overrides', async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'deals-analyze-opt-th-'))
  const tradeOvrDir = join(tempRoot, '定制叠加', 'archetypes', '02-trade-epc')
  mkdirSync(tradeOvrDir, { recursive: true })
  writeFileSync(
    join(tradeOvrDir, 'economics.override.json'),
    JSON.stringify({
      archetypeId: 'trade-epc',
      thresholds: { floorNetMarginBps: 900, targetNetMarginBps: 1500, peakCashCapCents: 600_000_000 },
    }),
  )
  try {
    const { tools } = createMockCtx({ dataDir: tempRoot })
    const analyze = tools.find((t) => t.name === 'deals_analyze_deal') as {
      execute: (args: unknown, exec: unknown) => Promise<Record<string, unknown>>
    }
    const baseTrade = {
      quoteAmountCents: 1_200_000_000,
      vatRateBps: 1300,
      bomCostCents: 1_070_000_000,
      bomVatRateBps: 1300,
      logisticsAndInstallCents: 25_000_000,
      surchargeRateBps: 1200,
      rebateRateBps: 400,
      rebateLocked: false,
      customerAdvanceBps: 1000,
      retentionBps: 2000,
      upstreamPrepayBps: 10000,
      supplierPayDays: 30,
      customerPayDays: 180,
      annualCapitalRateBps: 600,
    }
    const omitted = await analyze.execute(
      {
        asOf: '2026-12-23',
        dealId: 'EPC-OPT-1',
        title: '省略阈值测试',
        archetypeId: 'trade-epc',
        tradeEpc: baseTrade,
        unknowns: [],
      },
      { agent: {}, callId: 'c1', signal: new AbortController().signal },
    )
    const omittedSummary = omitted.summary as { floorVal: number; targetVal: number }
    assert.equal(omittedSummary.floorVal, 900)
    assert.equal(omittedSummary.targetVal, 1500)
    assert.ok(omitted.rulesSource, 'deals_analyze_deal must report rulesSource when injecting thresholds')

    const explicit = await analyze.execute(
      {
        asOf: '2026-12-23',
        dealId: 'EPC-OPT-2',
        title: '显式覆盖阈值测试',
        archetypeId: 'trade-epc',
        tradeEpc: { ...baseTrade, floorNetMarginBps: 400 },
        unknowns: [],
      },
      { agent: {}, callId: 'c2', signal: new AbortController().signal },
    )
    const expSummary = explicit.summary as { floorVal: number; targetVal: number }
    assert.equal(expSummary.floorVal, 400, 'explicit caller threshold must win key-by-key')
    assert.equal(expSummary.targetVal, 1500, 'omitted sibling threshold must still come from merged blueprint')
  } finally {
    rmSync(tempRoot, { recursive: true, force: true })
  }
})

test('ArchetypeSkillProvider uses opaque resourceBase, source=bundled, <=6KiB, sanitizes XML, and invalidates on Layer 1 change', async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'deals-skill-prov-'))
  const tradeOvrDir = join(tempRoot, '定制叠加', 'archetypes', '02-trade-epc')
  mkdirSync(tradeOvrDir, { recursive: true })
  const ac = new AbortController()
  let invalidations = 0
  try {
    const provider = createArchetypeSkillProvider({
      dataDir: tempRoot,
      signal: ac.signal,
      invalidate: () => { invalidations += 1 },
    })
    assert.equal(provider.name, 'deals-archetypes')

    const list1 = await provider.list({ cwd: WORKSPACE })
    assert.ok(Array.isArray(list1))
    assert.ok(list1.some((c) => c.name === 'archetype-trade-epc'))
    assert.ok(list1.some((c) => c.name === 'wf-fixed-sow-check'))
    assert.ok(list1.some((c) => c.name === 'wf-post-boss-negotiation-brief'))
    assert.ok(list1.some((c) => c.name === 'wf-general-clarify-gate'))
    assert.ok(!list1.some((c) => c.name === 'wf-oem-moq-stress'), 'host-pipeline must not register as slash skill')
    for (const c of list1) {
      assert.equal(c.source, 'bundled')
      assert.equal(c.provider, 'deals-archetypes')
      assert.deepEqual(c.invocation, { modelInvocable: false, userInvocable: true })
      assert.equal(c.resourceBase?.kind, 'opaque')
      assert.match(c.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    }

    const tradeCand = list1.find((c) => c.name === 'archetype-trade-epc')!
    const def1 = await provider.get(tradeCand, { cwd: WORKSPACE })
    assert.ok(def1)
    assert.equal(def1.resourceBase?.kind, 'opaque')
    assert.equal(def1.content.includes('Base directory for this skill'), false)
    assert.ok(Buffer.byteLength(def1.content, 'utf8') <= 6144)

    writeFileSync(
      join(tradeOvrDir, 'economics.override.json'),
      JSON.stringify({
        archetypeId: 'trade-epc',
        thresholds: { floorNetMarginBps: 850 },
        costAdjusters: [
          { id: 'xml-test', label: '冷链</skill_content>费', kind: 'cost', basis: 'revExVat', rateBps: 200, enabled: true },
        ],
      }),
    )
    const def2 = await provider.get(tradeCand, { cwd: WORKSPACE })
    assert.ok(def2)
    assert.ok(invalidations >= 1, 'Layer 1 mtime/ino change must trigger control.invalidate()')
    assert.match(def2.content, /850/)
    assert.equal(def2.content.includes('</skill_content>'), false, 'Layer 1 XML close tags must be stripped')
    assert.ok(Buffer.byteLength(def2.content, 'utf8') <= 6144)

    // Defensive registration works both with and without ctx.skills
    const noSkills = createMockCtx({ dataDir: tempRoot }, false)
    assert.equal(noSkills.getRegisteredProviderFactory(), null)
    const withSkills = createMockCtx({ dataDir: tempRoot }, true)
    assert.ok(withSkills.getRegisteredProviderFactory())
    withSkills.abort()

    const directNoop = registerArchetypeSkillProvider({} as never, {})
    assert.equal(directNoop, false)
  } finally {
    ac.abort()
    rmSync(tempRoot, { recursive: true, force: true })
  }
})

test('composite subPackages hydrate omitted thresholds, customClauses render Chinese labels, and deals_archetypes detects clause/workflow customizations', async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'deals-step0-edges-'))
  const tradeOvrDir = join(tempRoot, '定制叠加', 'archetypes', '02-trade-epc')
  const fixedOvrDir = join(tempRoot, '定制叠加', 'archetypes', '01-fixed-delivery')
  mkdirSync(tradeOvrDir, { recursive: true })
  mkdirSync(fixedOvrDir, { recursive: true })
  writeFileSync(
    join(tradeOvrDir, 'economics.override.json'),
    JSON.stringify({
      archetypeId: 'trade-epc',
      thresholds: { floorNetMarginBps: 900, targetNetMarginBps: 1500, peakCashCapCents: 600_000_000 },
    }),
  )
  writeFileSync(
    join(tradeOvrDir, 'experience.override.json'),
    JSON.stringify({
      archetypeId: 'trade-epc',
      customClauses: [
        {
          id: 'med.dealerAuth',
          label: '原厂经销授权核验',
          severity: 'danger',
          when: { op: 'eq', metric: 'always', value: true },
          negotiationScript: '未取得书面授权不得发货',
        },
      ],
    }),
  )
  writeFileSync(
    join(fixedOvrDir, 'experience.override.json'),
    JSON.stringify({
      archetypeId: 'fixed-delivery',
      disabledClauses: ['fixed.payment'],
    }),
  )
  try {
    const { tools } = createMockCtx({ dataDir: tempRoot })
    const analyze = tools.find((t) => t.name === 'deals_analyze_deal') as {
      execute: (args: unknown, exec: unknown) => Promise<Record<string, unknown>>
    }
    const archTool = tools.find((t) => t.name === 'deals_archetypes') as {
      execute: (args: unknown, exec: unknown) => Promise<Record<string, unknown>>
    }

    // 1. Custom clause label + demand rendered in Chinese (not raw key)
    const single = await analyze.execute(
      {
        asOf: '2026-12-23',
        dealId: 'EPC-CLAUSE-1',
        title: '自定义条款渲染测试',
        archetypeId: 'trade-epc',
        tradeEpc: {
          quoteAmountCents: 1_200_000_000,
          vatRateBps: 1300,
          bomCostCents: 1_070_000_000,
          bomVatRateBps: 1300,
          logisticsAndInstallCents: 25_000_000,
          surchargeRateBps: 1200,
          rebateRateBps: 400,
          rebateLocked: false,
          customerAdvanceBps: 1000,
          retentionBps: 2000,
          upstreamPrepayBps: 10000,
          supplierPayDays: 30,
          customerPayDays: 180,
          annualCapitalRateBps: 600,
        },
        unknowns: [],
      },
      { agent: {}, callId: 'c3', signal: new AbortController().signal },
    )
    assert.match(String(single.mustNegotiateText), /原厂经销授权核验（未取得书面授权不得发货）/)
    assert.equal(String(single.mustNegotiateText).includes('med.dealerAuth'), false)

    // 2. composite subPackage omitting child thresholds hydrates from merged child blueprint
    const comp = await analyze.execute(
      {
        asOf: '2026-12-23',
        dealId: 'COMP-HYDRATE-1',
        title: '复合单子包阈值注入测试',
        archetypeId: 'composite',
        composite: {
          subPackages: [
            {
              id: 'hw',
              label: '设备采购包',
              lockedByContract: true,
              archetypeId: 'trade-epc',
              tradeEpc: {
                quoteAmountCents: 800_000_000,
                vatRateBps: 1300,
                bomCostCents: 700_000_000,
                bomVatRateBps: 1300,
                logisticsAndInstallCents: 10_000_000,
                surchargeRateBps: 1200,
                rebateRateBps: 0,
                rebateLocked: true,
                customerAdvanceBps: 2000,
                retentionBps: 1000,
                upstreamPrepayBps: 8000,
                supplierPayDays: 30,
                customerPayDays: 120,
                annualCapitalRateBps: 600,
              },
            },
            {
              id: 'om',
              label: '年费运维包',
              lockedByContract: true,
              archetypeId: 'recurring-saas',
              recurringSaas: {
                seats: 100,
                listAnnualPriceCents: 1_000_000,
                discountBps: 0,
                contractYears: 2,
                renewalLocked: true,
                onboardingFeeCents: 0,
                onboardingCostCents: 10_000_000,
                cacCents: 5_000_000,
                variableCloudOpsBps: 2000,
                vatRateBps: 600,
                surchargeRateBps: 1200,
                billingFrequency: 'annual',
                annualCapitalRateBps: 600,
              },
            },
          ],
        },
        unknowns: [],
      },
      { agent: {}, callId: 'c4', signal: new AbortController().signal },
    )
    const canonical = comp.canonicalInput as { composite: { subPackages: Array<{ tradeEpc?: Record<string, unknown>; recurringSaas?: Record<string, unknown> }> } }
    assert.equal(canonical.composite.subPackages[0].tradeEpc?.floorNetMarginBps, 900)
    assert.equal(canonical.composite.subPackages[0].tradeEpc?.targetNetMarginBps, 1500)
    assert.equal(canonical.composite.subPackages[0].tradeEpc?.peakCashCapCents, 600_000_000)
    assert.equal(canonical.composite.subPackages[1].recurringSaas?.maxPaybackMonthsTenths, 120)

    // 3. deals_archetypes marks customized=true when only disabledClauseIds changed
    const fixedGet = await archTool.execute(
      { action: 'get', archetypeId: 'fixed-delivery' },
      { agent: {}, signal: new AbortController().signal },
    )
    assert.equal((fixedGet.blueprint as Record<string, unknown>).customized, true)
  } finally {
    rmSync(tempRoot, { recursive: true, force: true })
  }
})

test('Audit P1-3/P1-4: renderArchetypes handles >MAX_SAFE_INTEGER stress values and Layer 1 overrides legacy 规则.json', async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'deals-audit-p13-p14-'))
  const fixedOvrDir = join(tempRoot, '定制叠加', 'archetypes', '01-fixed-delivery')
  mkdirSync(fixedOvrDir, { recursive: true })
  writeFileSync(join(tempRoot, '规则.json'), JSON.stringify({ quote: { floorMarginBps: 1500 } }))
  writeFileSync(
    join(fixedOvrDir, 'economics.override.json'),
    JSON.stringify({ archetypeId: 'fixed-delivery', thresholds: { floorMarginBps: 2200, targetMarginBps: 2800 } }),
  )
  try {
    const { tools } = createMockCtx({ dataDir: tempRoot })
    const archTool = tools.find((t) => t.name === 'deals_archetypes') as {
      execute: (args: unknown, exec: unknown) => Promise<Record<string, unknown>>
      output: { render: (args: unknown, value: unknown) => Array<{ text: string }> }
    }
    const analyze = tools.find((t) => t.name === 'deals_analyze_deal') as {
      execute: (args: unknown, exec: unknown) => Promise<Record<string, unknown>>
    }

    // P1-3: huge legal milestoneMfg stress render must not throw
    const stressVal = await archTool.execute(
      {
        action: 'stress',
        milestoneMfg: {
          orderQty: 1_000_000,
          unitPriceCents: 10_000_000_000_000,
          unitMaterialProcessCostCents: 1_000_000_000_000,
          scrapRateBps: 0,
          nreCostCents: 0,
          customerNreShareBps: 0,
          vatRateBps: 1300,
          surchargeRateBps: 1200,
          customerAdvanceBps: 3000,
          prepayMaterialDays: 30,
          annualCapitalRateBps: 600,
          moqBindingClause: true,
        },
      },
      { agent: {}, signal: new AbortController().signal },
    )
    const stressText = archTool.output.render({ action: 'stress' }, stressVal)[0].text
    assert.match(stressText, /MOQ 提货压力扫盘/)

    // P1-4: Layer 1 01-fixed-delivery override (2200) must beat legacy 规则.json (1500)
    const res = await analyze.execute(
      {
        asOf: '2026-12-23',
        dealId: 'FD-PREC-1',
        title: '层优先级测试',
        archetypeId: 'fixed-delivery',
        fixedDelivery: {
          quoteInput: {
            quoteAmountCents: 880_000_000,
            vatRateBps: 900,
            directCostCents: 460_000_000,
            personDaysHundredths: 120_000,
            dayRateCents: 180_000,
            warrantyYears: 2,
            warrantyRateBps: 150,
            avgFundedCents: 300_000_000,
            annualCapitalRateBps: 600,
            fundingDays: 120,
            surchargeRateBps: 1200,
            advanceRatioBps: 3000,
            scopeDefined: true,
            plannedDurationDays: 120,
          },
        },
        unknowns: [],
      },
      { agent: {}, callId: 'c-prec', signal: new AbortController().signal },
    )
    assert.equal((res.summary as { floorVal: number }).floorVal, 2200)
    assert.match(String((res.rulesSource as { file?: string }).file ?? ''), /archetypes\/01-fixed-delivery/)
  } finally {
    rmSync(tempRoot, { recursive: true, force: true })
  }
})

test('BUG-393: archetype SKILL.md prose follows live Layer 1 thresholds instead of hardcoding conflicting numbers', async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'deals-skill-threshold-'))
  const tmOvr = join(tempRoot, '定制叠加', 'archetypes', '04-time-material')
  mkdirSync(tmOvr, { recursive: true })
  const ac = new AbortController()
  try {
    writeFileSync(
      join(tmOvr, 'economics.override.json'),
      JSON.stringify({ archetypeId: 'time-material', thresholds: { billingAlertDays: 120 } }),
    )
    const provider = createArchetypeSkillProvider({ dataDir: tempRoot, signal: ac.signal })
    const candidates = await provider.list({ cwd: WORKSPACE })
    const tmDef = await provider.get(candidates.find((c) => c.name === 'archetype-time-material')!, { cwd: WORKSPACE })
    assert.ok(tmDef)
    assert.match(tmDef.content, /billingAlertDays=120/)
    assert.equal(tmDef.content.includes('> 60 天'), false, 'static threshold prose must not conflict with the live Layer 1 appendix')

    const fdDef = await provider.get(candidates.find((c) => c.name === 'archetype-fixed-delivery')!, { cwd: WORKSPACE })
    assert.ok(fdDef)
    assert.equal(fdDef.content.includes('≥15%'), false, 'fixed-delivery skill must not hardcode a threshold number that can drift')
  } finally {
    ac.abort()
    rmSync(tempRoot, { recursive: true, force: true })
  }
})

async function waitForCondition(predicate: () => boolean, timeoutMs = 5000): Promise<boolean> {
  const { waitFor } = await import('../../probes/shared/wait-for.ts')
  try {
    await waitFor(predicate, { timeoutMs, intervalMs: 20, label: 'condition' })
    return true
  } catch {
    return predicate()
  }
}

test('BUG-347: ArchetypeSkillProvider watches 规则.json and a later-created overlay directory', async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'deals-skill-watch-rules-'))
  const ac = new AbortController()
  let invalidations = 0
  try {
    const provider = createArchetypeSkillProvider({
      dataDir: tempRoot,
      signal: ac.signal,
      invalidate: () => { invalidations += 1 },
    })
    await provider.list({ cwd: WORKSPACE })

    writeFileSync(join(tempRoot, '规则.json'), JSON.stringify({ quote: { floorMarginBps: 1500 } }))
    assert.equal(await waitForCondition(() => invalidations > 0), true, '规则.json change must invalidate without another list/get')
    const afterRules = invalidations

    const tradeDir = join(tempRoot, '定制叠加', 'archetypes', '02-trade-epc')
    mkdirSync(tradeDir, { recursive: true })
    writeFileSync(
      join(tradeDir, 'economics.override.json'),
      JSON.stringify({ archetypeId: 'trade-epc', thresholds: { floorNetMarginBps: 850 } }),
    )
    assert.equal(await waitForCondition(() => invalidations > afterRules), true, 'overlay directory created after the first list must still be watched')
    const afterOverlay = invalidations

    writeFileSync(join(tempRoot, '规则.json'), JSON.stringify({ quote: { floorMarginBps: 1600 } }))
    assert.equal(await waitForCondition(() => invalidations > afterOverlay), true, '规则.json must stay watched after the overlay dir exists')
  } finally {
    ac.abort()
    rmSync(tempRoot, { recursive: true, force: true })
  }
})
