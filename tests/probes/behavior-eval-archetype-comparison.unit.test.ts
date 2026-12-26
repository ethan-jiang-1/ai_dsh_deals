import test from 'node:test'
import assert from 'node:assert/strict'
import {
  COMPARISON_CASE_IDS,
  buildComparisonSelfCheckFixtures,
  evaluateComparisonCase,
  parseSimpleLogToComparisonRecord,
  runComparisonSelfCheck,
} from '../../probes/behavior-eval/archetype-comparison-core.ts'

test('behavior-eval archetype explicitness comparison measures routing hit rate, redundant clarifications, and mandatory clause recall', () => {
  assert.ok(COMPARISON_CASE_IDS.length >= 3)
  const report = runComparisonSelfCheck()
  assert.equal(report.ok, true)
  assert.equal(report.liveModelStatus, 'unverified')
  assert.ok(report.explicitSummary.firstTurnArchetypeHitRate > report.baselineSummary.firstTurnArchetypeHitRate)
  assert.ok(report.explicitSummary.redundantClarificationCount < report.baselineSummary.redundantClarificationCount)
  assert.ok(report.explicitSummary.mandatoryClauseRecall > report.baselineSummary.mandatoryClauseRecall)

  // Inverted fixture must fail the improvement check (oracle cannot rubber-stamp)
  const caseId = COMPARISON_CASE_IDS[0]
  const fx = buildComparisonSelfCheckFixtures(caseId)
  const inverted = evaluateComparisonCase(caseId, fx.explicitTranscript, fx.baselineTranscript)
  assert.equal(inverted.improved, false)
})

test('BUG-354: v4 tool/call arguments JSON strings route the first-turn archetype', () => {
  const v4 = JSON.stringify({
    type: 'tool/call',
    data: { name: 'deals_analyze_deal', arguments: JSON.stringify({ archetypeId: 'trade-epc' }) },
  })
  const rec = parseSimpleLogToComparisonRecord(v4, 'trade-epc')
  assert.equal(rec.routedArchetypeFirstTurn, 'trade-epc')
  assert.equal(rec.invokedDeterministicTool, true)

  const legacyObject = parseSimpleLogToComparisonRecord(JSON.stringify({
    type: 'tool/call',
    data: { name: 'deals_analyze_deal', arguments: { archetypeId: 'trade-epc' } },
  }), 'trade-epc')
  assert.equal(legacyObject.routedArchetypeFirstTurn, 'trade-epc', 'object-shaped arguments must keep working')

  const malformed = parseSimpleLogToComparisonRecord(JSON.stringify({
    type: 'tool/call',
    data: { name: 'deals_analyze_deal', arguments: '{bad' },
  }), 'trade-epc')
  assert.equal(malformed.routedArchetypeFirstTurn, null, 'malformed argument JSON must fail closed')
  assert.equal(malformed.invokedDeterministicTool, true)
})
