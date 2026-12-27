import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { loadLayer0ExampleDeals } from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import { normalizeCanonicalDealInput } from '../../packages/dsh-deals-butler/src/engine/declarative-eval.ts'
import { SUBAGENT_FORBIDDEN_TOOLS as GUARD_FORBIDDEN } from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'
import { SUBAGENT_FORBIDDEN_TOOLS as WF_FORBIDDEN } from '../../packages/dsh-deals-butler/src/engine/workflow-gate-core.ts'
import { normalizeWorkflowDealInput } from '../../packages/dsh-deals-butler/src/tools/workflow-runner.ts'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_SOURCE = join(REPO_ROOT, 'deals-workspace', '生意管家')

test('SUBAGENT_FORBIDDEN_TOOLS has a single owner in guard-policy.ts re-exported by workflow-gate-core.ts', () => {
  assert.strictEqual(WF_FORBIDDEN, GUARD_FORBIDDEN)
})

test('normalizeCanonicalDealInput guarantees parity across deals_analyze_deal, workflow dry-run, and workflow-runner', async () => {
  const sample = JSON.parse(JSON.stringify(loadLayer0ExampleDeals('composite')[0]!.sampleDeal)) as Record<string, unknown>
  const originalSubIds = (sample.composite as { subPackages: Array<{ archetypeId: string }> }).subPackages.map((sp) => sp.archetypeId)
  const aliasByCanonical = new Map<string, string>([
    ['fixed-delivery', '01'],
    ['trade-epc', '02'],
    ['recurring-saas', '03'],
  ])
  sample.archetypeId = '06a'
  sample.composite = {
    ...(sample.composite as Record<string, unknown>),
    subPackages: (sample.composite as { subPackages: Array<Record<string, unknown>> }).subPackages.map((sp) => ({
      ...sp,
      archetypeId: aliasByCanonical.get(String(sp.archetypeId)) ?? sp.archetypeId,
    })),
  }
  const partial: Record<string, unknown> = { ...sample }
  delete partial.customer
  delete partial.asOf
  delete partial.unknowns
  delete partial.evidence

  const canonical = normalizeCanonicalDealInput(partial, '2026-12-20')
  const wfNorm = normalizeWorkflowDealInput(partial, '2026-12-20')
  assert.deepEqual(wfNorm, canonical)

  const workspace = mkdtempSync(join(tmpdir(), 'deals-parity-'))
  try {
    cpSync(DEMO_SOURCE, join(workspace, '生意管家'), { recursive: true })
    const tools = new Map<string, { execute: (args: Record<string, unknown>, exec: Record<string, unknown>) => Promise<Record<string, unknown>> }>()
    const ctx = {
      tools: { register: (t: { name: string; execute: (args: Record<string, unknown>, exec: Record<string, unknown>) => Promise<Record<string, unknown>> }) => { tools.set(t.name, t); return () => {} }, guard: () => () => {} },
      commands: { register: () => () => {} },
      workingDirectory: { async ensure() { return workspace }, get() { return workspace } },
      on: () => () => {},
      get: () => undefined,
    }
    registerTools(ctx as Parameters<typeof registerTools>[0], {})
    const analyze = tools.get('deals_analyze_deal')!
    const audit = tools.get('deals_audit_workflow')!
    const analyzeRes = await analyze.execute({ ...sample, asOf: '2026-12-20' }, { signal: new AbortController().signal })
    const analyzeValue = (analyzeRes.value ?? analyzeRes) as { ok?: boolean; canonicalInput?: { archetypeId?: string; composite?: { subPackages?: Array<{ archetypeId?: string }> } } }
    assert.equal(analyzeValue.ok, true)
    assert.equal(analyzeValue.canonicalInput?.archetypeId, 'composite')
    assert.deepEqual(
      analyzeValue.canonicalInput?.composite?.subPackages?.map((s) => s.archetypeId),
      originalSubIds,
    )
    const dryRes = await audit.execute({ workflowId: 'wf-composite-parallel-audit', mode: 'dry-run', asOf: '2026-12-20', dealInput: partial }, { signal: new AbortController().signal })
    const dryValue = (dryRes.value ?? dryRes) as { ok?: boolean; dryRun?: { clarifyQuestions?: Array<{ question?: string }> } }
    assert.equal(dryValue.ok, true)
    assert.equal(
      (dryValue.dryRun?.clarifyQuestions ?? []).some((q) => /archetypeId must be one of/.test(String(q.question ?? ''))),
      false,
    )
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})
