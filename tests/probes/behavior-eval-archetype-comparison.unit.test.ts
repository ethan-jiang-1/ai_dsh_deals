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

test('S1 comparison fixes: Chinese rendered clause recall, ask_user_question arguments JSON, tool/result isError, turn===1, zstd/symlink compare-cli, and opt-in non-inferiority', async () => {
  const { spawnSync } = await import('node:child_process')
  const { mkdtempSync, rmSync, symlinkSync, writeFileSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { zstdCompressSync } = await import('node:zlib')
  const { getComparisonCaseSpec, scoreTranscript } = await import('../../probes/behavior-eval/archetype-comparison-core.ts')
  const { buildDealMustNegotiateText } = await import('../../packages/dsh-deals-butler/src/tools/render.ts')
  const { loadLayer0ExampleDeals } = await import('../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts')
  const { evaluateDealEconomics } = await import('../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts')
  const { classifyNonInferiorityOutcome, createPreRegistrationTemplate } = await import('../../probes/behavior-eval/blind-ab-protocol.ts')

  // 1. Chinese rendered clauses achieve recall 1.0 (not 0.0)
  const spec = getComparisonCaseSpec('trade-epc-cash-trap')
  const evaluated = evaluateDealEconomics(loadLayer0ExampleDeals('trade-epc')[0]!.sampleDeal)
  const zhAnswer = buildDealMustNegotiateText(evaluated.clauses)
  const zhScore = scoreTranscript(spec, {
    routedArchetypeFirstTurn: 'trade-epc',
    invokedDeterministicTool: true,
    redundantClarificationQuestions: [],
    finalAnswerText: zhAnswer,
  })
  assert.equal(zhScore.mandatoryClauseRecall, 1, `expected Chinese rendered clauses to score 1.0, missing: ${JSON.stringify(zhScore.missingClauses)}`)

  // 2. ask_user_question parses arguments JSON, tool/result isError voids invocation, turn !== 1 does not count as firstTurn hit, deals_audit_workflow counts
  const v4Log = [
    JSON.stringify({ type: 'session', version: 4, id: 'cmp-1', createdAt: 1766467200000, isSeeded: false, delegationDepth: 0 }),
    JSON.stringify({ type: 'tool/call', seq: 0, time: 1, data: { turn: 1, step: 1, callId: 'c1', name: 'ask_user_question', arguments: JSON.stringify({ questions: [{ question: '请提供毛利目标' }, { question: '请提供资金成本' }] }) } }),
    JSON.stringify({ type: 'tool/result', seq: 1, time: 2, surfaceOp: 'append', data: { turn: 1, step: 1, message: { role: 'tool', toolCallId: 'c1', content: [{ type: 'text', text: 'ok' }] } } }),
    JSON.stringify({ type: 'tool/call', seq: 2, time: 3, data: { turn: 1, step: 2, callId: 'c2', name: 'deals_analyze_deal', arguments: JSON.stringify({ archetypeId: 'trade-epc' }) } }),
    JSON.stringify({ type: 'tool/result', seq: 3, time: 4, surfaceOp: 'append', data: { turn: 1, step: 2, message: { role: 'tool', toolCallId: 'c2', isError: true, content: [{ type: 'text', text: 'err' }] } } }),
    JSON.stringify({ type: 'tool/call', seq: 4, time: 5, data: { turn: 2, step: 1, callId: 'c3', name: 'deals_audit_workflow', arguments: JSON.stringify({ archetypeId: 'trade-epc' }) } }),
    JSON.stringify({ type: 'tool/result', seq: 5, time: 6, surfaceOp: 'append', data: { turn: 2, step: 1, message: { role: 'tool', toolCallId: 'c3', content: [{ type: 'text', text: 'ok' }] } } }),
    JSON.stringify({ type: 'assistant/message', seq: 6, time: 7, surfaceOp: 'append', data: { turn: 2, step: 1, stream: [], message: { role: 'assistant', content: [{ type: 'text', text: zhAnswer }] } } }),
  ].join('\n') + '\n'
  const rec = parseSimpleLogToComparisonRecord(v4Log, 'trade-epc')
  assert.deepEqual(rec.redundantClarificationQuestions, ['请提供毛利目标', '请提供资金成本'])
  assert.equal(rec.invokedDeterministicTool, true)
  assert.equal(rec.routedArchetypeFirstTurn, null, 'turn 1 call failed (isError) and turn 2 call must not count as first-turn route')

  // 3. Opt-in non-inferiority mode: delta=0 with 0 negative flips & enough samples promotes; low samples or negative flip rejects
  assert.equal(classifyNonInferiorityOutcome({ sampleCount: 12, minSamples: 12, negativeFlips: 0, deltaPassRate: 0, nonInferiorityMargin: 0.05 }), 'promote')
  assert.equal(classifyNonInferiorityOutcome({ sampleCount: 4, minSamples: 12, negativeFlips: 0, deltaPassRate: 0, nonInferiorityMargin: 0.05 }), 'inconclusive')
  assert.equal(classifyNonInferiorityOutcome({ sampleCount: 12, minSamples: 12, negativeFlips: 1, deltaPassRate: 0, nonInferiorityMargin: 0.05 }), 'reject')
  assert.throws(() => classifyNonInferiorityOutcome({ sampleCount: 2, minSamples: 2, negativeFlips: 3, deltaPassRate: 0, nonInferiorityMargin: 0.05 }), /negativeFlips/)

  // 2b. data.error: null in tool/result must not be misclassified as tool failure
  const nullErrLog = [
    JSON.stringify({ type: 'session', version: 4, id: 'cmp-null-err', createdAt: 1766467200000, isSeeded: false, delegationDepth: 0 }),
    JSON.stringify({ type: 'tool/call', seq: 0, time: 1, data: { turn: 1, step: 1, callId: 'c1', name: 'deals_analyze_deal', arguments: JSON.stringify({ archetypeId: 'trade-epc' }) } }),
    JSON.stringify({ type: 'tool/result', seq: 1, time: 2, surfaceOp: 'append', data: { turn: 1, step: 1, error: null, message: { role: 'tool', toolCallId: 'c1', content: [{ type: 'text', text: 'ok' }] } } }),
  ].join('\n') + '\n'
  assert.equal(parseSimpleLogToComparisonRecord(nullErrLog, 'trade-epc').invokedDeterministicTool, true, 'error:null must not count as failure')
  const nonInfTpl = createPreRegistrationTemplate({ topic: 'prompt-trim', k: 3, minDelta: 0.05, mode: 'non-inferiority' })
  assert.match(nonInfTpl.promotionRule, /non-inferiority|非劣效|零负翻转/)
  const fx = buildComparisonSelfCheckFixtures('trade-epc-cash-trap')
  assert.equal(evaluateComparisonCase('trade-epc-cash-trap', fx.explicitTranscript, fx.explicitTranscript).improved, false)
  assert.equal(evaluateComparisonCase('trade-epc-cash-trap', fx.explicitTranscript, fx.explicitTranscript, { mode: 'non-inferiority' }).improved, true)

  // 4. compare-cli --compare-logs supports .jsonl.zstd and rejects symlinks
  const scratch = mkdtempSync(join(tmpdir(), 'deals-cmp-zstd-'))
  try {
    const baseLog = [
      JSON.stringify({ type: 'session', version: 4, id: 'base-1', createdAt: 1766467200000, isSeeded: false, delegationDepth: 0 }),
      JSON.stringify({ type: 'assistant/message', seq: 0, time: 1, surfaceOp: 'append', data: { turn: 1, step: 1, stream: [], message: { role: 'assistant', content: [{ type: 'text', text: '建议核对一下毛利。' }] } } }),
    ].join('\n') + '\n'
    const expLog = [
      JSON.stringify({ type: 'session', version: 4, id: 'exp-1', createdAt: 1766467200000, isSeeded: false, delegationDepth: 0 }),
      JSON.stringify({ type: 'tool/call', seq: 0, time: 1, data: { turn: 1, step: 1, callId: 'c1', name: 'deals_analyze_deal', arguments: JSON.stringify({ archetypeId: 'trade-epc' }) } }),
      JSON.stringify({ type: 'tool/result', seq: 1, time: 2, surfaceOp: 'append', data: { turn: 1, step: 1, message: { role: 'tool', toolCallId: 'c1', content: [{ type: 'text', text: 'ok' }] } } }),
      JSON.stringify({ type: 'assistant/message', seq: 2, time: 3, surfaceOp: 'append', data: { turn: 1, step: 1, stream: [], message: { role: 'assistant', content: [{ type: 'text', text: zhAnswer }] } } }),
    ].join('\n') + '\n'
    const baseZ = join(scratch, 'base.jsonl.zstd')
    const expZ = join(scratch, 'exp.jsonl.zstd')
    writeFileSync(baseZ, zstdCompressSync(Buffer.from(baseLog, 'utf8')))
    writeFileSync(expZ, zstdCompressSync(Buffer.from(expLog, 'utf8')))
    const okRes = spawnSync(process.execPath, ['probes/behavior-eval/compare-cli.ts', '--compare-logs', baseZ, expZ, '--case', 'trade-epc-cash-trap'], { encoding: 'utf8' })
    assert.equal(okRes.status, 0, `${okRes.stdout}\n${okRes.stderr}`)
    const symZ = join(scratch, 'sym.jsonl.zstd')
    symlinkSync(expZ, symZ)
    const symRes = spawnSync(process.execPath, ['probes/behavior-eval/compare-cli.ts', '--compare-logs', baseZ, symZ, '--case', 'trade-epc-cash-trap'], { encoding: 'utf8' })
    assert.notEqual(symRes.status, 0, 'compare-cli --compare-logs must reject symlinked log')
    const badModeEq = spawnSync(process.execPath, ['probes/behavior-eval/compare-cli.ts', '--compare-logs', baseZ, expZ, '--case', 'trade-epc-cash-trap', '--mode=foo'], { encoding: 'utf8' })
    assert.notEqual(badModeEq.status, 0, 'compare-cli must reject --mode=foo')
    assert.match(badModeEq.stderr, /--mode/)
    const bareMode = spawnSync(process.execPath, ['probes/behavior-eval/compare-cli.ts', '--compare-logs', baseZ, expZ, '--case', 'trade-epc-cash-trap', '--mode'], { encoding: 'utf8' })
    assert.notEqual(bareMode.status, 0, 'compare-cli must reject bare --mode without value')
    assert.match(bareMode.stderr, /--mode/)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})
