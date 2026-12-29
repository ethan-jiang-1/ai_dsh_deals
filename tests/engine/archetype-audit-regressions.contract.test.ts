import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createArchetypeRegistry, type CustomDealKernel } from '../../packages/dsh-deals-butler/src/engine/archetype-registry.ts'
import { loadArchetypeBlueprints, loadLayer0ExampleDeals } from '../../packages/dsh-deals-butler/src/engine/policy/loader.ts'
import { evaluateDealWithBlueprint } from '../../packages/dsh-deals-butler/src/engine/policy/index.ts'
import { evaluateDealEconomics, type DealAnalyzeInput, type DealEvaluationResult } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { computeLedgerSignature } from '../../packages/dsh-deals-butler/src/engine/ledger/workspace.ts'
import { dealsActionCardDetailsSchema } from '../../packages/dsh-deals-butler/src/engine/action-card-contract.ts'
import { runQuotes } from '../../packages/dsh-deals-butler/src/engine/quote.ts'
import { registerDealCommandUi } from '../../packages/dsh-deals-butler/src/client/deal-command-ui.ts'
import { parseSimpleLogToComparisonRecord } from '../../probes/behavior-eval/archetype-comparison-core.ts'
import { apply as applyCompanion } from '../../packages/dsh-deals-companion-template/src/index.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_SRC = join(REPO_ROOT, 'deals-workspace', '生意管家')

function makeTempDataDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'deals-p2-audit-'))
  cpSync(DEMO_SRC, dir, { recursive: true })
  return dir
}

test('P1-1: validateCustomKernel and runtime evaluateDealWithBlueprint reject bad primaryMetric, bad verdict, bad clauses, negative peakCashOut', async () => {
  const dataDir = makeTempDataDir()
  try {
    const registry = createArchetypeRegistry()
    const badPrimary: CustomDealKernel = (input, patch, overlay) => {
      const res = evaluateDealEconomics(input, patch, overlay)
      return {
        ...res,
        primaryMetric: { ...res.primaryMetric, valueBps: Number.NaN as unknown as bigint },
      }
    }
    const badClause: CustomDealKernel = (input, patch, overlay) => {
      const res = evaluateDealEconomics(input, patch, overlay)
      return {
        ...res,
        clauses: [null as unknown as { key: string; severity: 'danger' }],
      }
    }
    const badVerdict: CustomDealKernel = (input, patch, overlay) => {
      const res = evaluateDealEconomics(input, patch, overlay)
      return {
        ...res,
        verdict: '随便接' as DealEvaluationResult['verdict'],
      }
    }
    const badPeak: CustomDealKernel = (input, patch, overlay) => {
      const res = evaluateDealEconomics(input, patch, overlay)
      return {
        ...res,
        cashflow: [],
        peakCashOutCents: -1n,
      }
    }

    const d1 = registry.register({ id: 'bad-p1', kernels: { 'trade-epc': badPrimary } })
    const d2 = registry.register({ id: 'bad-p2', kernels: { 'trade-epc': badClause } })
    const d3 = registry.register({ id: 'bad-p3', kernels: { 'trade-epc': badVerdict } })
    const d4 = registry.register({ id: 'bad-p4', kernels: { 'trade-epc': badPeak } })
    assert.equal(registry.getKernel('trade-epc'), undefined)
    assert.equal(registry.getWarnings().length, 4)
    d1(); d2(); d3(); d4()

    // Runtime sleeper kernel emitting bad verdict + negative peakCashOut must trigger fallback
    const bp = (await loadArchetypeBlueprints(dataDir)).blueprints.find((b) => b.id === 'trade-epc')!
    const ex = loadLayer0ExampleDeals('trade-epc')[0].sampleDeal as DealAnalyzeInput
    const sleeper: CustomDealKernel = (input, patch, overlay) => {
      const res = evaluateDealEconomics(input, patch, overlay)
      if (input.dealId === 'SLEEPER-BAD') {
        return { ...res, verdict: '随便接' as DealEvaluationResult['verdict'], peakCashOutCents: -1n, cashflow: [] }
      }
      return res
    }
    const out = evaluateDealWithBlueprint({ ...ex, dealId: 'SLEEPER-BAD' }, bp, {}, { customKernel: sleeper })
    assert.ok(out.customKernelFallbackReason, 'expected runtime sleeper to trigger fallback')
    assert.equal(out.result.verdict, evaluateDealEconomics({ ...ex, dealId: 'SLEEPER-BAD' }).verdict)
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('P1-3: /deal onSelect does NOT call commandUi.dismiss and rejects when RemoteResult is ok:false', async () => {
  let dismissedCount = 0
  let capturedOnSelect: ((opt: { id: string; label: string }, s: { sessionId: string }) => Promise<void>) | undefined
  registerDealCommandUi({
    get(key: string) {
      if (key === 'remote') {
        return {
          commands: {
            execute: async () => ({ ok: false, error: 'boom' }),
          },
        }
      }
      return undefined
    },
    inject(services: string[], cb: (sub: Record<string, unknown>) => void) {
      if (services[0] === 'commandUi') {
        cb({
          commandUi: {
            decorate(dec: { ui: { onSelect: typeof capturedOnSelect } }) {
              capturedOnSelect = dec.ui.onSelect
              return () => {}
            },
            dismiss() { dismissedCount += 1 },
          },
        })
      }
    },
  }, { getSnapshot: () => ({ shellMode: 'standalone', snapshot: null }) }, (k) => k)

  assert.ok(capturedOnSelect)
  await assert.rejects(() => capturedOnSelect!({ id: 'arch:trade-epc', label: 'Trade' }, { sessionId: 's1' }))
  assert.equal(dismissedCount, 0, 'must NOT call commandUi.dismiss so PopupSelectController consumes the token')
})

test('P1-4: ledgerSignature uses content digest so uninstalling a Layer 2 bundle restores byte-identical signature', () => {
  const dataDir = makeTempDataDir()
  try {
    const registry = createArchetypeRegistry()
    const baseSig = computeLedgerSignature(dataDir, { asOf: '2026-12-21' })
    assert.equal(registry.getSignatureDigest(), '')
    assert.equal(
      computeLedgerSignature(dataDir, { asOf: '2026-12-21', registryDigest: registry.getSignatureDigest() }),
      baseSig,
    )
    const dispose = registry.register({
      id: 'sig-l2',
      overrides: { 'trade-epc': { thresholds: { floorNetMarginBps: 950 } } },
    })
    const activeSig = computeLedgerSignature(dataDir, { asOf: '2026-12-21', registryDigest: registry.getSignatureDigest() })
    assert.notEqual(activeSig, baseSig)
    dispose()
    assert.equal(registry.getSignatureDigest(), '')
    const afterUnloadSig = computeLedgerSignature(dataDir, { asOf: '2026-12-21', registryDigest: registry.getSignatureDigest() })
    assert.equal(afterUnloadSig, baseSig, 'after unloading, ledgerSignature must equal pure Layer 0/1 signature')
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('P1-5: companion template kernel applies patch, clamps cashGapDays >= 0, and matches directCost basis', () => {
  const registry = createArchetypeRegistry()
  applyCompanion({ dealsArchetypes: registry })
  const kernel = registry.getKernel('trade-epc')?.kernel
  assert.ok(kernel)
  const ex = loadLayer0ExampleDeals('trade-epc')[0].sampleDeal as DealAnalyzeInput
  const baseOut = kernel(ex, {}, undefined)
  const patchedOut = kernel(ex, { quoteAmountCents: ex.tradeEpc!.quoteAmountCents + 100_000_000 }, undefined)
  assert.notEqual(patchedOut.revExVatCents, baseOut.revExVatCents)
  assert.equal(patchedOut.isModified, true)

  const flippedDays = {
    ...ex,
    tradeEpc: { ...ex.tradeEpc!, supplierPayDays: 90, customerPayDays: 10 },
  }
  const flippedOut = kernel(flippedDays, {}, undefined)
  assert.equal(flippedOut.tradeEpc?.cashTrapDays, 0)

  const directAdjOverlay = {
    costAdjusters: [{ id: 'dc-adj', label: '测试加项', kind: 'cost' as const, basis: 'directCost' as const, rateBps: 1000, enabled: true, origin: 'company-config' as const }],
  }
  const compAdj = kernel(ex, {}, directAdjOverlay).breakdown.find((b) => b.key === 'adj:dc-adj')?.amountCents
  const coreAdj = evaluateDealEconomics(ex, {}, directAdjOverlay).breakdown.find((b) => b.key === 'adj:dc-adj')?.amountCents
  assert.equal(compAdj, coreAdj)
})

test('companion trade-epc kernel delegates to the host base evaluator instead of copying arithmetic', () => {
  const ex = loadLayer0ExampleDeals('trade-epc')[0].sampleDeal as DealAnalyzeInput
  const sentinel = evaluateDealEconomics(ex)
  let captured: { kernels?: Record<string, (input: DealAnalyzeInput, patch: Record<string, number>, overlay?: unknown) => DealEvaluationResult> } | undefined
  const calls: string[] = []
  const fake = {
    dealsArchetypes: {
      evaluateBaseDeal(input: DealAnalyzeInput) {
        calls.push(input.dealId)
        return sentinel
      },
      register(registration: typeof captured) {
        captured = registration
        return () => {}
      },
    },
  }
  applyCompanion(fake as unknown as Parameters<typeof applyCompanion>[0])
  const kernel = captured?.kernels?.['trade-epc']
  assert.ok(kernel, 'companion must register its trade-epc kernel')
  assert.equal(kernel(ex, {}, undefined), sentinel)
  assert.deepEqual(calls, [ex.dealId])
})

test('P2-9 / P2-11 / P2-13: Layer 2 quote source message, BiDi rejection, and strict behavior-eval tool-call routing', async () => {
  const dataDir = makeTempDataDir()
  try {
    const registry = createArchetypeRegistry()
    const dispose = registry.register({
      id: 'fd-l2-src',
      overrides: { 'fixed-delivery': { thresholds: { floorMarginBps: 2100, targetMarginBps: 2600 } } },
    })
    const qRes = await runQuotes(dataDir, { asOf: '2026-12-21', archetypeRegistry: registry })
    const reason = String((qRes.rulesSource as { reason?: string } | undefined)?.reason ?? '')
    assert.ok(!reason.includes('告警'), `Layer 2 override without warnings must not claim warning: ${reason}`)
    dispose()

    const bidi = dealsActionCardDetailsSchema.safeParse({
      kind: 'collect-missing-evidence',
      archetypeId: 'trade-epc',
      missingItems: ['ok\u202eevil'],
    })
    assert.equal(bidi.success, false)

    const negatedLog = JSON.stringify({
      type: 'assistant/message',
      data: { message: { content: [{ type: 'text', text: '这单不用 trade-epc，直接按经验说能接。' }] } },
    })
    const parsed = parseSimpleLogToComparisonRecord(negatedLog, 'trade-epc')
    assert.equal(parsed.routedArchetypeFirstTurn, null)
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('BUG-372/373/374/376: companion kernel mirrors BUG-255 guard, evaluates clause when, requires verified evidence, validates input ranges', () => {
  const registry = createArchetypeRegistry()
  applyCompanion({ dealsArchetypes: registry })
  const kernel = registry.getKernel('trade-epc')!.kernel
  const tradeEpc = {
    quoteAmountCents: 2_000_000_000, vatRateBps: 0, bomCostCents: 1_000_000_000, bomVatRateBps: 0,
    logisticsAndInstallCents: 0, logisticsVatRateBps: 600, surchargeRateBps: 0, rebateRateBps: 0, rebateLocked: true,
    customerAdvanceBps: 10000, retentionBps: 0, upstreamPrepayBps: 10000, supplierPayDays: 0, customerPayDays: 365,
    retentionExtraDays: 0, annualCapitalRateBps: 0, floorNetMarginBps: 600, targetNetMarginBps: 1200,
    peakCashCapCents: 500_000_000,
  }
  const base = { archetypeId: 'trade-epc', dealId: 'C-1', title: 't', customer: 'c', asOf: '2026-12-21', tradeEpc, unknowns: [], evidence: [] } as unknown as DealAnalyzeInput

  // BUG-372: 100% advance / zero exposure must not emit backToBackTerms (same as builtin BUG-255 guard)
  const advOut = kernel(base, {}, undefined)
  assert.equal(advOut.clauses.some((c) => c.key === 'trade.backToBackTerms'), false)
  const builtinAdv = evaluateDealEconomics(base)
  assert.deepEqual(advOut.clauses.map((c) => c.key).sort(), builtinAdv.clauses.map((c) => c.key).sort())

  // BUG-373: a custom clause whose `when` is false must not fire; when true it carries label/params
  const falseRule = { id: 'test.never', label: '不应触发', severity: 'danger' as const, when: { op: 'eq', metric: 'always', value: false }, negotiationScript: 'n/a', enabled: true }
  assert.equal(kernel(base, {}, { customClauses: [falseRule] } as never).clauses.some((c) => c.key === 'test.never'), false)
  const trueRule = { ...falseRule, when: { op: 'eq', metric: 'always', value: true } }
  const fired = kernel(base, {}, { customClauses: [trueRule] } as never).clauses.find((c) => c.key === 'test.never')
  assert.ok(fired)
  assert.equal(fired?.params?.label, '不应触发')

  // BUG-416: clause params/labels mirror the builtin kernel (no more — placeholders)
  const ex = loadLayer0ExampleDeals('trade-epc')[0].sampleDeal as DealAnalyzeInput
  const compEx = kernel(ex, {}, undefined)
  const builtinEx = evaluateDealEconomics(ex)
  assert.deepEqual(
    compEx.clauses.map((c) => ({ key: c.key, params: c.params ?? {} })),
    builtinEx.clauses.map((c) => ({ key: c.key, params: c.params ?? {} })),
  )
  // BUG-417: rebateRateBps>0 with rawRebate=0 must not emit trade.lockRebate
  const zeroRebate = { ...ex, tradeEpc: { ...ex.tradeEpc!, rebateRateBps: 400, rebateLocked: false, bomCostCents: 0, bomVatRateBps: 0 } } as unknown as DealAnalyzeInput
  assert.equal(kernel(zeroRebate, {}, undefined).clauses.some((c) => c.key === 'trade.lockRebate'), false)

  // BUG-374: unverified evidence must not be labelled 已证实
  const unverified = { ...base, evidence: [{ evidenceId: 'e1', kind: 'document', file: 'x', locator: 'l', excerpt: 'sr', verified: false }] } as unknown as DealAnalyzeInput
  assert.equal(kernel(unverified, {}, undefined).confidence, '推断')

  // BUG-376: out-of-range inputs fail loud like the builtin kernel
  for (const [field, value] of [
    ['annualCapitalRateBps', -1000], ['surchargeRateBps', 9999], ['rebateRateBps', 9999],
    ['upstreamPrepayBps', 99999], ['retentionExtraDays', -5], ['peakCashCapCents', -1], ['logisticsVatRateBps', 99999],
  ] as const) {
    assert.throws(
      () => kernel({ ...base, tradeEpc: { ...tradeEpc, [field]: value } } as unknown as DealAnalyzeInput, {}, undefined),
      new RegExp(field),
      `companion must reject ${field}=${value}`,
    )
  }
})

test('BUG-418: companion trade-epc breakdown keys match builtin keys and carry no hard-coded CJK labels', () => {
  const registry = createArchetypeRegistry()
  applyCompanion({ dealsArchetypes: registry })
  const kernel = registry.getKernel('trade-epc')!.kernel
  const ex = loadLayer0ExampleDeals('trade-epc')[0].sampleDeal as DealAnalyzeInput
  const out = kernel(ex, {}, undefined) as unknown as { breakdown: ReadonlyArray<{ key: string; label?: string }> }
  const base = evaluateDealEconomics(ex, {}, undefined)
  assert.deepEqual(
    out.breakdown.map((b) => b.key),
    base.breakdown.map((b) => b.key),
    'companion breakdown keys must match the builtin breakdown keys',
  )
  assert.equal(
    out.breakdown.some((b) => typeof b.label === 'string' && /[\u4e00-\u9fff]/.test(b.label)),
    false,
    'companion breakdown must not hard-code Chinese labels (the client localizes built-in keys)',
  )
})
