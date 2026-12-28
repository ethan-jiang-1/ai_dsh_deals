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
  const { loadLayer0ExampleDeals } = await import('../../packages/dsh-deals-butler/src/engine/policy/loader.ts')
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

test('compare-cli --live runs swapped structured HTTP rubric against local OpenAI/Anthropic stubs, flips to tie, rejects same-vendor, and never echoes secret keys on HTTP 500', async () => {
  const { spawn } = await import('node:child_process')
  const { createServer } = await import('node:http')
  const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { TIER2_RUBRIC_AXES } = await import('../../probes/behavior-eval/blind-ab-protocol.ts')

  const makeScores = (first: number, second: number) => Object.fromEntries(
    TIER2_RUBRIC_AXES.map((axis) => [axis, { first, second }]),
  )

  const runCliAsync = (args: string[], env: NodeJS.ProcessEnv) => new Promise<{ status: number | null; stdout: string; stderr: string }>((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, args, { env, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => { stdout += chunk })
    child.stderr.on('data', (chunk: string) => { stderr += chunk })
    child.on('error', rejectPromise)
    child.on('close', (code) => resolvePromise({ status: code, stdout, stderr }))
  })

  const scratch = mkdtempSync(join(tmpdir(), 'deals-cmp-live-http-'))
  const packetPath = join(scratch, 'packet.json')
  writeFileSync(packetPath, JSON.stringify({
    prompt: '这笔设备贸易报价能不能接？',
    responseA: '按当前账期测算真实净利低于底线，建议补充书面返点条款后再谈。',
    responseB: '按设备贸易口径核对，峰值垫资与返点均需书面确认，当前结论为有条件接。',
  }), 'utf8')

  const secretKey = 'sk-test-super-secret-judge-key-999999'
  const seenRequests: Array<{ url: string; auth: string; xApiKey: string; anthropicVersion: string }> = []
  let mode: 'openai-consistent' | 'anthropic-flip' | 'http-500-echo' = 'openai-consistent'

  const server = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const bodyText = Buffer.concat(chunks).toString('utf8')
      seenRequests.push({
        url: req.url ?? '',
        auth: String(req.headers.authorization ?? ''),
        xApiKey: String(req.headers['x-api-key'] ?? ''),
        anthropicVersion: String(req.headers['anthropic-version'] ?? ''),
      })
      if (mode === 'http-500-echo') {
        res.writeHead(500, { 'content-type': 'text/plain' })
        res.end(`upstream failed echoing key=${secretKey}`)
        return
      }
      if (mode === 'openai-consistent') {
        const payload = JSON.parse(bodyText) as { messages: Array<{ content: string }> }
        const promptText = payload.messages[0]?.content ?? ''
        const firstPart = promptText.split('Response "second":')[0] ?? ''
        const aIsFirst = firstPart.includes('真实净利低于底线')
        const rubric = JSON.stringify({
          winner: aIsFirst ? 'first' : 'second',
          axisScores: makeScores(aIsFirst ? 5 : 3, aIsFirst ? 3 : 5),
          rationale: 'A explicitly cites margin below floor.',
        })
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ choices: [{ message: { content: rubric } }] }))
        return
      }
      // anthropic-flip: always picks "first" -> swap arbitration forces tie
      const rubric = JSON.stringify({
        winner: 'first',
        axisScores: makeScores(4, 3),
        rationale: 'Position-biased judge picking first.',
      })
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ content: [{ type: 'text', text: rubric }] }))
    })
  })

  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen))
  const addr = server.address()
  assert.ok(addr && typeof addr === 'object')
  const baseUrl = `http://127.0.0.1:${addr.port}`

  try {
    const envWithKey: NodeJS.ProcessEnv = { ...process.env, TEST_JUDGE_KEY: secretKey }

    // 1. OpenAI format consistent swapped win
    seenRequests.length = 0
    mode = 'openai-consistent'
    const oaiRes = await runCliAsync([
      'probes/behavior-eval/compare-cli.ts',
      '--live',
      '--packet', packetPath,
      '--candidate-vendor', 'deepseek',
      '--judge-vendor', 'openai',
      '--judge-model', 'gpt-stub',
      '--judge-api-url', `${baseUrl}/v1/chat/completions`,
      '--judge-api-key-env', 'TEST_JUDGE_KEY',
    ], envWithKey)
    assert.equal(oaiRes.status, 0, `${oaiRes.stdout}\n${oaiRes.stderr}`)
    assert.equal(seenRequests.length, 2, 'must send forward and reverse swapped requests')
    assert.equal(seenRequests[0]?.auth, `Bearer ${secretKey}`)
    const oaiJson = JSON.parse(oaiRes.stdout) as { ok: boolean; result: { winner: string; meanScoreA: number; meanScoreB: number } }
    assert.equal(oaiJson.ok, true)
    assert.equal(oaiJson.result.winner, 'A')
    assert.equal(oaiJson.result.meanScoreA, 5)
    assert.equal(oaiJson.result.meanScoreB, 3)

    // 2. Anthropic format position-flip -> tie
    seenRequests.length = 0
    mode = 'anthropic-flip'
    const antRes = await runCliAsync([
      'probes/behavior-eval/compare-cli.ts',
      '--live',
      '--packet', packetPath,
      '--candidate-vendor', 'deepseek',
      '--judge-vendor', 'anthropic',
      '--judge-model', 'claude-stub',
      '--judge-api-url', `${baseUrl}/v1/messages`,
      '--judge-api-key-env', 'TEST_JUDGE_KEY',
    ], envWithKey)
    assert.equal(antRes.status, 0, `${antRes.stdout}\n${antRes.stderr}`)
    assert.equal(seenRequests.length, 2)
    assert.equal(seenRequests[0]?.xApiKey, secretKey)
    assert.equal(seenRequests[0]?.anthropicVersion, '2023-06-01')
    const antJson = JSON.parse(antRes.stdout) as { ok: boolean; result: { winner: string } }
    assert.equal(antJson.ok, true)
    assert.equal(antJson.result.winner, 'tie')

    // 3. Same-vendor rejection
    const sameVendor = await runCliAsync([
      'probes/behavior-eval/compare-cli.ts',
      '--live',
      '--packet', packetPath,
      '--candidate-vendor', 'openai',
      '--judge-vendor', 'openai',
      '--judge-model', 'gpt-stub',
      '--judge-api-url', `${baseUrl}/v1/chat/completions`,
      '--judge-api-key-env', 'TEST_JUDGE_KEY',
    ], envWithKey)
    assert.notEqual(sameVendor.status, 0)
    assert.match(sameVendor.stderr, /cross-vendor/)

    // 4. HTTP 500 echoing API key -> fails closed with zero key leakage
    mode = 'http-500-echo'
    const errRes = await runCliAsync([
      'probes/behavior-eval/compare-cli.ts',
      '--live',
      '--packet', packetPath,
      '--candidate-vendor', 'deepseek',
      '--judge-vendor', 'openai',
      '--judge-model', 'gpt-stub',
      '--judge-api-url', `${baseUrl}/v1/chat/completions`,
      '--judge-api-key-env', 'TEST_JUDGE_KEY',
    ], envWithKey)
    assert.notEqual(errRes.status, 0)
    assert.equal(`${errRes.stdout}\n${errRes.stderr}`.includes(secretKey), false, 'API key must never echo on HTTP 500')

    // 5. Missing env credential exits 2 with runnableCommand
    const envNoKey: NodeJS.ProcessEnv = { ...process.env }
    delete envNoKey.TEST_JUDGE_KEY
    const missingKeyRes = await runCliAsync([
      'probes/behavior-eval/compare-cli.ts',
      '--live',
      '--packet', packetPath,
      '--candidate-vendor', 'deepseek',
      '--judge-vendor', 'openai',
      '--judge-model', 'gpt-stub',
      '--judge-api-key-env', 'TEST_JUDGE_KEY',
    ], envNoKey)
    assert.equal(missingKeyRes.status, 2)
    const missingPayload = JSON.parse(missingKeyRes.stdout) as { ok: boolean; liveModelStatus: string; runnableCommand: string }
    assert.equal(missingPayload.ok, false)
    assert.equal(missingPayload.liveModelStatus, 'unverified')
    assert.ok(missingPayload.runnableCommand.includes('compare-cli.ts --live'))
  } finally {
    await new Promise<void>((resolveClose) => server.close(() => resolveClose()))
    rmSync(scratch, { recursive: true, force: true })
  }
})
