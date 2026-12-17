import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_RULES, mergeRules } from '../../packages/dsh-deals-butler/src/engine/rules.js'
import { RISK_DEFINITIONS, RISK_LABELS } from '../../packages/dsh-deals-butler/src/engine/risks.js'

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
