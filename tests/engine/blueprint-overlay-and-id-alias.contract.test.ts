import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadArchetypeBlueprints } from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import * as declarativeEval from '../../packages/dsh-deals-butler/src/engine/declarative-eval.ts'
import { runHostDeterministicOperator } from '../../packages/dsh-deals-butler/src/engine/workflow-gate-core.ts'
import { renderArchetypes, renderDealAnalysis } from '../../packages/dsh-deals-butler/src/tools/render.ts'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { resolveDisplayRulesSource } from '../../packages/dsh-deals-butler/src/client/snapshot-summary.ts'

const DEMO_DIR = join(process.cwd(), 'deals-workspace', '生意管家')

test('V9 Wave A-1: demo 规则.json matching Layer 0 defaults must NOT falsely mark 01-fixed-delivery as customized', async () => {
  const loaded = await loadArchetypeBlueprints(DEMO_DIR)
  const fixed = loaded.blueprints.find((b) => b.id === 'fixed-delivery')
  assert.ok(fixed, 'fixed-delivery blueprint must load')
  assert.equal(fixed.origin, 'builtin', 'identical default quote.* values in 规则.json must keep origin=builtin')
  assert.deepEqual(fixed.overriddenThresholdKeys, [], 'identical values must not enter overriddenThresholdKeys')
  assert.equal(declarativeEval.isBlueprintCustomized(fixed), false, 'demo 01-fixed-delivery must NOT show as customized')

  // Negative/positive counterpart: a genuine difference in 规则.json MUST still mark customized!
  const tmp = mkdtempSync(join(tmpdir(), 'v9-rules-diff-'))
  try {
    cpSync(DEMO_DIR, tmp, { recursive: true })
    const rulesPath = join(tmp, '规则.json')
    const raw = JSON.parse(readFileSync(rulesPath, 'utf8')) as { quote: Record<string, number> }
    raw.quote.floorMarginBps = 1500
    writeFileSync(rulesPath, JSON.stringify(raw, null, 2), 'utf8')
    const loadedCustom = await loadArchetypeBlueprints(tmp)
    const fixedCustom = loadedCustom.blueprints.find((b) => b.id === 'fixed-delivery')!
    assert.equal(fixedCustom.origin, 'company-config')
    assert.ok(fixedCustom.overriddenThresholdKeys.includes('floorMarginBps'))
    assert.equal(declarativeEval.isBlueprintCustomized(fixedCustom), true)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('V9 Wave A-2: dealBoard deduplicates table evidence rows by (kind, file, sheet, locator) keeping widest excerpt', async () => {
  const snap = await buildHomeSnapshot(DEMO_DIR, { asOf: '2026-12-18', demo: true })
  const deals = (snap.dealBoard?.deals ?? []) as ReadonlyArray<{
    readonly id: string
    readonly evidences: ReadonlyArray<{ readonly kind: string; readonly file: string; readonly sheet?: string; readonly locator: string; readonly excerpt: string }>
  }>
  assert.ok(deals.length >= 10, 'expected demo deals')
  for (const deal of deals) {
    const tableKeys = new Set<string>()
    for (const ev of deal.evidences) {
      if (ev.kind !== 'table') continue
      const key = `${ev.kind}\0${ev.file}\0${ev.sheet ?? ''}\0${ev.locator}`
      assert.equal(tableKeys.has(key), false, `deal ${deal.id} emitted duplicate table evidence row: ${ev.file} ${ev.locator}`)
      tableKeys.add(key)
    }
  }
  const beian = deals.find((d) => d.id === 'OPP-1104')
  assert.ok(beian, 'OPP-1104 must exist')
  const oppTableEvs = beian.evidences.filter((e) => e.kind === 'table' && e.file.includes('商机表'))
  assert.equal(oppTableEvs.length, 1, 'OPP-1104 must keep exactly 1 商机表 row')
  assert.ok(oppTableEvs[0]!.excerpt.includes('还差什么='), 'kept 商机表 row should preserve the widest excerpt')
})

test('V9 Wave A-3: workflow host operator enforces Layer 1 customized thresholds instead of letting stale input thresholds bypass overlay', async () => {
  const loaded = await loadArchetypeBlueprints(DEMO_DIR)
  const baseBp = loaded.blueprints.find((b) => b.id === 'fixed-delivery')!
  const strictBp = {
    ...baseBp,
    origin: 'company-config' as const,
    thresholds: { ...baseBp.thresholds, floorMarginBps: 2500, targetMarginBps: 3000 },
    overriddenThresholdKeys: ['floorMarginBps', 'targetMarginBps'],
  }
  const blueprintById = new Map(loaded.blueprints.map((b) => [b.id, b.id === 'fixed-delivery' ? strictBp : b]))
  const res = runHostDeterministicOperator('evaluate-deal-with-audit', {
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
        // Stale Layer 0 default carried on deal input must NOT bypass Layer 1 company floor (2500 bps)!
        rules: {
          floorMarginBps: 1200,
          targetMarginBps: 1800,
          maxStandardWarrantyYears: 2,
          minAdvanceRatioBps: 3000,
          fundingDaysAlert: 120,
        },
      },
      unknowns: [],
      evidence: [],
    },
    blueprint: strictBp,
    blueprintById,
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
  })
  assert.equal(res.verdict, '不能接', 'Layer 1 25% floor margin must reject a ~20% margin deal despite stale 1200 bps on input')
})

test('V9 Wave A-4: canonical human+Agent IDs normalize code/slug/id aliases and echo in tool renderers', async () => {
  const resolveAlias = (declarativeEval as unknown as {
    resolveArchetypeIdAlias?: (raw: unknown) => string | undefined
  }).resolveArchetypeIdAlias
  assert.equal(typeof resolveAlias, 'function', 'declarative-eval.ts must export resolveArchetypeIdAlias')
  assert.equal(resolveAlias!('01'), 'fixed-delivery')
  assert.equal(resolveAlias!('01-fixed-delivery'), 'fixed-delivery')
  assert.equal(resolveAlias!('fixed-delivery'), 'fixed-delivery')
  assert.equal(resolveAlias!('06a'), 'composite')
  assert.equal(resolveAlias!('06b-general-fallback'), 'general-fallback')
  assert.equal(resolveAlias!('nonexistent'), undefined)

  // Tool runtime accepts code/slug alias cleanly
  const registered = new Map<string, { execute: (args: Record<string, unknown>, exec: Record<string, unknown>) => Promise<unknown> }>()
  registerTools(
    {
      tools: {
        register: (spec: { name: string; execute: (a: Record<string, unknown>, e: Record<string, unknown>) => Promise<unknown> }) => {
          registered.set(spec.name, spec)
          return () => {}
        },
        guard: () => () => {},
      },
      workingDirectory: {
        async ensure() {
          return join(process.cwd(), 'deals-workspace')
        },
      },
    } as never,
    { dataDir: DEMO_DIR },
  )
  const archTool = registered.get('deals_archetypes')!
  const execCtx = { agent: {}, signal: new AbortController().signal }
  const byCode = await archTool.execute({ action: 'get', archetypeId: '01' }, execCtx) as { ok: boolean; blueprint?: { id: string; slug: string } }
  assert.equal(byCode.ok, true)
  assert.equal(byCode.blueprint?.id, 'fixed-delivery')
  assert.equal(byCode.blueprint?.slug, '01-fixed-delivery')
  const bySlug = await archTool.execute({ action: 'get', archetypeId: '02-trade-epc' }, execCtx) as { ok: boolean; blueprint?: { id: string } }
  assert.equal(bySlug.blueprint?.id, 'trade-epc')

  // Renderer echoes canonical archetype slug and clause rule IDs
  const renderedArch = renderArchetypes({
    ok: true,
    action: 'get',
    blueprint: {
      id: 'fixed-delivery',
      slug: '01-fixed-delivery',
      code: '01',
      nameZh: '定制交付 / 工程项目',
      summaryZh: '摘要',
      customized: false,
      thresholds: { floorMarginBps: 1200 },
      defaultThresholds: { floorMarginBps: 1200 },
      costAdjusters: [],
      clauseRules: [{ id: 'fixed.warranty', label: '质保期限：控制在标准质保年限内', severity: 'warn', origin: 'builtin', enabled: true }],
      attachedWorkflowIds: ['fixed-delivery-sow-audit'],
      requiredEvidences: [],
    },
  })
  assert.ok(renderedArch.includes('01-fixed-delivery'), 'renderArchetypes must include canonical slug')
  assert.ok(renderedArch.includes('fixed.warranty'), 'renderArchetypes must include canonical clause rule ID')

  const renderedDeal = renderDealAnalysis({
    asOf: '2026-12-18',
    dealId: 'BJ-2026-1201',
    title: '江北机场',
    archetypeId: 'fixed-delivery',
    verdict: '不能接',
    confidence: '已证实',
    summary: {
      primaryUnit: 'bps',
      primaryValueBps: 886,
      floorVal: 1200,
      targetVal: 1800,
      revExVatCents: 807339450,
      netProfitCents: 71500000,
      peakCashOutCents: 400000000,
    },
    mustNegotiateText: '必须谈的条款：报价水平。',
  } as never)
  assert.ok(renderedDeal.includes('01-fixed-delivery'), 'renderDealAnalysis must echo canonical archetype slug')
})

test('V9 Wave A-5: resolveDisplayRulesSource preserves quotes overlay rulesSource instead of letting overview shadow it', () => {
  const merged = resolveDisplayRulesSource({
    overview: { rulesSource: { file: '规则.json', status: 'read' } },
    health: { rulesSource: { file: '规则.json', status: 'read' } },
    quotes: { rulesSource: { file: '规则.json + 定制叠加/archetypes/01-fixed-delivery', status: 'read' } },
  })
  assert.ok(merged?.file?.includes('定制叠加/archetypes/01-fixed-delivery'), `Expected overlay rulesSource to surface, got: ${merged?.file}`)
})
