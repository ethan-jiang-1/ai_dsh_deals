import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { evaluateDealEconomics } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { loadArchetypeBlueprints } from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import { evaluateDealWithBlueprint } from '../../packages/dsh-deals-butler/src/engine/declarative-eval.ts'
import { runHostDeterministicOperator } from '../../packages/dsh-deals-butler/src/engine/workflow-gate-core.ts'

const quote = {
  quoteAmountCents: 1_000_000, vatRateBps: 900, directCostCents: 500_000,
  personDaysHundredths: 0, dayRateCents: 0, warrantyYears: 0, warrantyRateBps: 0,
  avgFundedCents: 0, annualCapitalRateBps: 0, fundingDays: 0, surchargeRateBps: 0,
  advanceRatioBps: 3000, plannedDurationDays: 10,
}
const variants = [undefined, null, false, true] as const
const scopeInput = (scope: typeof variants[number]) => scope === undefined ? quote : { ...quote, scopeDefined: scope }

test('固定交付缺省范围与 null 同义，已知 false 和 true 保持区分（引擎）', () => {
  const results = variants.map((scope) => evaluateDealEconomics({
    archetypeId: 'fixed-delivery', dealId: 'FD', title: '测试', customer: 'C', asOf: '2026-12-22',
    fixedDelivery: { quoteInput: scopeInput(scope) as any }, unknowns: [],
    evidence: [{ evidenceId: 'e', kind: 'document', file: 'a.md', locator: 'L1', excerpt: '证据', verified: true }],
  }))
  const view = (r: typeof results[number]) => ({ verdict: r.verdict, confidence: r.confidence, clauses: r.clauses })
  assert.deepEqual(view(results[0]), view(results[1]))
  assert.equal(results[1].confidence, '推断')
  assert.equal(results[2].confidence, '已证实')
  assert.ok(results[2].clauses.some((c) => c.key === 'fixed.scope'))
  assert.equal(results[3].confidence, '已证实')
  assert.ok(!results[3].clauses.some((c) => c.key === 'fixed.scope'))
})

test('显式 undefined 和冻结输入跨蓝图及工作流算子保持缺失语义', async () => {
  const { blueprints } = await loadArchetypeBlueprints(join(process.cwd(), 'deals-workspace', '生意管家'))
  const blueprint = blueprints.find((b) => b.id === 'fixed-delivery')
  assert.ok(blueprint)
  const inputs: ReadonlyArray<typeof quote & { scopeDefined?: boolean | null | undefined }> = [
    Object.freeze({ ...quote }),
    Object.freeze({ ...quote, scopeDefined: undefined }),
    Object.freeze({ ...quote, scopeDefined: null }),
    Object.freeze({ ...quote, scopeDefined: false }),
    Object.freeze({ ...quote, scopeDefined: true }),
  ]
  const output = inputs.map((quoteInput) => {
    const deal: any = Object.freeze({
      archetypeId: 'fixed-delivery', dealId: 'FD', title: '测试', customer: 'C', asOf: '2026-12-22',
      fixedDelivery: Object.freeze({ quoteInput }), unknowns: Object.freeze([]),
      evidence: Object.freeze([Object.freeze({ evidenceId: 'e', kind: 'document', file: 'a.md', locator: 'L1', excerpt: '证据', verified: true })]),
    })
    const direct = evaluateDealWithBlueprint(deal, blueprint).result
    const workflow = runHostDeterministicOperator('evaluate-deal-with-audit', {
      dealInput: deal, blueprint,
      stepOutputs: { 'sow-scope-audit': { scopeLockEvidenceFound: true, freeCustomDevExcluded: true, evidenceRefs: [{ file: 'a.md', excerpt: '证据' }], missingDocs: [] } },
      gateReceipts: [{ stepId: 'sow-scope-audit', roleId: 'sow-scope-auditor', phase: 'exit', attempt: 0, action: 'pass', checks: [], downgradedPaths: [], failureDiffs: [] }],
    }).evaluation!
    return { direct, workflow }
  })
  for (const key of ['direct', 'workflow'] as const) {
    const view = (i: number) => ({ confidence: output[i][key].confidence, verdict: output[i][key].verdict, clauses: output[i][key].clauses })
    assert.deepEqual(view(0), view(2))
    assert.deepEqual(view(1), view(2))
    assert.equal(view(2).confidence, '推断')
    assert.equal(view(3).confidence, '已证实')
    assert.equal(view(4).confidence, '已证实')
    assert.ok(view(3).clauses.some((c) => c.key === 'fixed.scope'))
    assert.ok(!view(4).clauses.some((c) => c.key === 'fixed.scope'))
  }
  assert.equal(Object.hasOwn(inputs[0], 'scopeDefined'), false)
  assert.equal(Object.hasOwn(inputs[1], 'scopeDefined'), true)
  assert.equal(inputs[1].scopeDefined, undefined)
})

test('注册的分析工具将缺省范围视为未知，不将 false 当未知', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-fixed-scope-'))
  try {
    mkdirSync(join(root, '原始资料'), { recursive: true })
    writeFileSync(join(root, '原始资料', 'source.md'), '已核实的报价依据。')
    const tools: any[] = []
    registerTools({
      tools: { register(t: any) { tools.push(t); return () => {} }, guard() { return () => {} } },
      workingDirectory: { get: () => root, ensure: async () => root },
    } as any, { dataDir: root })
    const analyze = tools.find((t) => t.name === 'deals_analyze_deal')
    assert.ok(analyze)
    const results = []
    for (const scope of variants) {
      results.push(await analyze.execute({
        asOf: '2026-12-22', dealId: 'FD', title: '测试', archetypeId: 'fixed-delivery',
        fixedDelivery: { quoteInput: scopeInput(scope) }, unknowns: [],
        evidence: [{ file: '原始资料/source.md', locator: '第 1 段', excerpt: '已核实的报价依据。' }],
      }, { agent: {}, callId: 'scope', signal: new AbortController().signal }))
    }
    const view = (r: any) => ({ verdict: r.verdict, confidence: r.confidence, clauses: r.clauses, unknowns: r.unknowns })
    assert.ok(results.every((r: any) => r.evidence[0]?.verified === true), '注册工具须真实核验原文，而非依赖调用方声称')
    assert.deepEqual(view(results[0]), view(results[1]))
    assert.ok(results[1].unknowns.some((u: any) => u.item === '范围边界'))
    assert.notEqual(results[1].confidence, '已证实')
    assert.ok(!results[2].unknowns.some((u: any) => u.item === '范围边界'))
    assert.ok(!results[3].unknowns.some((u: any) => u.item === '范围边界'))
    assert.equal(results[2].confidence, '已证实')
    assert.equal(results[3].confidence, '已证实')
  } finally { rmSync(root, { recursive: true, force: true }) }
})
