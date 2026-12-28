import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULT_RULES, loadRules, mergeRules } from '../../packages/dsh-deals-butler/src/engine/rules.ts'
import { RISK_DEFINITIONS, RISK_LABELS } from '../../packages/dsh-deals-butler/src/engine/risks.ts'

test('risk registry is the shared source for labels and threshold bounds', () => {
  assert.equal(RISK_DEFINITIONS.length, Object.keys(RISK_LABELS).length)
  for (const definition of RISK_DEFINITIONS) {
    assert.equal(RISK_LABELS[definition.id], definition.label)
    assert.ok(definition.id.length > 0)
    assert.ok(definition.label.length > 0)
  }

  const atLimit = mergeRules({ risk: { healthRiskMinRisks: RISK_DEFINITIONS.length } })
  assert.deepEqual(atLimit.warnings, [])
  assert.equal(atLimit.rules.risk.healthRiskMinRisks, RISK_DEFINITIONS.length)

  const aboveLimit = mergeRules({ risk: { healthRiskMinRisks: RISK_DEFINITIONS.length + 1 } })
  assert.ok(aboveLimit.warnings.some((message) => message.includes('risk.healthRiskMinRisks')))
  assert.equal(aboveLimit.rules.risk.healthRiskMinRisks, DEFAULT_RULES.risk.healthRiskMinRisks)
})

test('rule overrides outside their allowed domains are ignored with warnings', () => {
  const result = mergeRules({
    stageProbabilitiesBps: { 方案报价: 20000, 商务谈判: -1, 线索: 1.5 },
    risk: { stagnationDays: 0, signalWindowDays: 3651 },
    quote: { floorMarginBps: 10001, targetMarginBps: 1000, minHistoricalSamples: 0 },
    unknownKey: 1,
  })
  assert.ok(result.warnings.some((message) => message.includes('阶段概率 方案报价')))
  assert.ok(result.warnings.some((message) => message.includes('阶段概率 商务谈判')))
  assert.ok(result.warnings.some((message) => message.includes('阶段概率 线索')))
  assert.ok(result.warnings.some((message) => message.includes('risk.stagnationDays')))
  assert.ok(result.warnings.some((message) => message.includes('risk.signalWindowDays')))
  assert.ok(result.warnings.some((message) => message.includes('quote.floorMarginBps')))
  assert.ok(result.warnings.some((message) => message.includes('quote.minHistoricalSamples')))
  assert.ok(result.warnings.some((message) => message.includes('unknownKey')))
  assert.ok(result.warnings.some((message) => message.includes('目标毛利率低于底线')))
  assert.equal(result.rules.stageProbabilitiesBps.方案报价, DEFAULT_RULES.stageProbabilitiesBps.方案报价)
  assert.equal(result.rules.risk.stagnationDays, DEFAULT_RULES.risk.stagnationDays)
  assert.equal(result.rules.quote.floorMarginBps, DEFAULT_RULES.quote.floorMarginBps)
  assert.equal(result.rules.quote.targetMarginBps, 1000)
})

test('BUG-260: loadRules rejects symlinks escaping rootDir and oversized files cleanly', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug260-root-'))
  const outside = mkdtempSync(join(tmpdir(), 'deals-bug260-out-'))
  try {
    const outsideRule = join(outside, 'ext-rules.json')
    writeFileSync(outsideRule, JSON.stringify({ risk: { pipelineIncreaseBps: 9000 } }))
    symlinkSync(outsideRule, join(root, '规则.json'))
    const escaped = await loadRules(root)
    assert.equal(escaped.source.status, 'error', 'BUG-260: escaping symlink must be rejected')
    assert.equal(escaped.rules.risk.pipelineIncreaseBps, DEFAULT_RULES.risk.pipelineIncreaseBps)
    assert.ok(escaped.warnings.length > 0)
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  }
})
