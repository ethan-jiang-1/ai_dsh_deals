import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { loadLayer0ExampleDeals } from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import { isDealAnalyzeInput } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { normalizeWorkflowDealInput } from '../../packages/dsh-deals-butler/src/tools/workflow-runner.ts'

const WORKSPACE = fileURLToPath(new URL('../../deals-workspace/', import.meta.url))
const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家', import.meta.url))

function mockTools(config: Record<string, unknown> = {}) {
  const tools: any[] = []
  const ctx: any = {
    tools: {
      register(tool: any) { tools.push(tool); return () => {} },
      guard() { return () => {} },
    },
    workingDirectory: { async ensure() { return WORKSPACE }, get() { return WORKSPACE } },
  }
  registerTools(ctx, config)
  return tools
}

function execTool(tool: any, args: Record<string, unknown>) {
  return tool.execute(args, { agent: {}, callId: 'w2-input-contract', signal: new AbortController().signal })
}

test('BUG-465: explicit threshold outside RULE_LIMITS fails loud and never lowers the Layer 1 floor', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-b465-'))
  const dataDir = join(root, '生意管家')
  try {
    cpSync(DEMO, dataDir, { recursive: true })
    const ovrDir = join(dataDir, '定制叠加', 'archetypes', '01-fixed-delivery')
    mkdirSync(ovrDir, { recursive: true })
    writeFileSync(join(ovrDir, 'economics.override.json'), JSON.stringify({
      archetypeId: 'fixed-delivery',
      thresholds: { floorMarginBps: 2200, targetMarginBps: 2800 },
    }))
    const tools = mockTools({ dataDir })
    const analyze = tools.find((t) => t.name === 'deals_analyze_deal')!
    const sample = loadLayer0ExampleDeals('fixed-delivery')[0]!.sampleDeal as any
    const quoteInput = { ...sample.fixedDelivery.quoteInput, directCostCents: 600_000_000 }
    const baseArgs = {
      dealId: 'BUG-465',
      title: 'BUG-465 threshold boundary',
      customer: '测试客户',
      archetypeId: 'fixed-delivery',
      fixedDelivery: { quoteInput },
      unknowns: [],
      evidence: [],
    }
    const base = await execTool(analyze, baseArgs) as any
    assert.equal(base.summary.floorVal, 2200, 'Layer 1 2200 floor must be the baseline')
    assert.equal(base.verdict, '不能接', 'margin 1868 bps must be below the 2200 bps Layer 1 floor')
    await assert.rejects(
      () => execTool(analyze, { ...baseArgs, fixedDelivery: { quoteInput, rules: { floorMarginBps: 99999 } } }),
      /invalid argument.*显式阈值/,
      'an out-of-RULE_LIMITS explicit threshold must fail loud, not drop the Layer 1 floor to 1200',
    )
    const valid = await execTool(analyze, {
      ...baseArgs,
      fixedDelivery: { quoteInput, rules: { floorMarginBps: 2600 } },
    }) as any
    assert.equal(valid.summary.floorVal, 2600, 'a legal explicit threshold still wins key-by-key')

    const saas = loadLayer0ExampleDeals('recurring-saas')[0]!.sampleDeal as any
    const negative = await execTool(analyze, { ...saas, recurringSaas: { ...saas.recurringSaas, floorMarginBps: -500 } }) as any
    assert.equal(negative.ok, true, 'archetype-specific limits must still allow recurring-saas negative margins')
    await assert.rejects(
      () => execTool(analyze, { ...saas, recurringSaas: { ...saas.recurringSaas, floorMarginBps: 10001 } }),
      /invalid argument.*显式阈值/,
      '10001 bps is outside every archetype threshold limit',
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-466: workflow dealInput optional fields are filled like deals_analyze_deal instead of blocking', () => {
  const sample = loadLayer0ExampleDeals('fixed-delivery')[0]!.sampleDeal as unknown as Record<string, unknown>
  const partial: Record<string, unknown> = { ...sample }
  delete partial.customer
  delete partial.asOf
  delete partial.unknowns
  delete partial.evidence
  const normalized = normalizeWorkflowDealInput(partial, '2026-12-17') as Record<string, unknown>
  assert.equal(isDealAnalyzeInput(normalized), true, 'missing optional customer/asOf/unknowns/evidence must be filled before the type gate')
  assert.equal(normalized.customer, '')
  assert.equal(normalized.asOf, '2026-12-17')
  assert.deepEqual(normalized.unknowns, [])
  assert.deepEqual(normalized.evidence, [])
})

test('BUG-467: composite subpackage archetype aliases canonicalize through deals_analyze_deal', async () => {
  const sample = JSON.parse(JSON.stringify(loadLayer0ExampleDeals('composite')[0]!.sampleDeal)) as any
  sample.composite.subPackages[0].archetypeId = '02'
  sample.composite.subPackages[1].archetypeId = '01'
  const tools = mockTools({ dataDir: DEMO })
  const analyze = tools.find((t) => t.name === 'deals_analyze_deal')!
  const res = await execTool(analyze, sample) as any
  assert.equal(res.ok, true, 'composite with subPackage alias 02/01 must evaluate instead of 不支持的单型')
  assert.ok(res.verdict, 'evaluated composite must carry a verdict')
})

test('BUG-468: workflow entry accepts the 06a alias and canonicalizes it to composite', async () => {
  const sample = JSON.parse(JSON.stringify(loadLayer0ExampleDeals('composite')[0]!.sampleDeal)) as Record<string, unknown>
  const normalized = normalizeWorkflowDealInput({ ...sample, archetypeId: '06a' }, '2026-12-17') as Record<string, unknown>
  assert.equal(normalized.archetypeId, 'composite', '06a must normalize to the canonical composite id')
  const subs = (normalized.composite as { subPackages: Array<{ archetypeId: string }> }).subPackages
  assert.ok(subs.every((sub) => sub.archetypeId === 'trade-epc' || sub.archetypeId === 'fixed-delivery' || sub.archetypeId === 'recurring-saas'), 'subpackage ids must be canonical')
  const tools = mockTools({ dataDir: DEMO })
  const audit = tools.find((t) => t.name === 'deals_audit_workflow')!
  const dry = await execTool(audit, {
    workflowId: 'wf-composite-parallel-audit',
    mode: 'dry-run',
    dealInput: { ...sample, archetypeId: '06a' },
  }) as any
  assert.equal(dry.ok, true)
  assert.equal(
    (dry.dryRun?.clarifyQuestions ?? []).some((q: any) => /archetypeId must be one of/.test(String(q.question ?? ''))),
    false,
    'dry-run entry gate must accept the 06a alias after normalization',
  )
})

test('BUG-470: deals_audit_workflow.mode rejects invalid and case-variant values instead of coercing to dry-run', async () => {
  const tools = mockTools({ dataDir: DEMO })
  const audit = tools.find((t) => t.name === 'deals_audit_workflow')!
  for (const bad of ['LIVE', 'bogus', 123, null, '']) {
    await assert.rejects(
      () => execTool(audit, { workflowId: 'wf-composite-parallel-audit', mode: bad }),
      /invalid argument.*mode/,
      `mode=${JSON.stringify(bad)} must fail loud`,
    )
  }
  const ok = await execTool(audit, { workflowId: 'wf-composite-parallel-audit', mode: 'dry-run' }) as any
  assert.equal(ok.ok, true)
  assert.equal(ok.mode, 'dry-run')
})

test('BUG-472: deals_analyze_deal rejects schema type violations instead of silently coercing them', async () => {
  const tools = mockTools({ dataDir: DEMO })
  const analyze = tools.find((t) => t.name === 'deals_analyze_deal')!
  const sample = loadLayer0ExampleDeals('fixed-delivery')[0]!.sampleDeal as any
  const args = {
    dealId: sample.dealId,
    title: sample.title,
    customer: sample.customer,
    archetypeId: sample.archetypeId,
    fixedDelivery: sample.fixedDelivery,
    unknowns: [],
    evidence: [],
  }
  for (const anchorType of ['QUOTE', 'bogus', 123]) {
    await assert.rejects(() => execTool(analyze, { ...args, anchorType }), /invalid argument.*anchorType/)
  }
  await assert.rejects(() => execTool(analyze, { ...args, unknowns: {} }), /invalid argument.*unknowns/)
  await assert.rejects(() => execTool(analyze, { ...args, evidence: 'x' }), /invalid argument.*evidence/)
  await assert.rejects(() => execTool(analyze, { ...args, customer: 123 }), /invalid argument.*customer/)
  for (const badUnknowns of [[123], [{}], [{ item: 1, reason: '', needed: '' }], [{ item: 'a', reason: 'b', needed: 'c', impactsEconomics: 'yes' }]]) {
    await assert.rejects(() => execTool(analyze, { ...args, unknowns: badUnknowns }), /invalid argument.*unknowns/)
  }
  for (const badEvidence of [[123], [{}], [{ file: '原始资料/x.md' }], [{ file: '原始资料/x.md', excerpt: 'x', locator: 3 }]]) {
    await assert.rejects(() => execTool(analyze, { ...args, evidence: badEvidence }), /invalid argument.*evidence/)
  }
})
