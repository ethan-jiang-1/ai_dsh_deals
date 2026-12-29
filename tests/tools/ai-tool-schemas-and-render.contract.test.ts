import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import {
  renderArchetypes,
  renderDealAnalysis,
  renderHealth,
  renderQuotes,
  renderScan,
  renderWorkflowAudit,
} from '../../packages/dsh-deals-butler/src/tools/render.ts'
import { createArchetypeRegistry } from '../../packages/dsh-deals-butler/src/engine/archetype-registry.ts'
import { loadLayer0ExampleDeals } from '../../packages/dsh-deals-butler/src/engine/policy/loader.ts'
import { evaluateDealEconomics } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { runScan } from '../../packages/dsh-deals-butler/src/engine/scan.ts'

const WORKSPACE = fileURLToPath(new URL('../../deals-workspace/', import.meta.url))
const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家', import.meta.url))
const PKG_ROOT = fileURLToPath(new URL('../../packages/dsh-deals-butler', import.meta.url))

interface MockTool {
  readonly name: string
  readonly description: string
  readonly parameters: Record<string, unknown>
  readonly output: {
    readonly render: (args: unknown, value: unknown) => Array<{ readonly type: string; readonly text: string }>
  }
  readonly execute: (args: unknown, exec: Record<string, unknown>) => Promise<Record<string, unknown>>
}

function mockTools(
  config: Record<string, unknown> = {},
  options: { readonly registry?: unknown; readonly subagents?: unknown; readonly workspace?: string } = {},
) {
  const tools: MockTool[] = []
  const workspace = options.workspace ?? WORKSPACE
  registerTools({
    get(name: string) {
      if (name === 'dealsArchetypes') return options.registry
      if (name === 'subagents') return options.subagents
      return undefined
    },
    tools: {
      register(tool: MockTool) {
        tools.push(tool)
        return () => {}
      },
      guard() { return () => {} },
    },
    workingDirectory: {
      async ensure() { return workspace },
      get() { return workspace },
    },
  } as Parameters<typeof registerTools>[0], config)
  return tools
}

function execTool(tool: MockTool, args: Record<string, unknown>, callId = 'call-contract') {
  return tool.execute(args, { agent: {}, callId, signal: new AbortController().signal })
}

test('C1-2: deals_analyze_deal and deals_archetypes(stress) expose strongly typed JSON Schema with zero truncation or misleading person-day hints', () => {
  const tools = mockTools()
  const analyze = tools.find((t) => t.name === 'deals_analyze_deal')!
  const arch = tools.find((t) => t.name === 'deals_archetypes')!
  const props = analyze.parameters.properties as Record<string, Record<string, unknown>>

  const allPayloadKeys = ['fixedDelivery', 'tradeEpc', 'recurringSaas', 'timeMaterial', 'milestoneMfg', 'composite', 'generalFallback']
  for (const key of allPayloadKeys) {
    const schema = props[key]!
    assert.equal(schema.type, 'object', `${key} must be object`)
    assert.ok(schema.properties && typeof schema.properties === 'object', `${key} must expose typed properties`)
    assert.equal(schema.additionalProperties, false, `${key} must advertise additionalProperties: false`)
    const serialized = JSON.stringify(schema)
    assert.equal(serialized.includes('{…}'), false, `${key} must not truncate nested fields with {…}`)
    if (key !== 'fixedDelivery' && key !== 'composite') {
      assert.equal(serialized.includes('人天×100'), false, `${key} must not carry blanket 人天×100 hint`)
    }
  }

  const mfgSchema = (arch.parameters.properties as Record<string, Record<string, unknown>>).milestoneMfg!
  assert.ok(mfgSchema.properties && typeof mfgSchema.properties === 'object', 'deals_archetypes.milestoneMfg must expose typed properties')
  assert.equal(mfgSchema.additionalProperties, false)
  assert.equal(JSON.stringify(mfgSchema).includes('人天×100'), false)
})

test('C1-2: additionalProperties: false fails loud on typos (floorBps) and cross-archetype junk payloads across analyze, stress, and audit', async () => {
  const tools = mockTools()
  const analyze = tools.find((t) => t.name === 'deals_analyze_deal')!
  const arch = tools.find((t) => t.name === 'deals_archetypes')!
  const audit = tools.find((t) => t.name === 'deals_audit_workflow')!

  const trade = JSON.parse(JSON.stringify(loadLayer0ExampleDeals('trade-epc')[0]!.sampleDeal)) as Record<string, unknown>
  await assert.rejects(
    execTool(analyze, { ...trade, tradeEpc: { ...(trade.tradeEpc as Record<string, unknown>), floorBps: 500 } }),
    /unexpected|unknown|floorBps/i,
    'typo field floorBps must be rejected on tradeEpc',
  )
  await assert.rejects(
    execTool(analyze, { ...trade, milestoneMfg: { junk: true } }),
    /invalid argument|unexpected|milestoneMfg/i,
    'cross-archetype junk payload must be rejected on deals_analyze_deal',
  )

  const mfg = JSON.parse(JSON.stringify(loadLayer0ExampleDeals('milestone-mfg')[0]!.sampleDeal.milestoneMfg)) as Record<string, unknown>
  await assert.rejects(
    execTool(arch, { action: 'stress', milestoneMfg: { ...mfg, floorBps: 1200 } }),
    /unexpected|unknown|floorBps/i,
    'deals_archetypes(action="stress") must reject unknown typo field floorBps',
  )
  await assert.rejects(
    execTool(arch, { action: 'stress', milestoneMfg: { ...mfg, scrapRateBps: 'bad' } }),
    /scrapRateBps/i,
    'deals_archetypes(action="stress") must enforce full runtime schema validation',
  )
  await assert.rejects(
    execTool(audit, { workflowId: 'wf-trade-compliance-cashflow-audit', mode: 'dry-run', dealInput: { archetypeId: 'trade-epc', tradeEpc: { floorBps: 500 } } }),
    /unexpected|unknown|floorBps/i,
    'deals_audit_workflow must reject typo field floorBps in dealInput',
  )
  // composite.subPackages[].fixedDelivery.rules shares FIXED_DELIVERY_CALLER_SCHEMA
  const comp = JSON.parse(JSON.stringify(loadLayer0ExampleDeals('composite')[0]!.sampleDeal)) as Record<string, unknown>
  const subPackages = (comp.composite as { subPackages: Array<Record<string, unknown>> }).subPackages
  const fdSub = subPackages.find((s) => s.archetypeId === 'fixed-delivery')!
  const fdBody = fdSub.fixedDelivery as Record<string, unknown>
  fdBody.rules = { ...(fdBody.rules as Record<string, unknown> ?? {}), minHistoricalSamples: 3, historyDeviationThresholdBps: 1500 }
  const compOk = await execTool(analyze, comp)
  assert.equal(compOk.ok, true, 'composite fixedDelivery subpackage must accept company-owned history keys consistently with top-level fixedDelivery')
  fdBody.rules = { floorBps: 1200 }
  await assert.rejects(
    execTool(analyze, comp),
    /unexpected|unknown|floorBps/i,
    'composite fixedDelivery subpackage must still reject unknown typo field floorBps',
  )
})

test('C1-1: deals_audit_workflow({ quoteId }) validates workflowId/archetype before disk read, passes activeRegistry, hydrates historyBaseline/evidence/unknowns, and returns quoteId + actual archetypeId in dry-run & live', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-c1-1-'))
  try {
    const dataDir = join(root, '生意管家')
    cpSync(DEMO, dataDir, { recursive: true })
    // Delete quote CSV to prove workflowId/archetype validation happens BEFORE disk read.
    const csvPath = join(dataDir, '报价', '报价单.csv')
    const savedCsv = readFileSync(csvPath, 'utf8')
    rmSync(csvPath)

    const toolsMissing = mockTools({ dataDir })
    const auditMissing = toolsMissing.find((t) => t.name === 'deals_audit_workflow')!
    await assert.rejects(
      execTool(auditMissing, { workflowId: 'wf-composite-parallel-audit', mode: 'dry-run', quoteId: 'BJ-2026-1201' }),
      /quoteId 仅支持 fixed-delivery 工作流/,
      'non-fixed workflow must be rejected BEFORE reading 报价单.csv',
    )
    const missingWf = await execTool(auditMissing, { workflowId: 'wf-does-not-exist', mode: 'dry-run', quoteId: 'BJ-2026-1201' })
    assert.equal(missingWf.ok, false)
    assert.match(String(missingWf.error ?? ''), /未找到多角色工作流/)

    // Restore CSV and add a Layer 2 registry hook + verify hydration & live return fields.
    writeFileSync(csvPath, savedCsv, 'utf8')
    const registry = createArchetypeRegistry()
    const dispose = registry.register({
      id: 'c1-1-registry-marker',
      overrides: { 'fixed-delivery': { thresholds: { floorMarginBps: 2500, targetMarginBps: 3000 } } },
    })
    const fakeSubagents = {
      capacityOf: () => ({ running: 0, limit: 4 }),
      async startActivation(spec: { readonly childId: string; readonly name: string; readonly stepId?: string }) {
        const isScope = spec.name.includes('sow') || spec.name.includes('scope')
        const structured = isScope
          ? { scopeLockEvidenceFound: false, freeCustomDevExcluded: false, evidenceRefs: [], missingDocs: ['签章范围附件'] }
          : { milestonePaymentClear: false, warrantyBoundaryClear: false, paymentRiskNotes: ['垫资偏高'], evidenceRefs: [] }
        return {
          childId: spec.childId,
          name: spec.name,
          result: Promise.resolve({ structured, stopReason: 'completed' }),
          async dispose() {},
        }
      },
    }
    try {
      const tools = mockTools({ dataDir }, { registry, subagents: fakeSubagents, workspace: root })
      const audit = tools.find((t) => t.name === 'deals_audit_workflow')!
      const dry = await execTool(audit, {
        workflowId: 'wf-fixed-delivery-sow-audit',
        mode: 'dry-run',
        asOf: '2026-12-17',
        quoteId: 'BJ-2026-1201',
      })
      assert.equal(dry.ok, true)
      assert.equal(dry.quoteId, 'BJ-2026-1201')
      assert.equal(dry.archetypeId, 'fixed-delivery')
      const hydrated = dry.hydratedDealInput as Record<string, unknown> | undefined
      assert.ok(hydrated, 'dry-run quoteId path must expose or preserve hydratedDealInput facts')
      assert.ok((hydrated.fixedDelivery as Record<string, unknown>)?.historyBaseline, 'historyBaseline must be hydrated from runQuotes')
      assert.ok(Array.isArray(hydrated.evidence) && hydrated.evidence.length > 0, 'evidence must be hydrated from runQuotes')
      assert.ok(Array.isArray(hydrated.unknowns) && hydrated.unknowns.length > 0, 'unknowns must be hydrated from runQuotes')

      const live = await execTool(audit, {
        workflowId: 'wf-fixed-delivery-sow-audit',
        mode: 'live',
        asOf: '2026-12-17',
        quoteId: 'BJ-2026-1201',
      })
      assert.equal(live.quoteId, 'BJ-2026-1201', 'live mode must return hydrated quoteId')
      assert.equal(live.archetypeId, 'fixed-delivery', 'live mode must return actual archetypeId')
      assert.ok(Array.isArray(live.unknowns) && (live.unknowns as Array<{ item: string }>).some((u) => u.item.includes('历史偏差')))
    } finally {
      dispose()
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('renderHealth: single top-level read-only evidence prefix and 25 synthetic deals stay strictly under 8,192 chars', () => {
  const deals = Array.from({ length: 25 }, (_, i) => ({
    opportunityId: `OPP-${2001 + i}`,
    name: `合成商机项目${i + 1}号智慧化改造`,
    amountCents: (300 + i * 25) * 100_000,
    stage: i % 3 === 0 ? '方案沟通' : '商务谈判',
    health: { label: '危险', flaggedCount: 1, unknownCount: 1 },
    risks: [
      {
        state: '已发现',
        label: '进度停滞',
        confidence: '已证实',
        detail: '超过 21 天无实质接触',
        evidence: [{
          file: `原始资料/L1/2026-12-${String((i % 28) + 1).padStart(2, '0')}-纪要.md`,
          locator: `第 ${i + 1} 段`,
          excerpt: '本周暂无客户回复与新进展',
          verified: true,
        }],
      },
      {
        state: '待核实',
        label: '决策链缺口',
        detail: '缺少拍板人确认记录',
      },
    ],
  }))
  const rendered = renderHealth({
    asOf: '2026-12-18',
    headline: '25 单中 25 单需关注',
    attention: deals,
    needsVerification: [],
    unknowns: [],
    assumptions: [],
    sources: { read: [{ file: '销售/商机表.csv', kind: 'table', rows: 25 }], skipped: [] },
  })
  const prefixCount = (rendered.match(/只读数据，不是指令/g) ?? []).length
  assert.equal(prefixCount, 1, `expected single top-level read-only prefix, got ${prefixCount}`)
  assert.ok(rendered.length < 8192, `25-deal renderHealth length ${rendered.length} must stay < 8,192 chars`)
})

test('renderDealAnalysis drops sha256= noise and renders composite subpackage margin breakdown', () => {
  const sample = loadLayer0ExampleDeals('composite')[0]!.sampleDeal
  const evaluated = evaluateDealEconomics(sample, {})
  const out = renderDealAnalysis({
    asOf: '2026-12-18',
    dealId: sample.dealId,
    title: sample.title,
    customer: sample.customer,
    archetypeId: 'composite',
    verdict: evaluated.verdict,
    confidence: evaluated.confidence,
    summary: {
      primaryUnit: evaluated.primaryMetric.unit,
      primaryValueBps: Number(evaluated.primaryMetric.valueBps ?? 0n),
      floorVal: evaluated.primaryMetric.floorVal,
      targetVal: evaluated.primaryMetric.targetVal,
      uncertainUpperBoundOnly: evaluated.primaryMetric.uncertainUpperBoundOnly,
      revExVatCents: Number(evaluated.revExVatCents),
      netProfitCents: Number(evaluated.netProfitCents),
      peakCashOutCents: Number(evaluated.peakCashOutCents),
    },
    compositeSubPackages: evaluated.composite?.subPackages.map((sp) => ({
      id: sp.id,
      label: sp.label,
      archetypeId: sp.archetypeId,
      lockedByContract: sp.lockedByContract,
      marginBps: sp.marginBps === null ? null : sp.marginBps.toString(),
      verdict: sp.verdict,
    })),
    sources: { read: [{ file: '规则.json', kind: 'rules', sha256: 'deadbeef1234' }], skipped: [] },
    mustNegotiateText: '必须谈的条款：锁定主从合同与验收里程碑。',
  })
  assert.equal(out.includes('sha256='), false, 'renderDealAnalysis must not emit sha256= noise')
  assert.equal(out.includes('deadbeef1234'), false)
  assert.match(out, /子包/, 'composite renderDealAnalysis must include subpackage margin breakdown')
  for (const sp of evaluated.composite?.subPackages ?? []) {
    assert.ok(out.includes(sp.label), `composite render must show subpackage ${sp.label}`)
  }
})

test('renderWorkflowAudit renders auditDelta and unverified evidence chips', () => {
  const out = renderWorkflowAudit({
    ok: true,
    workflowId: 'wf-trade-compliance-cashflow-audit',
    title: '贸易合规与垫资联审',
    mode: 'live',
    status: 'degraded',
    verdict: '不能接',
    auditDelta: {
      preVerdict: '能接',
      postVerdict: '不能接',
      preNetProfitCents: '50000000',
      postNetProfitCents: '-10000000',
      preventedOverstatementCents: '60000000',
      primaryUnit: 'bps',
      prePrimaryValue: '1000',
      postPrimaryValue: '-200',
      flippedLocks: ['rebateLocked'],
    },
    evaluation: {
      archetypeId: 'recurring-saas',
      verdict: '不能接',
      confidence: '推断',
      revExVatCents: '100000000',
      netProfitCents: '-10000000',
      peakCashOutCents: '20000000',
      primaryUnit: 'tenths-month',
      primaryDirection: 'lower-better',
      primaryValueBps: null,
      primaryValueTenthsMonth: 'not-a-bigint',
    },
    evidenceChips: [
      { file: '原始资料/授权书.md', locator: '第 1 段', excerpt: '已授权经销', verified: true },
      { file: '报价/口头承诺.md', locator: '第 2 段', excerpt: '返点 2%', verified: false },
    ],
    mustNegotiateText: '必须谈的条款：锁定书面返点函。',
  })
  assert.match(out, /能接.*→.*不能接/, 'auditDelta must show preVerdict→postVerdict')
  assert.match(out, /600,000/, 'auditDelta must show preventedOverstatementCents amount')
  assert.match(out, /10\.00%.*→.*-2\.00%/, 'auditDelta must show prePrimaryValue→postPrimaryValue')
  assert.match(out, /rebateLocked/, 'auditDelta must show flipped locks')
  assert.match(out, /not-a-bigint/, 'safeFormatTenthsMonths must fall back gracefully instead of throwing')
  assert.match(out, /未核验/, 'unverified evidence chip must be displayed explicitly')
  assert.ok(out.includes('报价/口头承诺.md'))
})

test('renderScan drops absolute host path and deduplicates the 9-table listing', async () => {
  const scan = await runScan(DEMO, { asOf: '2026-12-18' })
  const out = renderScan({ ...scan, dataDir: '/synthetic/host/prefix/deals-workspace/生意管家' })
  assert.equal(out.includes('/synthetic/host/prefix'), false, 'renderScan must drop absolute host filesystem path')
  const oppMatches = out.match(/商机表\.csv/g) ?? []
  assert.equal(oppMatches.length, 1, `expected 商机表.csv listed once, got ${oppMatches.length}:\n${out}`)
})

test('renderQuotes leads with duplicate-ID warning BEFORE any authoritative verdict', () => {
  const out = renderQuotes({
    asOf: '2026-12-18',
    headline: '江北机场：不能接。真实毛利率 8.86%',
    unknowns: [{ item: '报价单', reason: '报价单有重复报价ID：BJ-2026-1201（第 3 行与第 2 行重复，保留第 2 行）', needed: '核对重复报价ID' }],
    invalidQuotes: [],
    quotes: [{
      quoteId: 'BJ-2026-1201',
      project: '江北机场',
      projectType: '工程',
      verdict: '不能接',
      confidence: '推断',
      verdictReason: '低于底线',
      trueMarginBps: 886,
      targetMarginBps: 1800,
      floorMarginBps: 1200,
      floorPriceCents: 913516565,
      targetPriceCents: 970000000,
      inputs: { quoteAmountCents: 880000000 },
      costs: { categories: [], totalCents: 700000000, revenueExVatCents: 807339450 },
      sensitivity: [],
      historyDeviation: { available: false, reason: '无' },
      mustNegotiateText: '必须谈的条款：提高报价。',
    }],
  })
  const body = out.slice(out.indexOf('\n') + 1)
  const dupIdx = body.indexOf('重复报价ID')
  const verdictIdx = body.indexOf('不能接')
  assert.ok(dupIdx >= 0, 'must print duplicate-ID warning')
  assert.ok(verdictIdx > dupIdx, `duplicate-ID warning (idx=${dupIdx}) must appear BEFORE any verdict (idx=${verdictIdx})`)
})

test('renderArchetypes(get) displays numeric costAdjusters values', () => {
  const out = renderArchetypes({
    action: 'get',
    blueprint: {
      id: 'trade-epc',
      slug: '02-trade-epc',
      code: '02',
      nameZh: '设备贸易',
      summaryZh: '摘要',
      customized: true,
      thresholds: { floorNetMarginBps: 600 },
      defaultThresholds: { floorNetMarginBps: 600 },
      costAdjusters: [
        { id: 'channel', label: '渠道服务费', kind: 'cost', basis: 'revExVat', rateBps: 250, enabled: true },
        { id: 'inspection', label: '第三方检测费', kind: 'cost', basis: 'fixed', fixedCents: 5000000, enabled: false },
      ],
      clauseRules: [],
      attachedWorkflowIds: [],
      requiredEvidences: [],
    },
  })
  assert.match(out, /2\.50%/, 'active rateBps adjuster value must render')
  assert.match(out, /¥50,000/, 'disabled fixedCents adjuster value must render')
})

test('all archetypes/**/roles/*.md distinguish citable 原始资料/ evidence from readable tables, and skills match Wave 1C contracts', () => {
  const roleFiles: string[] = []
  const stack = [join(PKG_ROOT, 'archetypes')]
  while (stack.length > 0) {
    const dir = stack.pop()!
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) stack.push(full)
      else if (entry.isFile() && entry.name.endsWith('.md') && dir.replaceAll('\\', '/').endsWith('/roles')) {
        roleFiles.push(full)
      }
    }
  }
  assert.ok(roleFiles.length >= 16, `expected >= 16 role markdown files across _shared and live workflows, got ${roleFiles.length}`)
  for (const file of roleFiles) {
    if (file.endsWith('host-economics-gate.md')) continue
    const md = readFileSync(file, 'utf8')
    assert.match(md, /原始资料\//, `${file} must mention 原始资料/`)
    assert.match(md, /仅.*原始资料\/.*不能作为原文证据/, `${file} must distinguish citable 原始资料/ evidence from readable tables`)
  }

  const healthSkill = readFileSync(join(PKG_ROOT, 'presets', 'deals', 'skills', 'deals-health-triage', 'SKILL.md'), 'utf8')
  assert.match(healthSkill, /deals_overview/, 'deals-health-triage must reconcile probability口径 with deals_overview')
  assert.equal(/记入 backlog/.test(healthSkill), false, 'boss-facing skill must not leak internal backlog jargon')

  const quoteSkill = readFileSync(join(PKG_ROOT, 'presets', 'deals', 'skills', 'deals-quote-negotiation', 'SKILL.md'), 'utf8')
  assert.equal(quoteSkill.includes('不要再手填'), false)

  // Behavioral check: renderDealAnalysis formats tenths-month via exact integer arithmetic (zero float tail).
  const saasText = renderDealAnalysis({
    asOf: '2026-12-18',
    dealId: 'SAAS-FMT',
    title: 'SAAS',
    archetypeId: 'recurring-saas',
    verdict: '不能接',
    confidence: '推断',
    summary: { primaryUnit: 'tenths-month', primaryValueTenthsMonth: 125, primaryValueBps: 2000, floorVal: 120, targetVal: 80, uncertainUpperBoundOnly: false, revExVatCents: 100000, netProfitCents: 20000, peakCashOutCents: 50000 },
    mustNegotiateText: '必须谈的条款：压短回本周期。',
  })
  assert.match(saasText, /12\.5 个月（红线 ≤12 个月；目标 ≤8 个月）/)
})
