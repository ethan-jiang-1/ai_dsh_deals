import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { apply as applyHost } from '../../packages/dsh-deals-butler/src/host/index.ts'
import { evaluateGuardDecision, PRESET_BUILTIN_ALLOWLIST } from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'
import { MAX_CANVAS_META_BYTES, isDealCanvasMeta } from '../../packages/dsh-deals-butler/src/engine/deal-canvas-core.ts'
import { INITIAL_DEALS_MATTER, foldDealsMatterEvent } from '../../packages/dsh-deals-butler/src/engine/session-matter-core.ts'
import { createArchetypeRegistry } from '../../packages/dsh-deals-butler/src/engine/archetype-registry.ts'
import { evaluateDealEconomics } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { loadLayer0ExampleDeals } from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'

const WORKSPACE = fileURLToPath(new URL('../../deals-workspace/', import.meta.url))
const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家', import.meta.url))

function mockTools(config = {}, registry?: any) {
  const tools: any[] = []
  let guardFn: any = null
  const ctx: any = {
    get(name: string) { return name === 'dealsArchetypes' ? registry : undefined },
    tools: {
      register(tool: any) {
        tools.push(tool)
        return () => {}
      },
      guard(fn: any) {
        guardFn = fn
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
  registerTools(ctx, config)
  return { tools, guardFn }
}

function execTool(tool: any, args: any, callId = 'call_test_1') {
  return tool.execute(args, { agent: {}, callId, signal: new AbortController().signal })
}

test('deals_analyze_deal is registered, allowlisted by guard-policy, and read-only concurrency-safe', () => {
  const { tools } = mockTools()
  const analyze = tools.find((t) => t.name === 'deals_analyze_deal')
  assert.ok(analyze, 'deals_analyze_deal must be registered')
  assert.equal(typeof analyze.isConcurrencySafe, 'function')
  assert.equal(analyze.isConcurrencySafe(), true)
  assert.ok(PRESET_BUILTIN_ALLOWLIST.includes('deals_analyze_deal'))
  const denial = evaluateGuardDecision('deals_analyze_deal', {}, { allowedMcpTools: [], allowedMcpResourceServers: [] })
  assert.equal(denial, null)
})

test('deals_analyze_deal evaluates trade-epc, verifies workspace evidence, emits bounded schemaVersion 2 meta, and ends render with 必须谈的条款：', async () => {
  const { tools } = mockTools()
  const analyze = tools.find((t) => t.name === 'deals_analyze_deal')
  assert.ok(analyze)

  const args = {
    asOf: '2026-12-21',
    dealId: 'DEAL-EPC-204',
    title: '华东三甲医院 CT 影像设备集成采购',
    customer: '华东医科大学附属医院',
    archetypeId: 'trade-epc',
    tradeEpc: {
      quoteAmountCents: 1_200_000_000,
      vatRateBps: 1300,
      bomCostCents: 1_070_000_000,
      bomVatRateBps: 1300,
      logisticsAndInstallCents: 25_000_000,
      logisticsVatRateBps: 600,
      surchargeRateBps: 1200,
      rebateRateBps: 400,
      rebateLocked: false,
      customerAdvanceBps: 1000,
      retentionBps: 2000,
      upstreamPrepayBps: 10000,
      supplierPayDays: 30,
      customerPayDays: 180,
      retentionExtraDays: 60,
      annualCapitalRateBps: 600,
      floorNetMarginBps: 600,
      targetNetMarginBps: 1200,
      peakCashCapCents: 500_000_000,
    },
    evidence: [
      {
        file: '原始资料/2026-12-12-江北机场-标前沟通.md',
        locator: '第 1 段',
        excerpt: '江北机场',
      },
      {
        file: '../outside-secret.md',
        locator: '第 1 段',
        excerpt: 'secret',
      },
    ],
    unknowns: [],
  }

  const value = await execTool(analyze, args, 'call_epc_01')
  assert.equal(value.verdict, '不能接')
  // Valid workspace excerpt verified; escaping path rejected (verified: false)
  assert.equal(value.evidence[0].verified, true)
  assert.equal(value.evidence[1].verified, false)

  const rendered = analyze.output.render(args, value)[0].text
  assert.match(rendered, /【单型经济研判】/)
  assert.match(rendered, /不能接/)
  assert.match(rendered, /必须谈的条款：/)
  assert.ok(rendered.trimEnd().endsWith(value.mustNegotiateText))

  const meta = analyze.output.presentationMeta(args, value)
  assert.equal(isDealCanvasMeta(meta), true)
  assert.equal(meta.schemaVersion, 2)
  assert.equal(meta.kind, 'deal-canvas')
  assert.ok(Buffer.byteLength(JSON.stringify(meta), 'utf8') <= MAX_CANVAS_META_BYTES)
  assert.equal((meta as any).fullText, undefined)
  assert.ok(meta.input.tradeEpc, 'canonical input must survive in meta for 0ms client recalculation')

  // dealsMatter folds schemaVersion 2 cleanly so sidebar badges & header sync
  const nextMatter = foldDealsMatterEvent(INITIAL_DEALS_MATTER, {
    type: 'tool/result',
    data: { message: { toolCallId: 'call_epc_01' }, meta },
  })
  assert.equal(nextMatter.matterKind, 'deal')
  assert.equal(nextMatter.lastVerdict, '不能接')
  assert.equal(nextMatter.hasTurns, true)
})

test('deals_analyze_deal rejects unknown arguments and invalid archetype payloads', async () => {
  const { tools } = mockTools()
  const analyze = tools.find((t) => t.name === 'deals_analyze_deal')
  await assert.rejects(() => execTool(analyze, { nope: true }), /未知参数/)
  await assert.rejects(() => execTool(analyze, {
    archetypeId: 'milestone-mfg',
    dealId: 'OEM-BAD',
    title: 'Bad OEM',
    customer: 'Test',
    milestoneMfg: {
      orderQty: 100,
      unitPriceCents: 1000,
      unitMaterialProcessCostCents: 500,
      scrapRateBps: 10000,
      nreCostCents: 0,
      customerNreShareBps: 0,
      vatRateBps: 1300,
      surchargeRateBps: 1200,
      customerAdvanceBps: 3000,
      prepayMaterialDays: 30,
      annualCapitalRateBps: 600,
      moqBindingClause: true,
      floorMarginBps: 1500,
      targetMarginBps: 2400,
    },
  }), /scrapRateBps/)
})

test('host registers dealsCanvas projection with wire.summary === false and folds real DSH tool/result events', () => {
  const projections: any[] = []
  const ctx = {
    effect(fn: any) { return fn() },
    inject(services: string[], cb: (c: any) => void) {
      if (services.includes('sessionProjections')) cb(ctx)
    },
    sessionProjections: {
      register(def: any) {
        projections.push(def)
        return Promise.resolve({ dispose: async () => {} })
      },
    },
    webServer: {
      register() { return () => {} },
    },
  }
  applyHost(ctx, { dataDir: DEMO, demo: true, standaloneShell: true } as any)
  const matterDef = projections.find((p) => p.key === 'dealsMatter')
  const canvasDef = projections.find((p) => p.key === 'dealsCanvas')
  assert.ok(matterDef, 'dealsMatter must remain registered')
  assert.ok(canvasDef, 'dealsCanvas must be registered')
  assert.equal(matterDef.wire?.summary, true)
  assert.equal(canvasDef.wire?.summary, false, 'dealsCanvas must stay excluded from sidebar session summaries')
  assert.equal(typeof canvasDef.stateSchema?.parse, 'function')
  assert.equal(typeof canvasDef.wire?.viewSchema?.parse, 'function')
})

test('deals_analyze_deal result stays lossless JSON and presentationMeta survives DSH detach (BUG-092)', async () => {
  const { tools } = mockTools()
  const analyze = tools.find((t) => t.name === 'deals_analyze_deal')
  assert.ok(analyze)
  const args = {
    asOf: '2026-12-21',
    dealId: 'DEAL-LOSSLESS-1',
    title: '长尾单 lossless JSON 守卫',
    customer: '测试客户',
    archetypeId: 'general-fallback',
    generalFallback: {
      grossRevenueCents: 200_000_000, vatRateBps: 600, surchargeRateBps: 1200,
      knownCosts: [{ label: '基础成本', amountCents: 50_000_000, verified: true }],
      knownFundingDays: 30, annualCapitalRateBps: 600,
      floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: false,
    },
    unknowns: [], evidence: [],
  }
  const value = await execTool(analyze, args, 'call_lossless_1')
  // DSH createSuccessResult rejects any own non-enumerable key (snapshotJsonValue === undefined).
  for (const key of Reflect.ownKeys(value)) {
    assert.equal(Object.prototype.propertyIsEnumerable.call(value, key), true, `non-enumerable own key ${String(key)}`)
  }
  const detached = JSON.parse(JSON.stringify(value))
  assert.equal(JSON.stringify(detached), JSON.stringify(value), 'value must survive a JSON round-trip losslessly')
  // DSH hands presentationMeta the detached value: it must still produce the full canvas meta.
  const meta = analyze.output.presentationMeta(args, detached)
  assert.equal(isDealCanvasMeta(meta), true)
  assert.equal(meta.verdict, value.verdict)
  assert.equal(meta.summary.netProfitCents, value.summary.netProfitCents)
})

test('deals_analyze_deal nested payload schemas expose field names and units to the model (BUG-098)', () => {
  const { tools } = mockTools()
  const analyze = tools.find((t) => t.name === 'deals_analyze_deal')
  const props = analyze.parameters.properties
  for (const key of ['fixedDelivery', 'tradeEpc', 'recurringSaas', 'timeMaterial', 'milestoneMfg', 'composite', 'generalFallback']) {
    assert.ok(Object.keys(props[key].properties ?? {}).length > 0, `${key} must declare its payload fields`)
    assert.ok(Array.isArray(props[key].required) && props[key].required.length > 0, `${key} must declare required fields`)
  }
  const quote = props.fixedDelivery.properties.quoteInput.properties
  for (const f of ['quoteAmountCents', 'vatRateBps', 'personDaysHundredths', 'scopeDefined']) assert.ok(quote[f], `quoteInput.${f}`)
  for (const f of ['bomCostCents', 'customerAdvanceBps', 'rebateLocked']) assert.ok(props.tradeEpc.properties[f], `tradeEpc.${f}`)
  assert.ok(props.composite.properties.subPackages.items.properties.archetypeId.enum.includes('trade-epc'))
  assert.match(JSON.stringify(quote.quoteAmountCents), /分/)
})


test('BUG-381: presentationMeta uses the active Layer 2 custom kernel and marks kernelApplied (no builtin recompute)', async () => {
  const registry = createArchetypeRegistry()
  const kernel = (input: any, patch: any, overlay: any) => {
    const res = evaluateDealEconomics(input, patch, overlay)
    return { ...res, clauses: [...res.clauses, { key: 'kernel.marker', severity: 'info' as const }] }
  }
  const dispose = registry.register({ id: 'bug381-kernel', kernels: { 'trade-epc': kernel } })
  try {
    const { tools } = mockTools({}, registry)
    const analyze = tools.find((t) => t.name === 'deals_analyze_deal')!
    const sample = loadLayer0ExampleDeals('trade-epc')[0].sampleDeal as unknown as Record<string, unknown>
    const args = { ...sample, asOf: '2026-12-21' }
    const value = await execTool(analyze, args, 'call_kernel_381')
    const meta = analyze.output.presentationMeta(args, value)
    assert.equal(meta.kernelApplied, true)
    assert.equal(meta.verdict, value.verdict)
    assert.equal(meta.summary.clauseCount, (value.clauses as unknown[]).length)
    assert.equal(isDealCanvasMeta(meta), true)
    // client must not recompute this meta with the builtin kernel
    assert.equal(meta.kernelApplied, true)
  } finally {
    dispose()
  }
})
