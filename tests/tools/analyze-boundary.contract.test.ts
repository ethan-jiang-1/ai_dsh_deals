import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { ANALYZE_PAYLOAD_SCHEMAS } from '../../packages/dsh-deals-butler/src/engine/analyze-payload-schemas.ts'
import { renderDealAnalysis } from '../../packages/dsh-deals-butler/src/tools/render.ts'

const WORKSPACE = fileURLToPath(new URL('../../deals-workspace/', import.meta.url))

function mockTools(): any[] {
  const tools: any[] = []
  registerTools({
    tools: {
      register(tool: any) { tools.push(tool); return () => {} },
      guard() { return () => {} },
    },
    workingDirectory: {
      async ensure() { return WORKSPACE },
      get() { return WORKSPACE },
    },
  } as any)
  return tools
}

test('BUG-207: deals_analyze_deal fixed-delivery propagates quote-core unknowns', async () => {
  const tools = mockTools()
  const quote = tools.find((t) => t.name === 'deals_quote')
  const analyze = tools.find((t) => t.name === 'deals_analyze_deal')
  assert.ok(quote && analyze)
  const q: any = await quote.execute({ asOf: '2026-12-21' }, { agent: {}, callId: 'c-quote', signal: new AbortController().signal })
  const first = q.quotes[0]
  assert.ok(first && first.unknowns.length > 0)

  const a: any = await analyze.execute({
    asOf: '2026-12-21', dealId: 'Z-207', title: 'Z', archetypeId: 'fixed-delivery',
    fixedDelivery: { quoteInput: first.inputs }, unknowns: [], evidence: [],
  }, { agent: {}, callId: 'c-analyze', signal: new AbortController().signal })
  const quoteItems = new Set(first.unknowns.map((u: any) => u.item))
  const analyzeItems = new Set(a.unknowns.map((u: any) => u.item))
  const missing = [...quoteItems].filter((item) => !analyzeItems.has(item))
  assert.deepEqual(missing, [])
})

test('BUG-216: scopeDefined and knownFundingDays use DSH-supported oneOf schemas', () => {
  assert.deepEqual((ANALYZE_PAYLOAD_SCHEMAS.fixedDelivery.properties.quoteInput.properties.scopeDefined as any).oneOf, [
    { type: 'boolean' },
    { type: 'null' },
  ])
  assert.deepEqual((ANALYZE_PAYLOAD_SCHEMAS.generalFallback.properties.knownFundingDays as any).oneOf, [
    { type: 'integer' },
    { type: 'null' },
  ])
  assert.match(ANALYZE_PAYLOAD_SCHEMAS.recurringSaas.properties.seats.description, /1\.\.10000000/)
})

test('BUG-217: renderDealAnalysis includes evidenceChecks and sources without sha256= noise before mustNegotiateText', () => {
  const out = renderDealAnalysis({
    asOf: '2026-12-17', dealId: 'D', title: 'T', customer: 'C', archetypeId: 'general-fallback',
    verdict: '待核实', confidence: '缺失',
    summary: { primaryUnit: 'bps', primaryValueBps: 1000, floorVal: 1000, targetVal: 2000, revExVatCents: 100, netProfitCents: 10, peakCashOutCents: 0, uncertainUpperBoundOnly: true },
    evidence: [], unknowns: [], evidenceChecks: [{ file: 'a.md', checks: 1, verified: 0, failed: 1, reasons: ['bad'] }],
    sources: { read: [{ file: 'a.md', kind: 'document', sha256: 'deadbeef' }], skipped: [] },
    mustNegotiateText: '必须谈的条款：无。',
  })
  assert.ok(out.includes('原文校验'))
  assert.ok(out.includes('数据源'))
  assert.equal(out.includes('sha256='), false)
  assert.equal(out.includes('deadbeef'), false)
  assert.ok(out.trimEnd().endsWith('必须谈的条款：无。'))
})

test('BUG-218: deals_overview, deals_health, deals_quote, deals_snapshot return dataDir', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-datadir-'))
  try {
    cpSync(join(WORKSPACE, '生意管家'), root, { recursive: true })
    const tools: any[] = []
    registerTools({
      tools: { register: (t: any) => { tools.push(t); return () => {} }, guard: () => () => {} },
      workingDirectory: { async ensure() { return root }, get() { return root } },
    } as any, { dataDir: root })
    for (const name of ['deals_overview', 'deals_health', 'deals_quote', 'deals_snapshot']) {
      const val = await tools.find((t) => t.name === name).execute({ asOf: '2026-12-23' }, { agent: {}, signal: new AbortController().signal })
      assert.ok(typeof val.dataDir === 'string' && val.dataDir.length > 0, `${name} must return dataDir`)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-244: deals_analyze_deal reports 规则.json in sources.read, rulesSource, and rulesWarnings', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-analyze-rules-'))
  try {
    cpSync(join(WORKSPACE, '生意管家'), root, { recursive: true })
    writeFileSync(join(root, '规则.json'), JSON.stringify({ quote: { floorMarginBps: 5000, targetMarginBps: 6000 } }))
    const tools: any[] = []
    registerTools({
      tools: { register: (t: any) => { tools.push(t); return () => {} }, guard: () => () => {} },
      workingDirectory: { get: () => root, ensure: async () => root },
    } as any, { dataDir: root })
    const q = await tools.find((t) => t.name === 'deals_quote').execute({ asOf: '2026-12-17' }, { agent: {}, signal: new AbortController().signal })
    const a = await tools.find((t) => t.name === 'deals_analyze_deal').execute({
      asOf: '2026-12-17', dealId: 'Z', title: 'Z', archetypeId: 'fixed-delivery',
      fixedDelivery: { quoteInput: q.quotes[0].inputs }, unknowns: [], evidence: [],
    }, { agent: {}, signal: new AbortController().signal })
    assert.equal(a.rulesSource?.status, 'read')
    assert.ok(a.sources.read.some((s: any) => s.file === '规则.json'))
    assert.ok(Array.isArray(a.rulesWarnings))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-264: all tool parameter schemas omit unsupported minimum/maximum and pass DSH 0.3.0-rc.4 subset', async () => {
  const tools = mockTools()
  const violations: string[] = []
  const walk = (node: any, path: string) => {
    if (!node || typeof node !== 'object') return
    if ('minimum' in node) violations.push(`${path}.minimum`)
    if ('maximum' in node) violations.push(`${path}.maximum`)
    if (node.properties && typeof node.properties === 'object') {
      for (const [k, v] of Object.entries(node.properties)) walk(v, `${path}.properties.${k}`)
    }
    if (node.items) walk(node.items, `${path}.items`)
    if (Array.isArray(node.oneOf)) node.oneOf.forEach((v: any, i: number) => walk(v, `${path}.oneOf[${i}]`))
  }
  for (const tool of tools) {
    walk(tool.parameters, tool.name)
  }
  assert.deepEqual(violations, [], `unsupported minimum/maximum keywords found: ${violations.join(', ')}`)
  const qr = ANALYZE_PAYLOAD_SCHEMAS.fixedDelivery.properties.rules.properties
  assert.match(qr.floorMarginBps.description, /0\.\.10000/)
  assert.match(qr.targetMarginBps.description, /0\.\.10000/)
  assert.match(qr.maxStandardWarrantyYears.description, /0\.\.100/)
  assert.match(qr.minAdvanceRatioBps.description, /0\.\.10000/)
  assert.match(qr.fundingDaysAlert.description, /0\.\.100000/)
})

test('BUG-269: fixed-delivery mergedUnknowns sync into canonicalInput, confidence, and dealsCanvas presentationMeta', async () => {
  const tools = mockTools()
  const analyze = tools.find((t) => t.name === 'deals_analyze_deal')
  const args = {
    asOf: '2026-12-21',
    dealId: 'Z-269',
    title: 'Z-269',
    archetypeId: 'fixed-delivery',
    fixedDelivery: {
      quoteInput: {
        quoteAmountCents: 200_000_000,
        vatRateBps: 600,
        directCostCents: 100_000_000,
        personDaysHundredths: 10_000,
        dayRateCents: 100_000,
        warrantyYears: 1,
        warrantyRateBps: 200,
        avgFundedCents: 0,
        annualCapitalRateBps: 600,
        fundingDays: 30,
        surchargeRateBps: 1200,
        advanceRatioBps: 3000,
        scopeDefined: null,
      },
    },
    unknowns: [],
    evidence: [{ file: '原始资料/2026-12-12-江北机场-标前沟通.md', locator: '第 1 段', excerpt: '江北机场' }],
  }
  const value: any = await analyze.execute(args, { agent: {}, callId: 'c-269', signal: new AbortController().signal })
  const meta: any = analyze.output.presentationMeta(args, JSON.parse(JSON.stringify(value)))
  assert.ok(value.unknowns.length > 0, 'scopeDefined:null must produce derived unknowns')
  assert.notEqual(value.confidence, '已证实', 'result.confidence must never be 已证实 when unknowns exist')
  assert.deepEqual(
    value.canonicalInput.unknowns.map((u: any) => u.item),
    value.unknowns.map((u: any) => u.item),
    'canonicalInput.unknowns must match result.unknowns',
  )
  assert.deepEqual(
    meta.unknowns.map((u: any) => u.item),
    value.unknowns.map((u: any) => u.item),
    'presentationMeta.unknowns must match result.unknowns',
  )
  assert.equal(meta.confidence, value.confidence, 'presentationMeta.confidence must match result.confidence')
})

test('BUG-270: fixed-delivery quote matching ignores quoteInput object key order', async () => {
  const tools = mockTools()
  const quote = tools.find((t) => t.name === 'deals_quote')
  const analyze = tools.find((t) => t.name === 'deals_analyze_deal')
  const q: any = await quote.execute({ asOf: '2026-12-21' }, { agent: {}, callId: 'c-q-270', signal: new AbortController().signal })
  const first = q.quotes[0]
  assert.ok(first && first.unknowns.length > 0)
  const sortedInputs: Record<string, unknown> = {}
  for (const k of Object.keys(first.inputs).sort()) sortedInputs[k] = first.inputs[k]

  const a: any = await analyze.execute({
    asOf: '2026-12-21', dealId: 'Z-270', title: 'Z-270', archetypeId: 'fixed-delivery',
    fixedDelivery: { quoteInput: sortedInputs }, unknowns: [], evidence: [],
  }, { agent: {}, callId: 'c-a-270', signal: new AbortController().signal })
  const quoteItems = first.unknowns.map((u: any) => u.item)
  const analyzeItems = new Set(a.unknowns.map((u: any) => u.item))
  const missing = quoteItems.filter((item: string) => !analyzeItems.has(item))
  assert.deepEqual(missing, [], `sorted-key quoteInput dropped unknowns: ${missing.join(', ')}`)
})

test('BUG-271: composite fixed-delivery subPackage loads and merges workspace 规则.json', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-composite-rules-'))
  try {
    cpSync(join(WORKSPACE, '生意管家'), root, { recursive: true })
    writeFileSync(join(root, '规则.json'), JSON.stringify({ quote: { floorMarginBps: 8000, targetMarginBps: 8500 } }))
    const tools: any[] = []
    registerTools({
      tools: { register: (t: any) => { tools.push(t); return () => {} }, guard: () => () => {} },
      workingDirectory: { get: () => root, ensure: async () => root },
    } as any, { dataDir: root })
    const q = await tools.find((t) => t.name === 'deals_quote').execute({ asOf: '2026-12-17' }, { agent: {}, signal: new AbortController().signal })
    const quoteInput = q.quotes[0].inputs
    const analyze = tools.find((t) => t.name === 'deals_analyze_deal')
    const solo = await analyze.execute({
      asOf: '2026-12-17', dealId: 'Z-SOLO', title: 'Solo', archetypeId: 'fixed-delivery',
      fixedDelivery: { quoteInput }, unknowns: [], evidence: [],
    }, { agent: {}, callId: 'c-solo', signal: new AbortController().signal })
    const comp = await analyze.execute({
      asOf: '2026-12-17', dealId: 'Z-COMP', title: 'Comp', archetypeId: 'composite',
      composite: {
        floorMarginBps: 1200,
        targetMarginBps: 1800,
        subPackages: [
          {
            id: 'p1',
            label: '定制交付子包',
            lockedByContract: true,
            archetypeId: 'fixed-delivery',
            fixedDelivery: { quoteInput },
          },
          {
            id: 'p2',
            label: '通用子包',
            lockedByContract: true,
            archetypeId: 'general-fallback',
            generalFallback: {
              grossRevenueCents: 100_000_000,
              vatRateBps: 600,
              surchargeRateBps: 1200,
              knownCosts: [{ label: '基础', amountCents: 10_000_000, verified: true }],
              knownFundingDays: 30,
              annualCapitalRateBps: 600,
              floorMarginBps: 1000,
              targetMarginBps: 2000,
              hasCriticalCostUnknown: false,
            },
          },
        ],
      },
      unknowns: [],
      evidence: [],
    }, { agent: {}, callId: 'c-comp', signal: new AbortController().signal })
    assert.equal(solo.verdict, '不能接')
    assert.equal(comp.rulesSource?.status, 'read', 'composite with fixedDelivery subPackage must report rulesSource')
    assert.ok(Array.isArray(comp.rulesWarnings))
    assert.ok(comp.sources.read.some((s: any) => s.file === '规则.json'))
    assert.equal(comp.canonicalInput.composite.subPackages[0].fixedDelivery.rules.floorMarginBps, 8000)
    assert.equal(comp.canonicalInput.composite.subPackages[0].fixedDelivery.rules.targetMarginBps, 8500)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
