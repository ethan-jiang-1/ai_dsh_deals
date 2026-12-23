import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { ANALYZE_PAYLOAD_SCHEMAS } from '../../packages/dsh-deals-butler/src/tools/analyze-schema.ts'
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

test('BUG-217: renderDealAnalysis includes evidenceChecks, sources, sha256 before mustNegotiateText', () => {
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
  assert.ok(out.includes('deadbeef'))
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
