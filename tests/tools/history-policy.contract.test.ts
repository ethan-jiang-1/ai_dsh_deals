import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { loadArchetypeBlueprints, loadLayer0ExampleDeals } from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import { ChildRolePolicyStore, runMultiRoleWorkflow } from '../../packages/dsh-deals-butler/src/tools/workflow-runner.ts'

const demo = resolve('deals-workspace/生意管家')
const baseline = (sampleSize: number, thresholdBps = 9000) => ({ projectType: '工程', sampleSize, personDaysHundredths: 160000, dayRateCents: 180000, durationDays: 150, thresholdBps })
const sample = () => structuredClone(loadLayer0ExampleDeals('fixed-delivery')[0]!.sampleDeal as any)
const callInfo = { agent: {}, callId: 'history-policy', signal: new AbortController().signal }

async function withFixture(fn: (root: string, dataDir: string) => Promise<void>) {
  const root = mkdtempSync(join(tmpdir(), 'history-policy-'))
  const dataDir = join(root, '生意管家')
  cpSync(demo, dataDir, { recursive: true })
  writeFileSync(join(dataDir, '规则.json'), JSON.stringify({ quote: { minHistoricalSamples: 3, historyDeviationThresholdBps: 1500 } }))
  try { await fn(root, dataDir) } finally { rmSync(root, { recursive: true, force: true }) }
}

test('注册分析工具按公司样本数和阈值而非调用者声明的阈值执行', async () => {
  await withFixture(async (root, dataDir) => {
    const tools: any[] = []
    registerTools({ tools: { register(t: any) { tools.push(t); return () => {} }, guard() { return () => {} } }, workingDirectory: { get: () => root, ensure: async () => root } } as any, { dataDir })
    const analyze = tools.find(t => t.name === 'deals_analyze_deal')
    assert.ok(analyze)
    const deal = sample()
    const execute = (count: number) => analyze.execute({ ...deal, fixedDelivery: { ...deal.fixedDelivery, historyBaseline: baseline(count) } }, callInfo)
    const below = await execute(2)
    assert.equal(below.historyNote, undefined, '公司最低样本=3 时 2 条不能产生压力提示')
    assert.ok(below.unknowns.some((u: any) => /历史|样本/.test(`${u.item} ${u.reason}`)), '样本不足必须说明未知')
    const accepted = await execute(3)
    assert.ok(accepted.historyNote, '达到 3 条时不能让 payload 的 9000bps 覆盖公司 1500bps')
  })
})

test('注册分析工具不能用来访载荷阈值关闭公司历史压力提醒', async () => {
  await withFixture(async (root, dataDir) => {
    const tools: any[] = []
    registerTools({ tools: { register(t: any) { tools.push(t); return () => {} }, guard() { return () => {} } }, workingDirectory: { get: () => root, ensure: async () => root } } as any, { dataDir })
    const analyze = tools.find(t => t.name === 'deals_analyze_deal')
    const deal = sample()
    const result = await analyze.execute({ ...deal, fixedDelivery: { ...deal.fixedDelivery, historyBaseline: baseline(3) } }, callInfo)
    assert.ok(result.historyNote, '达到公司最小样本数后必须应用公司 1500bps 而不是载荷 9000bps')
  })
})

test('工作流真实宿主执行器遵循工作区历史样本规则并报告未知', async () => {
  await withFixture(async (root, dataDir) => {
    const loaded = await loadArchetypeBlueprints(dataDir)
    const wf = loaded.workflows.find((w: any) => w.id === 'wf-fixed-delivery-sow-audit')!
    const deal = sample()
    deal.fixedDelivery.historyBaseline = baseline(2)
    const refs = [{ file: '原始资料/history-policy.md', excerpt: '范围已核实。' }]
    writeFileSync(join(dataDir, '原始资料/history-policy.md'), '范围已核实。')
    const subagents: any = {
      capacityOf: () => ({ running: 0, limit: 6 }),
      async startActivation(spec: any) { return { childId: spec.childId, name: spec.name, result: Promise.resolve({ stopReason: 'completed', structured: String(spec.label ?? '').includes('sow-scope-audit') ? { scopeLockEvidenceFound: true, freeCustomDevExcluded: true, evidenceRefs: refs, missingDocs: [] } : { milestonePaymentClear: true, warrantyBoundaryClear: true, paymentRiskNotes: [], evidenceRefs: refs } }), dispose: async () => {} } },
    }
    const result = await runMultiRoleWorkflow({ workflow: wf.v2!, roleMarkdownById: {}, dealInput: deal, dataDir, workspace: root, blueprints: loaded.blueprints, parentAgent: { id: 'root', session: { id: 'history' } } as any, subagents, policyStore: new ChildRolePolicyStore(), signal: new AbortController().signal })
    assert.ok(result.evaluation, `fixture must reach host economics operator: ${result.status}`)
    assert.ok(result.unknowns.some((u: any) => /历史|样本/.test(`${u.item} ${u.reason}`)), '工作流必须报告工作区最低 3 条导致的样本不足')
  })
})

test('注册分析工具不能用来访 rules.minHistoricalSamples 降低公司样本门槛', async () => {
  await withFixture(async (root, dataDir) => {
    const tools: any[] = []
    registerTools({ tools: { register(t: any) { tools.push(t); return () => {} }, guard() { return () => {} } }, workingDirectory: { get: () => root, ensure: async () => root } } as any, { dataDir })
    const analyze = tools.find(t => t.name === 'deals_analyze_deal')
    const quote = tools.find(t => t.name === 'deals_quote')
    assert.ok(analyze)
    assert.ok(quote)
    const deal = sample()
    const overridden = await analyze.execute({
      ...deal,
      fixedDelivery: {
        ...deal.fixedDelivery,
        historyBaseline: baseline(1),
        rules: { ...(deal.fixedDelivery.rules || {}), minHistoricalSamples: 1 },
      },
    }, callInfo)
    assert.equal(overridden.historyNote, undefined, '公司最低样本=3 时，来访 rules.minHistoricalSamples=1 不得让 1 条样本产生压力提示')
    assert.ok(overridden.unknowns.some((u: any) => /历史|样本/.test(`${u.item} ${u.reason}`)), '来访降低样本门槛后仍必须说明未知')
    const quoteOut = await quote.execute({ dataDir: '生意管家' }, callInfo)
    const analyzeAccepted = await analyze.execute({
      ...deal,
      fixedDelivery: { ...deal.fixedDelivery, historyBaseline: baseline(3) },
    }, callInfo)
    assert.ok(analyzeAccepted.historyNote, '达到公司最小样本数后 analyze 仍应按公司 1500bps 给出历史提示')
    const quoteRules = quoteOut?.rules?.quote ?? quoteOut?.quoteRules
    if (quoteRules && typeof quoteRules.minHistoricalSamples === 'number') {
      assert.equal(quoteRules.minHistoricalSamples, 3, 'deals_quote 与 analyze 必须共用工作区 minHistoricalSamples')
    }
  })
})
