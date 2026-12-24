import test from 'node:test'
import assert from 'node:assert/strict'
import {
  COMPARISON_CASE_IDS,
  buildComparisonSelfCheckFixtures,
  evaluateComparisonCase,
  runComparisonSelfCheck,
} from '../../probes/l4/archetype-comparison-core.ts'

test('L4 archetype explicitness comparison measures routing hit rate, redundant clarifications, and mandatory clause recall', () => {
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
