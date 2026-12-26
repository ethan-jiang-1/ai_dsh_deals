import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { verifyCodeInvariants } from '../../checks/rules/code-invariants.ts'
import { compareNullableNumericDesc } from '../../packages/dsh-deals-butler/src/engine/schema-boundary.ts'
import {
  extractChildFinancingCents,
  type DealEvaluationResult,
} from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { formatDealClauseZh } from '../../packages/dsh-deals-butler/src/tools/render.ts'
import { formatClauseLocalized } from '../../packages/dsh-deals-butler/src/client/deal-canvas-view.ts'

test('compareNullableNumericDesc places negative numbers before null/undefined/NaN', () => {
  const input = [null, -50000, undefined, 0, Number.NaN, 120000, -1]
  const sorted = [...input].sort(compareNullableNumericDesc)
  assert.deepEqual(sorted.slice(0, 4), [120000, 0, -1, -50000])
  assert.equal(Number.isFinite(sorted[4]), false)
  assert.equal(Number.isFinite(sorted[5]), false)
  assert.equal(Number.isFinite(sorted[6]), false)
})

test('formatDealClauseZh renders — instead of 0.00% / ¥0.00 when numeric params are missing', () => {
  const cases = [
    { key: 'trade.lockRebate', expectedMissing: '—', forbiddenZero: '0.00%' },
    { key: 'trade.arrivalAcceptance', expectedMissing: '—', forbiddenZero: '0.00%' },
    { key: 'trade.priceFloor', expectedMissing: '—', forbiddenZero: '0.00%' },
    { key: 'saas.onboardingFee', expectedMissing: '—', forbiddenZero: '¥0.00' },
    { key: 'saas.discountCap', expectedMissing: '—', forbiddenZero: '0.00%' },
    { key: 'tm.handoverBuffer', expectedMissing: '—', forbiddenZero: '0.00%' },
    { key: 'mfg.nreUpfront', expectedMissing: '—', forbiddenZero: '0.00%' },
    { key: 'mfg.yieldStandard', expectedMissing: '—', forbiddenZero: '0.00%' },
  ]
  for (const c of cases) {
    const out = formatDealClauseZh({ key: c.key, params: {} })
    assert.ok(out.includes(c.expectedMissing), `${c.key} expected "${c.expectedMissing}", got: ${out}`)
    assert.equal(out.includes(c.forbiddenZero), false, `${c.key} leaked fake zero "${c.forbiddenZero}": ${out}`)
  }
})

test('formatClauseLocalized renders — instead of 0.00% / ¥0.00 when numeric params are missing', () => {
  const t = (key: string) => {
    const map: Record<string, string> = {
      'canvasClause.trade.lockRebate': 'Rebate {rebate}',
      'canvasClause.trade.arrivalAcceptance': 'Retention {ret}',
      'canvasClause.trade.priceFloor': 'Target {target}',
      'canvasClause.saas.onboardingFee': 'Fee {fee}',
      'canvasClause.saas.discountCap': 'Discount {disc}',
      'canvasClause.tm.handoverBuffer': 'Idle {idle}',
      'canvasClause.mfg.nreUpfront': 'Share {share}',
      'canvasClause.mfg.yieldStandard': 'Scrap {scrap}',
    }
    return map[key] ?? key
  }
  const cases = [
    { key: 'trade.lockRebate', forbiddenZero: '0.00%' },
    { key: 'trade.arrivalAcceptance', forbiddenZero: '0.00%' },
    { key: 'trade.priceFloor', forbiddenZero: '0.00%' },
    { key: 'saas.onboardingFee', forbiddenZero: '¥0.00' },
    { key: 'saas.discountCap', forbiddenZero: '0.00%' },
    { key: 'tm.handoverBuffer', forbiddenZero: '0.00%' },
    { key: 'mfg.nreUpfront', forbiddenZero: '0.00%' },
    { key: 'mfg.yieldStandard', forbiddenZero: '0.00%' },
  ]
  for (const c of cases) {
    const out = formatClauseLocalized({ key: c.key, severity: 'warn', params: {} }, t)
    assert.ok(out.includes('—'), `${c.key} expected "—", got: ${out}`)
    assert.equal(out.includes(c.forbiddenZero), false, `${c.key} leaked fake zero "${c.forbiddenZero}": ${out}`)
  }
})

test('extractChildFinancingCents fails loud when archetype payload is missing instead of returning 0n', () => {
  const emptyEval = {
    archetypeId: 'trade-epc',
    verdict: '待核实',
    confidence: '缺失',
    isModified: false,
    revExVatCents: 0n,
    netProfitCents: 0n,
    peakCashOutCents: 0n,
    primaryMetric: {
      unit: 'bps',
      direction: 'higher-better',
      valueBps: null,
      valueTenthsMonth: null,
      floorVal: 0,
      targetVal: 0,
      uncertainUpperBoundOnly: false,
    },
    breakdown: [],
    cashflow: [],
    clauses: [],
  } as DealEvaluationResult
  assert.throws(
    () => extractChildFinancingCents('trade-epc', emptyEval),
    /trade-epc/,
  )
})

test('no-nullable-money-coercion is zero-tolerance and ignores positive ratchet ceilings', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-zero-null-money-'))
  try {
    const files: Record<string, string> = {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({
        schema: 2,
        rules: {
          'no-nullable-money-coercion': {
            'packages/dsh-deals-butler/src/engine/sample.ts': { max: 5, reason: 'legacy fixture', expires: '2099-01-01', owner: '@deals-owner' },
          },
        },
      }),
      'packages/dsh-deals-butler/src/engine/sample.ts':
        'export const bad = (amountCents: number | null) => amountCents ?? 0\n',
    }
    for (const [rel, content] of Object.entries(files)) {
      const abs = join(root, rel)
      mkdirSync(dirname(abs), { recursive: true })
      writeFileSync(abs, content, 'utf8')
    }
    const report = verifyCodeInvariants(root, { today: '2026-12-23' })
    assert.ok(
      report.problems.some((p) => p.includes('no-nullable-money-coercion') && p.includes('sample.ts')),
      `expected zero-tolerance failure even with ratchet ceiling, got: ${JSON.stringify(report.problems)}`,
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('extractChildFinancingCents rejects unknown archetype and non-bigint financing payload; clause formatters render — for NaN', async () => {
  assert.throws(() => extractChildFinancingCents('bogus' as never, {} as DealEvaluationResult), /unknown|archetype/i)
  assert.throws(() => extractChildFinancingCents('trade-epc', { tradeEpc: {} } as unknown as DealEvaluationResult), /financing/i)

  const zh = formatDealClauseZh({ key: 'trade.backToBackTerms', params: { customerPayDays: Number.NaN, supplierPayDays: 30 } })
  assert.equal(zh.includes('NaN'), false, `expected no NaN in zh clause, got: ${zh}`)
  assert.ok(zh.includes('—'), `expected — in zh clause, got: ${zh}`)

  const t = (k: string) => (k === 'canvasClause.trade.backToBackTerms' ? 'C {custDays} / S {supDays}' : k)
  const loc = formatClauseLocalized({ key: 'trade.backToBackTerms', severity: 'warn', params: { customerPayDays: Number.NaN, supplierPayDays: 30 } }, t)
  assert.equal(loc, 'C — / S 30')

  // P1-7: health.ts never coerces uncomputable daysBetween(promise.date, asOf) to 0.
  const { readFileSync } = await import('node:fs')
  const healthSrc = readFileSync(new URL('../../packages/dsh-deals-butler/src/engine/health.ts', import.meta.url), 'utf8')
  assert.equal(/daysBetween\([^)]*\)\s*\?\?\s*0/.test(healthSrc), false, 'health.ts must not coerce daysBetween to 0')
  assert.ok(healthSrc.includes("if (days === null)"), 'health.ts must explicitly branch on days === null')
  assert.ok(healthSrc.includes("risk('promiseBubble', '待核实'"), 'health.ts must emit 待核实 when days === null')

  // sandbox-view.ts has zero no-nullable-money-coercion hits under the hardened AST gate.
  const repoReport = verifyCodeInvariants()
  assert.equal(
    repoReport.byFile['no-nullable-money-coercion']['packages/dsh-deals-butler/src/client/sandbox-view.ts'] ?? 0,
    0,
    `sandbox-view.ts must have zero nullable money coercions: ${JSON.stringify(repoReport.problems)}`,
  )
})
