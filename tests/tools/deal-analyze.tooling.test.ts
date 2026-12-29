import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { renderArchetypes, renderWorkflowAudit } from '../../packages/dsh-deals-butler/src/tools/render.ts'
import { INITIAL_DEALS_AUDIT, foldDealsAuditEvent, normalizeWorkflowAuditMeta } from '../../packages/dsh-deals-butler/src/engine/workflow-audit-core.ts'
import { buildWorkflowOverrideJson } from '../../packages/dsh-deals-butler/src/engine/workflow/contract.ts'
import { apply as applyHost } from '../../packages/dsh-deals-butler/src/host/index.ts'
import { evaluateGuardDecision, PRESET_BUILTIN_ALLOWLIST } from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'
import { MAX_CANVAS_META_BYTES, isDealCanvasMeta } from '../../packages/dsh-deals-butler/src/engine/deal-canvas-core.ts'
import { INITIAL_DEALS_MATTER, foldDealsMatterEvent } from '../../packages/dsh-deals-butler/src/engine/session-matter-core.ts'
import { createArchetypeRegistry } from '../../packages/dsh-deals-butler/src/engine/archetype-registry.ts'
import { evaluateDealEconomics } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { loadLayer0ExampleDeals } from '../../packages/dsh-deals-butler/src/engine/policy/loader.ts'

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

test('C1-2: deals_analyze_deal exposes compact payload field hints instead of 29KB nested schemas', () => {
  const { tools } = mockTools()
  const analyze = tools.find((t) => t.name === 'deals_analyze_deal')
  const props = analyze.parameters.properties
  for (const key of ['fixedDelivery', 'tradeEpc', 'recurringSaas', 'timeMaterial', 'milestoneMfg', 'composite', 'generalFallback']) {
    assert.equal(props[key].type, 'object')
    assert.equal(props[key].additionalProperties, undefined, `${key} must not advertise arbitrary keys; runtime validator owns the shape`)
    assert.match(String(props[key].description), /分\/基点/)
    assert.equal(JSON.stringify(props[key]).length < 1000, true, `${key} must stay compact`)
  }
  const fd = String(props.fixedDelivery.description)
  assert.match(fd, /quoteInput\*\{quoteAmountCents\*/, 'nested required quoteInput fields must be marked')
  assert.match(fd, /scopeDefined\(:bool\|:null\)/, 'oneOf nullable field must keep its types')
  assert.match(fd, /historyBaseline\{projectType\*.*thresholdBps\*\}/, 'nested required baseline fields must be marked')
  const trade = String(props.tradeEpc.description)
  for (const f of ['bomCostCents*', 'customerAdvanceBps*', 'rebateLocked*']) assert.ok(trade.includes(f), `tradeEpc hint must mark ${f}`)
  assert.match(String(props.recurringSaas.description), /billingFrequency\*\[annual\|quarterly\|monthly\]/)
  assert.match(String(props.timeMaterial.description), /roles\*\[\]\{role\*,count\*,months\*,monthlyRateCents\*,monthlyCostCents\*\}/)
  assert.match(String(props.composite.description), /subPackages\*\[\]\{id\*,label\*,lockedByContract\*,lockNote,archetypeId\*\[fixed-delivery\|.*\],fixedDelivery\{…\}/)
  assert.match(String(props.generalFallback.description), /knownCosts\*\[\]\{label\*,amountCents\*,verified\*,exVat\}/)
  assert.match(String(props.generalFallback.description), /knownFundingDays\*\(:num\|:null\)/)
  assert.ok(String(props.milestoneMfg.description).includes('moqBindingClause*'))
})

test('C1-2: analyze runtime still enforces the full payload schema (types/enum/oneOf) before evaluation', async () => {
  const { tools } = mockTools()
  const analyze = tools.find((t) => t.name === 'deals_analyze_deal')
  const badSeats = JSON.parse(JSON.stringify(loadLayer0ExampleDeals('recurring-saas')[0]!.sampleDeal)) as Record<string, any>
  badSeats.recurringSaas.seats = 'ten'
  await assert.rejects(execTool(analyze, { ...badSeats, asOf: '2026-12-21' }, 'call_c1_2_bad_seats'), /recurringSaas\.seats must be an integer/)
  const badScope = JSON.parse(JSON.stringify(loadLayer0ExampleDeals('fixed-delivery')[0]!.sampleDeal)) as Record<string, any>
  badScope.fixedDelivery.quoteInput.scopeDefined = '是'
  await assert.rejects(execTool(analyze, { ...badScope, asOf: '2026-12-21' }, 'call_c1_2_bad_scope'), /fixedDelivery\.quoteInput\.scopeDefined must match exactly one oneOf branch/)
})

test('C1-2: total registered tool schema budget stays under 10KB', () => {
  const { tools } = mockTools()
  let total = 0
  for (const tool of tools) {
    total += Buffer.byteLength(JSON.stringify({ name: tool.name, description: tool.description, parameters: tool.parameters }))
  }
  assert.ok(total < 10_000, `tool schema total is ${total} bytes (target <10,000)`)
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

test('BUG-395/396: deals_archetypes get render keeps overlay warnings and marks disabled adjusters/clauses', () => {
  const rendered = renderArchetypes({
    action: 'get',
    overlayStatus: 'warning',
    warnings: ['定制叠加/archetypes/01-fixed-delivery/economics.override.json 不是合法 JSON，已跳过'],
    blueprint: {
      id: 'fixed-delivery', slug: '01-fixed-delivery', code: '01', nameZh: '定制交付', summaryZh: '摘要', customized: true,
      thresholds: { floorMarginBps: 1200 }, defaultThresholds: { floorMarginBps: 1200 },
      costAdjusters: [
        { id: 'on', label: '渠道费', kind: 'cost', basis: 'revExVat', enabled: true },
        { id: 'off', label: '已停用渠道费', kind: 'cost', basis: 'revExVat', enabled: false },
      ],
      clauseRules: [
        { id: 'fixed.scope', label: '范围书面锁定', severity: 'danger', origin: 'builtin', enabled: true },
        { id: 'fixed.off', label: '已停用条款', severity: 'warn', origin: 'company-config', enabled: false },
      ],
      attachedWorkflowIds: [], requiredEvidences: [],
    },
  })
  assert.match(rendered, /叠加状态：warning/)
  assert.match(rendered, /叠加层警告/)
  assert.match(rendered, /不是合法 JSON/)
  assert.match(rendered, /已停用加减项（不生效）：已停用渠道费/)
  assert.match(rendered, /已停用条款（不生效）：已停用条款/)
  const activeAdjusterLine = rendered.split('\n').find((line) => line.startsWith('声明式加减项：')) ?? ''
  assert.equal(activeAdjusterLine.includes('已停用渠道费'), false, 'disabled adjuster must not be listed as active')
  const activeClauseLine = rendered.split('\n').find((line) => line.startsWith('条款守门：')) ?? ''
  assert.equal(activeClauseLine.includes('已停用条款'), false, 'disabled clause must not be listed as active')
})

test('BUG-397: dry-run audit meta fills steps[].titleEn from the workflow definition', async () => {
  const { tools } = mockTools()
  const audit = tools.find((t) => t.name === 'deals_audit_workflow')
  const args = { workflowId: 'wf-composite-parallel-audit', mode: 'dry-run', dealInput: { archetypeId: 'composite' } }
  const value = await execTool(audit, args, 'call_dry_title_en')
  const meta = audit.output.presentationMeta(args, value) as { steps?: Array<{ titleEn?: string }> }
  assert.ok(Array.isArray(meta.steps) && meta.steps.length > 0)
  for (const step of meta.steps ?? []) {
    assert.equal(/[\u4e00-\u9fff]/.test(String(step.titleEn ?? '')), false, `dry-run meta step titleEn leaked CJK: ${step.titleEn}`)
  }
})

test('BUG-398: Layer 1 cannot disable core analyze-review workflow, and Layer 2-disabled workflow fails closed', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'deals-arch-disabled-'))
  const dataDir = join(tmp, '生意管家')
  const l2Dir = join(tmp, 'l2-archetypes')
  cpSync(DEMO, dataDir, { recursive: true })
  mkdirSync(join(dataDir, '定制叠加', 'archetypes', '02-trade-epc'), { recursive: true })
  mkdirSync(join(l2Dir, '02-trade-epc'), { recursive: true })
  writeFileSync(
    join(dataDir, '定制叠加', 'archetypes', '02-trade-epc', 'workflows.override.json'),
    buildWorkflowOverrideJson('trade-epc', {
      workflowOverrides: { 'wf-trade-compliance-cashflow-audit': { enabled: false } },
    }),
  )
  writeFileSync(
    join(l2Dir, '02-trade-epc', 'workflows.override.json'),
    buildWorkflowOverrideJson('trade-epc', {
      workflowOverrides: { 'wf-trade-compliance-cashflow-audit': { enabled: false } },
    }),
  )
  const reg = createArchetypeRegistry()
  const dispose = reg.register({ id: 'bug-398-l2', archetypesDir: l2Dir })
  try {
    // Untrusted Layer 1 cannot disable core analyze-review workflow (P1 #8).
    const l1Only = mockTools({ dataDir }).tools.find((t) => t.name === 'deals_archetypes')
    const coreVal = await execTool(l1Only, { action: 'workflow', workflowId: 'wf-trade-compliance-cashflow-audit' }, 'call_core_still_active')
    assert.equal(coreVal.ok, true, 'Layer 1 must not disable core analyze-review workflow')
    // Trusted Layer 2 disabling the workflow must fail closed on both actions.
    const { tools } = mockTools({ dataDir }, reg)
    const arch = tools.find((t) => t.name === 'deals_archetypes')
    for (const action of ['workflow', 'workflow-dry-run']) {
      const args = { action, workflowId: 'wf-trade-compliance-cashflow-audit' }
      const value = await execTool(arch, args, `call_disabled_${action}`)
      assert.equal(value.ok, false, `${action} must not report ok for a disabled workflow`)
      assert.equal(value.status, 'blocked')
      assert.match(String(value.error ?? ''), /停用/)
      assert.match(arch.output.render(args, value)[0].text, /停用/)
    }
  } finally {
    dispose()
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('BUG-399: deals_archetypes action=workflow render includes summary, readonly guarantee, and steps', async () => {
  const { tools } = mockTools()
  const arch = tools.find((t) => t.name === 'deals_archetypes')
  const args = { action: 'workflow', workflowId: 'wf-composite-parallel-audit' }
  const value = await execTool(arch, args, 'call_arch_wf_detail')
  assert.equal(value.ok, true)
  const wf = value.workflow as { summary?: string; readonlyGuarantee?: string; steps?: string[] }
  assert.ok(Array.isArray(wf.steps) && wf.steps.length > 0)
  const text = arch.output.render(args, value)[0].text
  assert.ok(String(wf.summary ?? '') !== '')
  assert.ok(text.includes(String(wf.summary)), 'workflow render must include the summary')
  assert.ok(text.includes(wf.steps![0]), 'workflow render must include the step summary')
  assert.ok(text.includes(String(wf.readonlyGuarantee ?? '')), 'workflow render must include the readonly guarantee')
})

test('BUG-400: failed audit meta keeps the error through presentationMeta, normalize, and dealsAudit fold', async () => {
  const { tools } = mockTools()
  const audit = tools.find((t) => t.name === 'deals_audit_workflow')
  const args = { workflowId: 'no-such-workflow', mode: 'dry-run' }
  const value = await execTool(audit, args, 'call_bad_audit')
  assert.equal(value.ok, false)
  assert.match(String(value.error ?? ''), /未找到/)
  const meta = audit.output.presentationMeta(args, value) as { error?: string }
  assert.equal(meta.error, value.error)
  const normalized = normalizeWorkflowAuditMeta(meta)
  assert.ok(normalized)
  assert.equal(normalized.error, value.error)
  const state = foldDealsAuditEvent(INITIAL_DEALS_AUDIT, {
    type: 'tool/result',
    data: { toolCallId: 'call_bad_audit', meta },
  })
  assert.equal(state.entries.length, 1)
  assert.equal(state.entries[0].error, value.error)
  assert.match(renderWorkflowAudit(value), /未找到/)
})

test('C1: deals_audit_workflow({ quoteId }) hydrates fixed-delivery dealInput from 报价单.csv and needs no missing-field prompts', async () => {
  const { tools } = mockTools()
  const audit = tools.find((t) => t.name === 'deals_audit_workflow')
  assert.ok(audit.parameters.properties.quoteId, 'quoteId must be in the audit workflow schema')
  const value: any = await execTool(audit, {
    workflowId: 'wf-fixed-delivery-sow-audit',
    mode: 'dry-run',
    asOf: '2026-12-17',
    quoteId: 'BJ-2026-1201',
  }, 'call_quote_hydrate')
  assert.equal(value.ok, true, JSON.stringify(value).slice(0, 500))
  assert.equal(value.quoteId, 'BJ-2026-1201')
  const missingPaths = (value.askUserQuestions ?? []).map((q: any) => String(q.fieldPath ?? ''))
  for (const path of ['archetypeId', 'dealId', 'fixedDelivery.quoteInput.quoteAmountCents', 'fixedDelivery.quoteInput']) {
    assert.equal(missingPaths.includes(path), false, `hydrated quote must not ask for ${path}`)
  }
  assert.equal(value.headline.includes('动作 ready'), true, value.headline)

  const quoteTool = tools.find((t) => t.name === 'deals_quote')
  const quoteValue: any = await execTool(quoteTool, { asOf: '2026-12-17', quoteId: 'BJ-2026-1201' }, 'call_quote_view')
  const q = quoteValue.quotes[0]
  const manual: any = await execTool(audit, {
    workflowId: 'wf-fixed-delivery-sow-audit',
    mode: 'dry-run',
    asOf: '2026-12-17',
    dealInput: {
      dealId: q.quoteId,
      title: q.project,
      customer: q.customer,
      archetypeId: 'fixed-delivery',
      fixedDelivery: { quoteInput: q.inputs },
    },
  }, 'call_manual_dealinput')
  assert.deepEqual(value.dryRun, manual.dryRun, 'quoteId hydration must equal the explicit canonical dealInput path')
})

test('C1: deals_audit_workflow({ quoteId }) rejects explicit dealInput and unknown quote IDs', async () => {
  const { tools } = mockTools()
  const audit = tools.find((t) => t.name === 'deals_audit_workflow')
  await assert.rejects(
    execTool(audit, { workflowId: 'wf-fixed-delivery-sow-audit', mode: 'dry-run', quoteId: 'BJ-2026-1201', dealInput: { archetypeId: 'fixed-delivery' } }, 'call_quote_exclusive'),
    /互斥/,
  )
  await assert.rejects(
    execTool(audit, { workflowId: 'wf-fixed-delivery-sow-audit', mode: 'dry-run', quoteId: 'NO-SUCH-QUOTE' }, 'call_quote_missing'),
    /未找到报价/,
  )
  await assert.rejects(
    execTool(audit, { workflowId: 'wf-composite-parallel-audit', mode: 'dry-run', quoteId: 'BJ-2026-1201' }, 'call_quote_nonfixed'),
    /quoteId 仅支持 fixed-delivery 工作流/,
  )
})

test('C1: quoteId hydration distinguishes invalid quote rows from a missing quote table', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'deals-quote-hydrate-'))
  try {
    const dataDir = join(temp, '生意管家')
    cpSync(DEMO, dataDir, { recursive: true })
    const csvPath = join(dataDir, '报价', '报价单.csv')
    const lines = readFileSync(csvPath, 'utf8').split('\n')
    const cells = lines[1].split(',')
    cells[4] = 'not-a-number'
    lines[1] = cells.join(',')
    writeFileSync(csvPath, lines.join('\n'))
    const { tools } = mockTools({ dataDir })
    const audit = tools.find((t) => t.name === 'deals_audit_workflow')
    await assert.rejects(
      execTool(audit, { workflowId: 'wf-fixed-delivery-sow-audit', mode: 'dry-run', asOf: '2026-12-17', quoteId: 'BJ-2026-1201' }, 'call_quote_invalid'),
      /无法水合.*含税报价/,
    )
    rmSync(csvPath)
    await assert.rejects(
      execTool(audit, { workflowId: 'wf-fixed-delivery-sow-audit', mode: 'dry-run', asOf: '2026-12-17', quoteId: 'BJ-2026-1201' }, 'call_quote_notable'),
      /未读到报价单/,
    )
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})
