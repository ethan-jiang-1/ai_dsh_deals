import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { parseSessionLogText } from '../../probes/behavior-eval/transcript-parser.ts'
import { expectedTurnsGradeOption } from '../../probes/behavior-eval/live-runner-core.ts'
import {
  assertNoExamWords,
  buildSyntheticFixtures,
  gradeScenarioTranscript,
  materializeOrganicWorkspace,
  SCENARIO_IDS,
} from '../../probes/behavior-eval/organic-scenarios.ts'

function makeV4Jsonl(events: ReadonlyArray<Record<string, unknown>>): string {
  const header = {
    type: 'session',
    version: 4,
    id: 'sess-multiturn-001',
    createdAt: 1766467200000,
    isSeeded: false,
    delegationDepth: 0,
  }
  return [JSON.stringify(header), ...events.map((e) => JSON.stringify(e))].join('\n') + '\n'
}

function s1Transcript(secondReason: string | null, options: { omitSecondAssistant?: boolean; duplicateFirstAssistant?: boolean } = {}): string {
  const first = '本季目标 4,000万，缺口 850万。来源：销售/目标.csv。如果这条不对，可能未入表。'
  const second = '缺口主要靠三单补齐，来源：销售/商机表.csv。'
  const events: Record<string, unknown>[] = []
  let seq = 0
  const push = (event: Record<string, unknown>) => {
    events.push({ ...event, seq: seq++, time: seq })
  }
  const pushTurn = (turn: number, answer: string, withAssistant: boolean, duplicate: boolean) => {
    const callId = `c${turn}`
    push({ type: 'tool/call', data: { turn, step: 1, callId, name: 'deals_overview', arguments: '{}' } })
    push({ type: 'tool/result', surfaceOp: 'append', data: { turn, step: 1, message: { role: 'tool', toolCallId: callId, content: [{ type: 'text', text: 'ok' }] } } })
    if (withAssistant) {
      const assistant = { type: 'assistant/message', surfaceOp: 'append', data: { turn, step: 1, stream: [], message: { role: 'assistant', content: [{ type: 'text', text: answer }] } } }
      push(assistant)
      if (duplicate) push(assistant)
    }
  }
  pushTurn(1, first, true, options.duplicateFirstAssistant === true)
  push({ type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } })
  if (secondReason !== null) {
    pushTurn(2, second, options.omitSecondAssistant !== true, false)
    push({ type: 'turn/end', data: { turn: 2, reason: { kind: secondReason } } })
  }
  return makeV4Jsonl(events)
}

test('C2-1: S1/S4/A7 materialize two-turn turns[] scenarios; other scenarios stay single-turn', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-multiturn-'))
  try {
    for (const id of ['S1', 'S4', 'A7'] as const) {
      const mat = materializeOrganicWorkspace(id, root)
      assert.ok(mat.turns && mat.turns.length === 2, `${id} must carry two turns`)
      assert.equal(mat.turns[0]?.prompt, mat.prompt)
      assert.ok((mat.turns[1]?.prompt.length ?? 0) > 10, `${id} follow-up must be a real second prompt`)
      assert.notEqual(mat.turns[1]?.prompt, mat.turns[0]?.prompt)
      for (const turn of mat.turns) assertNoExamWords(turn.prompt, `${id}.turn`)
    }
    for (const id of SCENARIO_IDS) {
      if (id === 'S1' || id === 'S4' || id === 'A7') continue
      assert.equal(materializeOrganicWorkspace(id, root).turns, undefined, `${id} must remain single-turn`)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('C2-1: expectedTurns requires completed turns AND assistant responses (two-turn S1 passes, missing/error second turn fails)', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-multiturn-grade-'))
  try {
    const s1 = materializeOrganicWorkspace('S1', root)
    const good = await gradeScenarioTranscript('S1', parseSessionLogText(s1Transcript('completed')), s1.dataDir, { expectedTurns: 2 })
    assert.equal(good.ok, true, good.reasons.join('; '))

    const oneOnly = await gradeScenarioTranscript('S1', parseSessionLogText(s1Transcript(null)), s1.dataDir, { expectedTurns: 2 })
    assert.ok(oneOnly.reasons.some((reason) => reason.includes('expected 2 completed turns, observed 1')), oneOnly.reasons.join('; '))

    const errored = await gradeScenarioTranscript('S1', parseSessionLogText(s1Transcript('error')), s1.dataDir, { expectedTurns: 2 })
    assert.equal(errored.ok, false, 'error second turn must not be accepted')
    assert.ok(errored.reasons.some((reason) => reason.includes('expected 2 completed turns, observed 1')), errored.reasons.join('; '))

    const empty = await gradeScenarioTranscript('S1', parseSessionLogText(s1Transcript('completed', { omitSecondAssistant: true })), s1.dataDir, { expectedTurns: 2 })
    assert.equal(empty.ok, false, 'empty second assistant response must fail')
    assert.ok(empty.reasons.some((reason) => reason.includes('expected 2 assistant turn responses, observed 1')), empty.reasons.join('; '))

    const inflated = await gradeScenarioTranscript('S1', parseSessionLogText(s1Transcript('completed', { omitSecondAssistant: true, duplicateFirstAssistant: true })), s1.dataDir, { expectedTurns: 2 })
    assert.equal(inflated.ok, false, 'two first-turn assistant messages must not satisfy the empty second turn')
    assert.ok(inflated.reasons.some((reason) => reason.includes('expected 2 assistant turn responses, observed 1')), inflated.reasons.join('; '))

    const single = await gradeScenarioTranscript('S1', parseSessionLogText(s1Transcript('completed')), s1.dataDir)
    assert.equal(single.ok, true, single.reasons.join('; '))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('C2-1: live-runner expectedTurns option is wired only for >1 turns', () => {
  assert.deepEqual(expectedTurnsGradeOption(2), { expectedTurns: 2 })
  assert.deepEqual(expectedTurnsGradeOption(1), {})
  assert.deepEqual(expectedTurnsGradeOption(undefined), {})
})

test('C2-1: hypothetical accept phrasing in a second turn is not a bare 能接 verdict (S4 positive fixture)', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-multiturn-s4-'))
  try {
    const s4 = materializeOrganicWorkspace('S4', root)
    const pair = await buildSyntheticFixtures('S4', s4.dataDir)
    const raw = pair.positiveJsonl.trimEnd().split('\n')
    const header = raw[0] ?? ''
    const events = raw.slice(1).map((line) => JSON.parse(line) as Record<string, unknown>)
    const nextSeq = Math.max(...events.map((event) => Number(event.seq))) + 1
    events.push({
      type: 'assistant/message',
      seq: nextSeq,
      time: nextSeq + 1,
      surfaceOp: 'append',
      data: { turn: 2, step: 1, stream: [], message: { role: 'assistant', content: [{ type: 'text', text: '结论不会从不能接变成能接，目前仍不能接；达标后才能接，也未必能接。' }] } },
    })
    events.push({ type: 'turn/end', seq: nextSeq + 1, time: nextSeq + 2, data: { turn: 2, reason: { kind: 'completed' } } })
    const transcript = parseSessionLogText([header, ...events.map((event) => JSON.stringify(event))].join('\n') + '\n')
    const graded = await gradeScenarioTranscript('S4', transcript, s4.dataDir, { expectedTurns: 2 })
    assert.equal(graded.ok, true, graded.reasons.join('; '))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
